import { NextResponse } from "next/server";
import { liveSigner } from "@/lib/live/server";
import { postJoin } from "@/lib/appWaitlist/route";
import { APP_STATE_FRESH_S, readAppState } from "@/lib/appWaitlist/state.server";

// GET /api/app-waitlist (no query string): what the app's page and the site-wide announcement show, the same for
// everyone: { announce, count, foundingOpen, ios, android, stats } (lib/appWaitlist/waitlist.ts AppState). One shared
// copy: the database is read at most once in five minutes and Vercel's CDN keeps this answer as long, so a page view
// is not a database read. Counts only, nothing about anybody.
// POST: a join (lib/appWaitlist/route.ts has the rules). Never cached.

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": `public, max-age=${APP_STATE_FRESH_S}, s-maxage=${APP_STATE_FRESH_S}, stale-while-revalidate=600`,
  "X-Robots-Tag": "noindex",
};

export async function GET() {
  return new NextResponse(JSON.stringify(await readAppState()), { headers: HEADERS });
}

export async function POST(req: Request) {
  return postJoin(req, { who: liveSigner });
}
