import { allowedPlayoffs, fixtureCount, snapEach } from "./fixtures";
import type { Legs, Playoffs, Settings } from "./types";

/**
 * The fixture choices a setup screen offers, and their words (the site
 * owner, 3 Dec 2026: "add a function in tournament to make fixtures
 * automatically ... If tri series is selected ... ask how many total
 * matches to be played and based on that make fixtures. For tournaments
 * make semis, playoffs like ipl etc based on the user preference. For tri
 * series, make one final for the top 2 teams"). One list for the live
 * tournament's setup (components/tournament/TournamentCreate.tsx) and the
 * Tournament Manager on the phone (components/tools/TournamentScorer.tsx),
 * so both offer the same things in the same words. The fixtures
 * themselves are lib/tournament/fixtures.ts makeFixtures. Pure, relative
 * imports only, tested in plan.test.ts (npm run test:tournament).
 */

/**
 * Every tournament is asked how many league matches each team plays,
 * before its fixtures are made (the site owner, 4 Dec 2026: "can you ask
 * how many matches per side in any tournament before you make the
 * fixtures ... say i want 4 matches per team before playoffs").
 */
export const EACH_LABEL = "League matches per team";

/** A tri-series by the league matches each team plays: 2 for every time the three go round (3 matches in all each time). */
export const TRI_MATCHES: readonly { legs: Legs; each: number; matches: number; says: string }[] = [
  { legs: 1, each: 2, matches: 3, says: "Each team plays the other two once." },
  { legs: 2, each: 4, matches: 6, says: "Each team plays the other two twice." },
  { legs: 3, each: 6, matches: 9, says: "Each team plays the other two three times." },
  { legs: 4, each: 8, matches: 12, says: "Each team plays the other two four times." },
];

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

/** What a league's matches per team means, for the line under the number. */
export function eachSays(teams: number, each: number): string {
  const full = teams - 1;
  if (full < 1 || each < 1) return "";
  if (each === 2 * full) return "Everyone plays everyone twice, home and away.";
  if (each % full === 0) return `Everyone plays everyone ${times(each / full)}.`;
  if (each < full) return `Each team plays ${each} of the other ${full}.`;
  const rest = each % full;
  return `Everyone plays everyone ${times(Math.floor(each / full))}, then ${rest} more ${rest === 1 ? "match" : "matches"} each.`;
}

/** Why some numbers are not offered: with an odd number of teams an odd number of matches each would leave one team short. */
export function eachNote(teams: number): string | null {
  return teams >= 3 && teams % 2 === 1 ? `With ${teams} teams it is an even number, so every team plays the same.` : null;
}

/**
 * A league's matches per team as its settings keep it. asked null: by its
 * times round (legs 2 is home and away, anything else once), whatever the
 * number of teams becomes. A number the teams cannot all be given moves
 * to the nearest one they can (snapEach). Once and twice round are kept
 * as `legs`, as they always were; anything else as `each`.
 */
export function leagueEach(teams: number, asked: number | null, legs: Legs = 1): { each: number; settings: { legs: Legs; each?: number } } {
  const full = Math.max(0, teams - 1);
  const each = asked === null ? (legs === 2 ? 2 : 1) * full : (snapEach(teams, asked) ?? full);
  if (each === full || teams < 3) return { each: full, settings: { legs: 1 } };
  if (each === 2 * full) return { each, settings: { legs: 2 } };
  return { each, settings: { legs: 1, each } };
}

/**
 * A number picked on the control, as the form keeps it: everyone once and
 * home and away are kept as "follow the teams" (no number, legs 1 or 2),
 * so they stay what they say when a team is added or removed; any other
 * number is kept as picked.
 */
export function pickEach(teams: number, picked: number): { each: number | null; legs: Legs } {
  const full = teams - 1;
  return picked === full ? { each: null, legs: 1 } : picked === 2 * full ? { each: null, legs: 2 } : { each: picked, legs: 1 };
}

/**
 * A tri-series is asked whether it has a final (the site owner, 3 Dec
 * 2026: a tri-series often has none, "ask if the user wants a final").
 * Yes to start with: the top two of the table play it.
 */
export const TRI_FINAL_DEFAULT = true;
export const TRI_FINAL_LABEL = "A final for the top two?";
export const TRI_FINAL_SAYS = { yes: "After the league, 1st plays 2nd for the title.", no: "No final: the team on top of the table wins." } as const;

/** A two-team series' lengths on offer. */
export const SERIES_MATCHES: readonly number[] = [1, 3, 5, 7];

export const PLAYOFF_COPY: Record<Playoffs, { label: string; says: string }> = {
  semis: { label: "Semi-finals", says: "Top 4: 1st v 4th and 2nd v 3rd, then the final." },
  ipl: { label: "IPL style", says: "Top 4: Qualifier 1 (1st v 2nd), Eliminator (3rd v 4th), Qualifier 2, then the final. The top two get a second chance." },
  final: { label: "Final only", says: "Top 2: 1st v 2nd in the final." },
  none: { label: "No playoffs", says: "The team on top of the table wins." },
};

/** The playoffs to offer a league of this many teams, in the order the screens list them. none: whether "No playoffs" is one of them. */
export function playoffChoices(teams: number, none: boolean): Playoffs[] {
  const allowed = allowedPlayoffs({ format: "league" }, teams);
  return (["semis", "ipl", "final", "none"] as const).filter((p) => allowed.includes(p) && (none || p !== "none"));
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "7 matches in all: 6 in the league, then the final." What the choices come to, for the line under them. */
export function planSummary(settings: Pick<Settings, "format" | "legs" | "matches" | "playoffs" | "each">, teams: number): string {
  const c = fixtureCount(settings, teams);
  if (settings.format === "bilateral") return `${count(c.league, "match", "matches")} in the series.`;
  if (!c.league) return "Add the teams to see the matches.";
  if (!c.playoffs) return `${count(c.league, "match", "matches")} in all.`;
  const after = c.playoffs === 1 ? "then the final" : c.playoffs === 3 ? "then 2 semi-finals and the final" : "then Qualifier 1, the Eliminator, Qualifier 2 and the final";
  return `${c.league + c.playoffs} matches in all: ${c.league} in the league, ${after}.`;
}
