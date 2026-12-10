import { unstable_cache } from "next/cache";
import { createReadOnlyClient } from "../supabase/server";
import { AUCTION_BROWSE_FRESH_S, AUCTION_BROWSE_TAG, EMPTY_AUCTIONS, toAuctionBrowse, type AuctionBrowseResponse } from "./browse";
import { auctionKey, missingFn } from "./server";

/**
 * Server side of the Auctions page (lib/auction/browse.ts): the one list
 * everyone shares, public.auction_browse
 * (supabase/migrations/20270104_auctions_all.sql; the three lists it
 * answered before that file are read as one), read with the live
 * write key and kept in Next's data cache for half a minute (purged when
 * an organiser changes Public or Private). Only GET /api/auction/browse
 * calls it.
 */

/** Before the migration the function is not there: left alone a minute per instance, and never kept as "nothing on". */
let offUntil = 0;
class BrowseOff extends Error {}

const readList = unstable_cache(
  async (): Promise<AuctionBrowseResponse> => {
    const key = auctionKey();
    if (!key) throw new BrowseOff();
    const { data, error } = await createReadOnlyClient().rpc("auction_browse", { p_key: key });
    if (error) {
      if (missingFn(error.code)) {
        offUntil = Date.now() + 60_000;
        throw new BrowseOff();
      }
      // Thrown, so a failed read is never kept as "nothing on".
      throw new Error(`auction browse read failed: ${error.code} ${error.message}`);
    }
    const list = toAuctionBrowse(data);
    if (!list) throw new Error("auction browse read: not an answer");
    return { ...list, at: Date.now() };
  },
  // v2: one list (20270104), where v1 kept three.
  ["auction-browse-v2"],
  { revalidate: AUCTION_BROWSE_FRESH_S, tags: [AUCTION_BROWSE_TAG] },
);

/**
 * Everything the Auctions page lists. Empty lists when auctions are off
 * here (no key) or the database has no such function yet (asked again
 * only after a minute per instance): the page then says there is nothing
 * to show. Throws when the read itself failed, so the route can say so
 * instead of answering "nothing on".
 */
export async function auctionBrowse(): Promise<AuctionBrowseResponse> {
  if (!auctionKey() || Date.now() < offUntil) return { ...EMPTY_AUCTIONS, at: Date.now() };
  try {
    return await readList();
  } catch (e) {
    if (e instanceof BrowseOff) return { ...EMPTY_AUCTIONS, at: Date.now() };
    throw e;
  }
}
