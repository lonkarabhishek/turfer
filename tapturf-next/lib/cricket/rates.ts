/**
 * The sums a batting or bowling table is read by, as text. One place, so
 * a tournament's summary (lib/tournament/summary.ts) and a player's own
 * stats (lib/stats/career.ts) say the same number the same way. Pure, no
 * imports.
 */

/** Runs for each time out, two decimals; "-" for a batter never out. */
export const battingAverage = (runs: number, outs: number): string => (outs > 0 ? (runs / outs).toFixed(2) : "-");
/** Runs per 100 balls, one decimal; "-" with no ball faced. */
export const strikeRate = (runs: number, balls: number): string => (balls > 0 ? ((runs * 100) / balls).toFixed(1) : "-");
/** Runs an over, two decimals; "-" with no ball bowled. */
export const economy = (runs: number, balls: number): string => (balls > 0 ? ((runs * 6) / balls).toFixed(2) : "-");
/** Runs for each wicket, two decimals; "-" with no wicket. */
export const bowlingAverage = (runs: number, wickets: number): string => (wickets > 0 ? (runs / wickets).toFixed(2) : "-");
/** "7.4" from 46 balls, "8" from 48. */
export const oversOf = (balls: number): string => (balls % 6 === 0 ? String(balls / 6) : `${Math.floor(balls / 6)}.${balls % 6}`);
