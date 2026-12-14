import { NextResponse } from "next/server";
import { MET_URL, MET_USER_AGENT, roundCoord, symbolOf, WEATHER_CACHE_S } from "@/lib/weather/met";

// GET /api/weather?lat=19.99&lon=73.79 -> { symbol } (lib/weather/met.ts has why and how). Cached 30 minutes per
// 1 km square, on the CDN and in the data cache, so MET Norway sees at most one request per square per half hour.

export async function GET(req: Request) {
  const u = new URL(req.url);
  const lat = roundCoord(u.searchParams.get("lat"), 90);
  const lon = roundCoord(u.searchParams.get("lon"), 180);
  const headers = { "Cache-Control": `public, max-age=${WEATHER_CACHE_S}, s-maxage=${WEATHER_CACHE_S}`, "X-Robots-Tag": "noindex" };
  if (!lat || !lon) return NextResponse.json({ error: "bad" }, { status: 400, headers: { "X-Robots-Tag": "noindex" } });
  try {
    const r = await fetch(`${MET_URL}?lat=${lat}&lon=${lon}`, {
      headers: { "User-Agent": MET_USER_AGENT, Accept: "application/json" },
      next: { revalidate: WEATHER_CACHE_S },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) return NextResponse.json({ symbol: null }, { status: 503, headers: { "X-Robots-Tag": "noindex" } });
    return NextResponse.json({ symbol: symbolOf(await r.json()), credit: "Weather data from MET Norway" }, { headers });
  } catch {
    return NextResponse.json({ symbol: null }, { status: 503, headers: { "X-Robots-Tag": "noindex" } });
  }
}
