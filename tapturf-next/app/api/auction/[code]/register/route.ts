import { NextResponse } from "next/server";
import { liveIpHash, readLiveBody } from "@/lib/live/server";
import { isBotAgent, isPrefetch, viewFromPage } from "@/lib/live/views";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { readRegister } from "@/lib/auction/payload";
import { auctionKey, auctionStatus, createAuctionLimiter, registerPlayer } from "@/lib/auction/server";

// POST { name, role, stats, photo } -> { ok }: a player puts their own name
// in on the registration link. It waits for the organiser's yes and is
// shown to nobody until then (20261216_auctions.sql auction_register: 5 a
// network a day, 300 waiting). Only from this site's own page; no sign-in
// is asked, and nothing about the sender is kept but a keyed hash of the
// network for that limit, cleared when the organiser decides or after 47
// hours. error: closed (registration is off), limit, bad (with the field).

type Ctx = { params: Promise<{ code: string }> };
const limits = createAuctionLimiter();
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
/** A picture is at most 60 KB, 80 KB as base64. */
const MAX_BYTES = 90_000;

export async function POST(req: Request, { params }: Ctx) {
  const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });
  const key = auctionKey();
  if (!key) return reply({ error: "unavailable" }, 503);
  const { code } = await params;
  if (!verifyAuctionCode(code, key)) return reply({ error: "gone" }, 410);
  if (isBotAgent(req.headers.get("user-agent")) || isPrefetch(req.headers) || !viewFromPage(req.headers, req.url)) return reply({ error: "bad", field: "page" }, 400);
  const ip = liveIpHash(req, key);
  if (!limits.register(ip)) return reply({ error: "limit" }, 429);
  const read = await readLiveBody(req, MAX_BYTES);
  if ("error" in read) return reply({ error: "bad", field: read.error === "too_big" ? "photo" : "body" }, 400);
  const input = readRegister(read.body);
  if ("error" in input) return reply({ error: "bad", field: input.field }, 400);
  const r = await registerPlayer(code, input.ok, ip);
  if (r !== "ok") return reply({ error: r }, auctionStatus(r));
  return reply({ ok: true });
}
