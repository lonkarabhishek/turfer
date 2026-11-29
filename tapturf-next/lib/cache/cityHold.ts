// One copy per server process of the last answer read from the
// city_turf_counts view, and the rules for using it again instead of
// asking the database (lib/queries/cities.ts getLiveCities,
// getFooterCities).
// No "@/" imports so the unit test compiles it on its own (npm run test:cache).
//
// Why: the view's read was the statement the database spent the most time
// on (26,752 calls from 11 to 29 Nov 2026, 338 ms on average, about one a
// minute), although its answer was meant to be kept an hour. The hour was
// an entry in Next's data cache, which a page Vercel regenerates never
// reads (unstable-cache.js: isOnDemandRevalidate), and a scoped list page
// (lib/queries/listScope.ts) read the view fresh on every render by
// design. So every regeneration of the home and its /c/<city> twins
// (hourly, and on every games key), of the games pages (10 minutes, down to
// a minute near a kickoff) and of every list page asked the database again
// for an answer that had not changed.
//
// The answer only changes when a turf is added, switched off, moved to
// another city or given another point. Every such write queues a list key,
// and the cache queue builds the turf list before it posts the purge that
// makes the pages render again (private.flush_lists, which also builds at
// least hourly); turf_list_version tells when the last build was (`built`).
// So:
// - a render that knows the last list build (a scoped list page reads it
//   anyway, once per render) uses the copy read since that same build, for
//   an hour at most. The build is read before the view, so a copy is never
//   older than its build, and a render a list purge caused always finds a
//   newer build and reads the view again: what it shows for a day is never
//   a count from before the write that purged it. (The build's time, not
//   the version: two writes that cancel out leave the version where it was,
//   and a copy read between them would be wrong for good.)
// - a reader that knows no build (the hour-long entry's own refresh, the
//   footer) uses a copy at most `maxAgeMs` old (5 minutes there, the
//   footer's own hour for the footer).
// Only an answer with rows is kept: a failed read throws and keeps nothing,
// and an empty answer is handed over but never kept or used again.

/** The same list build: the copy is used for this long at most (the lists are built at least hourly). */
export const SAME_BUILD_MS = 3_600_000;
/** A reader with no list build (the hour-long entry refreshing itself): a copy this fresh will do. */
export const RECENT_MS = 300_000;

export type CityHold<T> = {
  /**
   * The answer for a render that read `build`, the time of the last list
   * build (turf_list_version's `built`): this process's copy when it was
   * read since that same build, within the hour, else a read. `null`: the
   * render knows none (no snapshot yet, or its read failed): always a read.
   */
  at(build: number | null): Promise<T>;
  /** The answer for a reader with no build: the copy when it is at most `maxAgeMs` old, else a read. */
  recent(maxAgeMs: number): Promise<T>;
  /** The copy and what it was read at, or null (for the tests). */
  peek(): { value: T; at: number; build: number | null } | null;
};

/**
 * `read`: one read of the view (throws when it fails). `worthKeeping`: false
 * for an answer that must not be kept (an empty list). Reads in flight are
 * shared: two renders that miss at once make one read.
 */
export function createCityHold<T>(opts: { read: () => Promise<T>; worthKeeping: (value: T) => boolean; now?: () => number }): CityHold<T> {
  const now = opts.now ?? Date.now;
  let held: { value: T; at: number; build: number | null } | null = null;
  // One read at a time per build asked for (null: none).
  const flying = new Map<number | null, Promise<T>>();

  function load(build: number | null): Promise<T> {
    const going = flying.get(build);
    if (going) return going;
    const p = (async () => {
      const began = now();
      const value = await opts.read();
      if (!opts.worthKeeping(value)) return value;
      if (build !== null) {
        // Read after this render read `build`, so never older than it. Not
        // over a copy from a newer build (a slow render finishing late).
        if (!held || held.build === null || held.build <= build) held = { value, at: now(), build };
      } else if (!held || held.at <= began) {
        // Begun after the copy it replaces was read, so newer than it: it
        // keeps that copy's build, and is still never older than its build.
        held = { value, at: now(), build: held?.build ?? null };
      }
      return value;
    })().finally(() => {
      flying.delete(build);
    });
    flying.set(build, p);
    return p;
  }

  return {
    at(build) {
      const b = typeof build === "number" && Number.isFinite(build) && build > 0 ? build : null;
      if (b !== null && held && held.build === b && now() - held.at < SAME_BUILD_MS) return Promise.resolve(held.value);
      return load(b);
    },
    recent(maxAgeMs) {
      if (held && now() - held.at < maxAgeMs) return Promise.resolve(held.value);
      // Any read in flight is newer than a copy this reader would have taken.
      const going = flying.values().next();
      return going.done ? load(null) : going.value;
    },
    peek: () => held,
  };
}
