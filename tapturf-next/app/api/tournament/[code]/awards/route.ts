import { NextResponse } from "next/server";
import { tournamentAwardLeaders } from "@/lib/ask/tournament.server";
import { verifyTournamentCode } from "@/lib/tournament/codes";
import { tournamentKey } from "@/lib/tournament/server";

// Who leads a tournament's awards (lib/tournament/awards.ts): most runs,
// most wickets, most catches, stumpings and run outs, the best player by
// all three, and each finished scorecard's own player of the match. Worked
// out from the scorecards of the matches scored live, through the reads a
// question to Ask TapTurf on that page already makes (lib/ask/
// tournament.server.ts: the tournament's shared copy, each finished
// scorecard kept for a day), so it has no database function of its own.
// The page asks only for a tournament that gives awards and has a match
// scored live, and everyone shares one copy for a minute.
//   GET -> { matches, player, batter, bowler, fielder, match }

type Ctx = { params: Promise<{ code: string }> };

/** One shared copy for a minute, then served while it is fetched again; a browser keeps it half a minute. */
const AWARDS_FRESH_S = 60;
const HEADERS = {
  "Cache-Control": `public, max-age=30, s-maxage=${AWARDS_FRESH_S}, stale-while-revalidate=300, stale-if-error=600`,
  "X-Robots-Tag": "noindex",
};
const BAD_CODE_HEADERS = { "Cache-Control": "public, max-age=0, s-maxage=86400", "X-Robots-Tag": "noindex" };
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function GET(_req: Request, { params }: Ctx) {
  const { code } = await params;
  if (!verifyTournamentCode(code, tournamentKey())) return NextResponse.json({ error: "not_found" }, { status: 404, headers: BAD_CODE_HEADERS });
  const leaders = await tournamentAwardLeaders(code);
  if (leaders === "missing") return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  if (leaders === "unknown") return NextResponse.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  return NextResponse.json(leaders, { headers: HEADERS });
}
