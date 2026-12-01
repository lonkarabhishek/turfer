import { NextResponse } from "next/server";
import { isCitySlug } from "@/lib/city";
import { isLiveCity } from "@/lib/queries/cities";
import { READY_AREAS_FRESH_S, readyAreasOf } from "@/lib/ready/shared.server";

/**
 * GET /api/ready/areas/<city>: the city's localities as its listed turfs
 * name them, the ones with most turfs first, 80 at most: { areas }
 * (public.ready_areas, 20261210_ready_players.sql). For the "I'm ready to
 * play" form. The same for everyone, kept a day.
 */

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": `public, max-age=3600, s-maxage=${READY_AREAS_FRESH_S}, stale-while-revalidate=86400`,
  "X-Robots-Tag": "noindex",
};
const NONE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function GET(_req: Request, ctx: { params: Promise<{ city: string }> }) {
  const { city } = await ctx.params;
  // Only a city with turfs is ever asked of the database (the hourly live list): any other word costs nothing.
  if (!isCitySlug(city) || !(await isLiveCity(city))) return NextResponse.json({ error: "bad" }, { status: 400, headers: NONE });
  try {
    return new NextResponse(JSON.stringify({ areas: await readyAreasOf(city) }), { headers: HEADERS });
  } catch (e) {
    console.error("ready areas: no answer", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { ...NONE, "Retry-After": "30" } });
  }
}
