import { liveIpHash, readLiveBody } from "@/lib/live/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { auctionImage, auctionKey, createAuctionLimiter } from "@/lib/auction/server";
import { AUCTION_SECRET_RE } from "@/lib/auction/types";

// A small picture of an auction: /api/auction/<code>/img/p12?v=3 (player
// 12's photo, version 3) or /img/t3?v=1 (team 3's logo).
//   GET ?v=N       -> the picture, for a player on the public list or a team,
//                     only at its current version: a changed picture is a new
//                     address, a picture taken off has none, and an address
//                     someone made up is a 404. The CDN keeps each 10 minutes
//                     (so one taken off is gone from every screen by then).
//   POST { secret } -> the same for the organiser, a player still waiting
//                     for their yes included. Never kept.
// Served as the stored type only (jpeg, png, webp: checked when it was
// stored), never sniffed, and with a policy that runs nothing. Only a miss
// at the CDN reaches here, and those are counted per network.

type Ctx = { params: Promise<{ code: string; key: string }> };

const limits = createAuctionLimiter();
const KEEP = "public, max-age=600, s-maxage=600";
const SAFE = { "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "X-Robots-Tag": "noindex", "Cross-Origin-Resource-Policy": "same-site" };
const none = (cache: string, status = 404) => new Response(null, { status, headers: { "Cache-Control": cache, "X-Robots-Tag": "noindex" } });

function parse(key: string): { kind: "p" | "t"; id: number } | null {
  const m = /^([pt])([0-9]{1,4})$/.exec(key);
  if (!m) return null;
  const id = Number(m[2]);
  return id >= 1 && id <= (m[1] === "t" ? 16 : 5000) ? { kind: m[1] as "p" | "t", id } : null;
}

/** version: the one the address named (the public read), or null for the organiser's own read, which takes whatever is current. */
async function serve(req: Request, code: string, key: string, secret: string | null, version: number | null): Promise<Response> {
  const which = parse(key);
  const liveKey = auctionKey();
  if (!which || !liveKey || !verifyAuctionCode(code, liveKey)) return none("public, max-age=0, s-maxage=3600");
  if (!limits.image(liveIpHash(req, liveKey))) return none("no-store", 429);
  const img = await auctionImage(code, which.kind, which.id, secret);
  if (img === "unavailable") return none("no-store", 503);
  if (!img) return none(secret ? "no-store" : "public, max-age=0, s-maxage=30");
  // Another version than the picture's own: an old address, or one someone made up. Never the picture.
  if (version !== null && img.v !== version) return none("public, max-age=0, s-maxage=30");
  return new Response(new Uint8Array(img.bytes), { headers: { ...SAFE, "Content-Type": img.mime, "Content-Length": String(img.bytes.length), "Cache-Control": secret ? "no-store" : KEEP } });
}

export async function GET(req: Request, { params }: Ctx) {
  const { code, key } = await params;
  const v = new URL(req.url).searchParams.get("v");
  // No version, no picture: every page asks with the one the auction's own read gave it.
  if (v === null || !/^[1-9][0-9]{0,8}$/.test(v)) return none("public, max-age=0, s-maxage=300");
  return serve(req, code, key, null, Number(v));
}

export async function POST(req: Request, { params }: Ctx) {
  const { code, key } = await params;
  const read = await readLiveBody(req, 1_000);
  const secret = "body" in read ? (read.body as { secret?: unknown } | null)?.secret : null;
  if (typeof secret !== "string" || !AUCTION_SECRET_RE.test(secret)) return none("no-store", 400);
  return serve(req, code, key, secret, null);
}
