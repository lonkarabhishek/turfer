import { abuseInValue, abuseResponse } from "@/lib/moderation/refuse";
import { NextResponse } from "next/server";
import { liveIpHash, readLiveBody } from "@/lib/live/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { readOp } from "@/lib/auction/payload";
import { actAuction, auctionKey, auctionStatus, auctionView, createAuctionLimiter, manageAuction } from "@/lib/auction/server";
import { later } from "@/lib/account/route";
import { AUCTION_CDN_FRESH_S, AUCTION_CDN_STALE_S, type ActResponse } from "@/lib/auction/types";

// One auction (lib/auction/types.ts has the flow).
//   GET         -> the auction as everyone sees it. Followers without the
//                  live channel poll this: the CDN keeps it a second.
//   GET ?rev=N  -> the same, at rev N or later: what a page asks after a
//                  "rev N" note. Every page asks for the same address, so
//                  the CDN answers all but the first.
//   PATCH { secret, op, ... } -> { ok, rev, view, manage }: one change from
//                  the organiser's desk (lib/auction/payload.ts readOp), and
//                  the auction as it is after it, read past the shared copy.

type Ctx = { params: Promise<{ code: string }> };

const limits = createAuctionLimiter();
/** A sheet of 500 players is about 70 KB, and about 150 KB with every field at its longest; a picture up to 80 KB as
 * base64. The same 200 KB public.auction_act takes. */
const PATCH_MAX_BYTES = 200_000;
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const POLL_HEADERS = { "Cache-Control": `public, max-age=0, s-maxage=${AUCTION_CDN_FRESH_S}, stale-while-revalidate=${AUCTION_CDN_STALE_S}, stale-if-error=30`, "X-Robots-Tag": "noindex" };
// At a rev: this answer is that rev or later and never goes back, so the CDN may keep it a minute.
const REV_HEADERS = { "Cache-Control": "public, max-age=0, s-maxage=60", "X-Robots-Tag": "noindex" };
const BAD_CODE_HEADERS = { "Cache-Control": "public, max-age=0, s-maxage=86400", "X-Robots-Tag": "noindex" };
const NONE_HEADERS = { "Cache-Control": "public, max-age=0, s-maxage=30", "X-Robots-Tag": "noindex" };

export async function GET(req: Request, { params }: Ctx) {
  const { code } = await params;
  if (!verifyAuctionCode(code, auctionKey())) return NextResponse.json({ error: "not_found" }, { status: 404, headers: BAD_CODE_HEADERS });
  const asked = new URL(req.url).searchParams.get("rev");
  const atLeast = asked !== null && /^[0-9]{1,12}$/.test(asked) ? Number(asked) : undefined;
  try {
    const view = await auctionView(code, { atLeast });
    if (!view) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NONE_HEADERS });
    // A rev the database has not reached (a made-up number) is never kept under that address.
    const headers = atLeast !== undefined ? (view.rev >= atLeast ? REV_HEADERS : NO_STORE) : POLL_HEADERS;
    return NextResponse.json(view, { headers });
  } catch (e) {
    console.warn("auction: read failed", code, e);
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  }
}

export async function PATCH(req: Request, { params }: Ctx) {
  const reply = (body: ActResponse) => NextResponse.json(body, { status: "error" in body ? auctionStatus(body.error) : 200, headers: NO_STORE });
  const key = auctionKey();
  if (!key) return reply({ error: "unavailable" });
  const { code } = await params;
  if (!verifyAuctionCode(code, key)) return reply({ error: "gone" });
  if (!limits.act(liveIpHash(req, key))) return reply({ error: "slow" });
  const read = await readLiveBody(req, PATCH_MAX_BYTES);
  if ("error" in read) return reply({ error: "bad", field: read.error === "too_big" ? "size" : "body" });
  const parsed = readOp(read.body);
  if ("error" in parsed) return reply({ error: "bad", field: parsed.field });
  const { secret, op } = parsed.ok;
  if (abuseInValue(op)) return abuseResponse();
  const done = await actAuction(code, secret, op);
  if ("error" in done) {
    // A refusal can still have moved the auction (the clock closed a lot on the way in): every page is told.
    const told = done.told;
    if (told) later(() => told);
    // A refusal the desk can act on (someone bid first, the clock closed the lot) comes with the auction as it stands.
    if (done.error === "forbidden" || done.error === "gone" || done.error === "unavailable" || done.error === "bad") return reply({ error: done.error });
    const view = await auctionView(code, { fresh: true }).catch(() => null);
    return reply({ error: done.error, rev: done.rev, view });
  }
  later(() => done.told);
  // The desk's own page needs what only it may read (links, who is waiting) after a change to them.
  const m = await manageAuction(code, secret);
  if ("ok" in m) return reply({ ok: true, rev: done.rev, view: m.ok.view, manage: m.ok });
  const view = await auctionView(code, { fresh: true }).catch(() => null);
  return reply({ ok: true, rev: done.rev, view });
}
