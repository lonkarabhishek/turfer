import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { AUCTION_CODE_RE } from "./types";

/**
 * Auction codes: 8 random base36 characters, then a 4 character tag made
 * from them with the server key (LIVE_WRITE_KEY), as tournament codes are
 * (lib/tournament/codes.ts) but tagged for auctions, so a tournament's or
 * a live link's code is never an auction's. Only the server mints them: a
 * code whose tag does not match was made up and is refused without a
 * cache or database lookup. Server only (node:crypto); tested in
 * codes.test.ts (npm run test:auction).
 */

const BASE36 = "0123456789abcdefghijklmnopqrstuvwxyz";

function tagOf(random: string, key: string): Buffer {
  const digest = createHmac("sha256", key).update(`auction:${random}`).digest();
  return Buffer.from(digest.readBigUInt64BE(0).toString(36).padStart(4, "0").slice(-4));
}

/** A new code. randomInt per character, so no modulo bias. */
export function mintAuctionCode(key: string): string {
  if (!key) throw new Error("mintAuctionCode: no key");
  let random = "";
  for (let i = 0; i < 8; i++) random += BASE36[randomInt(36)];
  return random + tagOf(random, key).toString();
}

/** True when the code is well formed and its tag was made with this key. */
export function verifyAuctionCode(code: unknown, key: string | null): boolean {
  if (!key || typeof code !== "string" || !AUCTION_CODE_RE.test(code)) return false;
  return timingSafeEqual(Buffer.from(code.slice(8)), tagOf(code.slice(0, 8), key));
}
