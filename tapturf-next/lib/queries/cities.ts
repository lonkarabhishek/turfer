import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createReadOnlyClient } from "@/lib/supabase/server";
import { activeTurfRows, markStaleRender, renderListBuild } from "@/lib/queries/turfs";
import { CITIES, cityCopyFrom, cityInfo, isCitySlug, type CityInfo } from "@/lib/city";
import { SPORT_PAGES, turfPlaysSport } from "@/lib/sports";
import { MIN_TURFS_TO_INDEX } from "@/lib/sportCity";
import { readCityCountRows } from "@/lib/build/reads";
import { buildData } from "@/lib/build/data";
import { cityCountsFromRows } from "@/lib/cache/cityCounts";
import { createCityHold, RECENT_MS, type CityHold } from "@/lib/cache/cityHold";
import { isUnavailable, Unavailable } from "@/lib/cache/unavailable";
import { listScope, scopedRead } from "@/lib/queries/listScope";

// Pure, in lib/city.ts so test:city covers them; still imported from here.
export { HOME_CITIES, pickOtherCities } from "@/lib/city";

/** A city and its active turf count. */
export type CityCountRow = CityInfo & { n: number };

/**
 * A live city: its count and its centroid, the median of its active
 * turfs (city_turf_counts lat, lng). Null when none of its turfs is inside
 * India's box, or when the view predates 20261028_city_centroids.sql.
 * lib/city.ts cityPoint prefers the curated centroid and uses this one
 * for a city that is not curated.
 */
export type LiveCity = CityCountRow & { lat: number | null; lng: number | null };

type CountsRow = { city: string; n: number; lat?: unknown; lng?: unknown };

const coord = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The view's rows as the live list: slug-shaped cities only, biggest first. */
function toLiveCities(data: readonly CountsRow[]): LiveCity[] {
  // Slug-shaped and not reserved: a turfs.city of "blog" must never
  // become a city whose /blog link is another page.
  const rows = data.filter((r) => isCitySlug(r.city));
  const order = new Map(CITIES.map((c, i) => [c.id, i]));
  // The view has no ORDER BY: the id breaks the last ties, so two
  // uncurated cities with the same count never swap between reads.
  return rows
    .map((r) => ({ ...cityInfo(r.city), n: r.n, lat: coord(r.lat), lng: coord(r.lng) }))
    .sort((a, b) => b.n - a.n || (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999) || a.id.localeCompare(b.id));
}

// One read of the city_turf_counts view (see getLiveCities); while
// building, the one the build-data step made (lib/build/data.ts). Only
// liveHold calls it: every reader below goes through this process's copy.
async function readLiveCities(): Promise<LiveCity[]> {
  let data = buildData("cities");
  if (!data) {
    const res = await readCityCountRows(createReadOnlyClient());
    if (res.error || !res.data) {
      console.error("getLiveCities failed", res.error);
      throw new Error("Live cities read failed");
    }
    data = res.data;
  }
  return toLiveCities(data as CountsRow[]);
}

/**
 * This process's copy of the view's answer (lib/cache/cityHold.ts has the
 * rules and the why): a render that read when the turf list was last built
 * uses the copy read since that build, a reader that knows no build uses a
 * copy a few minutes old at most, and only then is the view read. On
 * globalThis, as the row store is, so the page and route-handler bundles
 * share one copy and one read; next dev makes a new one per evaluation (see
 * rowStore in turfs.ts). An empty answer is never kept.
 */
const makeLiveHold = () => createCityHold<LiveCity[]>({ read: readLiveCities, worthKeeping: (cities) => cities.length > 0 });
const holder = globalThis as typeof globalThis & { __tapturfLiveCityHold?: CityHold<LiveCity[]> };
const liveHold = process.env.NODE_ENV === "development" ? makeLiveHold() : (holder.__tapturfLiveCityHold ??= makeLiveHold());

/**
 * The last good lists this process read, shared by the page and
 * route-handler bundles (on globalThis, as the row store is): the hourly
 * copy (getLiveCities) and the footer's day-long one (getFooterCities).
 * After a failed read each serves its own, else the other's.
 */
