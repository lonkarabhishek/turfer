import { NextResponse } from "next/server";
import { liveIpHash, readLiveBody } from "@/lib/live/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import {
  auctionKey,
  auctionStatus,
  createAuctionLimiter,
  keepPaused,
  pauseState,
} from "@/lib/auction/server";
import { AUCTION_SECRET_RE } from "@/lib/auction/types";

// An auction paused for a long time (20270117_auction_pause_watch.sql), for the organiser's desk:
// POST { secret } -> { state }: paused or not, since when, whether the organiser was warned, when it would finish.
// POST { secret, keep: true } -> { ok, rev }: Keep paused, the 24 hours start again.
// A POST so the secret is never in an address. error: forbidden (403), gone (410), bad (400).

type Ctx = { params: Promise<{ code: string }> };
const limits = createAuctionLimiter();
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function POST(req: Request, { params }: Ctx) {
  const reply = (body: object, status = 200) =>
    NextResponse.json(body, { status, headers: NO_STORE });
  const key = auctionKey();
  if (!key) return reply({ error: "unavailable" }, 503);
  const { code } = await params;
  if (!verifyAuctionCode(code, key)) return reply({ error: "gone" }, 410);
  if (!limits.act(liveIpHash(req, key))) return reply({ error: "slow" }, 429);
  const read = await readLiveBody(req, 1_000);
  const body =
    "body" in read
      ? (read.body as { secret?: unknown; keep?: unknown } | null)
      : null;
  const secret = body?.secret;
  if (typeof secret !== "string" || !AUCTION_SECRET_RE.test(secret))
    return reply({ error: "bad" }, 400);
  if (body?.keep !== undefined && body.keep !== true)
    return reply({ error: "bad" }, 400);
  if (body?.keep === true) {
    const r = await keepPaused(code, secret);
    if ("error" in r) return reply({ error: r.error }, auctionStatus(r.error));
    return reply({ ok: true, rev: r.rev });
  }
  const s = await pauseState(code, secret);
  if ("error" in s) return reply({ error: s.error }, auctionStatus(s.error));
  return reply({ state: s.ok });
}
