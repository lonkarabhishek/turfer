import { MAX_FIXTURES, MAX_OVERS, type Settings } from "./types";

/**
 * One match with its own overs (the site owner, 4 Dec 2026, of an
 * organiser who asked Ask three times for "final 7 over, remaining
 * matches 6 over": "just make the changes"). The tournament's overs a
 * side are the start for every match; a match that is different is kept
 * in the settings as fixtureOvers, fixture id to overs, so it needs no
 * new column (the database's settings check takes a key it does not
 * name). Used by Score live (the scorer opens with them), the match's
 * card, the table's bowled-out rule for that match, and the pencil's and
 * Ask's change. Pure, relative imports only (npm run test:tournament,
 * overs.test.ts).
 */

/** At most this many matches with overs of their own: the settings are kept under 2,000 bytes. */
export const MAX_OWN_OVERS = 40;

/** What was stored, read whole: fixture ids to whole overs from 1 to 50, at most MAX_OWN_OVERS; null for none. */
export function readFixtureOvers(x: unknown): Record<string, number> | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const out: Record<string, number> = {};
  let n = 0;
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    if (!/^[1-9]\d{0,2}$/.test(k) || Number(k) > MAX_FIXTURES) continue;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > MAX_OVERS) continue;
    if (n++ >= MAX_OWN_OVERS) break;
    out[k] = v;
  }
  return n ? out : null;
}

/** A match's own overs when it has them and they differ from the tournament's; else null. */
export function ownOvers(settings: Pick<Settings, "overs" | "fixtureOvers">, fixture: number): number | null {
  const o = settings.fixtureOvers?.[String(fixture)];
  return typeof o === "number" && o !== settings.overs ? o : null;
}

/** The overs a match is played over: its own, else the tournament's (null when neither is set). */
export function oversFor(settings: Pick<Settings, "overs" | "fixtureOvers">, fixture: number): number | null {
  return ownOvers(settings, fixture) ?? settings.overs;
}

/** The settings with one match's overs set; null, or the tournament's own number, takes its own away. Null back when it would be one too many. */
export function withFixtureOvers(settings: Settings, fixture: number, overs: number | null): Settings | null {
  const { fixtureOvers, ...rest } = settings;
  const next = { ...(fixtureOvers ?? {}) };
  if (overs === null || overs === settings.overs) delete next[String(fixture)];
  else next[String(fixture)] = Math.max(1, Math.min(MAX_OVERS, Math.round(overs)));
  const n = Object.keys(next).length;
  if (n > MAX_OWN_OVERS) return null;
  return n ? { ...rest, fixtureOvers: next } : rest;
}
