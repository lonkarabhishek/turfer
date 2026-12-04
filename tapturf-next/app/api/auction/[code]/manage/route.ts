import { NextResponse } from "next/server";
import { liveIpHash, readLiveBody } from "@/lib/live/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { auctionKey, auctionStatus, createAuctionLimiter, manageAuction } from "@/lib/auction/server";
import { AUCTION_SECRET_RE } from "@/lib/auction/types";

// POST { secret } -> { manage }: what only the organiser reads: the auction,
// each team's owner link, and the registrations waiting. A POST so the
// secret is never in an address. error: forbidden (403), gone (410).

type Ctx = { params: Promise<{ code: string }> };
const limits = createAuctionLimiter();
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function POST(req: Request, { params }: Ctx) {
  const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });
  const key = auctionKey();
  if (!key) return reply({ error: "unavailable" }, 503);
  const { code } = await params;
  if (!verifyAuctionCode(code, key)) return reply({ error: "gone" }, 410);
  if (!limits.act(liveIpHash(req, key))) return reply({ error: "slow" }, 429);
  const read = await readLiveBody(req, 1_000);
  const secret = "body" in read ? (read.body as { secret?: unknown } | null)?.secret : null;
  if (typeof secret !== "string" || !AUCTION_SECRET_RE.test(secret)) return reply({ error: "bad" }, 400);
  const m = await manageAuction(code, secret);
  if ("error" in m) return reply({ error: m.error }, auctionStatus(m.error));
  return reply({ manage: m.ok });
}
