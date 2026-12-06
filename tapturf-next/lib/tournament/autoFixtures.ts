import { eachChoices, eachOk, eachRounds } from "./fixtures";
import { leagueEach } from "./plan";
import { MAX_FIXTURES, type Legs, type Op, type Tournament } from "./types";

/**
 * "Add matches automatically" on a live tournament (the site owner, 7 Dec
 * 2026: "the tournament i am hosting why cant i add new matches
 * automatically? Like it should ask how many matches per side for leagues,
 * and based on that we should be able to make the fixtures"). The create
 * form already makes a league's fixtures from matches per team
 * (lib/tournament/fixtures.ts eachRounds); this does the same for a
 * tournament that is already running: the organiser picks how many league
 * matches each team should have, the same schedule is worked out, and
 * every match of it that the tournament does not have yet is added, round
 * by round after the last round there is. A match already there counts
 * (whichever team is listed first), and nothing is ever taken out, so a
 * team that already has more than the number picked keeps what it has.
 * The settings' own count follows (a league's matches per team, a
 * tri-series' times round), so the page's words for the format stay true.
 * Pure, relative imports only (npm run test:tournament).
 */

/** The most matches one go may add: each is its own change, and a phone's network allows 60 a minute. */
export const AUTO_ADD_MAX = 50;

type T = Pick<Tournament, "name" | "settings" | "teams" | "fixtures">;
const key = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);

/** Whether this tournament's fixtures can be made this way: a league or a tri-series (a two-team series has its own length). */
export const autoFits = (t: Pick<T, "settings" | "teams">) => t.settings.format !== "bilateral" && t.teams.length >= 3;

/** The numbers of league matches a team can be given here, smallest first: a tri-series goes whole times round, up to four. */
export function autoChoices(t: Pick<T, "settings" | "teams">): number[] {
  if (!autoFits(t)) return [];
  const all = eachChoices(t.teams.length);
  return t.settings.format === "tri" ? all.filter((k) => k % (t.teams.length - 1) === 0 && k <= 4 * (t.teams.length - 1)) : all;
}

/** How many league matches the teams have now: the fewest and the most any team has. */
export function leagueNow(t: Pick<T, "teams" | "fixtures">): { min: number; max: number } {
  const n = new Map<number, number>(t.teams.map((x) => [x.id, 0]));
  for (const f of t.fixtures) {
    if (f.stage !== "league") continue;
    for (const id of [f.home, f.away]) if (id !== null && n.has(id)) n.set(id, (n.get(id) ?? 0) + 1);
  }
  const all = [...n.values()];
  return all.length ? { min: Math.min(...all), max: Math.max(...all) } : { min: 0, max: 0 };
}

export type AutoPlan = {
  each: number;
  /** The matches to add, in playing order. */
  adds: { home: number; away: number; round: number }[];
  /** More than one go may add (AUTO_ADD_MAX), or more than a tournament holds: nothing is offered. */
  over: boolean;
  /** The changes, in order: each match, then the settings' own count when it differs. Empty when over or when nothing is missing. */
  ops: Op[];
};

/** What picking `each` league matches per team would add; null when this tournament or this number does not fit. */
export function autoPlan(t: T, each: number): AutoPlan | null {
  if (!autoChoices(t).includes(each) || !eachOk(t.teams.length, each)) return null;
  const ids = t.teams.map((x) => x.id);
  const league = t.fixtures.filter((f) => f.stage === "league");
  const have = new Map<string, number>();
  for (const f of league) if (f.home !== null && f.away !== null && f.home !== f.away) have.set(key(f.home, f.away), (have.get(key(f.home, f.away)) ?? 0) + 1);
  const used = new Map<string, number>();
  let round = league.reduce((m, f) => Math.max(m, f.round), 0);
  const adds: AutoPlan["adds"] = [];
  for (const pairs of eachRounds(ids, each)) {
    const missing = pairs.filter((p) => {
      const k = key(p.home, p.away);
      const seen = used.get(k) ?? 0;
      used.set(k, seen + 1);
      return seen >= (have.get(k) ?? 0);
    });
    if (!missing.length) continue;
    round += 1;
    for (const p of missing) adds.push({ home: p.home, away: p.away, round });
  }
  const over = adds.length > AUTO_ADD_MAX || t.fixtures.length + adds.length > MAX_FIXTURES;
  if (over || adds.length === 0) return { each, adds, over, ops: [] };
  const ops: Op[] = adds.map((a) => ({ op: "fixture_add", stage: "league", slot: null, round: a.round, home: a.home, away: a.away, day: null, time: null }));
  // The settings' own count: a league's matches per team as the create form keeps it, a tri-series' times round.
  const { each: _was, ...rest } = t.settings;
  void _was;
  const next = t.settings.format === "tri" ? { ...rest, legs: (each / (ids.length - 1)) as Legs } : { ...rest, ...leagueEach(ids.length, each).settings };
  if (next.legs !== t.settings.legs || next.each !== t.settings.each) ops.push({ op: "settings", name: t.name, settings: next });
  return { each, adds, over, ops };
}

const things = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const AUTO_COPY = {
  row: "Add matches automatically",
  rowSub: "Pick matches per team and the fixtures are made",
  title: "Make the fixtures",
  label: "League matches for each team",
  keeps: "Matches already here stay as they are. Nothing is taken out.",
  none: "Every team already has that many, so there is nothing to add.",
  over: `That is more than ${AUTO_ADD_MAX} matches to add in one go. Pick a smaller number first, then come back for the rest.`,
  after: "The new matches have no day set. The pencil on a match sets its day and time.",
} as const;

/** "3 matches each (everyone once)", "6 matches each (home and away)", "4 matches each". */
export function choiceLabel(teams: number, each: number): string {
  const full = teams - 1;
  const times = each % full === 0 ? each / full : null;
  const note = times === 1 ? " (everyone once)" : times === 2 ? " (everyone twice)" : times ? ` (everyone ${times} times)` : "";
  return `${things(each, "match", "matches")} each${note}`;
}
/** "Each team has 4 league matches now." / "Teams have between 2 and 4 league matches now." / "No league matches yet." */
export function nowLine(now: { min: number; max: number }): string {
  if (now.max === 0) return "No league matches yet.";
  return now.min === now.max ? `Each team has ${things(now.min, "league match", "league matches")} now.` : `Teams have between ${now.min} and ${now.max} league matches now.`;
}
/** "This adds 6 matches, in 2 new rounds." */
export function addsLine(plan: AutoPlan): string {
  const rounds = new Set(plan.adds.map((a) => a.round)).size;
  return `This adds ${things(plan.adds.length, "match", "matches")}, in ${things(rounds, "new round")}.`;
}
export const addButton = (n: number) => `Add ${things(n, "match", "matches")}`;
export const addingLine = (done: number, of: number) => `Adding ${Math.min(done + 1, of)} of ${of}`;
/** When a change failed part of the way. */
export const stoppedLine = (done: number, of: number, why: string) => `${things(done, "match", "matches")} of ${of} added, then it stopped: ${why} Open this again to add the rest.`;
