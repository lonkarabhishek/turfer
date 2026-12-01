"use client";

import { useCallback, useSyncExternalStore } from "react";
import { FAV_KEY, FAV_MAX, MY_TURFS_EVENT, RECENT_KEY, RECENT_MAX, hasTurf, parseList, refreshed, withTurf, withoutTurf, type SavedTurf } from "@/lib/myTurfs/store";

/**
 * This browser's favourite turfs and recently viewed turfs
 * (lib/myTurfs/store.ts), read with useSyncExternalStore: the server and
 * the first paint see empty lists (so pages render the same for everyone),
 * and every part of the page follows a change at once, in this tab (our
 * own event) and in others (the browser's storage event). With storage
 * blocked both lists are simply empty and nothing is kept.
 */

const NONE: SavedTurf[] = [];
const cache = new Map<string, { raw: string | null; list: SavedTurf[] }>();

function read(key: string, max: number): SavedTurf[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return NONE;
  }
  const kept = cache.get(key);
  if (kept && kept.raw === raw) return kept.list;
  const list = raw ? parseList(raw, max) : NONE;
  cache.set(key, { raw, list });
  return list;
}

function write(key: string, list: SavedTurf[]): boolean {
  try {
    if (list.length) window.localStorage.setItem(key, JSON.stringify(list));
    else window.localStorage.removeItem(key);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(MY_TURFS_EVENT));
  return true;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(MY_TURFS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(MY_TURFS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const readFavs = () => read(FAV_KEY, FAV_MAX);
const readRecents = () => read(RECENT_KEY, RECENT_MAX);
const none = () => NONE;

export function useMyTurfs() {
  const favs = useSyncExternalStore(subscribe, readFavs, none);
  const recents = useSyncExternalStore(subscribe, readRecents, none);

  /** Heart on or off. "full" when there is no room for one more; false when storage is blocked. */
  const toggleFav = useCallback((turf: SavedTurf): "added" | "removed" | "full" | false => {
    const list = readFavs();
    if (hasTurf(list, turf.id)) return write(FAV_KEY, withoutTurf(list, turf.id)) ? "removed" : false;
    if (list.length >= FAV_MAX) return "full";
    return write(FAV_KEY, withTurf(list, { ...turf, at: Date.now() }, FAV_MAX)) ? "added" : false;
  }, []);
  const removeFav = useCallback((id: string) => void write(FAV_KEY, withoutTurf(readFavs(), id)), []);
  /** A turf's page was opened: it leads the recents, and a favourite's copy is refreshed where it stands. */
  const noteViewed = useCallback((turf: SavedTurf) => {
    const recentsNow = readRecents();
    if (recentsNow[0]?.id !== turf.id || recentsNow[0].name !== turf.name || recentsNow[0].photo !== turf.photo) write(RECENT_KEY, withTurf(recentsNow, { ...turf, at: Date.now() }, RECENT_MAX));
    const favsNow = readFavs();
    const next = refreshed(favsNow, turf);
    if (JSON.stringify(next) !== JSON.stringify(favsNow)) write(FAV_KEY, next);
  }, []);
  const clearRecents = useCallback(() => void write(RECENT_KEY, []), []);

  return { favs, recents, toggleFav, removeFav, noteViewed, clearRecents };
}
