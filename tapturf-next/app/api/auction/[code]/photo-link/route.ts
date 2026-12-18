import { NextResponse } from "next/server";
import { liveIpHash, readLiveBody } from "@/lib/live/server";
import { later } from "@/lib/account/route";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { fetchPhoto, shrinkPhoto } from "@/lib/auction/photoFetch.server";
import { photoLinkOf } from "@/lib/auction/photoLink";
import { actAuction, auctionKey, auctionStatus, createAuctionLimiter, organiserPlayers } from "@/lib/auction/server";
import { AUCTION_SECRET_RE } from "@/lib/auction/types";

// POST { secret, id, url } -> { ok, rev }: a player's photo from the web link
// in the organiser's sheet ("Photo Link (Optional)", lib/auction/photoLink.ts).
// The server fetches the picture, makes it the small square every auction
// photo is, and keeps it through the desk's own "photo" change. The
// organiser's secret is checked before anything is fetched, so nobody else
// can have this server open a link. A POST so the secret is in no address.
// error: forbidden (403), gone (410), slow (429), bad (400), and
// photo (422) with reason link | fetch | big | picture | save.

export const maxDuration = 30;

type Ctx = { params: Promise<{ code: string }> };
const limits = createAuctionLimiter();
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function POST(req: Request, { params }: Ctx) {
  const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });
  const key = auctionKey();
  if (!key) return reply({ error: "unavailable" }, 503);
  const { code } = await params;
  if (!verifyAuctionCode(code, key)) return reply({ error: "gone" }, 410);
  if (!limits.photoLink(liveIpHash(req, key))) return reply({ error: "slow" }, 429);
  const read = await readLiveBody(req, 2_000);
  const body = "body" in read && read.body && typeof read.body === "object" ? (read.body as { secret?: unknown; id?: unknown; url?: unknown }) : null;
  if (!body || typeof body.secret !== "string" || !AUCTION_SECRET_RE.test(body.secret)) return reply({ error: "bad", field: "secret" }, 400);
  const id = body.id;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 || id > 5000) return reply({ error: "bad", field: "id" }, 400);
  const url = typeof body.url === "string" ? photoLinkOf(body.url) : null;
  if (!url || url === "bad") return reply({ error: "photo", reason: "link" }, 422);

  // Whose auction it is comes first: nothing is fetched for anyone else.
  const mine = await organiserPlayers(code, body.secret);
  if ("error" in mine) return reply({ error: mine.error }, auctionStatus(mine.error));
  if (!mine.ok.has(id)) return reply({ error: "bad", field: "id" }, 400);

  const file = await fetchPhoto(url);
  if ("error" in file) return reply({ error: "photo", reason: file.error }, 422);
  const small = await shrinkPhoto(file.ok);
  if (!small) return reply({ error: "photo", reason: "picture" }, 422);

  const done = await actAuction(code, body.secret, { op: "photo", kind: "p", id, mime: small.mime, data: small.data });
  if ("error" in done) {
    const told = done.told;
    if (told) later(() => told);
    if (done.error === "forbidden" || done.error === "gone") return reply({ error: done.error }, auctionStatus(done.error));
    return reply({ error: "photo", reason: "save" }, 422);
  }
  later(() => done.told);
  return reply({ ok: true, rev: done.rev });
}
