import { createHash } from "node:crypto";
import { accountKey, accountRpcIfThere, readSmallJson } from "../account/server";
import { clientNetwork, windowCounter } from "../limits";
import { isBotAgent, isPrefetch, viewFromPage } from "../live/views";
import { FUNNEL_STEPS, type FunnelStep } from "./tossMatch";
import { isPageCount, type PageCount } from "./tossPage";

/**
 * POST /api/tools/funnel { step } or { page }: one step after a Cricket
 * Toss, or one of the toss page's own three counts (opened, a first toss
 * finished, an ad asked for: lib/tools/tossPage.ts, public.toss_page_add,
 * 20261213_toss_page.sql). A step is: one step after a Cricket Toss
 * (lib/tools/tossFunnel.ts says when the page sends one), counted by
 * public.toss_funnel_add with the server key (20261209_toss_funnel.sql: one
 * number per step per India day). The page never waits on it.
 *
 * The same protections as /api/slot-ask: only a person in a browser, from
 * this site's own page (a bot, a prefetch or another site's page gets 204
 * and nothing is counted); 400 for a body that is no step; past
 * STEPS_PER_NET in ten minutes from one network (kept in this instance's
 * memory as a keyed hash, for the window only, never stored), 204 and
 * nothing counted.
 *
 * Nothing about the visitor is read or stored: no sign-in, no account, no
 * cookie, no IP, no device tag. Relative imports only (npm run test:toss).
 */

/** Steps taken from one network in ten minutes (phones share a carrier's address, so this is loose). */
export const STEPS_PER_NET = 120;
const WINDOW_MS = 10 * 60_000;
const BODY_MAX_BYTES = 100;
const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: Record<string, unknown> } | { missing: true } | { unavailable: true }>;
export type FunnelDeps = { rpc?: Rpc; limit?: (net: string) => boolean };

const quiet = () => new Response(null, { status: 204, headers: HEADERS });
const perNet = windowCounter(STEPS_PER_NET, WINDOW_MS, Date.now);
const netHash = (req: Request, key: string) => createHash("sha256").update(`${key}|toss-funnel|${clientNetwork(req)}`).digest("hex").slice(0, 32);

/** A body as a step: { step } and nothing else. */
export function parseStep(body: unknown): FunnelStep | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  const step = (body as { step?: unknown }).step;
  return keys.length === 1 && keys[0] === "step" && (FUNNEL_STEPS as readonly unknown[]).includes(step) ? (step as FunnelStep) : null;
}

/** A body as one of the page's own counts: { page } and nothing else (lib/tools/tossPage.ts; 20261213_toss_page.sql). */
export function parsePage(body: unknown): PageCount | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  const page = (body as { page?: unknown }).page;
  return keys.length === 1 && keys[0] === "page" && isPageCount(page) ? page : null;
}

export async function postFunnel(req: Request, deps: FunnelDeps = {}): Promise<Response> {
  const key = accountKey();
  if (!key) return quiet();
  if (isBotAgent(req.headers.get("user-agent")) || isPrefetch(req.headers) || !viewFromPage(req.headers, req.url)) return quiet();
  const body = await readSmallJson(req, BODY_MAX_BYTES);
  const step = parseStep(body);
  const page = step ? null : parsePage(body);
  if (!step && !page) return new Response(null, { status: 400, headers: HEADERS });
  if (!(deps.limit ?? perNet)(netHash(req, key))) return quiet();
  const res = step ? await (deps.rpc ?? (accountRpcIfThere as Rpc))("toss_funnel_add", { p_step: step }) : await (deps.rpc ?? (accountRpcIfThere as Rpc))("toss_page_add", { p_what: page });
  // Before the migration, a database that is down or a day's cap: nothing counted, and the page notices nothing.
  return Response.json({ ok: "data" in res && res.data.r === "ok" }, { headers: HEADERS });
}
