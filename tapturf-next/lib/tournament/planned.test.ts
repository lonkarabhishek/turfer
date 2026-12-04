// Run with: npm run test:tournament
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeStandings, DEFAULT_POINTS } from "../cricket/nrr";
import { fixtureTitle } from "./format";
import { fromLocal } from "./local";
import { readCreate } from "./payload";
import { isPlanned, plannedView, readPlan, type LocalMatch, type LocalTournament, type Plan } from "./planned";
import { resolve } from "./standings";
import type { Fixture } from "./types";

const inn = (runs: number, balls = 36, wickets = 4, allOut = false) => ({ runs, wickets, balls, allOut });
let n = 0;
/** A result typed for a fixture (fx) or on its own. */
const m = (teamA: string, teamB: string, a: number, b: number, fx?: number, over: Partial<LocalMatch> = {}): LocalMatch => ({ id: String(++n), teamA, teamB, a: inn(a), b: inn(b), result: "auto", battedFirst: "a", at: n, ...(fx != null ? { fx } : {}), ...over });

function local(over: Partial<LocalTournament> & { plan: Plan }): LocalTournament & { plan: Plan } {
  return { v: 1, format: "tri", name: "Evening Tri", teams: ["Titans", "Strikers", "Royals"], points: { ...DEFAULT_POINTS, oversPerSide: 6 }, matches: [], startedAt: 0, ...over };
}
const noId = (row: { id: number }) => Object.fromEntries(Object.entries(row).filter(([k]) => k !== "id"));
const names = (v: ReturnType<typeof plannedView>) => v.res.fixtures.map((r) => `${fixtureTitle(r.fixture, v.tournament.fixtures, v.settings.playoffs)}: ${r.homeLabel} v ${r.awayLabel}`);

test("a tri-series: its fixtures are made from the plan, and the final is the top two", () => {
  const t = local({ plan: { legs: 2, matches: 0, playoffs: "final" } });
  let v = plannedView(t);
  assert.equal(v.fixtures.length, 7, "six league matches and the final");
  assert.equal(v.lastPlanned, 7);
  assert.deepEqual(names(v).slice(0, 3), ["Match 1: Royals v Strikers", "Match 2: Royals v Titans", "Match 3: Titans v Strikers"]);
  assert.equal(names(v)[6], "Final: 1st v 2nd");
  assert.equal(v.res.total, 7);
  assert.equal(v.res.played, 0);
  // The same plan always makes the same fixtures with the same ids: a result is kept by its fixture's id.
  assert.deepEqual(plannedView(t).fixtures, v.fixtures);

  // Every league match typed in, the first named team winning.
  t.matches = v.fixtures.filter((f) => f.stage === "league").map((f) => m(t.teams[f.home! - 1], t.teams[f.away! - 1], 60, 50, f.id));
  v = plannedView(t);
  assert.equal(v.res.leagueDone, true);
  assert.deepEqual(v.res.table.map(noId), computeStandings(t.teams, t.matches, t.points), "the table is the tool's own");
  const final = v.res.fixtures.find((r) => r.fixture.stage === "final")!;
  assert.deepEqual([final.home, final.away], [v.res.table[0].id, v.res.table[1].id]);
  assert.equal(v.res.champion, null);

  // The final typed in for the two the table gave it.
  t.matches.push(m(final.homeName!, final.awayName!, 40, 41, final.fixture.id));
  v = plannedView(t);
  assert.deepEqual(v.res.champion, { id: final.away });
  assert.equal(v.res.played, 7);
  assert.equal(v.matchOf.get(final.fixture.id)!.id, t.matches.at(-1)!.id);
});

test("a result typed the other way round is still its fixture's, turned to the fixture's order", () => {
  const t = local({ plan: { legs: 1, matches: 0, playoffs: "none" } });
  // Fixture 1 is Royals v Strikers; typed as Strikers v Royals, Strikers batting first and winning.
  t.matches = [m("Strikers", "Royals", 70, 60, 1)];
  const r = plannedView(t).res.fixtures[0];
  assert.deepEqual([r.homeName, r.awayName, r.outcome, r.text], ["Royals", "Strikers", "b", "Strikers won by 10 runs"]);
  assert.deepEqual([r.match!.a.runs, r.match!.b.runs, r.match!.battedFirst], [60, 70, "b"]);
});

