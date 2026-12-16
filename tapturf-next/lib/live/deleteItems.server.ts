import { NextResponse } from "next/server";
import { revalidateTag, unstable_cache } from "next/cache";
import { accountRpcIfThere, PRIVATE_HEADERS } from "../account/server";
import { verifyLiveCode } from "./codes";
import { createLiveLimiter, liveIpHash, liveSigner, liveWriteKey, purgeLive, readLiveBody } from "./server";
import { verifyTournamentCode } from "../tournament/codes";
import { purgeTournament, tournamentKey } from "../tournament/server";
import { verifyAuctionCode } from "../auction/codes";
import { auctionKey, purgeAuction } from "../auction/server";
import { AUCTION_BROWSE_TAG } from "../auction/browse";
import { DELETE_FN, parseDeleteBody, toDeleteAnswer, type DeleteKind } from "./deleteItems";
import { toScorer, type Scorer } from "./scorer";

/**
 * Server side of deleting a match, a tournament or an auction (lib/live/deleteItems.ts has the API and the rules),
 * and of "Scored by" (lib/live/scorer.ts). The account key, with the secret the caller sent and the account the
 * server verified from the sign-in, never one the browser named. The database decides whose it is.
 */

const limits = createLiveLimiter();
const BODY_MAX = 1_000;
const STATUS: Record<string, number> = { bad: 400, login: 401, forbidden: 403, not_found: 404, gone: 410, slow: 429, unavailable: 503, delete_off: 503 };
const fail = (error: string) => NextResponse.json({ error }, { status: STATUS[error] ?? 503, headers: PRIVATE_HEADERS });

function codeOk(kind: DeleteKind, code: string): boolean {
  if (kind === "match") {
    const key = liveWriteKey();
    return !!key && verifyLiveCode(code, key);
  }
  return kind === "tournament" ? verifyTournamentCode(code, tournamentKey()) : verifyAuctionCode(code, auctionKey());
}

/** Every copy a deletion makes stale: the item's own, its tournament's or auction's, and the auctions list. */
function purgeAfter(kind: DeleteKind, code: string, done: { lives: string[]; tournaments: string[]; auctions: string[] }): void {
  if (kind === "match") purgeLive(code);
  if (kind === "tournament") purgeTournament(code);
  if (kind === "auction") purgeAuction(code);
  for (const c of done.lives) purgeLive(c);
  for (const c of done.tournaments) purgeTournament(c);
  for (const c of done.auctions) purgeAuction(c);
  if (kind === "auction" || done.auctions.length) {
    try {
      revalidateTag(AUCTION_BROWSE_TAG, { expire: 0 });
    } catch (e) {
      console.warn("revalidateTag(auction-browse) failed", e);
    }
  }
}

/** POST /api/<kind>/<code>/delete. */
export async function deleteItem(req: Request, kind: DeleteKind, code: string): Promise<NextResponse> {
  if (typeof code !== "string" || !codeOk(kind, code)) return fail("not_found");
  const key = liveWriteKey();
  if (!key) return fail("unavailable");
  if (!limits.stop(liveIpHash(req, key))) return fail("slow");
  const hasBody = Number(req.headers.get("content-length")) > 0 || !!req.body;
  const read = hasBody ? await readLiveBody(req, BODY_MAX) : { body: null };
  if ("error" in read) return fail("bad");
  const body = parseDeleteBody(read.body);
  if (!body) return fail("bad");
  const who = await liveSigner(req);
  if ("unavailable" in who) return fail("unavailable");
  const userId = "ok" in who ? who.ok.userId : null;
  if (!body.secret && !userId) return fail("login");
  const res = await accountRpcIfThere(DELETE_FN[kind], { p_code: code, p_secret: body.secret, p_user_id: userId, p_apply: body.apply });
  if ("missing" in res) return fail("delete_off");
  if ("unavailable" in res) return fail("unavailable");
  const a = toDeleteAnswer(kind, res.data);
  if ("error" in a) return fail(a.error);
  if ("ask" in a) return NextResponse.json({ ask: a.ask }, { headers: PRIVATE_HEADERS });
  purgeAfter(kind, code, a.done);
  return NextResponse.json({ done: true, players: a.done.players }, { headers: PRIVATE_HEADERS });
}

/* ------------------------------------------------------------------ */
/* Scored by                                                           */
/* ------------------------------------------------------------------ */

/** Before the database file the function is not there: asked again only after a minute per instance. */
let scorerOffUntil = 0;
class ScorerOff extends Error {}

/** Who scored a scorecard, a minute in the data cache under the scorecard's own tag (a delete or stop purges it). */
export async function liveScorer(code: string): Promise<{ scorer: Scorer | null } | "unavailable"> {
  if (Date.now() < scorerOffUntil) return { scorer: null };
  try {
    const read = unstable_cache(
      async () => {
        const res = await accountRpcIfThere("live_scorer", { p_code: code });
        if ("missing" in res) throw new ScorerOff();
        if ("unavailable" in res) throw new Error("live_scorer unavailable");
        return { scorer: toScorer(res.data) };
      },
      ["live-scorer", code],
      { revalidate: 60, tags: [`live:${code}`] },
    );
    return await read();
  } catch (e) {
    if (e instanceof ScorerOff) {
      scorerOffUntil = Date.now() + 60_000;
      return { scorer: null };
    }
    return "unavailable";
  }
}

/** GET /api/live/<code>/scorer. */
export async function scorerRoute(code: string): Promise<NextResponse> {
  const key = liveWriteKey();
  if (!key) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!verifyLiveCode(code, key)) return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "Cache-Control": "public, max-age=0, s-maxage=86400", "X-Robots-Tag": "noindex" } });
  const r = await liveScorer(code);
  if (r === "unavailable") return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(r, { headers: { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=120", "X-Robots-Tag": "noindex" } });
}

/** GET and POST /api/account/scorer-name, for the signed-in person. */
export async function scorerNameRoute(req: Request, set: boolean): Promise<NextResponse> {
  const who = await liveSigner(req);
  if ("unavailable" in who) return fail("unavailable");
  if (!("ok" in who)) return fail("login");
  let show: boolean | null = null;
  if (set) {
    const read = await readLiveBody(req, 200);
    const v = "body" in read && read.body && typeof read.body === "object" ? (read.body as { show?: unknown }).show : undefined;
    if (typeof v !== "boolean") return fail("bad");
    show = v;
  }
  const res = set
    ? await accountRpcIfThere("scorer_name_set", { p_user_id: who.ok.userId, p_show: show })
    : await accountRpcIfThere("scorer_name_get", { p_user_id: who.ok.userId });
  if ("missing" in res) return NextResponse.json({ error: "unavailable", ready: false }, { status: 503, headers: PRIVATE_HEADERS });
  if ("unavailable" in res) return fail("unavailable");
  const v = (res.data as { show?: unknown }).show;
  return NextResponse.json({ show: v !== false }, { headers: PRIVATE_HEADERS });
}
