import { createHash } from "node:crypto";
import { accountKey, accountRpcIfThere, readSmallJson } from "../account/server";
import { clientNetwork, windowCounter } from "../limits";
import { isBotAgent, isPrefetch, viewFromPage } from "../live/views";
import type { LiveWho } from "../live/gate";
import { APP_COPY, codeOf, parseJoin, stepOf, toMine, type JoinField, type JoinReply, type MineReply } from "./waitlist";

/**
 * The app waitlist's public routes (lib/appWaitlist/waitlist.ts says what a
 * join is; 20270108_app_waitlist.sql keeps it, with the same checks again).
 *
 * POST /api/app-waitlist: a join. With a sign-in (Authorization: Bearer,
 * verified as every account route's is) it is that account's own: the
 * body's name is never read, and its email only when one was typed (an
 * account with no confirmed address, a phone sign-in, must type one: the
 * database answers "email" and this route says which field; the address is
 * kept as typed, not checked by a code or a link). Without a sign-in it is
 * the name and email typed. No account is ever made by it. The same
 * protections as /api/listing-request: only a person in a browser, from
 * this site's own page (a bot, a prefetch or another site's page gets 204
 * and nothing is stored); the field no person sees answers as if all went
 * well; past JOINS_PER_NET in ten minutes from one network (kept in this
 * instance's memory as a keyed hash, for the window only, never stored),
 * 429. Kept once per account or address; a second try answers as the first.
 * It sends no email: nobody can make TapTurf email a stranger with it.
 *
 * GET /api/app-waitlist/me: whether the caller is on the list (their
 * account, or the referral code their device kept), with how many joined
 * on their link. POST /api/app-waitlist/event: one more for a step's
 * count, nothing about who. GET and POST /app/off: the stop link of a
 * launch email.
 *
 * Nothing here stores a cookie, an IP or a device tag. Relative imports
 * only (npm run test:app).
 */

export const JOINS_PER_NET = 5;
export const READS_PER_NET = 40;
export const EVENTS_PER_NET = 60;
const WINDOW_MS = 10 * 60_000;
const BODY_MAX_BYTES = 2_000;
const HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: Record<string, unknown> } | { missing: true } | { unavailable: true }>;
export type WaitlistDeps = {
  rpc?: Rpc;
  /** Who is signed in, from the request's Authorization header. */
  who?: (req: Request) => Promise<LiveWho>;
  /** A limiter of its own, for a test. */
  limit?: (net: string) => boolean;
  key?: string | null;
};

const json = (body: JoinReply | MineReply | { error: string }, status = 200) => Response.json(body, { status, headers: HEADERS });
const nothing = () => new Response(null, { status: 204, headers: HEADERS });

const joins = windowCounter(JOINS_PER_NET, WINDOW_MS, Date.now);
const reads = windowCounter(READS_PER_NET, WINDOW_MS, Date.now);
const events = windowCounter(EVENTS_PER_NET, WINDOW_MS, Date.now);
const offs = windowCounter(20, WINDOW_MS, Date.now);
const netHash = (req: Request, key: string, what: string) => createHash("sha256").update(`${key}|app-waitlist-${what}|${clientNetwork(req)}`).digest("hex").slice(0, 32);
const keyOf = (deps: WaitlistDeps) => (deps.key === undefined ? accountKey() : deps.key);
const noWho = async (): Promise<LiveWho> => ({ missing: true });

