import { NextResponse } from "next/server";
import { liveIpHash, liveSigner } from "@/lib/live/server";
import { PRIVATE_HEADERS } from "@/lib/account/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { auctionKey, auctionStatus, createAuctionLimiter, ownerLinkFor } from "@/lib/auction/server";

// GET /api/auction/<code>/my-team -> { team, token } | { team: null }: the bid link of the team the signed-in
// account is the tagged owner of (20270105_auction_owner_link.sql). Authorization: Bearer, as every account route;
// the server works out the account, the browser never names one. A tag is the organiser's own choice on the desk,
// and the desk says tagging an owner gives them their team. error: login (401), gone (410), off (503: the database
// has no function yet, so the owner bids with the link the organiser sends), unavailable (503), slow (429). Private:
// for that person alone, never kept by a cache.

type Ctx = { params: Promise<{ code: string }> };
const limits = createAuctionLimiter();

export async function GET(req: Request, { params }: Ctx) {
  const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { ...PRIVATE_HEADERS, "X-Robots-Tag": "noindex" } });
  const key = auctionKey();
  if (!key) return reply({ error: "unavailable" }, 503);
  const { code } = await params;
  if (!verifyAuctionCode(code, key)) return reply({ error: "gone" }, 410);
  if (!limits.act(liveIpHash(req, key))) return reply({ error: "slow" }, 429);
  const who = await liveSigner(req);
  if ("unavailable" in who) return reply({ error: "unavailable" }, 503);
  if (!("ok" in who)) return reply({ error: "login" }, 401);
  const r = await ownerLinkFor(code, who.ok.userId);
  if ("error" in r) return reply({ error: r.error }, r.error === "off" ? 503 : auctionStatus(r.error));
  return reply(r);
}
