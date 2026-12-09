import { NextResponse } from "next/server";
import { liveIpHash, readLiveBody } from "@/lib/live/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { auctionKey, auctionStatus, createAuctionLimiter, setAuctionListed } from "@/lib/auction/server";
import { AUCTION_SECRET_RE } from "@/lib/auction/types";

// POST { secret, listed } -> { listed: { listed, chosen } }: the organiser
// makes the auction public (on TapTurf's Auctions page) or private (by its
// link only), lib/auction/browse.ts. A POST so the secret is never in an
// address. error: bad (400), forbidden (403), gone (410), unavailable (503,
// also before 20270103_auctions_page.sql is applied).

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
  const body = "body" in read ? (read.body as { secret?: unknown; listed?: unknown } | null) : null;
  const secret = body?.secret;
  if (typeof secret !== "string" || !AUCTION_SECRET_RE.test(secret) || typeof body?.listed !== "boolean") return reply({ error: "bad" }, 400);
  const r = await setAuctionListed(code, secret, body.listed);
  if ("error" in r) return reply({ error: r.error }, auctionStatus(r.error));
  return reply({ listed: r.ok });
}
