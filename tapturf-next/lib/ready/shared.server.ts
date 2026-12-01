import { unstable_cache } from "next/cache";
import { readAreas, readCounts } from "./server";
import type { CityCount } from "./ready";

/**
 * The two reads of Ready to Play that are the same for everyone: how many
 * players are ready per city, and a city's localities. Each is one shared
 * copy in Next's data cache, so the Games page costs the database at most
 * one small read a minute however many people have it open. A read that
 * failed is thrown, never kept as "nobody is ready".
 */

export const READY_COUNTS_FRESH_S = 60;
export const READY_AREAS_FRESH_S = 86_400;

class ReadyOff extends Error {}
let offUntil = 0;

const countsCached = unstable_cache(
  async (): Promise<CityCount[]> => {
    const list = await readCounts();
    if (list === "missing") {
      offUntil = Date.now() + 60_000;
      throw new ReadyOff();
    }
    if (!list) throw new Error("ready counts read failed");
    return list;
  },
  ["ready-counts-v1"],
  { revalidate: READY_COUNTS_FRESH_S },
);

/** Every city with someone ready, the most first. on: false before the migration (asked again after a minute per instance): the Games page then shows nothing of Ready to Play. Throws when the read failed. */
export async function readyCountsNow(): Promise<{ on: boolean; cities: CityCount[] }> {
  if (Date.now() < offUntil) return { on: false, cities: [] };
  try {
    return { on: true, cities: await countsCached() };
  } catch (e) {
    if (e instanceof ReadyOff) return { on: false, cities: [] };
    throw e;
  }
}

const areasCached = unstable_cache(
  async (city: string): Promise<string[]> => {
    const list = await readAreas(city);
    if (list === "missing") {
      offUntil = Date.now() + 60_000;
      throw new ReadyOff();
    }
    if (!list) throw new Error("ready areas read failed");
    return list;
  },
  ["ready-areas-v1"],
  { revalidate: READY_AREAS_FRESH_S },
);

/** A city's localities, kept a day. An empty list before the migration. Throws when the read failed. */
export async function readyAreasOf(city: string): Promise<string[]> {
  if (Date.now() < offUntil) return [];
  try {
    return await areasCached(city);
  } catch (e) {
    if (e instanceof ReadyOff) return [];
    throw e;
  }
}
