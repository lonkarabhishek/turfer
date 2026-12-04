import { NextResponse } from "next/server";
import { liveIpHash } from "@/lib/live/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { auctionKey, createAuctionLimiter, settleAuction } from "@/lib/auction/server";

// POST -> { rev, moved }: what the clock owes. Any page whose countdown
// reached zero asks (an auction that runs itself closes the lot then, and
// brings the next player up): the database does it once, whoever asks
// (lib/auction/server.ts settleAuction). No body, nothing about the asker.

type Ctx = { params: Promise<{ code: string }> };
const limits = createAuctionLimiter();
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function POST(req: Request, { params }: Ctx) {
  const key = auctionKey();
  const { code } = await params;
  if (!key || !verifyAuctionCode(code, key)) return NextResponse.json({ rev: null, moved: false }, { status: 404, headers: NO_STORE });
  if (!limits.settle(liveIpHash(req, key))) return NextResponse.json({ rev: null, moved: false }, { status: 429, headers: NO_STORE });
  return NextResponse.json(await settleAuction(code), { headers: NO_STORE });
}
