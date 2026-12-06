import { test } from "node:test";
import assert from "node:assert/strict";
import { AUTO_ADD_MAX, AUTO_COPY, addButton, addingLine, addsLine, autoChoices, autoFits, autoPlan, choiceLabel, leagueNow, nowLine, stoppedLine } from "./autoFixtures";
import { eachRounds, makeFixtures } from "./fixtures";
import type { Fixture, Settings, Tournament } from "./types";

const SETTINGS: Settings = { format: "league", legs: 1, matches: 0, playoffs: "final", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: null, starts: null, ends: null };
const teams = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `Team ${i + 1}`, short: null }));
const fx = (id: number, round: number, home: number | null, away: number | null, stage: Fixture["stage"] = "league"): Fixture => ({ id, stage, slot: stage === "final" ? "f" : null, round, seq: id, home, away, day: null, time: null, result: null, live: null, liveResult: null });
/** A tournament as the create form makes it. */
const made = (n: number, settings: Settings): Pick<Tournament, "name" | "settings" | "teams" | "fixtures"> => ({ name: "Cup", settings, teams: teams(n), fixtures: makeFixtures(settings, teams(n).map((t) => t.id)).map((f) => ({ ...f, live: null, liveResult: null })) });
const perTeam = (t: Pick<Tournament, "teams" | "fixtures">, extra: { home: number; away: number }[] = []) => {
  const n = new Map(t.teams.map((x) => [x.id, 0]));
  for (const f of [...t.fixtures.filter((x) => x.stage === "league"), ...extra]) for (const id of [f.home, f.away]) if (id !== null) n.set(id, (n.get(id) ?? 0) + 1);
  return [...n.values()];
};

