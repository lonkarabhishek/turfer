import type { ManageAction } from "../ask/tournamentManage";
import { AWARD_KEYS } from "./awards";
import { withFixtureOvers } from "./overs";
import { allowedLegs } from "./fixtures";
import { MAX_FIXTURES, type Legs, type Op, type Tournament } from "./types";

/**
 * A change Ask was asked for (lib/ask/tournamentManage.ts ManageAction) as
 * the one change the organiser's page sends for it, the same ones the
 * pencil, Settings and the team rows send (the site owner, 4 Dec 2026:
 * "just make the changes ... Should handle almost all requests of
 * modifications"). Null when the tournament as this phone has it does not
 * take it: a team or a match it does not have, a match already played.
 * The routes and the database check the change again, as for any other.
 * Pure, relative imports only (npm run test:ask, tournamentManage.test.ts).
 */
export function actionOp(a: ManageAction, t: Pick<Tournament, "name" | "settings" | "teams" | "fixtures">): Op | null {
  const team = (name: string) => t.teams.find((x) => x.name.toLowerCase() === name.toLowerCase()) ?? null;
  const settings = (next: Tournament["settings"] | null): Op | null => (next ? { op: "settings", name: t.name, settings: next } : null);
  switch (a.do) {
    case "overs":
      if (a.fixture === null) return settings({ ...t.settings, overs: a.overs });
      return t.fixtures.some((f) => f.id === a.fixture) ? settings(withFixtureOvers(t.settings, a.fixture, a.overs)) : null;
    case "name":
      return { op: "settings", name: a.name, settings: t.settings };
    case "team": {
      const x = team(a.team);
      return x ? { op: "team", id: x.id, name: a.name ?? x.name, short: a.short ?? x.short } : null;
    }
    case "when": {
      const f = t.fixtures.find((x) => x.id === a.fixture);
      return f && !f.result && !f.liveResult ? { op: "fixture_edit", id: f.id, round: f.round, home: f.home, away: f.away, day: a.day ?? f.day, time: a.time ?? f.time } : null;
    }
    case "add": {
      const home = team(a.home);
      const away = team(a.away);
      const round = t.fixtures.filter((f) => f.stage === "league").reduce((m, f) => Math.max(m, f.round), 1);
      return home && away && home.id !== away.id ? { op: "fixture_add", stage: "league", slot: null, round, home: home.id, away: away.id, day: a.day, time: a.time } : null;
    }
    case "rounds":
      // Several changes, not one: roundsPlan below.
      return null;
    case "points":
      return settings({ ...t.settings, points: a.points });
    case "dates": {
      const starts = a.starts ?? t.settings.starts;
      const ends = a.ends ?? (a.starts ? null : t.settings.ends);
      return settings({ ...t.settings, starts, ends: ends && (!starts || ends >= starts) ? ends : null });
    }
    case "listed":
      return settings({ ...t.settings, listed: a.listed });
    case "awards": {
      const has = AWARD_KEYS.filter((k) => a.has.includes(k));
      const { awards, ...rest } = t.settings;
      // Awards of the organiser's own stay when the usual ones are all taken off.
      return settings(has.length || awards?.more?.length ? { ...rest, awards: { ...(awards ?? {}), has } } : rest);
    }
  }
}

/** The most matches one "each pair plays N times" may add. */
export const ROUNDS_ADD_MAX = 40;

/**
 * "Each pair of teams plays N times" as the changes that make it so (the
 * site owner, 7 Dec 2026: "Can you do one match three time here?"): one
 * league match added for every meeting a pair is short of, round by round
 * after the last round there is, home and away swapped from one round to
 * the next. Nothing is ever taken out. times null: once more than every
 * pair plays now. The settings' own number of rounds follows where the
 * format takes it (a tri-series up to four, a league twice), so the page's
 * words for the format stay true. Null when it cannot be done here: a
 * two-team series (its length is its own setting), fewer than two teams,
 * more than four times, or more matches than a tournament holds.
 */
export function roundsPlan(times: number | null, t: Pick<Tournament, "name" | "settings" | "teams" | "fixtures">): { times: number; ops: Op[]; adds: number } | null {
  if (t.settings.format === "bilateral" || t.teams.length < 2) return null;
  const ids = t.teams.map((x) => x.id);
  const league = t.fixtures.filter((f) => f.stage === "league");
  const key = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  const met = new Map<string, number>();
  for (const f of league) if (f.home !== null && f.away !== null && f.home !== f.away) met.set(key(f.home, f.away), (met.get(key(f.home, f.away)) ?? 0) + 1);
  const pairs: [number, number][] = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) pairs.push([ids[i], ids[j]]);
  const now = Math.min(...pairs.map(([a, b]) => met.get(key(a, b)) ?? 0));
  const want = times ?? now + 1;
  if (!Number.isInteger(want) || want < 1 || want > 4) return null;
  const lastRound = league.reduce((m, f) => Math.max(m, f.round), 0);
  const ops: Op[] = [];
  for (let r = now + 1; r <= want; r++) {
    for (const [a, b] of pairs) {
      if ((met.get(key(a, b)) ?? 0) >= r) continue;
      const [home, away] = r % 2 === 1 ? [a, b] : [b, a];
      ops.push({ op: "fixture_add", stage: "league", slot: null, round: lastRound + (r - now), home, away, day: null, time: null });
    }
  }
  const adds = ops.length;
  if (adds > ROUNDS_ADD_MAX || t.fixtures.length + adds > MAX_FIXTURES) return null;
  // The format's own count of rounds, where it takes this many and the league was not made by matches per team.
  const legs = want as Legs;
  if (adds > 0 && t.settings.each === undefined && t.settings.legs !== legs && allowedLegs(t.settings.format).includes(legs)) ops.push({ op: "settings", name: t.name, settings: { ...t.settings, legs } });
  return { times: want, ops, adds };
}
