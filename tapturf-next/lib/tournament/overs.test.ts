// Run with: npm run test:tournament
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { makeFixtures } from "./fixtures";
import { MAX_OWN_OVERS, oversFor, ownOvers, readFixtureOvers, withFixtureOvers } from "./overs";
import { readOp, readSettings } from "./payload";
import { resolve } from "./standings";
import type { Fixture, Settings } from "./types";

const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const BASE: Settings = { format: "league", legs: 1, matches: 0, playoffs: "final", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: null, starts: null, ends: null };

test("the final 7 overs, the remaining matches 6: one match's own overs, kept with the settings", () => {
  // The site owner, 4 Dec 2026, of an organiser's "I want to make final 7 over remaining matches are 6 over": "just make the changes".
  const s = withFixtureOvers(BASE, 7, 7)!;
  assert.deepEqual(s.fixtureOvers, { "7": 7 });
  assert.deepEqual([oversFor(s, 7), ownOvers(s, 7), oversFor(s, 1), ownOvers(s, 1)], [7, 7, 6, null]);
  // Set back to the tournament's number, or cleared: it has none of its own, and the key is gone with the last one.
  assert.equal("fixtureOvers" in withFixtureOvers(s, 7, 6)!, false);
  assert.equal("fixtureOvers" in withFixtureOvers(s, 7, null)!, false);
  assert.deepEqual(withFixtureOvers(s, 3, 99)!.fixtureOvers, { "3": 50, "7": 7 });
  // When the tournament's own overs later become the same number, the match is no longer different.
  assert.equal(ownOvers({ ...s, overs: 7 }, 7), null);
  // No overs set for the tournament: the match's own still hold.
  assert.equal(oversFor({ overs: null, fixtureOvers: { "2": 8 } }, 2), 8);
  assert.equal(oversFor({ overs: null }, 2), null);
});

test("what is stored is read whole, and stays small enough for the settings", () => {
  assert.deepEqual(readFixtureOvers({ "7": 7, "12": 10, "0": 5, "301": 5, x: 5, "8": 0, "9": 51, "10": 6.5, "11": "7" }), { "7": 7, "12": 10 });
  for (const none of [null, undefined, "x", 7, [], {}, { a: 1 }]) assert.equal(readFixtureOvers(none), null);
  // Forty at most, on the way in and when one is added.
  const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [String(i + 1), 7]));
  assert.equal(Object.keys(readFixtureOvers(many)!).length, MAX_OWN_OVERS);
  const full: Settings = { ...BASE, fixtureOvers: readFixtureOvers(many)! };
  assert.equal(withFixtureOvers(full, 200, 9), null);
  assert.ok(withFixtureOvers(full, 1, 9));
  assert.ok(JSON.stringify({ ...full, venue: { id: "0b6c9a52-6f2b-4d0e-9a53-3a5d8c1e2f11", slug: "x".repeat(120), name: "y".repeat(80), area: "z".repeat(60) }, awards: { has: ["match", "player", "batter", "bowler", "fielder"] } }).length < 1900, "under the database's 2,000 bytes");
  // The settings reader keeps it, on a create and on a change; a tournament without it has no such key.
  const read = readSettings({ ...BASE, fixtureOvers: { "7": 7, bad: 3 } }, 4)!;
  assert.deepEqual(read.fixtureOvers, { "7": 7 });
  assert.equal("fixtureOvers" in readSettings(BASE, 4)!, false);
  const op = readOp({ secret: "ab".repeat(32), op: "settings", name: "Cup", settings: read });
  assert.ok("ok" in op && op.ok.op.op === "settings" && op.ok.op.settings.fixtureOvers?.["7"] === 7);
});

test("the table counts a bowled-out side over that match's own overs", () => {
  const teams = [1, 2, 3].map((id) => ({ id, name: `T${id}`, short: null }));
  const made = makeFixtures({ ...BASE, playoffs: "none" }, [1, 2, 3]);
  const inn = (runs: number, balls: number, allOut = false) => ({ runs, wickets: allOut ? 10 : 3, balls, allOut });
  const fixtures: Fixture[] = made.map((f, i) => ({ ...f, live: null, liveResult: null, result: i === 0 ? { a: inn(60, 30, true), b: inn(61, 28), result: "auto", battedFirst: "a" } : null }));
  const first = fixtures[0];
  const rowOf = (settings: Settings) => resolve({ settings, teams, fixtures }).table.find((r) => r.team === `T${first.home}`)!;
  // Bowled out in 5 overs of a 6 over match: 36 balls counted. With the match set to 10 overs: 60 balls.
  const six = rowOf({ ...BASE, playoffs: "none" });
  const ten = rowOf({ ...BASE, playoffs: "none", fixtureOvers: { [String(first.id)]: 10 } });
  assert.equal(six.ballsFor, 36);
  assert.equal(ten.ballsFor, 60);
});

test("Score live opens with the match's overs, the card says them, and the pencil can set them", () => {
  const page = src("components/tournament/TournamentFollow.tsx");
  assert.match(page, /overs: oversFor\(t\.settings, r\.fixture\.id\) \?\? 6,/);
  assert.match(page, /const cardTitle = \(r: Resolved\) => \(ownOvers\(t\.settings, r\.fixture\.id\) \? `\$\{titleOf\(r\)\} · \$\{ownOvers\(t\.settings, r\.fixture\.id\)\} overs` : titleOf\(r\)\);/);
  const sheets = src("components/tournament/OrganiserSheets.tsx");
  assert.match(sheets, /label="Overs a side for this match"/);
  assert.match(sheets, /const e = await send\(\{ op: "settings", name: t\.name, settings: next \}\);/);
});