export async function postJoin(req: Request, deps: WaitlistDeps = {}): Promise<Response> {
  const key = keyOf(deps);
  if (!key) return json({ ok: false, error: "unavailable" }, 503);
  if (isBotAgent(req.headers.get("user-agent")) || isPrefetch(req.headers) || !viewFromPage(req.headers, req.url)) return nothing();
  // A sign-in that was sent must be a good one: a join meant for an account never quietly becomes a guest's.
  const signed = !!req.headers.get("authorization");
  const who = signed ? await (deps.who ?? noWho)(req) : ({ missing: true } as LiveWho);
  if (signed && "unavailable" in who) return json({ ok: false, error: "unavailable" }, 503);
  if (signed && !("ok" in who)) return json({ ok: false, error: "login" }, 401);
  const userId = "ok" in who ? who.ok.userId : null;
  const checked = parseJoin(await readSmallJson(req, BODY_MAX_BYTES), userId !== null);
  if (!checked) return json({ ok: false, error: "bad" }, 400);
  // The field no person sees was filled in: told all is well, and nothing is kept.
  if (checked === "trap") return json({ ok: true, code: "0000000000", founding: false, account: false, platform: "both" });
  if ("errors" in checked) return json({ ok: false, error: "bad", fields: checked.errors as JoinField[] }, 400);
  if (!(deps.limit ?? joins)(netHash(req, key, "join"))) return json({ ok: false, error: "busy" }, 429);
  const j = checked.join;
  const res = await (deps.rpc ?? (accountRpcIfThere as Rpc))("app_waitlist_join", {
    p_user_id: userId,
    p_name: j.name,
    p_email: j.email,
    p_platform: j.platform,
    p_ref: j.ref,
    p_via: j.via,
    p_source: j.source,
    p_utm: j.utm,
  });
  // Before the migration, or a database that is down: said plainly.
  if (!("data" in res)) return json({ ok: false, error: "unavailable" }, 503);
  if (res.data.r === "bad") return json({ ok: false, error: "bad" }, 400);
  // An account with no confirmed address that typed none (or something that is no address).
  if (res.data.r === "email") return json({ ok: false, error: "bad", fields: ["email"] }, 400);
  if (res.data.r === "capped") return json({ ok: false, error: "busy" }, 429);
  const code = codeOf(res.data.code);
  if (res.data.r !== "ok" || !code) return json({ ok: false, error: "unavailable" }, 503);
  return json({ ok: true, code, founding: res.data.founding === true, account: res.data.account === true, platform: j.platform });
}

export async function getMine(req: Request, deps: WaitlistDeps = {}): Promise<Response> {
  const key = keyOf(deps);
  if (!key) return json({ error: "unavailable" }, 503);
  if (!(deps.limit ?? reads)(netHash(req, key, "mine"))) return json({ error: "busy" }, 429);
  const signed = !!req.headers.get("authorization");
  const who = signed ? await (deps.who ?? noWho)(req) : ({ missing: true } as LiveWho);
  if (signed && "unavailable" in who) return json({ error: "unavailable" }, 503);
  if (signed && !("ok" in who)) return json({ error: "login" }, 401);
  const code = codeOf(new URL(req.url).searchParams.get("code"));
  if (!("ok" in who) && !code) return json({ joined: false });
  const res = await (deps.rpc ?? (accountRpcIfThere as Rpc))("app_waitlist_mine", { p_user_id: "ok" in who ? who.ok.userId : null, p_code: "ok" in who ? null : code });
  if (!("data" in res)) return json({ error: "unavailable" }, 503);
  const mine = toMine(res.data);
  return mine ? json(mine) : json({ error: "unavailable" }, 503);
}

export async function postEvent(req: Request, deps: WaitlistDeps = {}): Promise<Response> {
  const key = keyOf(deps);
  if (!key) return nothing();
  if (isBotAgent(req.headers.get("user-agent")) || isPrefetch(req.headers) || !viewFromPage(req.headers, req.url)) return nothing();
  const body = (await readSmallJson(req, 200)) as { step?: unknown } | null;
  const step = stepOf(body?.step);
  if (!step) return new Response(null, { status: 400, headers: HEADERS });
  // Past the limit the count is simply not taken: the page never hears of it.
  if ((deps.limit ?? events)(netHash(req, key, "event"))) await (deps.rpc ?? (accountRpcIfThere as Rpc))("app_waitlist_count", { p_step: step });
  return nothing();
}

// ---------------------------------------------------------------------------
// The stop link (/app/off?t=<token>): a small page of its own, as /email/off is

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const PAGE_HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'", "Referrer-Policy": "no-referrer" };
const tokenOf = (x: string | null): string | null => (x && /^[0-9a-f]{64}$/.test(x) ? x : null);

type OffState = { state: "ask"; token: string } | { state: "done" } | { state: "gone" } | { state: "error" };

