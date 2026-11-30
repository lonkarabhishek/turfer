import { NextResponse } from "next/server";
import { LIVE_BROWSE_FRESH_S, LIVE_BROWSE_STALE_S } from "@/lib/live/browse";
import { liveBrowse } from "@/lib/live/browse.server";

/**
 * GET /api/live/browse (no query string): what TapTurf's Live page lists,
 * the same for everyone: { live, results, tournaments, at }
 * (lib/live/browse.ts; public.live_browse, 20261203_live_page.sql:
 * scorecards being scored now, those finished in the last 7 days and the
 * tournaments that are on, only what its host made public and is kept
 * with an account, never who started anything).
 *
 * One shared copy: the list comes from the database at most once in half
 * a minute (Next's data cache) and Vercel's CDN keeps this answer as
 * long, serving it a minute more while it asks again, so a page view is
 * not a database read and seldom a function call.
 *
 * Before the migration is applied the function is missing: the database
 * is asked again only after a minute per instance and the answer is
 * three empty lists. A read that failed for another reason is a 503
 * nobody keeps; the page keeps what it had.
 */

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": `public, max-age=0, s-maxage=${LIVE_BROWSE_FRESH_S}, stale-while-revalidate=${LIVE_BROWSE_STALE_S}`,
  "X-Robots-Tag": "noindex",
};

export async function GET() {
  try {
    return new NextResponse(JSON.stringify(await liveBrowse()), { headers: HEADERS });
  } catch (e) {
    console.error("live browse: no list to answer with", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30", "X-Robots-Tag": "noindex" } });
  }
}
