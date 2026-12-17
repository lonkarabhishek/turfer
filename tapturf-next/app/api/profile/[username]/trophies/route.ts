import { NextResponse } from "next/server";
import { profileTrophies } from "@/lib/profile/trophies.server";

// GET /api/profile/<username>/trophies -> { trophies: Trophy[] }: the tournament awards and titles a public profile
// won (lib/profile/trophies.ts). Shared, ten minutes in the data cache and the CDN; an empty list for anyone without a
// public profile.

const HEADERS = { "Cache-Control": "public, max-age=60, s-maxage=600, stale-while-revalidate=1200", "X-Robots-Tag": "noindex" };

export async function GET(_req: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const t = await profileTrophies(username.toLowerCase());
  if (t === "unavailable") return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ trophies: t }, { headers: HEADERS });
}
