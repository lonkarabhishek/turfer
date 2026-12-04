import { readLiveBody } from "@/lib/live/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { auctionImage, auctionKey } from "@/lib/auction/server";
import { AUCTION_SECRET_RE } from "@/lib/auction/types";

// A small picture of an auction: /api/auction/<code>/img/p12 (player 12's
// photo) or /img/t3 (team 3's logo).
//   GET            -> the picture, for a player on the public list or a team.
//                     Pages ask with ?v=<its version>, so a changed picture
//                     is a new address; the CDN keeps each an hour.
//   POST { secret } -> the same for the organiser, a player still waiting
//                     for their yes included. Never kept.
// Served as the stored type only (jpeg, png, webp: checked when it was
// stored), never sniffed, and with a policy that runs nothing.

type Ctx = { params: Promise<{ code: string; key: string }> };

const SAFE = { "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "X-Robots-Tag": "noindex", "Cross-Origin-Resource-Policy": "same-site" };
const none = (cache: string) => new Response(null, { status: 404, headers: { "Cache-Control": cache, "X-Robots-Tag": "noindex" } });

function parse(key: string): { kind: "p" | "t"; id: number } | null {
  const m = /^([pt])([0-9]{1,4})$/.exec(key);
  if (!m) return null;
  const id = Number(m[2]);
  return id >= 1 && id <= (m[1] === "t" ? 16 : 5000) ? { kind: m[1] as "p" | "t", id } : null;
}

async function serve(code: string, key: string, secret: string | null, cache: string): Promise<Response> {
  const which = parse(key);
  if (!which || !verifyAuctionCode(code, auctionKey())) return none("public, max-age=0, s-maxage=3600");
  const img = await auctionImage(code, which.kind, which.id, secret);
  if (img === "unavailable") return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!img) return none(secret ? "no-store" : "public, max-age=0, s-maxage=30");
  return new Response(new Uint8Array(img.bytes), { headers: { ...SAFE, "Content-Type": img.mime, "Content-Length": String(img.bytes.length), "Cache-Control": cache } });
}

export async function GET(_req: Request, { params }: Ctx) {
  const { code, key } = await params;
  return serve(code, key, null, "public, max-age=3600, s-maxage=3600");
}

export async function POST(req: Request, { params }: Ctx) {
  const { code, key } = await params;
  const read = await readLiveBody(req, 1_000);
  const secret = "body" in read ? (read.body as { secret?: unknown } | null)?.secret : null;
  if (typeof secret !== "string" || !AUCTION_SECRET_RE.test(secret)) return new Response(null, { status: 400, headers: { "Cache-Control": "no-store" } });
  return serve(code, key, secret, "no-store");
}
