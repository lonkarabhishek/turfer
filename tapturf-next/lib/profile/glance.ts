import type { Career } from "../stats/career";
import { SOURCE_COPY } from "../stats/imported";
import { streakShown } from "./streak";
import { turfersMeaning, turfersWord } from "./turfers";

// Relative imports only, so node --test runs this (lib/profile/glance.test.ts, npm run test:profile).

/**
 * A player's numbers at a glance (the site owner, 10 Dec 2026: "Make it
 * ultra simple to see stats"): one card, the same on the signed-in home
 * and at the top of the Me tab, with two rows of plain numbers and
 * nothing else. The first row is what they did on TapTurf (games played,
 * Turfers, medals, and the weekly streak while it is alive); the second,
 * only for someone with a counted match, is their cricket from matches
 * scored live (matches, runs, wickets and their best), always under its
 * source. Each row is one tap to the full thing. Every number is one
 * another screen already shows (the played summary, lib/stats/career.ts
 * careerOf): nothing is counted here, so no two screens can disagree.
 * Pure: what the tiles are and every word.
 */

export type GlanceTile = { label: string; value: string; /** Said to a screen reader and as a tooltip, where the label alone is not plain. */ meaning?: string };

/** What the played summary gives this card (PlayedResponse, with the medals counted). */
export type GlancePlayed = { games: number; people: number; medals: number; streakWeeks: unknown };

const n = (x: number) => (Number.isFinite(x) && x > 0 ? Math.floor(x) : 0).toLocaleString("en-IN");

export const GLANCE_COPY = {
  title: "Your stats",
  playLabel: "On TapTurf",
  /** Where the first row goes: the Passport. */
  playOpen: "Passport",
  cricketLabel: "Cricket",
  /** The cricket row's source, on the row itself: never shown without it (lib/stats/imported.ts). */
  cricketSource: SOURCE_COPY.tapturf,
  cricketOpen: "All stats",
  /** Someone with no game, no medal and no counted match. */
  none: "Play a game on TapTurf and your numbers show here.",
  noneCricket: "Get tagged in a cricket match scored live and your runs and wickets show here too.",
} as const;

/**
 * The first row: games played, Turfers, medals, and the weekly streak only while it is alive (from two
 * weeks: lib/profile/streak.ts streakShown). Null before the summary is in: the card draws dashes, never zeros.
 */
export function playTiles(p: GlancePlayed | null): GlanceTile[] | null {
  if (!p) return null;
  const weeks = streakShown(p.streakWeeks);
  const tiles: GlanceTile[] = [
    { label: p.games === 1 ? "Game" : "Games", value: n(p.games), meaning: "Games you played on TapTurf" },
    { label: turfersWord(p.people), value: n(p.people), meaning: turfersMeaning() },
    { label: p.medals === 1 ? "Medal" : "Medals", value: n(p.medals) },
  ];
  // "Wk streak": short enough for a quarter of a 320 px card, where "Week streak" is cut.
  if (weeks > 0) tiles.push({ label: "Wk streak", value: n(weeks), meaning: `You played ${weeks} weeks in a row` });
  return tiles;
}

/** The labels of the first row while its numbers are not in. */
export const PLAY_LABELS: readonly string[] = ["Games", "Turfers", "Medals"];

/**
 * The cricket row: matches, runs and wickets, then one best (the highest score for someone who batted, else
 * the best bowling for someone who bowled). Null for no counted match: no row at all.
 */
export function cricketTiles(c: Career | null): GlanceTile[] | null {
  if (!c || c.matches <= 0) return null;
  const tiles: GlanceTile[] = [
    { label: c.matches === 1 ? "Match" : "Matches", value: n(c.matches) },
    { label: "Runs", value: n(c.bat.runs) },
    { label: c.bowl.wickets === 1 ? "Wicket" : "Wickets", value: n(c.bowl.wickets) },
  ];
  if (c.bat.inns > 0 && c.bat.best) tiles.push({ label: "Highest", value: c.bat.best, meaning: "Your highest score; a star means not out" });
  else if (c.bowl.balls > 0 && c.bowl.best) tiles.push({ label: "Best", value: c.bowl.best, meaning: "Your best bowling: wickets for runs" });
  return tiles;
}

/** Nothing to show at all: no game, nobody played with, no medal and no counted match. */
export function glanceEmpty(p: GlancePlayed | null, c: Career | null): boolean {
  return !!p && p.games <= 0 && p.people <= 0 && p.medals <= 0 && !cricketTiles(c);
}

/** A row said whole, for a screen reader: "On TapTurf: 12 Games, 34 Turfers, 7 Medals. Open Passport". */
export function rowLabel(label: string, tiles: readonly GlanceTile[], open: string): string {
  return `${label}: ${tiles.map((t) => `${t.value} ${t.label === "Wk streak" ? "week streak" : t.label}`).join(", ")}. Open ${open}`;
}
