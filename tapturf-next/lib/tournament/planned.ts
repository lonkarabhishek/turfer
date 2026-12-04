import type { MatchInput, PointsConfig, ResultChoice } from "../cricket/nrr";
import { readAwardName, readAwards, type Awards } from "./awards";
import { allowedPlayoffs, eachOk, legsOf, makeFixtures, type NewFixture } from "./fixtures";
import { resolve, type Resolution } from "./standings";
import { MAX_SERIES, type Fixture, type Legs, type ManualResult, type Playoffs, type Settings, type Team, type Tournament } from "./types";

/**
 * The Tournament Manager on the phone (components/tools/TournamentScorer.tsx,
 * kept in the browser as tapturf_tournament_v1) with its fixtures made for
 * it. A tournament set up from 3 Dec 2026 on keeps a plan (how many times
 * round, a series' length, the playoffs); its fixtures are never stored:
 * they are made from the plan each time, by the live tournament's own
 * makeFixtures, so a plan always gives the same fixtures with the same
 * ids, and a result typed in is kept with the id of the fixture it is for
 * (fx). The table, the playoffs' teams and the winner are then the live
 * tournament's own resolve(), so the phone and the live page agree.
 *
 * A playoff's teams are the table's (or the bracket's) until its result
 * is typed in; from then on they are the two that result names, as on the
 * live page, so correcting a league result later does not rewrite a
 * playoff already played. A result with no fixture (typed before plans,
 * or added as an extra match) is a league match of its own, after the
 * planned ones. A tournament with no plan (set up before this) has no
 * fixtures at all and works as it always did.
 *
 * Pure, relative imports only, tested in planned.test.ts
 * (npm run test:tournament).
 */

export type Plan = {
  /** Times round for a tri-series or a round robin. */
  legs: Legs;
  /** A two-team series' matches. */
  matches: number;
  playoffs: Playoffs;
  /** A round robin's matches for each team, when it is not once or twice round (Settings.each); legs is then 1. */
  each?: number;
};

export type LocalMatch = MatchInput & { battedFirst: "a" | "b"; at: number; /** The planned fixture this is the result of. */ fx?: number; /** The player of the match, as typed (lib/tournament/awards.ts). */ potm?: string };

/** The offline tool's tournament, as it keeps it. */
export type LocalTournament = {
  v: 1;
  format: "bilateral" | "tri" | "roundrobin";
  name: string;
  teams: string[];
  points: PointsConfig;
  matches: LocalMatch[];
  startedAt: number;
  plan?: Plan;
  /** The awards it gives and the winners typed so far (lib/tournament/awards.ts); a winner's team is the team's place in `teams`, from 1. */
  awards?: Awards;
};

const swapChoice = (r: ResultChoice): ResultChoice => (r === "a" ? "b" : r === "b" ? "a" : r);

/** A played match as the fixture between home and away keeps it. */
export function resultFor(m: LocalMatch, homeIsA: boolean): ManualResult {
  const a = { runs: m.a.runs, wickets: m.a.wickets, balls: m.a.balls, allOut: !!m.a.allOut };
  const b = { runs: m.b.runs, wickets: m.b.wickets, balls: m.b.balls, allOut: !!m.b.allOut };
  const potm = readAwardName(m.potm);
  const named = potm ? { potm } : {};
  return homeIsA ? { a, b, result: m.result, battedFirst: m.battedFirst, ...named } : { a: b, b: a, result: swapChoice(m.result), battedFirst: m.battedFirst === "a" ? "b" : "a", ...named };
}

const whole = (x: unknown, lo: number, hi: number, or: number) => (typeof x === "number" && Number.isInteger(x) && x >= lo && x <= hi ? x : or);

/** A plan as it was stored, every field within what its format takes; null for none. */
export function readPlan(x: unknown, format: LocalTournament["format"], teams: number): Plan | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const f = formatOf(format);
  const each = f === "league" && eachOk(teams, o.each) ? o.each : null;
  const legs = each !== null ? 1 : legsOf({ format: f, legs: whole(o.legs, 1, 4, 1) as Legs });
  const asked: Playoffs = o.playoffs === "final" || o.playoffs === "semis" || o.playoffs === "ipl" ? o.playoffs : "none";
  return { legs, matches: f === "bilateral" ? whole(o.matches, 1, MAX_SERIES, 3) : 0, playoffs: allowedPlayoffs({ format: f }, teams).includes(asked) ? asked : "none", ...(each !== null ? { each } : {}) };
}

/** The live tournament's name for the tool's format (a round robin is a league). */
export function formatOf(format: LocalTournament["format"]): Settings["format"] {
  return format === "roundrobin" ? "league" : format === "tri" ? "tri" : "bilateral";
}

/** The overs a side the tool has, as a live tournament keeps them (none set stays none). */
export function oversOf(points: PointsConfig): number | null {
  return points.oversPerSide && points.oversPerSide > 0 ? Math.min(50, Math.round(points.oversPerSide)) : null;
}

