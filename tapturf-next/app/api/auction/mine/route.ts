import { NextResponse } from "next/server";
import { liveSigner } from "@/lib/live/server";
import { PRIVATE_HEADERS } from "@/lib/account/server";
import { myAuctions } from "@/lib/auction/server";

// GET with a sign-in -> { list }: the signed-in account's own auctions, newest first.
// list null: they could not be read (or auctions are not set up yet).

export async function GET(req: Request) {
  const who = await liveSigner(req);
  if ("unavailable" in who) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: PRIVATE_HEADERS });
  if (!("ok" in who)) return NextResponse.json({ error: "login" }, { status: 401, headers: PRIVATE_HEADERS });
  return NextResponse.json({ list: await myAuctions(who.ok.userId) }, { headers: PRIVATE_HEADERS });
}
