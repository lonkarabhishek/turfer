import { NextResponse } from "next/server";
import { liveSigner, readLiveBody } from "@/lib/live/server";
import { PRIVATE_HEADERS } from "@/lib/account/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { auctionKey, auctionStatus, claimAuction } from "@/lib/auction/server";
import { AUCTION_SECRET_RE } from "@/lib/auction/types";

// POST { secret } with a sign-in -> { ok }: on another device of the account
// an auction is kept with, this browser's new secret may run the desk too.
// error: login (401), other (403: kept with another account), gone (410).

type Ctx = { params: Promise<{ code: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: PRIVATE_HEADERS });
  const { code } = await params;
  if (!verifyAuctionCode(code, auctionKey())) return reply({ error: "gone" }, 410);
  const read = await readLiveBody(req, 1_000);
  const secret = "body" in read ? (read.body as { secret?: unknown } | null)?.secret : null;
  if (typeof secret !== "string" || !AUCTION_SECRET_RE.test(secret)) return reply({ error: "bad" }, 400);
  const who = await liveSigner(req);
  if ("unavailable" in who) return reply({ error: "unavailable" }, 503);
  if (!("ok" in who)) return reply({ error: "login" }, 401);
  const r = await claimAuction(code, who.ok.userId, secret);
  if (r !== "ok") return reply({ error: r }, auctionStatus(r));
  return reply({ ok: true });
}
