// Relative imports only (none), so the tests run this (lib/myTurfs/store.test.ts).

/**
 * Favourite turfs and recently viewed turfs (the site owner, 1 Dec 2026).
 * Both are lists kept in this browser only: no account, no sign-in, never
 * sent to TapTurf. A favourite is a turf someone tapped the heart on; a
 * recent one is a turf page they opened, the latest twelve. Each entry is a
 * small copy of what a tile shows (the turf's id, name, place and photo
 * link), so the lists draw with no read from anywhere; an entry is
 * refreshed whenever its page is opened again.
 */

export const FAV_KEY = "tapturf_fav_turfs_v1";
export const RECENT_KEY = "tapturf_recent_turfs_v1";
/** Told in this tab when either list changes (another tab hears the browser's own storage event). */
export const MY_TURFS_EVENT = "tapturf:my-turfs";
export const FAV_MAX = 50;
export const RECENT_MAX = 12;

export type SavedTurf = {
  id: string;
  slug: string | null;
  name: string;
  /** "Baner, Pune". */
  place: string;
  /** A photo's address, already sized for a tile: https or a path on this site. */
  photo: string | null;
  /** When it was saved or last opened (ms). */
  at: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{0,140}$/;
const line = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
/** Only a picture address a tile could have: https, or a path on this site. Never a script or a data URL. */
const photoOf = (v: unknown): string | null => (typeof v === "string" && v.length <= 700 && (/^https:\/\/[^\s"'<>]+$/.test(v) || /^\/(?!\/)[^\s"'<>]*$/.test(v)) ? v : null);

/** One entry as kept, or null for anything that is not one. */
export function toSaved(v: unknown): SavedTurf | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const id = typeof o.id === "string" && UUID.test(o.id) ? o.id : null;
  const name = line(o.name, 120);
  if (!id || !name) return null;
  return {
    id,
    slug: typeof o.slug === "string" && SLUG.test(o.slug) ? o.slug : null,
    name,
    place: line(o.place, 120),
    photo: photoOf(o.photo),
    at: typeof o.at === "number" && Number.isFinite(o.at) && o.at > 0 ? o.at : 0,
  };
}

/** A kept list read back: each turf once, the entries that are entries, at most `max`. Anything else is an empty list. */
export function parseList(raw: string | null | undefined, max: number): SavedTurf[] {
  if (!raw || raw.length > 60_000) return [];
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: SavedTurf[] = [];
  for (const x of v) {
    const t = toSaved(x);
    if (!t || seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

export const hasTurf = (list: readonly SavedTurf[], id: string): boolean => list.some((t) => t.id === id);

/** The list with this turf first (its copy refreshed), cut to `max`: the oldest falls off the end. */
export function withTurf(list: readonly SavedTurf[], turf: SavedTurf, max: number): SavedTurf[] {
  const t = toSaved(turf);
  if (!t) return [...list];
  return [t, ...list.filter((x) => x.id !== t.id)].slice(0, max);
}

/** The list with this turf's copy refreshed where it stands (a favourite keeps its place when its page is opened again). */
export function refreshed(list: readonly SavedTurf[], turf: SavedTurf): SavedTurf[] {
  const t = toSaved(turf);
  if (!t || !hasTurf(list, t.id)) return [...list];
  return list.map((x) => (x.id === t.id ? { ...t, at: x.at } : x));
}

export const withoutTurf = (list: readonly SavedTurf[], id: string): SavedTurf[] => list.filter((t) => t.id !== id);

/** The recents to show: never a turf that is a favourite (it has its own row), nor the turf whose page this is. */
export const recentsToShow = (recents: readonly SavedTurf[], favs: readonly SavedTurf[], except?: string | null): SavedTurf[] => recents.filter((t) => !hasTurf(favs, t.id) && t.id !== except);

export const SAVED_PATH = "/turfs/saved";

export const MY_TURFS_COPY = {
  save: "Save",
  saved: "Saved",
  saveLabel: (name: string) => `Add ${name} to your favourites`,
  savedLabel: (name: string) => `${name} is in your favourites. Tap to take it out`,
  favTitle: "Your favourites",
  favCaption: "Turfs you saved, kept on this phone.",
  recentTitle: "Recently viewed",
  recentCaption: "Turfs you opened lately, kept on this phone.",
  seeAll: "See all",
  pageTitle: "Your turfs",
  pageLead: "Your favourites and the turfs you opened lately. They are kept in this browser only: no sign-in, and nothing is sent to TapTurf.",
  noFavs: "No favourites yet. Tap the heart on a turf's page to save it here.",
  noRecents: "Turfs you open will show here.",
  remove: (name: string) => `Take ${name} out of your favourites`,
  clear: "Clear recently viewed",
  full: `You can keep ${FAV_MAX} favourites. Take one out to add another.`,
  blocked: "This browser isn't keeping anything for TapTurf, so favourites can't be saved here.",
  find: "Find turfs",
} as const;
