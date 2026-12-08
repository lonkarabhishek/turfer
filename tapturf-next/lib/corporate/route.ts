import { createHash } from "node:crypto";
import { accountKey, accountRpcIfThere, readSmallJson } from "../account/server";
import { emailConfig } from "../email/send";
import { clientNetwork, windowCounter } from "../limits";
import { isBotAgent, isPrefetch, viewFromPage } from "../live/views";
import { SITE_URL } from "../seo/defaults";
import { sendMail, teamMail, themMail, type Mail, type MailConfig } from "./mail";
import { indiaDay, parseRequest, type CorporateField, type CorporateReply, type CorporateRequest } from "./request";

/**
 * POST /api/corporate-request: a turf request for a corporate match
 * (lib/corporate/request.ts says what a request is), stored by
 * public.corporate_request_add with the server key
 * (20270101_corporate_requests.sql: the same checks again, a repeat within
 * ten minutes kept once, a cap an address, a number and a day). Then the
 * two emails (lib/corporate/mail.ts): the request to TapTurf's team, and a
 * confirmation to the sender, unless that address bounced or complained
 * before. Which of the two went is noted on the row. Nothing is reserved
 * by this: the team finds a turf by hand and replies by email.
 *
 * The same protections as /api/listing-request: only a person in a
 * browser, from this site's own page (a bot, a prefetch or another site's
 * page gets 204 and nothing is stored, so no other site or script can make
 * TapTurf email anyone); 400 with the fields that are wrong; past
 * SENDS_PER_NET in ten minutes from one network (kept in this instance's
 * memory as a keyed hash, for the window only, never stored), 429. The
 * form has a field no person sees; a body with it filled in is answered as
 * if all went well and nothing is kept or sent.
 *
 * No sign-in is read and no account, cookie, IP or device tag is stored.
 * Emails go only where lib/email/send.ts emailConfig says this deployment
 * sends (production, with the key set); elsewhere the request is kept and
 * the answer says no copy was emailed. Relative imports only (npm run
 * test:corporate).
 */

/** Requests taken from one network in ten minutes. */
export const SENDS_PER_NET = 3;
const WINDOW_MS = 10 * 60_000;
const BODY_MAX_BYTES = 6_000;
const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: Record<string, unknown> } | { missing: true } | { unavailable: true }>;
export type CorporateDeps = {
  rpc?: Rpc;
  /** A limiter of its own, for a test. */
  limit?: (net: string) => boolean;
  /** Where this deployment sends, or null when it does not. */
  mail?: MailConfig | null;
  send?: (cfg: MailConfig, m: Mail, key: string) => Promise<boolean>;
  now?: () => number;
};

const json = (body: CorporateReply, status = 200) => Response.json(body, { status, headers: HEADERS });

const perNet = windowCounter(SENDS_PER_NET, WINDOW_MS, Date.now);
const netHash = (req: Request, key: string) => createHash("sha256").update(`${key}|corporate-request|${clientNetwork(req)}`).digest("hex").slice(0, 32);

/** The request as the database function reads it. */
export const dataOf = (r: CorporateRequest): Record<string, unknown> => ({ ...r });

function mailConfig(): MailConfig | null {
  const cfg = emailConfig();
  return cfg.ok ? { apiKey: cfg.apiKey, base: cfg.base, from: cfg.from } : null;
}

export async function postCorporateRequest(req: Request, deps: CorporateDeps = {}): Promise<Response> {
  const key = accountKey();
  if (!key) return json({ ok: false, error: "unavailable" }, 503);
  if (isBotAgent(req.headers.get("user-agent")) || isPrefetch(req.headers) || !viewFromPage(req.headers, req.url)) return new Response(null, { status: 204, headers: HEADERS });
  const checked = parseRequest(await readSmallJson(req, BODY_MAX_BYTES), indiaDay((deps.now ?? Date.now)()));
  if (!checked) return json({ ok: false, error: "bad" }, 400);
  // The field no person sees was filled in: told all is well, and nothing is kept or sent.
  if (checked === "trap") return json({ ok: true, ref: null, mailed: false });
  if (!checked.request) return json({ ok: false, error: "bad", fields: Object.keys(checked.errors) as CorporateField[] }, 400);
  if (!(deps.limit ?? perNet)(netHash(req, key))) return json({ ok: false, error: "busy" }, 429);
  const r = checked.request;
  const rpc = deps.rpc ?? (accountRpcIfThere as Rpc);
  const res = await rpc("corporate_request_add", { p_data: dataOf(r) });
  // Before the migration, or a database that is down: said plainly, and the form offers the email.
  if (!("data" in res)) return json({ ok: false, error: "unavailable" }, 503);
  if (res.data.r === "bad") return json({ ok: false, error: "bad" }, 400);
  if (res.data.r === "capped") return json({ ok: false, error: "busy" }, 429);
  const { id, ref } = res.data as { id?: unknown; ref?: unknown };
  if (res.data.r !== "ok" || typeof id !== "string" || typeof ref !== "string") return json({ ok: false, error: "unavailable" }, 503);
  // The same request again moments later: it is kept once and its emails went the first time.
  if (res.data.again === true) return json({ ok: true, ref, mailed: false });

  const cfg = deps.mail === undefined ? mailConfig() : deps.mail;
  if (!cfg) return json({ ok: true, ref, mailed: false });
  const send = deps.send ?? sendMail;
  // Both at once; the sender's only to an address that never bounced or complained.
  const [team, them] = await Promise.all([
    send(cfg, teamMail(r, ref, SITE_URL), `corporate-team-${id}`),
    res.data.mail === false ? Promise.resolve(false) : send(cfg, themMail(r, ref), `corporate-them-${id}`),
  ]);
  if (team || them) await rpc("corporate_request_mailed", { p_id: id, p_team: team, p_them: them });
  return json({ ok: true, ref, mailed: them });
}
