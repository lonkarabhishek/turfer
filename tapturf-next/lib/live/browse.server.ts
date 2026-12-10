import { unstable_cache } from "next/cache";
import { lineAt } from "../matches/server";
import { createReadOnlyClient } from "../supabase/server";
import { LIVE_BROWSE_FRESH_S, LIVE_BROWSE_LINES, TOURNAMENT_TIMES_MAX, toBrowse, toTimes, withTimes, type BrowseMatch, type BrowseTournament, type LiveBrowseResponse } from "./browse";
import { liveWriteKey } from "./server";

/**
 * Server side of the Live page (lib/live/browse.ts): the one list
 * everyone shares, public.live_browse
 * (supabase/migrations/20261203_live_page.sql), read with the live write
 * key and kept in Next's data cache for half a minute, then each
 * scorecard's score line, worked out from the read followers already
 * share and kept per scorecard and last update (lib/matches/server.ts
 * lineAt: a finished match is read once a day at most). Only
 * GET /api/live/browse calls it.
 *
 * When each listed tournament was set up and last changed comes from a
 * second small read in the same half minute, public.tournament_times
 * (supabase/migrations/20270105_tournament_times.sql): live_browse itself
 * says only the day, and may not be made again. Without it the cards say
 * no times and nothing else changes.
 */

/** Before 20261203_live_page.sql the function is not there: left alone a minute per instance, and never kept as "nothing on". */
let offUntil = 0;
class BrowseOff extends Error {}
const missingFn = (code: string | undefined) => code === "PGRST202" || code === "42883";

/** Before 20270105_tournament_times.sql that function is not there: asked again only after a minute per instance. */
let timesOffUntil = 0;

/**
 * The tournaments with their two times. Never fails the list: a database
 * without the function, a refusal or a failed read is the list as it
 * came, and its cards say no times.
 */
async function timed(key: string, list: BrowseTournament[]): Promise<BrowseTournament[]> {
  if (!list.length || Date.now() < timesOffUntil) return list;
  try {
    const { data, error } = await createReadOnlyClient().rpc("tournament_times", { p_key: key, p_codes: list.slice(0, TOURNAMENT_TIMES_MAX).map((t) => t.code) });
    if (error) {
      if (missingFn(error.code)) timesOffUntil = Date.now() + 60_000;
      return list;
    }
    return withTimes(list, toTimes(data));
  } catch {
    return list;
  }
}

const readList = unstable_cache(
  async (): Promise<LiveBrowseResponse> => {
    const key = liveWriteKey();
    if (!key) throw new BrowseOff();
    const { data, error } = await createReadOnlyClient().rpc("live_browse", { p_key: key });
    if (error) {
      if (missingFn(error.code)) {
        offUntil = Date.now() + 60_000;
        throw new BrowseOff();
      }
      // Thrown, so a failed read is never kept as "nothing on".
      throw new Error(`live browse read failed: ${error.code} ${error.message}`);
    }
    const list = toBrowse(data);
    if (!list) throw new Error("live browse read: not an answer");
    return { ...list, tournaments: await timed(key, list.tournaments), at: Date.now() };
  },
  ["live-browse-v1"],
  { revalidate: LIVE_BROWSE_FRESH_S },
);

/** The first few of a list with their score lines and the sides as they are named now; a line that can't be worked out is just absent. */
async function withLines(list: BrowseMatch[]): Promise<BrowseMatch[]> {
  const lines = await Promise.all(list.slice(0, LIVE_BROWSE_LINES).map((l) => lineAt(l.code, l.updatedAt).catch(() => null)));
  return list.map((l, i) => {
    const x = lines[i];
    return x ? { ...l, line: x.line || null, teamA: x.teamA || l.teamA, teamB: x.teamB || l.teamB } : l;
  });
}

/**
 * Everything the Live page lists. Empty lists when live links are off
 * here (no key) or the database has no such function yet (asked again
 * only after a minute per instance): the page then says nothing is live.
 * Throws when the read itself failed, so the route can say so instead of
 * answering "nothing on".
 */
export async function liveBrowse(): Promise<LiveBrowseResponse> {
  if (!liveWriteKey() || Date.now() < offUntil) return { live: [], results: [], tournaments: [], at: Date.now() };
  let list: LiveBrowseResponse;
  try {
    list = await readList();
  } catch (e) {
    if (e instanceof BrowseOff) return { live: [], results: [], tournaments: [], at: Date.now() };
    throw e;
  }
  const [live, results] = await Promise.all([withLines(list.live), withLines(list.results)]);
  return { ...list, live, results };
}
