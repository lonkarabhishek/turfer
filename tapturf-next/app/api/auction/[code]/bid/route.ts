import { NextResponse } from "next/server";
import { liveIpHash, readLiveBody } from "@/lib/live/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { readBid } from "@/lib/auction/payload";
import { auctionKey, auctionStatus, auctionView, bidAuction, createAuctionLimiter } from "@/lib/auction/server";
import { later } from "@/lib/account/route";
import type { BidResponse } from "@/lib/auction/types";

// POST { token, player, amount } -> { ok, rev, view }: a bid from a team
// owner's phone, for the player they saw on the block. The token is that
// team's own link (it bids for that team and nothing else); the database
// decides, one bid at a time (20261216_auctions.sql). A refusal comes with
// why and the auction as it stands: low (someone bid first), leader, purse,
// squad, closed, paused, room (bids are taken at the desk only).

type Ctx = { params: Promise<{ code: string }> };
const limits = createAuctionLimiter();
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function POST(req: Request, { params }: Ctx) {
  const reply = (body: BidResponse) => NextResponse.json(body, { status: "error" in body ? auctionStatus(body.error) : 200, headers: NO_STORE });
  const key = auctionKey();
  if (!key) return reply({ error: "unavailable" });
  const { code } = await params;
  if (!verifyAuctionCode(code, key)) return reply({ error: "gone" });
  const read = await readLiveBody(req, 500);
  if ("error" in read) return reply({ error: "bad" });
  const bid = readBid(read.body);
  if ("error" in bid) return reply({ error: "bad" });
  if (!limits.bid(liveIpHash(req, key), bid.ok.token)) return reply({ error: "slow" });
  const done = await bidAuction(code, bid.ok.token, bid.ok.player, bid.ok.amount);
  if ("error" in done) {
    const told = done.told;
    if (told) later(() => told);
    if (done.error === "forbidden" || done.error === "gone" || done.error === "unavailable" || done.error === "bad") return reply({ error: done.error });
    const view = await auctionView(code, { fresh: true }).catch(() => null);
    return reply({ error: done.error, rev: done.rev, view });
  }
  later(() => done.told);
  const view = await auctionView(code, { fresh: true }).catch(() => null);
  return reply({ ok: true, rev: done.rev, view });
}
