/**
 * A player's photo given as a web link in the sheet ("Photo Link
 * (Optional)"): which links are taken, and which addresses the server may
 * fetch a picture from. Pure, no imports, so the sheet reader, the route
 * and the tests share one rule (npm run test:auction).
 *
 * The picture is never shown from the link: the server fetches it once,
 * makes it small (photoFetch.server.ts) and keeps it as that player's
 * photo, exactly as one the organiser chose from their phone.
 */

/** The column's heading in the sample sheet, word for word as the site owner asked for it. */
export const PHOTO_LINK_HEADING = "Photo Link (Optional)";
export const PHOTO_LINK_MAX = 600;
/** The biggest file fetched from a link: a phone camera's photo is 3 to 12 MB. */
export const PHOTO_FETCH_MAX_BYTES = 15_000_000;
export const PHOTO_FETCH_TIMEOUT_MS = 12_000;
export const PHOTO_FETCH_REDIRECTS = 3;
/** Photos fetched at once from one desk: enough to be quick, few enough to stay polite to the host. */
export const PHOTO_FETCH_TOGETHER = 3;

/** Why a link, or what it led to, was not taken: the route's `reason`, and the desk's words for it. */
export type PhotoLinkWhy = "link" | "fetch" | "big" | "picture";
export const PHOTO_LINK_WORDS: Record<PhotoLinkWhy, string> = {
  link: "the photo link is not a web link we can open",
  fetch: "the photo link did not open",
  big: "the photo is too big (15 MB at most)",
  picture: "the link is not a JPEG, PNG or WebP picture",
};

const V4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/** A host name the server may ask: a public name with a dot, never an address typed as numbers, never a private name. */
export function publicHost(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  if (!h || h.length > 253 || !h.includes(".")) return false;
  if (h.startsWith("[") || h.includes(":") || V4.test(h) || /^[0-9.]+$/.test(h) || /^0x/.test(h)) return false;
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(h)) return false;
  if (/(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|test|invalid|example|onion)$/.test(h)) return false;
  return true;
}

/**
 * An address a name resolved to: true only for the public internet. The
 * route checks every address at connect time, so a name that points at a
 * private network is refused whatever it is called.
 */
