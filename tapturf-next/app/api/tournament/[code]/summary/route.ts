import { NextResponse } from "next/server";
import { tournamentSummary } from "@/lib/ask/tournament.server";
import { verifyTournamentCode } from "@/lib/tournament/codes";
import { tournamentKey } from "@/lib/tournament/server";

// A tournament's leaderboard while it runs and its summary once it is done
// (lib/tournament/summary.ts): the batting, bowling and fielding tables,
// the MVP points, the totals and the records, from the matches played so
// far. Worked out from the scorecards of the matches scored live and
// from every result, through the reads a question to Ask TapTurf on that
// page already makes (lib/ask/tournament.server.ts: the tournament's
// shared copy, each finished scorecard kept for a day), so it has no
// database function of its own, exactly as the awards' leaders
// (../awards/route.ts). The page asks from the first match played and again
// when a match ends, with the count of matches played in the address
// (?p=3, read by nobody here: it only keeps the CDN's copy from before a
// match ended from being the answer after it), and everyone shares one
// copy for a minute.
//   GET -> { played, total, scored, champion, totals, batting, bowling, fielding, mvp, records }

type Ctx = { params: Promise<{ code: string }> };

/** One shared copy for a minute, then served while it is fetched again; a browser keeps it half a minute. */
const SUMMARY_FRESH_S = 60;
const HEADERS = {
  "Cache-Control": `public, max-age=30, s-maxage=${SUMMARY_FRESH_S}, stale-while-revalidate=300, stale-if-error=600`,
  "X-Robots-Tag": "noindex",
};
const BAD_CODE_HEADERS = { "Cache-Control": "public, max-age=0, s-maxage=86400", "X-Robots-Tag": "noindex" };
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function GET(_req: Request, { params }: Ctx) {
  const { code } = await params;
  if (!verifyTournamentCode(code, tournamentKey())) return NextResponse.json({ error: "not_found" }, { status: 404, headers: BAD_CODE_HEADERS });
  const summary = await tournamentSummary(code);
  if (summary === "missing") return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  if (summary === "unknown") return NextResponse.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  return NextResponse.json(summary, { headers: HEADERS });
}