type KeptLists = { hourly: LiveCity[] | null; footer: LiveCity[] | null };
const kept = ((globalThis as typeof globalThis & { __tapturfLiveCities?: KeptLists }).__tapturfLiveCities ??= { hourly: null, footer: null });

/**
 * The list worked out from the active turf rows (lib/cache/cityCounts.ts),
 * for a process with no list of its own when the view cannot be read. The
 * rows keep their own last good copies (this process's, or a whole
 * version in Next's data cache, lib/cache/rowStore.ts), and an older copy
 * marks the render stale itself. Throws `err` when the rows cannot be read
 * either, or name no city.
 */
let fromRowsMemo: { rows: readonly Record<string, unknown>[]; cities: LiveCity[] } | null = null;

async function liveCitiesFromRows(err: unknown): Promise<LiveCity[]> {
  let rows: readonly Record<string, unknown>[];
  try {
    rows = await activeTurfRows();
  } catch {
    throw err;
  }
  // The rows are one frozen array per copy: worked out once per copy.
  if (fromRowsMemo?.rows !== rows) fromRowsMemo = { rows, cities: toLiveCities(cityCountsFromRows(rows)) };
  if (fromRowsMemo.cities.length === 0) throw err;
  return fromRowsMemo.cities;
}

/**
 * Cities that actually have active turfs, from the city_turf_counts
 * view, biggest first. Curated cities keep their label and state; a
 * city the data team added that is not in lib/city.ts yet gets a
 * title-cased label, so its page, sitemap entry and picker row appear
 * without a code change. Cached for an hour.
 *
 * A failed read throws instead of returning the curated list: that
 * fallback was cached for an hour, so every city missing from it 404'd
 * and counts read 0 until the next refresh. A throw caches nothing; a
 * stale copy keeps serving, and a page with none fails its rebuild and
 * keeps its last good version.
 *
 * Once per render (React cache()): a regenerating page skips the data
 * cache, and /<city> and /c/<city> asked 3 times each (metadata, layout or
 * page, the list), so a purge's burst of rebuilds ran city_turf_counts 3
 * times per page (3,524 calls by 27 Oct, 200 ms on average, up to 2.9 s).
 * And once per list build per process (29 Nov, liveHold): once per render
 * was still about one read a minute, 26,752 from 11 to 29 Nov at 338 ms
 * each, the statement the database spent the most time on, since every
 * regeneration of a home or games page asked again. The counts move only
 * with a turf write, and every such write is followed by a list build
 * before its purge, so a render uses this process's copy read since the
 * last build (an hour at most), and the entry's own refresh a copy at most
 * 5 minutes old.
 * When the read fails (about 2,000 "Live cities read failed" a week in
 * early Nov), the page gets the last good list there is: this process's
 * hourly copy, else its footer copy, else the list worked out from the
 * turf rows (liveCitiesFromRows); logged at most every 30 s, and the page
 * is kept a minute only (markStaleRender), as with the turf rows. Only
 * with none of them does it throw (Unavailable: a page with a last good
 * version keeps it, a first render answers 503). That list can be an hour
 * old or more (the hourly entry, the footer's day-long one, or an
 * instance idle since), so isLiveCity never reads "not live" from it (see
 * there), and a page never decides from its counts whether it is indexed
 * (servedAfterFailure: /<city> and the sitemap count the turf rows
 * instead).
 */
const readLiveCitiesRecent = () => liveHold.recent(RECENT_MS);
const getLiveCitiesCached = unstable_cache(readLiveCitiesRecent, ["live-cities"], { revalidate: 3600 });
let liveFailLoggedAt = -Infinity;
// The answers served after a failed read (each its own array).
const keptAnswers = new WeakSet<LiveCity[]>();
// A scoped list page (lib/queries/listScope.ts) takes its scope's tag and
// the counts as of the last list build it read (renderListBuild: the read
// its rows make anyway), once per render: through the hourly entry a
// day-long city page would be kept an hour at most. The view is read only
// when this process has no copy read since that build (liveHold); a list
// purge follows a build, so the render it causes reads the view again. Its
// own city's count is then never older than its last purge; another city's
// count can be up to its day old, as can the page itself (counts, never
// prices or hours).
const freshLiveCities = cache(async () => liveHold.at(await renderListBuild()));