/** A planned tournament's settings, as a live tournament would have them. */
export function planSettings(t: Pick<LocalTournament, "format" | "points" | "teams" | "awards"> & { plan: Plan }): Settings {
  const format = formatOf(t.format);
  const plan = readPlan(t.plan, t.format, t.teams.length)!;
  const awards = readAwards(t.awards, t.teams.length);
  return {
    format,
    legs: plan.legs,
    matches: plan.matches,
    ...(plan.each ? { each: plan.each } : {}),
    playoffs: plan.playoffs,
    overs: oversOf(t.points),
    points: { win: t.points.win, tie: t.points.tie, nr: t.points.nr, loss: t.points.loss },
    venue: null,
    starts: null,
    ends: null,
    ...(awards ? { awards } : {}),
  };
}

export type Planned = {
  settings: Settings;
  teams: Team[];
  /** The planned fixtures by their own ids, results on; then a league fixture for each result that has no fixture. In playing order (seq). */
  fixtures: NewFixture[];
  /** Fixture id to the stored match it shows, for editing and clearing. */
  matchOf: Map<number, LocalMatch>;
  /** The ids up to this one are the plan's own fixtures; any above it is an extra match. */
  lastPlanned: number;
};

/** A planned tournament's fixtures with the results typed so far. */
export function plannedFixtures(t: LocalTournament & { plan: Plan }): Planned {
  const teams: Team[] = t.teams.map((name, i) => ({ id: i + 1, name, short: null }));
  const idOf = new Map(teams.map((x) => [x.name, x.id]));
  const settings = planSettings(t);
  const made = makeFixtures(settings, teams.map((x) => x.id));
  const madeById = new Map(made.map((f) => [f.id, f]));
  const byFx = new Map<number, LocalMatch>();
  const extra: LocalMatch[] = [];
  for (const m of t.matches) {
    if (!idOf.has(m.teamA) || !idOf.has(m.teamB) || m.teamA === m.teamB) continue;
    const f = typeof m.fx === "number" ? madeById.get(m.fx) : undefined;
    const h = idOf.get(m.teamA)!;
    const w = idOf.get(m.teamB)!;
    // A league fixture's result is between its own two teams (either way round); anything else is a match of its own, and leaves the fixture open.
    const fits = !!f && (f.stage !== "league" || (f.home === h && f.away === w) || (f.home === w && f.away === h));
    if (f && fits && !byFx.has(f.id)) byFx.set(f.id, m);
    else extra.push(m);
  }
  const matchOf = new Map<number, LocalMatch>();
  const planned = made.map((f): NewFixture => {
    const m = byFx.get(f.id);
    if (!m) return f;
    const h = idOf.get(m.teamA)!;
    const w = idOf.get(m.teamB)!;
    if (f.stage !== "league") {
      matchOf.set(f.id, m);
      return { ...f, home: h, away: w, result: resultFor(m, true) };
    }
    matchOf.set(f.id, m);
    return { ...f, result: resultFor(m, f.home === h && f.away === w) };
  });
  const league = planned.filter((f) => f.stage === "league");
  const playoffs = planned.filter((f) => f.stage !== "league");
  let round = league.reduce((r, f) => Math.max(r, f.round), 0);
  let id = made.reduce((n, f) => Math.max(n, f.id), 0);
  const extras = extra.map((m): NewFixture => {
    const f: NewFixture = { id: ++id, stage: "league", slot: null, round: Math.min(99, ++round), seq: 0, home: idOf.get(m.teamA)!, away: idOf.get(m.teamB)!, day: null, time: null, result: resultFor(m, true) };
    matchOf.set(f.id, m);
    return f;
  });
  // The extras are league matches: they come before the playoffs, which wait for all of them.
  const fixtures = [...league, ...extras, ...playoffs].map((f, i) => ({ ...f, seq: i }));
  return { settings, teams, fixtures, matchOf, lastPlanned: made.reduce((n, f) => Math.max(n, f.id), 0) };
}

export type PlannedView = Planned & { tournament: Pick<Tournament, "settings" | "teams" | "fixtures">; res: Resolution };

/** The fixtures resolved as the live page resolves them: the table, each playoff's teams, who won. */
export function plannedView(t: LocalTournament & { plan: Plan }): PlannedView {
  const p = plannedFixtures(t);
  const fixtures: Fixture[] = p.fixtures.map((f) => ({ ...f, live: null, liveResult: null }));
  // On the phone the table goes by the overs a side as the tool has them (a live tournament holds 50 at most, which only Go live needs).
  const overs = t.points.oversPerSide && t.points.oversPerSide > 0 ? t.points.oversPerSide : null;
  const tournament = { settings: { ...p.settings, overs }, teams: p.teams, fixtures };
  return { ...p, tournament, res: resolve(tournament) };
}

/** Whether a tournament has fixtures made for it. */
export const isPlanned = (t: LocalTournament): t is LocalTournament & { plan: Plan } => !!t.plan && typeof t.plan === "object";
