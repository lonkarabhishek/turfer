/**
 * Counting a tournament's finished matches on its players' stats after
 * the fact (the site owner, 10 Dec 2026: "i played yesterday but why are
 * my stats not shown in the profile?"). A match counts for a player only
 * when the scorer tagged them with a TapTurf profile
 * (lib/stats/career.ts); a tournament's matches used to reach the scorer
 * with typed names alone, though its player auction linked many of those
 * names to a profile. From now on "Score live" tags them as the match
 * starts (lib/cricket/squadTags.ts). For the matches already played, the
 * tournament's organiser can have them counted: the server reads each
 * finished scorecard, puts the auction's profiles on the players of that
 * name (never a guess: lib/cricket/squadTags.ts), and keeps what the
 * scorecard gave each of them (lib/stats/tournament.server.ts). The
 * scorecards themselves are not changed.
 *
 * This file is the answer's shape and every word people read. Pure
 * (npm run test:stats).
 */

/** matches: finished cricket scorecards read. counted: those that gave a linked player a line. players: the different profiles counted for. */
export type StatsCount = { matches: number; counted: number; players: number };

const int = (x: unknown) => (typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= 10_000 ? x : null);

/** POST /api/tournament/<code>/stats's answer; null when it is not one. */
export function readStatsCount(x: unknown): StatsCount | null {
  const o = (x && typeof x === "object" && !Array.isArray(x) ? x : {}) as Record<string, unknown>;
  const [matches, counted, players] = [int(o.matches), int(o.counted), int(o.players)];
  return matches === null || counted === null || players === null ? null : { matches, counted: Math.min(counted, matches), players };
}

const things = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const STATS_COUNT_COPY = {
  row: "Count matches on players' stats",
  rowSub: "For players the auction links to a TapTurf profile",
  ask: "Count this tournament's finished matches on the stats of the players its auction links to a TapTurf profile? Each of them is told in the app, and can take any match out of their own stats.",
  busy: "Counting the matches",
  none: "This tournament has no player auction on TapTurf to take the profiles from. Tag the players in the scorer and their matches count.",
  forbidden: "Only the organiser can do this.",
  failed: "Couldn't count the matches just now. Try again in a minute.",
} as const;

/** What happened, in one line. */
export function countedLine(c: StatsCount): string {
  if (c.matches === 0) return "No finished match scored live on TapTurf to count yet.";
  if (c.counted === 0) return "None of the finished matches has a player the auction links to a TapTurf profile, under the name the scorecard has.";
  return `${things(c.counted, "match now counts", "matches now count")} on the stats of ${things(c.players, "player", "players")}. Each sees them on their Me tab, under Matches.`;
}
