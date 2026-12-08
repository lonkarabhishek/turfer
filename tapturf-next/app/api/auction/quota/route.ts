import { NextResponse } from "next/server";
import { liveSigner } from "@/lib/live/server";
import { PRIVATE_HEADERS } from "@/lib/account/server";
import { auctionQuota } from "@/lib/auction/server";

// GET with a sign-in -> { quota }: what the signed-in account has this month
// (lib/auction/quota.ts): { used, limit, next }, or { own: true } for an
// account that is not counted. quota null: it could not be read, or the
// database has no monthly limit yet (20261231_auction_monthly.sql), and the
// create page then says nothing of a number.

export async function GET(req: Request) {
  const who = await liveSigner(req);
  if ("unavailable" in who) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: PRIVATE_HEADERS });
  if (!("ok" in who)) return NextResponse.json({ error: "login" }, { status: 401, headers: PRIVATE_HEADERS });
  return NextResponse.json({ quota: await auctionQuota(who.ok.userId) }, { headers: PRIVATE_HEADERS });
}
