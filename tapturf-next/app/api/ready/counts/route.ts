import { NextResponse } from "next/server";
import { READY_COUNTS_FRESH_S, readyCountsNow } from "@/lib/ready/shared.server";

/**
 * GET /api/ready/counts (no query string): how many players are ready to
 * play right now, per city and per sport, the same for everyone:
 * { on, cities: [{ city, n, sports }] } (lib/ready/ready.ts;
 * public.ready_counts, 20261210_ready_players.sql). Numbers only, never
 * who. One shared copy: the database is read at most once a minute and the
 * CDN keeps the answer a minute, so the Games page is not a database read.
 * Before the migration: { on: false, cities: [] }. A failed read is a 503
 * nobody keeps.
 */

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": `public, max-age=${READY_COUNTS_FRESH_S}, s-maxage=${READY_COUNTS_FRESH_S}, stale-while-revalidate=120`,
  "X-Robots-Tag": "noindex",
};

export async function GET() {
  try {
    return new NextResponse(JSON.stringify(await readyCountsNow()), { headers: HEADERS });
  } catch (e) {
    console.error("ready counts: no answer", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30", "X-Robots-Tag": "noindex" } });
  }
}
