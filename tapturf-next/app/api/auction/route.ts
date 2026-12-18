import { abuseInValue, abuseResponse } from "@/lib/moderation/refuse";
import { NextResponse } from "next/server";
import { bearerToken } from "@/lib/account/identity";
import { liveIpHash, liveSigner, readLiveBody } from "@/lib/live/server";
import { readCreate } from "@/lib/auction/payload";
import { auctionKey, auctionsReady, auctionStatus, createAuction, createAuctionLimiter } from "@/lib/auction/server";
import type { CreateResponse } from "@/lib/auction/types";

// Live player auctions (lib/auction/types.ts has the flow).
//   GET  -> { ready }: whether auctions can be made here (the key is set and
//           the database has 20261216_auctions.sql). CDN 60 s.
//   POST { secret, name, settings, teams } -> { code, rev }: a new auction,
//           its code minted here, kept with the signed-in account. Only for
//           someone signed in (as starting a tournament is): 401
//           { error: "login" } otherwise, and nothing is made.
// No `revalidate` or `dynamic` export: as plain dynamic handlers Next passes the Cache-Control below through.

const limits = createAuctionLimiter();
const CREATE_MAX_BYTES = 30_000;
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function GET() {
  const ready = await auctionsReady();
  return NextResponse.json({ ready }, { headers: { "Cache-Control": `public, max-age=0, s-maxage=${ready ? 300 : 60}, stale-while-revalidate=60`, "X-Robots-Tag": "noindex" } });
}

export async function POST(req: Request) {
  const reply = (body: CreateResponse, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });
  const key = auctionKey();
  if (!key) return reply({ error: "unavailable" }, 503);
  // No sign-in sent: refused here, before the network's count and with nothing asked of anyone.
  if (!bearerToken(req)) return reply({ error: "login" }, 401);
  const ip = liveIpHash(req, key);
  if (!limits.create(ip)) return reply({ error: "limit" }, 429);
  const signer = await liveSigner(req);
  if (!("ok" in signer)) return reply({ error: "unavailable" in signer ? "unavailable" : "login" }, "unavailable" in signer ? 503 : 401);
  const read = await readLiveBody(req, CREATE_MAX_BYTES);
  if ("error" in read) return reply({ error: "bad", field: read.error === "too_big" ? "size" : "body" }, 400);
  const input = readCreate(read.body);
  if ("error" in input) return reply({ error: "bad", field: input.field }, 400);
  if (abuseInValue(input.ok)) return abuseResponse();
  const made = await createAuction(input.ok, signer.ok.userId, ip);
  if ("error" in made) return reply(made, auctionStatus(made.error));
  return reply({ code: made.code, rev: 1 });
}
