import { NextResponse } from "next/server";
import { liveIpHash, readLiveBody } from "@/lib/live/server";
import { countTournamentStats } from "@/lib/stats/tournament.server";
import { verifyTournamentCode } from "@/lib/tournament/codes";
import { createTournamentLimiter, tournamentHelpers, tournamentKey } from "@/lib/tournament/server";
import { TOURNAMENT_SECRET_RE } from "@/lib/tournament/types";

// The tournament's organiser has its finished matches counted on the stats
// of the players its auction links to a TapTurf profile
// (lib/stats/tournament.ts). The organiser's own secret only: it is
// checked by the one read the database keeps for the organiser alone (the
// helpers list, which refuses a manager's or a scorer's secret), so no
// database function is added for this.
//   POST { secret } -> { matches, counted, players }
// error: bad (400), forbidden (403), none (404: no auction to take the
// profiles from), gone (410), slow (429), unavailable (503).

type Ctx = { params: Promise<{ code: string }> };

const limits = createTournamentLimiter();
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const STATUS: Record<string, number> = { bad: 400, forbidden: 403, none: 404, gone: 410, slow: 429, unavailable: 503 };

export async function POST(req: Request, { params }: Ctx) {
  const fail = (error: string) => NextResponse.json({ error }, { status: STATUS[error] ?? 503, headers: NO_STORE });
  const key = tournamentKey();
  if (!key) return fail("unavailable");
  const { code } = await params;
  if (!verifyTournamentCode(code, key)) return fail("gone");
  if (!limits.change(liveIpHash(req, key))) return fail("slow");
  const read = await readLiveBody(req, 1_000);
  const b = ("body" in read && read.body && typeof read.body === "object" ? read.body : {}) as Record<string, unknown>;
  const secret = b.secret;
  if (typeof secret !== "string" || !TOURNAMENT_SECRET_RE.test(secret)) return fail("bad");
  // The organiser, and nobody else: the helpers list answers only the organiser's own secret.
  const who = await tournamentHelpers(code, secret);
  if ("error" in who) return fail(who.error === "forbidden" || who.error === "gone" ? who.error : "unavailable");
  const done = await countTournamentStats(code);
  if ("error" in done) return fail(done.error);
  return NextResponse.json(done, { headers: NO_STORE });
}
