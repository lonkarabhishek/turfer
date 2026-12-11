import { unstable_cache } from "next/cache";
import { accountRpcIfThere } from "@/lib/account/server";
import { getLiveCities } from "@/lib/queries/cities";
import { NO_STATE, toState, type AppState } from "./waitlist";

/**
 * What the app's page and the site-wide announcement are told, the same
 * for everyone: the admin's switches, the store links once the app is
 * out, and real counts (public.app_waitlist_state, 20270108_app_waitlist.sql,
 * with turfs and cities from the lists' own counts, lib/queries/cities.ts).
 * Kept in Next's data cache for five minutes, so the database sees one
 * small read in five minutes however many pages ask. Server only.
 *
 * Before the migration is applied the function is missing: the database
 * is asked again only after a minute per instance, the announcement stays
 * hidden and the page shows the turf and city counts alone. A read that
 * failed is thrown inside the cache, so it is never kept as an answer.
 */

/** How long one read is shared, in seconds. */
export const APP_STATE_FRESH_S = 300;

let offUntil = 0;
class StateOff extends Error {}

const readDb = unstable_cache(
  async (): Promise<AppState> => {
    const res = await accountRpcIfThere("app_waitlist_state", {});
    if ("missing" in res) {
      offUntil = Date.now() + 60_000;
      throw new StateOff();
    }
    if (!("data" in res)) throw new Error("app waitlist state: unavailable");
    const s = toState(res.data);
    if (!s) throw new Error("app waitlist state: not an answer");
    return s;
  },
  ["app-waitlist-state-v1"],
  { revalidate: APP_STATE_FRESH_S },
);

async function listed(): Promise<{ turfs: number | null; cities: number | null }> {
  try {
    const cities = await getLiveCities();
    const turfs = cities.reduce((n, c) => n + (Number.isFinite(c.n) ? c.n : 0), 0);
    return cities.length ? { turfs, cities: cities.length } : { turfs: null, cities: null };
  } catch {
    return { turfs: null, cities: null };
  }
}

/** How long the page's live numbers are shared, in seconds. */
export const APP_STATS_FRESH_S = 30;

let live: { at: number; state: AppState } | null = null;
let liveAsk: Promise<AppState | null> | null = null;

/**
 * The same state for the page's counting figures (GET /api/app-waitlist/stats),
 * as the database has it now: one read in thirty seconds per instance at
 * most, shared by everyone asking meanwhile, and never Next's data cache
 * (which hands back an old copy while it fetches a new one, however long
 * nobody asked). null: it could not be read, and nothing is kept.
 */
export async function readLiveState(): Promise<AppState | null> {
  if (live && Date.now() - live.at < APP_STATS_FRESH_S * 1000) return live.state;
  liveAsk ??= (async () => {
    try {
      const res = await accountRpcIfThere("app_waitlist_state", {});
      const s = "data" in res ? toState(res.data) : null;
      if (!s) return null;
      const lists = await listed();
      const state: AppState = { ...s, stats: { ...s.stats, turfs: lists.turfs, cities: lists.cities } };
      live = { at: Date.now(), state };
      return state;
    } catch {
      return null;
    } finally {
      liveAsk = null;
    }
  })();
  return liveAsk;
}

/** The state, never throwing: what could not be read is simply absent (no announcement, no number). */
export async function readAppState(): Promise<AppState> {
  const lists = await listed();
  let s: AppState = NO_STATE;
  if (Date.now() >= offUntil) {
    try {
      s = await readDb();
    } catch (e) {
      if (!(e instanceof StateOff)) console.warn("app waitlist: state not read", e instanceof Error ? e.message : e);
    }
  }
  return { ...s, stats: { ...s.stats, turfs: lists.turfs, cities: lists.cities } };
}
