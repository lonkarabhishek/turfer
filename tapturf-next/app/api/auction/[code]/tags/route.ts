import { NextResponse } from "next/server";
import { verifyAuctionCode } from "@/lib/auction/codes";
import { auctionKey, auctionOwnerPlays, auctionOwnerTags, auctionTags } from "@/lib/auction/server";

// GET -> { tags: { "<player id>": { u, medal, medals } }, owners: { "<team
// id>": { u, medal, medals } } }: the teams whose owner is tagged with a
// public profile (20261222_auction_owner_tags.sql), and the players of
// this auction who are tagged with a TapTurf profile that is public right
// now, with that profile's best medal and how many it has (the medal on a
// player's card: 20261218_auction_tags.sql). One shared copy: a minute in
// the data cache and at the CDN, so a room of phones costs the database one
// read a minute. Before the file is applied: no tags.

type Ctx = { params: Promise<{ code: string }> };
const KEEP = { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=120", "X-Robots-Tag": "noindex" };
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function GET(_req: Request, { params }: Ctx) {
  const { code } = await params;
  if (!verifyAuctionCode(code, auctionKey())) return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "Cache-Control": "public, max-age=0, s-maxage=86400", "X-Robots-Tag": "noindex" } });
  try {
    // plays: the ids of the teams whose owner also plays (20261224_auction_owner_plays.sql).
    const [tags, owners, plays] = await Promise.all([auctionTags(code), auctionOwnerTags(code), auctionOwnerPlays(code)]);
    return NextResponse.json({ tags, owners, plays }, { headers: KEEP });
  } catch {
    // Not kept: the next page asks again.
    return NextResponse.json({ tags: {}, owners: {}, plays: [] }, { status: 503, headers: NO_STORE });
  }
}
