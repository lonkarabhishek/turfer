import { NextResponse } from "next/server";
import { TOSS_TOTAL_FRESH_S, tossTotalNow } from "@/lib/tools/tossTotal.server";

/**
 * GET /api/tools/toss-total (no query string): how many tosses have been
 * finished on TapTurf in all, the same for everyone: { n, since }
 * (lib/tools/tossTotal.ts; public.toss_total, 20261214_toss_total.sql). One
 * number and the first day one was counted, never who. One shared copy: the
 * database is read at most once a minute and the CDN keeps the answer a
 * minute, so the Cricket Toss page is not a database read. Before the
 * migration: { n: null, since: null }. A failed read is a 503 nobody keeps.
 */

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": `public, max-age=${TOSS_TOTAL_FRESH_S}, s-maxage=${TOSS_TOTAL_FRESH_S}, stale-while-revalidate=300`,
  "X-Robots-Tag": "noindex",
};

export async function GET() {
  try {
    const total = await tossTotalNow();
    return new NextResponse(JSON.stringify(total ?? { n: null, since: null }), { headers: HEADERS });
  } catch (e) {
    console.error("toss total: no answer", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30", "X-Robots-Tag": "noindex" } });
  }
}
