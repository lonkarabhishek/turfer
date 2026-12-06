import { NextResponse } from "next/server";
import { liveSigner } from "@/lib/live/server";
import { meHome } from "@/lib/me/home.server";
import type { MeHomeResponse } from "@/lib/me/home";
import { PRIVATE_HEADERS } from "@/lib/account/server";

// GET /api/me/home -> { home }: what is on for the signed-in person, for the signed-in home and the Me tab
// (Authorization: Bearer, as every account route; the server works out the account, the browser never names
// one): the auctions they run or are a player in, the turfs they tapped Call or WhatsApp on, live matches they
// score or are tagged in, and the tournaments they run (lib/me/home.ts has the shape and every word).
// home null: it can't be read right now (before 20261223_me_home.sql too). For that person alone: private,
// never stored by a cache.

export async function GET(req: Request) {
  const who = await liveSigner(req);
  if ("unavailable" in who) return NextResponse.json({ error: "unavailable" }, { status: 503, headers: PRIVATE_HEADERS });
  if (!("ok" in who)) return NextResponse.json({ error: "login" }, { status: 401, headers: PRIVATE_HEADERS });
  const body: MeHomeResponse = { home: await meHome(who.ok.userId) };
  return NextResponse.json(body, { headers: PRIVATE_HEADERS });
}