test("which tournaments, and which numbers", () => {
  assert.ok(autoFits({ settings: SETTINGS, teams: teams(4) }));
  assert.ok(!autoFits({ settings: { ...SETTINGS, format: "bilateral" }, teams: teams(2) }), "a two-team series has its own length");
  assert.deepEqual(autoChoices({ settings: { ...SETTINGS, format: "bilateral" }, teams: teams(2) }), []);
  // A league of four: any number up to four times round. Five teams: even numbers only, so every team plays the same.
  assert.deepEqual(autoChoices({ settings: SETTINGS, teams: teams(4) }), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(autoChoices({ settings: SETTINGS, teams: teams(5) }), [2, 4, 6, 8, 10, 12, 14, 16]);
  // A tri-series goes whole times round: 2, 4, 6 or 8 each.
  assert.deepEqual(autoChoices({ settings: { ...SETTINGS, format: "tri" }, teams: teams(3) }), [2, 4, 6, 8]);
});

test("the missing matches are added after the last round; what is there stays", () => {
  // Four teams, everyone once (3 each, 6 matches) and a final: 4 each adds 2, 6 each adds 6.
  const t = made(4, SETTINGS);
  assert.deepEqual(leagueNow(t), { min: 3, max: 3 });
  assert.deepEqual(autoPlan(t, 3), { each: 3, adds: [], over: false, ops: [] });
  const four = autoPlan(t, 4)!;
  assert.equal(four.adds.length, 2);
  assert.ok(four.adds.every((a) => a.round === 4), "one new round, after the three there are");
  assert.deepEqual(perTeam(t, four.adds), [4, 4, 4, 4]);
  assert.deepEqual(four.ops.at(-1), { op: "settings", name: "Cup", settings: { ...SETTINGS, each: 4 } });
  assert.deepEqual(four.ops[0], { op: "fixture_add", stage: "league", slot: null, round: 4, home: four.adds[0].home, away: four.adds[0].away, day: null, time: null });
  const six = autoPlan(t, 6)!;
  assert.equal(six.adds.length, 6);
  assert.deepEqual(perTeam(t, six.adds), [6, 6, 6, 6]);
  assert.deepEqual([...new Set(six.adds.map((a) => a.round))], [4, 5, 6]);
  // Home and away as the create form would have made them: each pair's second meeting is the other way round.
  const target = eachRounds([1, 2, 3, 4], 6).flat();
  assert.deepEqual(six.adds.map((a) => `${a.home}-${a.away}`), target.slice(6).map((p) => `${p.home}-${p.away}`));
  assert.deepEqual(six.ops.at(-1), { op: "settings", name: "Cup", settings: { ...SETTINGS, legs: 2 } }, "home and away is kept as the format's own twice round");
  // A number the teams cannot all be given is not offered.
  assert.equal(autoPlan(made(5, SETTINGS), 3), null);
  assert.equal(autoPlan(t, 0), null);
  assert.equal(autoPlan(t, 13), null);
});

test("an empty tournament, extras already added by hand, and a tri-series", () => {
  // No matches yet: the whole schedule, from round 1.
  const empty = { ...made(4, SETTINGS), fixtures: [] };
  assert.deepEqual(leagueNow(empty), { min: 0, max: 0 });
  const all = autoPlan(empty, 3)!;
  assert.equal(all.adds.length, 6);
  assert.deepEqual([...new Set(all.adds.map((a) => a.round))], [1, 2, 3]);
  assert.ok(all.ops.every((o) => o.op === "fixture_add"), "the settings already say everyone once");
  // A match added by hand counts whichever team is listed first, and is never taken out.
  const t = made(4, SETTINGS);
  const withExtra = { ...t, fixtures: [...t.fixtures, fx(90, 4, 2, 1)] };
  assert.deepEqual(leagueNow(withExtra), { min: 3, max: 4 });
  const plan = autoPlan(withExtra, 6)!;
  assert.equal(plan.adds.length, 5, "one of the six second meetings is there already");
  assert.ok(!plan.adds.some((a) => (a.home === 1 && a.away === 2) || (a.home === 2 && a.away === 1)));
  assert.ok(plan.adds.every((a) => a.round >= 5));
  // A tri-series twice round (4 each): three times is three more matches and the format's own count.
  const tri = made(3, { ...SETTINGS, format: "tri", legs: 2 });
  assert.deepEqual(leagueNow(tri), { min: 4, max: 4 });
  const three = autoPlan(tri, 6)!;
  assert.equal(three.adds.length, 3);
  assert.deepEqual(perTeam(tri, three.adds), [6, 6, 6]);
  assert.deepEqual(three.ops.at(-1), { op: "settings", name: "Cup", settings: { ...SETTINGS, format: "tri", legs: 3 } });
  assert.equal(autoPlan(tri, 3), null, "a tri-series goes whole times round");
  // A playoff is not a league match.
  assert.ok(tri.fixtures.some((f) => f.stage === "final"));
});

test("too many for one go is said, not half done", () => {
  const big = { ...made(12, SETTINGS), fixtures: [] };
  const plan = autoPlan(big, 11)!;
  assert.equal(plan.adds.length, 66);
  assert.ok(plan.adds.length > AUTO_ADD_MAX);
  assert.deepEqual([plan.over, plan.ops], [true, []]);
  assert.equal(autoPlan(big, 8)!.over, false);
});

test("the words", () => {
  assert.equal(choiceLabel(4, 3), "3 matches each (everyone once)");
  assert.equal(choiceLabel(4, 6), "6 matches each (everyone twice)");
  assert.equal(choiceLabel(4, 4), "4 matches each");
  assert.equal(choiceLabel(4, 1), "1 match each");
  assert.equal(choiceLabel(3, 6), "6 matches each (everyone 3 times)");
  assert.equal(nowLine({ min: 0, max: 0 }), "No league matches yet.");
  assert.equal(nowLine({ min: 4, max: 4 }), "Each team has 4 league matches now.");
  assert.equal(nowLine({ min: 1, max: 1 }), "Each team has 1 league match now.");
  assert.equal(nowLine({ min: 2, max: 4 }), "Teams have between 2 and 4 league matches now.");
  const plan = autoPlan(made(4, SETTINGS), 6)!;
  assert.equal(addsLine(plan), "This adds 6 matches, in 3 new rounds.");
  assert.equal(addsLine(autoPlan(made(4, SETTINGS), 4)!), "This adds 2 matches, in 1 new round.");
  assert.equal(addButton(1), "Add 1 match");
  assert.equal(addButton(6), "Add 6 matches");
  assert.equal(addingLine(0, 6), "Adding 1 of 6");
  assert.equal(addingLine(6, 6), "Adding 6 of 6");
  assert.equal(stoppedLine(2, 6, "No connection."), "2 matches of 6 added, then it stopped: No connection. Open this again to add the rest.");
  for (const s of [...Object.values(AUTO_COPY), choiceLabel(4, 4), nowLine({ min: 2, max: 4 }), addsLine(plan), stoppedLine(1, 2, "x")]) assert.doesNotMatch(s, /\bbook|!/i);
});
