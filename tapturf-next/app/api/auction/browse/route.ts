import { NextResponse } from "next/server";
import { AUCTION_BROWSE_FRESH_S, AUCTION_BROWSE_STALE_S } from "@/lib/auction/browse";
import { auctionBrowse } from "@/lib/auction/browse.server";

/**
 * GET /api/auction/browse (no query string): what TapTurf's Auctions page
 * lists, the same for everyone: { list, at }
 * (lib/auction/browse.ts; public.auction_browse,
 * 20270104_auctions_all.sql: every public auction, whatever its status,
 * the one set up last first, 100 at most; who organises one only through
 * a public profile, never a player's or an owner's name).
 *
 * One shared copy: the list comes from the database at most once in half
 * a minute (Next's data cache) and Vercel's CDN keeps this answer as
 * long, serving it a minute more while it asks again, so a page view is
 * not a database read and seldom a function call.
 *
 * Before the migration is applied the function is missing: the database
 * is asked again only after a minute per instance and the answer is an
 * empty list. A read that failed for another reason is a 503 nobody
 * keeps; the page keeps what it had.
 */

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": `public, max-age=0, s-maxage=${AUCTION_BROWSE_FRESH_S}, stale-while-revalidate=${AUCTION_BROWSE_STALE_S}`,
  "X-Robots-Tag": "noindex",
};

export async function GET() {
  try {
    return new NextResponse(JSON.stringify(await auctionBrowse()), { headers: HEADERS });
  } catch (e) {
    console.error("auction browse: no list to answer with", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30", "X-Robots-Tag": "noindex" } });
  }
}