export function publicAddress(address: string, family?: number): boolean {
  const a = address.toLowerCase();
  const v4 = V4.exec(a);
  if (v4 && family !== 6) {
    const n = v4.slice(1).map(Number);
    if (n.some((x) => x > 255)) return false;
    const [p, q] = n;
    if (p === 0 || p === 10 || p === 127 || p >= 224) return false;
    if (p === 100 && q >= 64 && q <= 127) return false;
    if (p === 169 && q === 254) return false;
    if (p === 172 && q >= 16 && q <= 31) return false;
    if (p === 192 && (q === 168 || (q === 0 && (n[2] === 0 || n[2] === 2)))) return false;
    if (p === 198 && (q === 18 || q === 19 || (q === 51 && n[2] === 100))) return false;
    if (p === 203 && q === 0 && n[2] === 113) return false;
    return true;
  }
  if (!a.includes(":") || !/^[0-9a-f:.]+$/.test(a)) return false;
  // An IPv4 address written inside an IPv6 one is judged as the IPv4 address it is.
  const mapped = /^(?:::ffff:|64:ff9b::)(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(a);
  if (mapped) return publicAddress(mapped[1], 4);
  if (a.includes(".")) return false;
  const first = a.startsWith("::") ? 0 : parseInt(a.split(":")[0] || "0", 16);
  if (Number.isNaN(first)) return false;
  // Only global unicast (2000::/3), less the ranges set aside for documentation and tunnels.
  if (first < 0x2000 || first > 0x3fff) return false;
  if (first === 0x2001 && /^2001:(0?db8|0{0,4}|0?0?2|0?0?1[0-9a-f]):/.test(a)) return false;
  if (first === 0x2002) return false;
  return true;
}

/** A Google Drive share link as the file itself (a shared file only: a private one answers a sign-in page, which is no picture). */
function driveFile(u: URL): string | null {
  if (u.hostname !== "drive.google.com" && u.hostname !== "docs.google.com") return null;
  const m = /^\/(?:file\/d|uc\/d)\/([A-Za-z0-9_-]{10,100})(?:\/|$)/.exec(u.pathname);
  const id = m?.[1] ?? (/^\/(open|uc|thumbnail)$/.test(u.pathname) ? u.searchParams.get("id") : null);
  return id && /^[A-Za-z0-9_-]{10,100}$/.test(id) ? `https://drive.google.com/uc?export=download&id=${id}` : null;
}

/**
 * What a sheet's photo cell means: null for an empty cell, "bad" for text
 * that is no link the server may open, else the https address to fetch.
 * http is read as https, and "www.site.com/a.jpg" as https too.
 */
export function photoLinkOf(cell: string | null | undefined): string | "bad" | null {
  const raw = (cell ?? "").trim().replace(/^<|>$/g, "");
  if (!raw) return null;
  if (raw.length > PHOTO_LINK_MAX || /\s/.test(raw)) return "bad";
  const text = /^https?:\/\//i.test(raw) ? raw.replace(/^http:\/\//i, "https://") : /^www\./i.test(raw) ? `https://${raw}` : null;
  if (!text) return "bad";
  let u: URL;
  try {
    u = new URL(text);
  } catch {
    return "bad";
  }
  if (u.protocol !== "https:" || u.username || u.password || (u.port !== "" && u.port !== "443")) return "bad";
  if (!publicHost(u.hostname)) return "bad";
  u.hash = "";
  const out = driveFile(u) ?? u.toString();
  return out.length > PHOTO_LINK_MAX ? "bad" : out;
}

/** Where a redirect leads, by the same rule; null when the server may not follow it. */
export function photoRedirect(from: string, location: string | undefined): string | null {
  if (!location) return null;
  try {
    const next = new URL(location, from);
    if (next.protocol !== "https:" || next.username || next.password || (next.port !== "" && next.port !== "443") || !publicHost(next.hostname)) return null;
    next.hash = "";
    return next.toString();
  } catch {
    return null;
  }
}

/** JPEG, PNG or WebP by the file's own first bytes (a link's content type is often just "a file"). */
export function pictureKind(head: ArrayLike<number>): "jpeg" | "png" | "webp" | null {
  const is = (sig: number[], at = 0) => sig.every((b, i) => head[at + i] === b);
  if (head.length >= 3 && is([0xff, 0xd8, 0xff])) return "jpeg";
  if (head.length >= 8 && is([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (head.length >= 12 && is([0x52, 0x49, 0x46, 0x46]) && is([0x57, 0x45, 0x42, 0x50], 8)) return "webp";
  return null;
}

/** The square to cut from a picture w by h: its middle across, a little above the middle down (faces sit in the upper half), as the browser's own cut does. */
export function squareCut(w: number, h: number): { left: number; top: number; size: number } {
  const size = Math.max(1, Math.min(w, h));
  return { left: Math.max(0, Math.floor((w - size) / 2)), top: Math.max(0, Math.floor((h - size) * 0.35)), size };
}

/** "3 photos added. 2 were not: Asha Rao (the photo link did not open), ..." for the desk's line after an import. */
export function photosSummary(done: number, failed: { name: string; why: PhotoLinkWhy | "save" }[], stopped = 0): { text: string; ok: boolean } {
  const parts: string[] = [];
  if (done > 0) parts.push(`${done} ${done === 1 ? "photo" : "photos"} added.`);
  if (failed.length > 0) {
    const named = failed.slice(0, 5).map((f) => `${f.name} (${f.why === "save" ? "the photo could not be saved" : PHOTO_LINK_WORDS[f.why]})`);
    const more = failed.length - named.length;
    parts.push(`${failed.length} ${failed.length === 1 ? "photo was" : "photos were"} not added: ${named.join(", ")}${more > 0 ? ` and ${more} more` : ""}. Open a player to add a photo by hand.`);
  }
  if (stopped > 0) parts.push(`${stopped} ${stopped === 1 ? "photo was" : "photos were"} left when you stopped.`);
  if (parts.length === 0) parts.push("No photos were added.");
  return { text: parts.join(" "), ok: failed.length === 0 && stopped === 0 };
}
