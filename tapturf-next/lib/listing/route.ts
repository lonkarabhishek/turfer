import { createHash } from "node:crypto";
import { accountKey, accountRpcIfThere, readSmallJson } from "../account/server";
import { clientNetwork, windowCounter } from "../limits";
import { isBotAgent, isPrefetch, viewFromPage } from "../live/views";
import { parseRequest, type ListingField, type ListingReply } from "./request";

/**
 * POST /api/listing-request: a turf's details sent from Ask TapTurf
 * (lib/listing/request.ts says what a request is), stored by
 * public.listing_request_add with the server key
 * (20261208_listing_requests.sql: the same checks again, one request a
 * number and name, a cap a number and a cap a day) for TapTurf's team to
 * check and add by hand. Nothing is listed by this.
 *
 * The same protections as /api/slot-ask: only a person in a browser, from
 * this site's own page (a bot, a prefetch or another site's page gets 204
 * and nothing is stored); 400 with the fields that are wrong; past
 * SENDS_PER_NET in ten minutes from one network (kept in this instance's
 * memory as a keyed hash, for the window only, never stored), 429.
 *
 * No sign-in is read and no account, cookie, IP or device tag is stored:
 * a request is the turf's details and the number typed for it. Relative
 * imports only (npm run test:ask).
 */

/** Requests taken from one network in ten minutes. */
export const SENDS_PER_NET = 5;
const WINDOW_MS = 10 * 60_000;
const BODY_MAX_BYTES = 3_000;
const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: Record<string, unknown> } | { missing: true } | { unavailable: true }>;
export type ListingDeps = {
  rpc?: Rpc;
  /** A limiter of its own, for a test. */
  limit?: (net: string) => boolean;
};

const json = (body: ListingReply, status = 200) => Response.json(body, { status, headers: HEADERS });

const perNet = windowCounter(SENDS_PER_NET, WINDOW_MS, Date.now);
const netHash = (req: Request, key: string) => createHash("sha256").update(`${key}|listing-request|${clientNetwork(req)}`).digest("hex").slice(0, 32);

export async function postListingRequest(req: Request, deps: ListingDeps = {}): Promise<Response> {
  const key = accountKey();
  if (!key) return json({ ok: false, error: "unavailable" }, 503);
  if (isBotAgent(req.headers.get("user-agent")) || isPrefetch(req.headers) || !viewFromPage(req.headers, req.url)) return new Response(null, { status: 204, headers: HEADERS });
  const checked = parseRequest(await readSmallJson(req, BODY_MAX_BYTES));
  if (!checked) return json({ ok: false, error: "bad" }, 400);
  if (!checked.request) return json({ ok: false, error: "bad", fields: Object.keys(checked.errors) as ListingField[] }, 400);
  if (!(deps.limit ?? perNet)(netHash(req, key))) return json({ ok: false, error: "busy" }, 429);
  const r = checked.request;
  const res = await (deps.rpc ?? (accountRpcIfThere as Rpc))("listing_request_add", {
    p_name: r.name,
    p_city: r.city,
    p_area: r.area,
    p_maps: r.maps,
    p_sports: r.sports,
    p_phone: r.phone,
    p_whatsapp: r.whatsapp,
    p_hours: r.hours,
    p_prices: r.prices,
    p_relation: r.relation,
    p_note: r.note,
  });
  // Before the migration, or a database that is down: said plainly, and the form offers the email.
  if (!("data" in res)) return json({ ok: false, error: "unavailable" }, 503);
  if (res.data.r === "ok") return json({ ok: true });
  if (res.data.r === "bad") return json({ ok: false, error: "bad" }, 400);
  if (res.data.r === "capped") return json({ ok: false, error: "busy" }, 429);
  return json({ ok: false, error: "unavailable" }, 503);
}