const liveCitiesIn = cache(async (scope: string | null): Promise<LiveCity[]> => {
  void scope; // the React cache key; scopedRead reads the scope itself
  try {
    const cities = await scopedRead(freshLiveCities, getLiveCitiesCached);
    kept.hourly = cities;
    return cities;
  } catch (e) {
    const own = kept.hourly ?? kept.footer;
    let list: LiveCity[];
    try {
      list = own ?? (await liveCitiesFromRows(e));
    } catch (none) {
      throw isUnavailable(none) ? none : new Unavailable("live cities", none);
    }
    if (Date.now() - liveFailLoggedAt >= 30_000) {
      liveFailLoggedAt = Date.now();
      const from = kept.hourly ? "this instance's last list" : own ? "this instance's footer list" : "the list worked out from the turf rows";
      console.warn(`getLiveCities: read failed, serving ${from}`, e instanceof Error ? e.message : e);
    }
    await markStaleRender();
    const answer = list.slice();
    keptAnswers.add(answer);
    return answer;
  }
});

export const getLiveCities = (): Promise<LiveCity[]> => liveCitiesIn(listScope());

/**
 * True when getLiveCities answered with a list kept from before (its read
 * failed): its counts can be a day old, so whether a city page is indexed
 * is then decided from the turf rows the caller has (/<city>, the sitemap).
 */
export function servedAfterFailure(list: LiveCity[]): boolean {
  return keptAnswers.has(list);
}

/**
 * A city page (/<city>) is indexed, and in the sitemap, only with at
 * least MIN_TURFS_TO_INDEX active turfs (city_turf_counts): the rule thin
 * city + sport pages follow. Below it (71 live cities on 3 Nov, 47 of them
 * with one turf) the page is noindex, follow; links to it stay, and it is
 * indexed again on the render that counts its third turf.
 */
export function cityPageIndexable(c: Pick<CityCountRow, "n">): boolean {
  return c.n >= MIN_TURFS_TO_INDEX;
}

/**
 * The same list for the footer, which is on every page: its own copy,
 * cached for a week (the turf pages' timer) and untagged. unstable_cache lowers the revalidate of
 * every page that reads it to its own, so the footer reading the hourly
 * copy made the week-long turf pages (2.6k of them, one turf_page call per
 * refresh) refresh every hour. Tagging it "turf-data" would mark every
 * turf page stale on each list purge.
 *
 * A warm instance also keeps it in memory for an hour: a purged turf page
 * rebuilds with the data cache bypassed, and without the memo each of
 * those rebuilds re-ran the city_turf_counts query (20 Oct follow-up).
 * When the memo is empty or an hour old, the entry's read takes this
 * process's copy of the view's answer if any reader made one in the last
 * hour (liveHold), so the footer asks the database only in a process where
 * nothing else has.
 * A failed read gives the last good list this process has (its own, else
 * the hourly one getLiveCities read); with none it throws, and the footer
 * falls back to the curated cities for that render. Never the turf rows:
 * a page that reads none (a turf page, the blog) would load the whole
 * list, the reads that are failing, for its footer, and take its tag.
 */
const FOOTER_MEMO_MS = 3_600_000;
const readFooterCities = () => liveHold.recent(FOOTER_MEMO_MS);
const getFooterCitiesCached = unstable_cache(readFooterCities, ["live-cities-footer"], { revalidate: 604800 });
let footerMemo: { at: number; cities: LiveCity[] } | null = null;
let footerPending: Promise<LiveCity[]> | null = null;

