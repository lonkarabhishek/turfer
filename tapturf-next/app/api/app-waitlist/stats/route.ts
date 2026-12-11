import { NextResponse } from "next/server";
import { APP_STATS_FRESH_S, readLiveState } from "@/lib/appWaitlist/state.server";

// GET /api/app-waitlist/stats (no query string): the numbers on the app's page as the database has them now, the same
// for everyone: the AppState shape of GET /api/app-waitlist, read from the database at most once in thirty seconds per
// instance and kept by Vercel's CDN for thirty seconds, with no old copy served while a new one is fetched. So the
// page's figures are at most about half a minute behind, and a page view is still not a database read. Counts only,
// nothing about anybody. A read that failed is a 503 nobody keeps: the page then shows the numbers it was built with.

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": `public, max-age=${APP_STATS_FRESH_S}, s-maxage=${APP_STATS_FRESH_S}`,
  "X-Robots-Tag": "noindex",
};

export const dynamic = "force-dynamic";

export async function GET() {
  const state = await readLiveState();
  if (!state) return new NextResponse(JSON.stringify({ error: "unavailable" }), { status: 503, headers: { ...HEADERS, "Cache-Control": "no-store" } });
  return new NextResponse(JSON.stringify(state), { headers: HEADERS });
}
