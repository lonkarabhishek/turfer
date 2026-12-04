import { NextResponse } from "next/server";
import { liveIpHash, readLiveBody } from "@/lib/live/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { auctionKey, auctionStatus, createAuctionLimiter, ownerTeam } from "@/lib/auction/server";
import { OWNER_TOKEN_RE } from "@/lib/auction/types";

// POST { token } -> { team }: which team an owner's link bids for. A POST so
// the token is never in an address the server logs. error: forbidden (403:
// not a team's link, or one made again since), gone (410).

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
  const read = await readLiveBody(req, 300);
  const token = "body" in read ? (read.body as { token?: unknown } | null)?.token : null;
  if (typeof token !== "string" || !OWNER_TOKEN_RE.test(token)) return reply({ error: "forbidden" }, 403);
  const t = await ownerTeam(code, token);
  if ("error" in t) return reply({ error: t.error }, auctionStatus(t.error));
  return reply({ team: t.team });
}