export function getFooterCities(): Promise<LiveCity[]> {
  if (footerMemo && Date.now() - footerMemo.at < FOOTER_MEMO_MS) return Promise.resolve(footerMemo.cities);
  footerPending ??= getFooterCitiesCached()
    .then((cities) => {
      footerMemo = { at: Date.now(), cities };
      kept.footer = cities;
      return cities;
    })
    .catch((e) => {
      // An hour-old list beats the curated fallback.
      const held = footerMemo?.cities ?? kept.footer ?? kept.hourly;
      if (!held) throw e;
      return held;
    })
    .finally(() => {
      footerPending = null;
    });
  return footerPending;
}

/**
 * True when the slug has active turfs. A failed read throws, and so does a
 * city missing from the instance's last list served after one: that list
 * may predate the city, and "not live" 404s the page (cached in place of a
 * good one). Throwing fails the render and the last good page stays.
 */
export async function isLiveCity(slug: string): Promise<boolean> {
  const cities = await getLiveCities();
  if (cities.some((c) => c.id === slug)) return true;
  if (keptAnswers.has(cities)) throw new Unavailable(`Live cities read failed; ${slug} is not in this instance's last list`);
  return false;
}

export type CityCopy = ReturnType<typeof cityCopyFrom>;

/**
 * Prose from the live city list, biggest first, with the real count:
 * list "Hyderabad, Bangalore, Pune, Mumbai, Delhi & 83 more", listAnd
 * "... and 83 more cities", short "Hyderabad, Bangalore & more" for
 * <title> tags. Same shapes as CITY_LIST, CITY_LIST_AND and
 * CITY_LIST_SHORT, the static fallback, which name no count. Cached
 * with getLiveCities (1h).
 */
export async function getCityCopy(): Promise<CityCopy> {
  return cityCopyFrom((await getLiveCities()).map((c) => c.label));
}

/**
 * Cities with enough turfs for an indexable "<sport> in <city>" page,
 * per sport, biggest first: the same rule the sitemap applies, so
 * cross-links and the sitemap name the same pages. Counted from the
 * active turf rows the page already has (activeTurfRows), once per
 * snapshot version: the rows array is the same object until the version
 * moves, so the map is kept next to it.
 *
 * This was its own hourly unstable_cache read of (city, sports) for every
 * active turf. A regeneration skips the data cache, so each /<city>/<sport>
 * rebuild (the page group with the most turf list reads: 194 of the 513
 * logged on 25-26 Oct) ran those 4 statements on top of the list. Its only
 * caller is /<city>/<sport>, which reads the rows anyway, so no page gains
 * a tag or a shorter revalidate. A failed read throws, as before.
 */
const sportCityCounts = new WeakMap<object, Record<string, CityCountRow[]>>();

async function getSportCityCounts(): Promise<Record<string, CityCountRow[]>> {
  const rows = await activeTurfRows();
  const known = sportCityCounts.get(rows);
  if (known) return known;
  const out: Record<string, CityCountRow[]> = {};
  const split = (raw: unknown): string[] =>
    (Array.isArray(raw) ? raw : [])
      .flatMap((x) => (typeof x === "string" ? x.split(",") : []))
      .map((x) => x.trim())
      .filter(Boolean);
  const order = new Map(CITIES.map((c, i) => [c.id, i]));
  for (const sp of SPORT_PAGES) {
    const counts = new Map<string, number>();
    for (const r of rows) {
      const city = typeof r.city === "string" ? r.city : null;
      if (!isCitySlug(city)) continue;
      if (!turfPlaysSport(split(r.sports), sp)) continue;
      counts.set(city, (counts.get(city) ?? 0) + 1);
    }
    out[sp.slug] = [...counts.entries()]
      .filter(([, n]) => n >= MIN_TURFS_TO_INDEX)
      .map(([city, n]) => ({ ...cityInfo(city), n }))
      .sort((a, b) => b.n - a.n || (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999) || a.id.localeCompare(b.id));
  }
  sportCityCounts.set(rows, out);
  return out;
}

/**
 * Cities where a "<sport> in <city>" page is indexable, biggest first.
 * No centroids here: place them with cityPointsOf(await getLiveCities()).
 */
export async function getCitiesForSport(slug: string): Promise<CityCountRow[]> {
  return (await getSportCityCounts())[slug] ?? [];
}
