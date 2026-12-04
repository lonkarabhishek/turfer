import { NextResponse } from "next/server";
import { verifyTournamentCode } from "@/lib/tournament/codes";
import { auctionKey, auctionOfTournament } from "@/lib/auction/server";

// GET -> { code }: the player auction held for a live tournament, or null. A tournament's page asks once it
// is on screen, to show the squads (components/tournament/TournamentSquads.tsx). Only an auction kept with
// the same account as the tournament is ever named (20261216_auctions.sql auction_of_tournament). One
// shared answer per tournament: a minute in the data cache, five at the CDN.

type Ctx = { params: Promise<{ tournament: string }> };
const HEADERS = { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600", "X-Robots-Tag": "noindex" };
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function GET(_req: Request, { params }: Ctx) {
  const { tournament } = await params;
  if (!verifyTournamentCode(tournament, auctionKey())) return NextResponse.json({ code: null }, { status: 404, headers: { ...HEADERS, "Cache-Control": "public, max-age=0, s-maxage=86400" } });
  try {
    return NextResponse.json({ code: await auctionOfTournament(tournament) }, { headers: HEADERS });
  } catch (e) {
    console.warn("auction: tournament lookup failed", tournament, e);
    return NextResponse.json({ code: null }, { status: 503, headers: NO_STORE });
  }
}
