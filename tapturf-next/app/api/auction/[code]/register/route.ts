import { abuseInValue, abuseResponse } from "@/lib/moderation/refuse";
import { NextResponse } from "next/server";
import { bearerToken } from "@/lib/account/identity";
import { liveIpHash, liveSigner, readLiveBody } from "@/lib/live/server";
import { isBotAgent, isPrefetch, viewFromPage } from "@/lib/live/views";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { readRegister } from "@/lib/auction/payload";
import { auctionKey, auctionStatus, createAuctionLimiter, registerPlayer } from "@/lib/auction/server";

// POST { name, role, stats, photo } -> { ok }: a player puts their own name
// in on the registration link. Only for someone signed in (the site owner,
// 5 Dec 2026: "for player registration ask for sign in first"): 401
// { error: "login" } otherwise, and nothing is made. It waits for the
// organiser's yes and is shown to nobody until then. The account goes with
// the registration so one account puts in at most 5 names for an auction
// (20261217_auction_guardrails.sql auction_register_as: also 40 a network a
// day, 300 waiting); it is served to nobody, the organiser included. Only
// from this site's own page. error: login, closed (registration is off),
// limit, mine (this account's 5 are in), bad (with the field).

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
  // No sign-in sent: refused here, before the network's count and with nothing asked of anyone.
  if (!bearerToken(req)) return reply({ error: "login" }, 401);
  const ip = liveIpHash(req, key);
  if (!limits.register(ip)) return reply({ error: "limit" }, 429);
  const signer = await liveSigner(req);
  if (!("ok" in signer)) return reply({ error: "unavailable" in signer ? "unavailable" : "login" }, "unavailable" in signer ? 503 : 401);
  const read = await readLiveBody(req, MAX_BYTES);
  if ("error" in read) return reply({ error: "bad", field: read.error === "too_big" ? "photo" : "body" }, 400);
  const input = readRegister(read.body);
  if ("error" in input) return reply({ error: "bad", field: input.field }, 400);
  if (abuseInValue(input.ok)) return abuseResponse();
  const r = await registerPlayer(code, input.ok, ip, signer.ok.userId);
  if (r !== "ok") return reply({ error: r }, auctionStatus(r));
  return reply({ ok: true });
}