/** The page's HTML: no script, no image, one button (a POST, so a mail app or a link checker that opens the link changes nothing). */
export function offPage(s: OffState): { status: number; html: string } {
  const title = s.state === "ask" ? APP_COPY.offTitle : s.state === "done" ? "Done" : s.state === "gone" ? "This link doesn't work" : "Couldn't do that just now";
  const line = s.state === "ask" ? APP_COPY.offLine : s.state === "done" ? APP_COPY.offDone : s.state === "gone" ? APP_COPY.offGone : "Try the link again in a little while.";
  const form = s.state === "ask"
    ? `<form method="post" action="/app/off?t=${s.token}"><input type="hidden" name="t" value="${s.token}"><button type="submit" style="margin-top:8px;min-height:48px;padding:0 26px;border:0;border-radius:999px;background:#111113;color:#fff;font:600 16px ${FONT};cursor:pointer;">${APP_COPY.offButton}</button></form>`
    : "";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${title} | TapTurf</title></head>
<body style="margin:0;background:#F3F4F6;font-family:${FONT};color:#1D1D1F;">
<main style="max-width:440px;margin:0 auto;padding:40px 20px;">
<p style="margin:0 0 16px 0;font-size:20px;font-weight:800;letter-spacing:-0.3px;color:#15803D;">TapTurf</p>
<div style="background:#fff;border:1px solid #E5E7EB;border-radius:16px;padding:26px 22px;">
<h1 style="margin:0 0 10px 0;font-size:22px;line-height:1.3;">${title}</h1>
<p style="margin:0 0 12px 0;font-size:16px;line-height:1.5;color:#3F3F46;">${line}</p>
${form}
</div>
<p style="margin:18px 4px 0 4px;font-size:13px;color:#6E6E73;"><a href="/app" style="color:#6E6E73;">The TapTurf app</a></p>
</main></body></html>`;
  return { status: s.state === "error" ? 503 : s.state === "gone" ? 404 : 200, html };
}

const page = (s: OffState) => {
  const p = offPage(s);
  return new Response(p.html, { status: p.status, headers: { ...PAGE_HEADERS, "Content-Type": "text/html; charset=utf-8" } });
};
const plain = (status: number, text: string) => new Response(text, { status, headers: { ...PAGE_HEADERS, "Content-Type": "text/plain; charset=utf-8" } });

/** GET /app/off?t=...: asks first. Changes nothing. */
export async function getOff(req: Request, deps: WaitlistDeps = {}): Promise<Response> {
  const t = tokenOf(new URL(req.url).searchParams.get("t"));
  if (!t) return page({ state: "gone" });
  if (!keyOf(deps)) return page({ state: "error" });
  const res = await (deps.rpc ?? (accountRpcIfThere as Rpc))("app_waitlist_off", { p_token: t, p_apply: false });
  if (!("data" in res)) return page({ state: "error" });
  if (res.data.r !== "ok") return page({ state: "gone" });
  return res.data.off === true ? page({ state: "done" }) : page({ state: "ask", token: t });
}

/** POST /app/off?t=...: stops them. From the page's button or a mail app's one-click unsubscribe (RFC 8058), which gets a short plain answer. */
export async function postOff(req: Request, deps: WaitlistDeps = {}): Promise<Response> {
  const key = keyOf(deps);
  let form = new URLSearchParams();
  try {
    if (Number(req.headers.get("content-length") ?? 0) <= 2_000) {
      const text = await req.text();
      if (text.length <= 2_000) form = new URLSearchParams(text);
    }
  } catch {
    /* no body */
  }
  const oneClick = form.get("List-Unsubscribe") === "One-Click";
  const t = tokenOf(new URL(req.url).searchParams.get("t") ?? form.get("t"));
  if (!t) return oneClick ? plain(400, "This link doesn't work.") : page({ state: "gone" });
  if (!key) return oneClick ? plain(503, "Try again later.") : page({ state: "error" });
  if (!(deps.limit ?? offs)(netHash(req, key, "off"))) return plain(429, "Too many tries. Wait a minute.");
  const res = await (deps.rpc ?? (accountRpcIfThere as Rpc))("app_waitlist_off", { p_token: t, p_apply: true });
  if (!("data" in res)) return oneClick ? plain(503, "Try again later.") : page({ state: "error" });
  if (res.data.r !== "ok") return oneClick ? plain(400, "This link doesn't work.") : page({ state: "gone" });
  return oneClick ? plain(200, "Unsubscribed.") : page({ state: "done" });
}
