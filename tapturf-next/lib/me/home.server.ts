import { accountRpcIfThere } from "../account/server";
import { cityInfo } from "../city";
import { cardPhotoSrc, turfPhotos, upsizeGoogleUserContent } from "../utils/images";
import { toMeHome, type MeHome } from "./home";

/**
 * Server side of GET /api/me/home: what is on for the verified caller,
 * from public.me_home (supabase/migrations/20261222_me_home.sql, the
 * account key): their auctions, the turfs they contacted, live matches
 * they score or are tagged in, and the tournaments they run. A turf's
 * photo is picked here by the cards' own rule (lib/utils/images.ts), so
 * the browser gets one card-size address and no list of photos. Never
 * throws; null when it can't be read (before the migration too: the home
 * and the Me tab then show what they showed before).
 */

/** A database without the function (before the migration) is asked again only after this long, per instance. */
const MISSING_FOR_MS = 60_000;
let missingUntil = 0;

/** The first photo a card would show, at card size. */
const photoOf = (t: { cover_image: string | null; images: string[] }): string | null => {
  const raw = turfPhotos(t)[0] ?? null;
  return raw ? upsizeGoogleUserContent(cardPhotoSrc(raw), 480, 360) : null;
};
const cityLabel = (id: string) => cityInfo(id).label;

export async function meHome(userId: string, now = Date.now()): Promise<MeHome | null> {
  if (now < missingUntil) return null;
  try {
    const res = await accountRpcIfThere("me_home", { p_user_id: userId });
    if ("missing" in res) {
      missingUntil = now + MISSING_FOR_MS;
      return null;
    }
    if ("unavailable" in res) return null;
    return toMeHome(res.data, photoOf, cityLabel);
  } catch {
    return null;
  }
}
