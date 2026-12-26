import { NextResponse } from "next/server";
import { profileActivity } from "@/lib/profile/activity.server";

// GET /api/profile/<username>/activity -> { tournaments, auctions, scoring }: what a public profile runs
// (lib/profile/activity.ts). Shared: a minute in the data cache and the CDN, since "Scoring now" goes stale; three empty
// lists for anyone without a public profile.

const HEADERS = { "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=120", "X-Robots-Tag": "noindex" };

export async function GET(_req: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const a = await profileActivity(username.toLowerCase());
  if (a === "unavailable") return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(a, { headers: HEADERS });
}