test("a playoff already played keeps its two teams when a league result is corrected later", () => {
  const t = local({ format: "roundrobin", teams: ["A", "B", "C", "D"], plan: { legs: 1, matches: 0, playoffs: "final" } });
  const made = plannedView(t).fixtures;
  t.matches = made.filter((f) => f.stage === "league").map((f) => m(t.teams[f.home! - 1], t.teams[f.away! - 1], f.home! < f.away! ? 60 : 50, f.home! < f.away! ? 50 : 60, f.id));
  let v = plannedView(t);
  assert.deepEqual(v.res.table.slice(0, 2).map((x) => x.team), ["A", "B"]);
  const final = made.find((f) => f.stage === "final")!;
  t.matches.push(m("A", "B", 80, 70, final.id));
  // A league result corrected so that C would now be second: the final stays A v B.
  t.matches = t.matches.map((x) => (x.fx !== final.id && [x.teamA, x.teamB].includes("B") ? { ...x, a: inn(x.teamA === "B" ? 1 : 99), b: inn(x.teamB === "B" ? 1 : 99) } : x));
  v = plannedView(t);
  assert.notEqual(v.res.table[1].team, "B");
  const f = v.res.fixtures.find((r) => r.fixture.stage === "final")!;
  assert.deepEqual([f.homeName, f.awayName, f.filled], ["A", "B", false]);
  assert.deepEqual(v.res.champion, { id: 1 });
});

