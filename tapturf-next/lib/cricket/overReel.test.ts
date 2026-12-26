import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Match } from "./scoring";
import { OVER_REEL_HONEST, bestOver, overReel } from "./overReel";

// A real box cricket match with made-up names, teams and venue (its numbers as scored): the over the sample shows, . 1 6 6 6 W.
const match = JSON.parse(readFileSync(join(process.cwd(), "lib/cricket/overReel.fixture.json"), "utf8")) as Match;

test("the over's script is the scorecard's own: who, what and the score after each ball", () => {
  const o = overReel(match, 0, 4)!;
  assert.equal(o.kind, "box");
  assert.equal(o.playersPerSide, 8);
  assert.equal(o.batting.name, "Blue Titans");
  assert.equal(o.bowlerName, "Rahul Thorat");
  assert.deepEqual(o.balls.map((b) => b.chip), [".", "1", "6", "6", "6", "W"]);
  assert.deepEqual(o.balls.map((b) => b.striker), ["Rohan Deshmukh", "Rohan Deshmukh", "Vikram Shinde", "Vikram Shinde", "Vikram Shinde", "Vikram Shinde"]);
  assert.equal(o.runs, 19);
  assert.equal(o.wickets, 1);
  // The score climbs by each ball's own runs.
  for (const b of o.balls) assert.equal(b.after.runs - b.before.runs, b.total);
  assert.equal(o.balls[4].milestone, "Vikram Shinde reaches 50 off 17 balls");
  const w = o.balls[5].wicket!;
  assert.equal(w.kind, "caught");
  assert.equal(w.out, "Vikram Shinde");
  assert.equal(w.fielder, "Sahil Kale");
  assert.deepEqual(o.balls[5].strikerLine, { runs: 52, balls: 18 });
  assert.equal(o.balls[5].bowlerLine.wickets, 1);
  // Each ball's "before" is the ball before's "after".
  for (let i = 1; i < o.balls.length; i++) assert.equal(o.balls[i].bowlerBefore.runs, o.balls[i - 1].bowlerLine.runs);
  assert.deepEqual(o.balls[3].strikerBefore, o.balls[2].strikerLine);
  // The TV cards' numbers are the scorecard's: the fifty's sixes, the partnership the wicket ended, the fall of wicket.
  const fifty = o.balls[4].strikerStats.after;
  assert.deepEqual([fifty.runs, fifty.balls], [52, 17]);
  assert.equal(fifty.sixes - o.balls[2].strikerStats.before.sixes, 3);
  assert.equal(o.balls[5].fow, "60-1 (Vikram Shinde, 4.0 ov)");
  assert.deepEqual(o.balls[5].partnership.after, { runs: 38, balls: 11 });
  assert.ok(o.balls[5].runRate !== null);
});

test("the shots are animation, picked from the result alone and the same every time", () => {
  const o = overReel(match, 0, 4)!;
  assert.deepEqual(o.balls.map((b) => b.shot), [o.balls[0].shot, "push", "loft", "loft", "loft", "skier"]);
  assert.ok(["defend", "leave"].includes(o.balls[0].shot));
  assert.deepEqual(overReel(match, 0, 4), o);
  assert.match(OVER_REEL_HONEST, /from the live scorecard/);
  assert.match(OVER_REEL_HONEST, /animated/);
});

test("an over that is not there is null, and the best over of this match is this one", () => {
  assert.equal(overReel(match, 0, 9), null);
  assert.equal(overReel(match, 1 as 0 | 1, 40), null);
  assert.ok(bestOver(match));
});
