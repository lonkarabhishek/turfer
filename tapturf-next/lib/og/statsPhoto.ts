import { pictureKind, sizedPhotoUrl } from "../account/avatar";

/**
 * The player's photo on the stats picture (the site owner, 23 Dec 2026: "In share stats, can we include profile photo
 * as well if available?"). Only a photo the public profile already shows, and only one we know where it lives: an
 * upload in our photo bucket or the Google sign-in's photo (pictureKind upload or google), never a preset or any other
 * address, so the server fetches nothing else. Read once, at most STATS_PHOTO_MAX_BYTES, a JPEG or PNG, within
 * STATS_PHOTO_TIMEOUT_MS; anything else, or any failure, is no photo and the card is drawn as before. Nothing kept.
 */
export const STATS_PHOTO_PX = 220;
export const STATS_PHOTO_TIMEOUT_MS = 3000;
export const STATS_PHOTO_MAX_BYTES = 1_500_000;
const TYPES = new Set(["image/jpeg", "image/png"]);

/** The address to read for this photo, or null when the card draws none. Pure. */
export function statsPhotoUrl(url: string | null | undefined): string | null {
  if (!url || url.length > 900) return null;
  const kind = pictureKind(url);
  if (kind === "google") return sizedPhotoUrl(url, STATS_PHOTO_PX);
  return kind === "upload" ? url : null;
}

/** The photo as a data: URL the picture can draw, or null. Never throws. */
export async function statsPhotoData(url: string | null | undefined, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  const at = statsPhotoUrl(url);
  if (!at) return null;
  try {
    const res = await fetchImpl(at, { signal: AbortSignal.timeout(STATS_PHOTO_TIMEOUT_MS), redirect: "error", headers: { accept: "image/jpeg,image/png" } });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!TYPES.has(type)) return null;
    const said = Number(res.headers.get("content-length") ?? "0");
    if (said > STATS_PHOTO_MAX_BYTES) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > STATS_PHOTO_MAX_BYTES) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}