test("a match that is not in the fixtures counts in the table, and the playoffs wait for the planned league only", () => {
  const t = local({ plan: { legs: 1, matches: 0, playoffs: "final" } });
  t.matches = [m("Titans", "Strikers", 60, 50), m("Titans", "Royals", 60, 50, 99), m("Titans", "Strikers", 60, 50, 3), m("Titans", "Strikers", 60, 50, 3)];
  const v = plannedView(t);
  // No fixture, a fixture id the plan does not have, and a second result for the same fixture: each a match of its own.
  assert.equal(v.fixtures.length, 4 + 3);
  assert.deepEqual(v.fixtures.map((f) => f.id), [1, 2, 3, 5, 6, 7, 4], "the extras before the final, their ids after the plan's");
  assert.deepEqual(v.fixtures.map((f) => f.seq), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(v.res.table.find((x) => x.team === "Titans")!.played, 4);
  assert.deepEqual(v.res.table.map(noId), computeStandings(t.teams, t.matches, t.points));
  assert.equal(v.res.leagueDone, false, "fixtures 1 and 2 are still to play");
  // A match naming a team that is not in the tournament is left out, as the table leaves it out.
  t.matches = [m("Titans", "Nobody", 1, 0, 1)];
  assert.equal(plannedView(t).res.played, 0);
});

test("a series: its matches in order, and the series score", () => {
  const t = local({ format: "bilateral", teams: ["Titans", "Strikers"], plan: { legs: 1, matches: 3, playoffs: "none" } });
  let v = plannedView(t);
  assert.deepEqual(names(v), ["Match 1: Titans v Strikers", "Match 2: Strikers v Titans", "Match 3: Titans v Strikers"]);
  t.matches = [m("Titans", "Strikers", 60, 50, 1), m("Strikers", "Titans", 40, 41, 2)];
  v = plannedView(t);
  assert.equal(v.res.series!.line, "Titans 2 - 0 Strikers");
  assert.equal(v.res.champion, null, "one still to play");
  t.matches.push(m("Titans", "Strikers", 10, 11, 3));
  assert.deepEqual(plannedView(t).res.champion, { id: 1 });
});

test("the IPL's playoffs on the phone: four teams go through them", () => {
  const t = local({ format: "roundrobin", teams: ["A", "B", "C", "D", "E"], plan: { legs: 1, matches: 0, playoffs: "ipl" } });
  const made = plannedView(t).fixtures;
  assert.equal(made.length, 14);
  t.matches = made.filter((f) => f.stage === "league").map((f) => m(t.teams[f.home! - 1], t.teams[f.away! - 1], f.home! < f.away! ? 60 : 50, f.home! < f.away! ? 50 : 60, f.id));
  let v = plannedView(t);
  assert.deepEqual(names(v).slice(-4), ["Qualifier 1: A v B", "Eliminator: C v D", "Qualifier 2: Loser Qualifier 1 v Winner Eliminator", "Final: Winner Qualifier 1 v Winner Qualifier 2"]);
  const id = (title: string) => v.res.fixtures.find((r) => fixtureTitle(r.fixture, v.tournament.fixtures, "ipl") === title)!.fixture.id;
  t.matches.push(m("A", "B", 50, 51, id("Qualifier 1")), m("C", "D", 70, 60, id("Eliminator")));
  v = plannedView(t);
  assert.deepEqual(names(v).slice(-2), ["Qualifier 2: A v C", "Final: B v Winner Qualifier 2"]);
  t.matches.push(m("A", "C", 90, 80, id("Qualifier 2")));
  v = plannedView(t);
  assert.equal(names(v).at(-1), "Final: B v A");
  t.matches.push(m("B", "A", 30, 31, id("Final")));
  assert.deepEqual(plannedView(t).res.champion, { id: 1 });
});

test("a stored plan is read again: within what its format and teams take, or not at all", () => {
  assert.deepEqual(readPlan({ legs: 4, matches: 9, playoffs: "final" }, "tri", 3), { legs: 4, matches: 0, playoffs: "final" });
  assert.deepEqual(readPlan({ legs: 4, matches: 0, playoffs: "ipl" }, "roundrobin", 4), { legs: 1, matches: 0, playoffs: "ipl" });
  assert.deepEqual(readPlan({ legs: 2, matches: 0, playoffs: "ipl" }, "roundrobin", 3), { legs: 2, matches: 0, playoffs: "none" });
  assert.deepEqual(readPlan({ legs: 2, matches: 7, playoffs: "final" }, "bilateral", 2), { legs: 1, matches: 7, playoffs: "none" });
  assert.deepEqual(readPlan({ legs: "2", matches: 70, playoffs: 5 }, "bilateral", 2), { legs: 1, matches: 3, playoffs: "none" });
  for (const none of [undefined, null, "plan", 7]) assert.equal(readPlan(none, "tri", 3), null);
  // A round robin's matches per team, when its teams can all be given it; legs are then 1.
  assert.deepEqual(readPlan({ legs: 2, matches: 0, playoffs: "ipl", each: 4 }, "roundrobin", 8), { legs: 1, matches: 0, playoffs: "ipl", each: 4 });
  assert.deepEqual(readPlan({ legs: 2, matches: 0, playoffs: "none", each: 3 }, "roundrobin", 5), { legs: 2, matches: 0, playoffs: "none" });
  assert.deepEqual(readPlan({ legs: 2, matches: 0, playoffs: "final", each: 4 }, "tri", 3), { legs: 2, matches: 0, playoffs: "final" });
  assert.equal(isPlanned(local({ plan: { legs: 1, matches: 0, playoffs: "none" } })), true);
  const { plan: _plan, ...old } = local({ plan: { legs: 1, matches: 0, playoffs: "none" } });
  void _plan;
  assert.equal(isPlanned(old), false, "a tournament from before plans has no fixtures");
});

test("Go live carries a planned tournament as it stands: same fixtures, results, playoffs and table", () => {
  const t = local({ format: "roundrobin", name: "Sunday Cup", teams: ["A", "B", "C", "D"], plan: { legs: 1, matches: 0, playoffs: "ipl" } });
  const made = plannedView(t).fixtures;
  t.matches = made.filter((f) => f.stage === "league").map((f) => m(t.teams[f.home! - 1], t.teams[f.away! - 1], f.home! < f.away! ? 60 : 50, f.home! < f.away! ? 50 : 60, f.id));
  t.matches.push(m("A", "B", 50, 51, made.find((f) => f.slot === "s1")!.id), m("D", "A", 20, 10));
  const v = plannedView(t);
  const r = fromLocal(t);
  assert.ok("ok" in r, JSON.stringify(r));
  if (!("ok" in r)) return;
  assert.deepEqual(r.ok.settings, v.settings);
  assert.deepEqual([r.ok.settings.format, r.ok.settings.playoffs, r.ok.settings.legs, r.ok.settings.overs], ["league", "ipl", 1, 6]);
  assert.deepEqual(r.ok.fixtures, v.fixtures);
  // What the server's reader makes of it is the same tournament, resolved the same.
  const read = readCreate({ secret: "b".repeat(64), ...r.ok });
  assert.ok("ok" in read, JSON.stringify(read));
  if (!("ok" in read)) return;
  const fixtures: Fixture[] = read.ok.fixtures.map((f) => ({ ...f, live: null, liveResult: null }));
  const online = resolve({ settings: read.ok.settings, teams: read.ok.teams.map((x, i) => ({ id: i + 1, ...x })), fixtures });
  assert.deepEqual(online.table, v.res.table);
  assert.deepEqual(online.fixtures.map((x) => [x.fixture.id, x.home, x.away, x.state, x.text]), v.res.fixtures.map((x) => [x.fixture.id, x.home, x.away, x.state, x.text]));
  const q1 = online.fixtures.find((x) => x.fixture.slot === "s1")!;
  assert.deepEqual([q1.homeName, q1.awayName, q1.text], ["A", "B", "B won by 6 wickets"]);
  // A tournament from before plans still goes live the old way.
  const { plan: _plan, ...old } = t;
  void _plan;
  const o = fromLocal({ ...old, matches: old.matches.map(({ fx: _fx, ...x }) => (void _fx, x)) });
  assert.ok("ok" in o);
  if ("ok" in o) assert.equal(o.ok.settings.playoffs, "none");
});

test("a result kept for a league fixture with other teams is a match of its own, and the fixture stays open for the right one", () => {
  const t = local({ plan: { legs: 1, matches: 0, playoffs: "none" } });
  // Fixture 1 is Royals v Strikers. A stored result says it is Titans v Strikers.
  t.matches = [m("Titans", "Strikers", 60, 50, 1)];
  let v = plannedView(t);
  assert.equal(v.res.fixtures.find((r) => r.fixture.id === 1)!.state, "scheduled");
  assert.equal(v.fixtures.length, 4, "the three planned and the odd one as an extra");
  t.matches.push(m("Royals", "Strikers", 70, 60, 1));
  v = plannedView(t);
  assert.equal(v.res.fixtures.find((r) => r.fixture.id === 1)!.text, "Royals won by 10 runs");
  assert.equal(v.matchOf.get(1)!.id, t.matches[1].id);
});

test("on the phone the table goes by the overs the tool has, even above the 50 a live tournament holds", () => {
  const t = local({ points: { ...DEFAULT_POINTS, oversPerSide: 60 }, plan: { legs: 1, matches: 0, playoffs: "none" } });
  t.matches = [m("Royals", "Strikers", 100, 90, 1, { a: inn(100, 200, 10, true) })];
  const v = plannedView(t);
  assert.equal(v.tournament.settings.overs, 60);
  assert.equal(v.settings.overs, 50, "what Go live sends");
  assert.deepEqual(v.res.table.map(noId), computeStandings(t.teams, t.matches, t.points), "all out counts the full 60 overs, as it did before plans");
});

test("awards and a typed player of the match ride with the tournament, and go live with it", () => {
  const t = local({ plan: { legs: 1, matches: 0, playoffs: "final" }, awards: { has: ["match", "player", "fielder"], won: { player: { name: "Asha Rao", team: 2 }, fielder: { name: "98765 43210", team: 1 } } } });
  t.matches = [m("Strikers", "Royals", 70, 60, 1, { potm: "Ravi" })];
  const v = plannedView(t);
  assert.deepEqual(v.settings.awards, { has: ["match", "player", "fielder"], won: { player: { name: "Asha Rao", team: 2 } } }, "a number typed as a name is not carried");
  assert.equal(v.fixtures[0].result!.potm, "Ravi");
  const r = fromLocal(t);
  assert.ok("ok" in r);
  if (!("ok" in r)) return;
  const read = readCreate({ secret: "b".repeat(64), ...r.ok });
  assert.ok("ok" in read);
  if ("ok" in read) {
    assert.deepEqual(read.ok.settings.awards, v.settings.awards);
    assert.equal(read.ok.fixtures[0].result!.potm, "Ravi");
  }
  // A tournament with no awards sends no key.
  const plain = fromLocal(local({ plan: { legs: 1, matches: 0, playoffs: "none" } }));
  assert.ok("ok" in plain && !Object.hasOwn(plain.ok.settings, "awards"));
});

test("the Manager: 6 teams, 4 matches each, then a final, and Go live carries it as it stands", () => {
  const t: LocalTournament = { v: 1, format: "roundrobin", name: "Cup", teams: ["A", "B", "C", "D", "E", "F"], points: DEFAULT_POINTS, matches: [], startedAt: 1, plan: { legs: 1, matches: 0, playoffs: "final", each: 4 } };
  assert.ok(isPlanned(t));
  const v = plannedView(t);
  assert.equal(v.settings.each, 4);
  assert.equal(v.fixtures.filter((f) => f.stage === "league").length, 12);
  assert.equal(v.fixtures.length, 13);
  for (const id of [1, 2, 3, 4, 5, 6]) assert.equal(v.fixtures.filter((f) => f.stage === "league" && (f.home === id || f.away === id)).length, 4);
  const live = fromLocal(t);
  assert.ok("ok" in live);
  const sent = readCreate({ secret: "b".repeat(64), ...live.ok });
  assert.ok("ok" in sent);
  assert.equal(sent.ok.settings.each, 4);
  assert.equal(sent.ok.fixtures.length, 13);
});
