import { NextResponse } from "next/server";
import { liveIpHash, liveSigner } from "@/lib/live/server";
import { PRIVATE_HEADERS } from "@/lib/account/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { auctionFollow, auctionKey, auctionStatus, createAuctionLimiter } from "@/lib/auction/server";

// Notify me on an auction (20270106_auction_alerts.sql), for the signed-in account (Authorization: Bearer, as every
// account route; the server works out the account, the browser never names one):
//   GET    -> { following, until }   how it stands, for the button
//   POST   -> { following, until }   on for 12 hours: sales (at most one every 2 minutes), paused, back on, finished
//   DELETE -> { following: false }   off
// The notifications are ordinary in-app notifications, so they reach the phone app and the browser through the push
// that is already there. error: login (401), gone (410: no such auction, taken down, or finished, for a start), limit
// (429: 20 auctions followed at once), off (503: the database has no function yet), unavailable (503), slow (429).

type Ctx = { params: Promise<{ code: string }> };
const limits = createAuctionLimiter();

async function handle(req: Request, { params }: Ctx, on: boolean | null) {
  const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { ...PRIVATE_HEADERS, "X-Robots-Tag": "noindex" } });
  const key = auctionKey();
  if (!key) return reply({ error: "unavailable" }, 503);
  const { code } = await params;
  if (!verifyAuctionCode(code, key)) return reply({ error: "gone" }, 410);
  if (!limits.act(liveIpHash(req, key))) return reply({ error: "slow" }, 429);
  const who = await liveSigner(req);
  if ("unavailable" in who) return reply({ error: "unavailable" }, 503);
  if (!("ok" in who)) return reply({ error: "login" }, 401);
  const r = await auctionFollow(code, who.ok.userId, on);
  if ("error" in r) return reply({ error: r.error }, r.error === "off" ? 503 : auctionStatus(r.error));
  return reply(r);
}

export const GET = (req: Request, ctx: Ctx) => handle(req, ctx, null);
export const POST = (req: Request, ctx: Ctx) => handle(req, ctx, true);
export const DELETE = (req: Request, ctx: Ctx) => handle(req, ctx, false);
