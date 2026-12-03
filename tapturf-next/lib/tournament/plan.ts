import { allowedPlayoffs, fixtureCount } from "./fixtures";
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

/** A tri-series by its league matches: each pair meets once for every 3. */
export const TRI_MATCHES: readonly { legs: Legs; matches: number; says: string }[] = [
  { legs: 1, matches: 3, says: "Each team plays the other two once." },
  { legs: 2, matches: 6, says: "Each team plays the other two twice." },
  { legs: 3, matches: 9, says: "Each team plays the other two three times." },
  { legs: 4, matches: 12, says: "Each team plays the other two four times." },
];

/**
 * A tri-series is asked whether it has a final (the site owner, 3 Dec
 * 2026: a tri-series often has none, "ask if the user wants a final").
 * Yes to start with: the top two of the table play it.
 */
export const TRI_FINAL_DEFAULT = true;
export const TRI_FINAL_LABEL = "A final for the top two?";
export const TRI_FINAL_SAYS = { yes: "After the league, 1st plays 2nd for the title.", no: "No final: the team on top of the table wins." } as const;

/** A league's times round. */
export const LEAGUE_LEGS: readonly { legs: Legs; label: string }[] = [
  { legs: 1, label: "Play once" },
  { legs: 2, label: "Home and away" },
];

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
export function planSummary(settings: Pick<Settings, "format" | "legs" | "matches" | "playoffs">, teams: number): string {
  const c = fixtureCount(settings, teams);
  if (settings.format === "bilateral") return `${count(c.league, "match", "matches")} in the series.`;
  if (!c.league) return "Add the teams to see the matches.";
  if (!c.playoffs) return `${count(c.league, "match", "matches")} in all.`;
  const after = c.playoffs === 1 ? "then the final" : c.playoffs === 3 ? "then 2 semi-finals and the final" : "then Qualifier 1, the Eliminator, Qualifier 2 and the final";
  return `${c.league + c.playoffs} matches in all: ${c.league} in the league, ${after}.`;
}
