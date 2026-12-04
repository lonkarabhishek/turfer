// Run with: npm run test:arcade
import { test } from "node:test";
import assert from "node:assert/strict";
import { afterGame, ALARM_MS, BALLS, BATS, CAR, COMBO_IDLE_MS, gridOf, KEPT_KEY, LIVES, multOf, newGame, newlyUnlocked, nextUnlock, NOTHING_KEPT, POINTS, potRect, rageOf, readKept, shareText, SHOUTS, SLIPPERS_AT, slipperAt, slipperPace, tap, targetAt, tick, uncleRect, unlocked, windowRect, type Ev, type State } from "./smash";

const mid = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const kinds = (evs: Ev[]) => evs.map((e) => e.t);
/** Smash window i of the building as it stands. */
const hitWindow = (s: State, i: number, now: number) => {
  const c = mid(windowRect(s.building, i));
  return tap(s, c.x, c.y, now);
};
/** A whole window, the first one. */
const whole = (s: State) => s.building.win.findIndex((w) => w === 0);
/** Play on until `hits` things are smashed, one tap every 100 ms, the buildings changing as they are cleared. */
function playTo(s: State, hits: number, from: number): number {
  let now = from;
  for (let guard = 0; s.hits < hits && guard < 5000; guard++) {
    now += 100;
    tick(s, now);
    const i = whole(s);
    if (i >= 0 && s.building.clearedAt === null) hitWindow(s, i, now);
  }
  return now;
}

test("the same seed is the same game; a tap is a slipper, the uncle, a pot, a window, the car or the wall", () => {
  const a = newGame(7, 1000);
  const b = newGame(7, 1000);
  assert.deepEqual(a, b);
  assert.notDeepEqual(newGame(8, 1000).building.pot.join() + newGame(8, 1000).phase, a.building.pot.join() + a.phase);
  assert.deepEqual([a.building.cols, a.building.rows, a.building.win.length, a.lives, a.score], [3, 3, 9, LIVES, 0]);
  const c = mid(windowRect(a.building, 4));
  assert.deepEqual(targetAt(a, c.x, c.y, 1000), { kind: "window", i: 4 });
  assert.deepEqual(targetAt(a, mid(CAR).x, mid(CAR).y, 1000), { kind: "car" });
  assert.deepEqual(targetAt(a, 0.5, 0.99, 1000), { kind: "wall" });
  assert.deepEqual(targetAt(a, 0.01, 0.4, 1000), { kind: "wall" });
  const u = mid(uncleRect(a, 1000));
  assert.deepEqual(targetAt(a, u.x, u.y, 1000), { kind: "uncle" });
  const p = a.building.pot.findIndex((x) => x === 1);
  if (p >= 0) assert.deepEqual(targetAt(a, mid(potRect(a.building, p)).x, mid(potRect(a.building, p)).y, 1000), { kind: "pot", i: p });
  // Everything on screen is inside the scene, and no two windows overlap.
  for (const level of [1, 2, 3, 4, 9]) {
    const g = gridOf(level);
    for (let i = 0; i < g.cols * g.rows; i++) {
      const w = windowRect(g, i);
      const pot = potRect(g, i);
      assert.ok(w.x > 0.06 && w.x + w.w < 0.94 && w.y > 0.105 && pot.y + pot.h < 0.81, `level ${level} window ${i}`);
      if (i % g.cols) assert.ok(windowRect(g, i - 1).x + windowRect(g, i - 1).w + 0.024 < w.x, "a gap wider than the tap's margin between neighbours");
    }
  }
  assert.deepEqual([gridOf(1), gridOf(2), gridOf(3), gridOf(4), gridOf(40)], [{ cols: 3, rows: 3 }, { cols: 3, rows: 4 }, { cols: 4, rows: 4 }, { cols: 4, rows: 5 }, { cols: 4, rows: 5 }]);
});

test("broken windows earn points, consecutive hits build a combo, a miss or a pause loses it", () => {
  const s = newGame(1, 0);
  assert.deepEqual(kinds(hitWindow(s, 0, 100)), ["smash"]);
  assert.deepEqual([s.score, s.hits, s.windows, s.combo], [POINTS.window, 1, 1, 1]);
  // The same window again is a miss: nothing scored, the combo gone.
  assert.deepEqual(kinds(hitWindow(s, 0, 200)), ["miss"]);
  assert.deepEqual([s.score, s.hits, s.combo], [POINTS.window, 1, 0]);
  // Five in a row: the fifth says so, and the sixth scores double.
  for (let i = 1; i <= 4; i++) hitWindow(s, i, 300 + i);
  const fifth = hitWindow(s, 5, 400);
  assert.deepEqual(kinds(fifth), ["smash", "combo"]);
  assert.deepEqual([s.combo, multOf(s.combo), s.score], [5, 2, 60]);
  hitWindow(s, 6, 500);
  assert.equal(s.score, 60 + POINTS.window * 2);
  assert.deepEqual([multOf(0), multOf(4), multOf(5), multOf(19), multOf(20), multOf(500)], [1, 1, 2, 4, 5, 5]);
  // The wall is a miss too.
  assert.deepEqual(kinds(tap(s, 0.5, 0.99, 600)), ["miss"]);
  assert.equal(s.combo, 0);
  hitWindow(s, 7, 700);
  tick(s, 700 + COMBO_IDLE_MS);
  assert.equal(s.combo, 1);
  tick(s, 701 + COMBO_IDLE_MS);
  assert.equal(s.combo, 0);
  assert.equal(s.bestCombo, 6);
});

test("flowerpots break, a golden window pays three times, the car alarm goes off once at a time, the uncle can be bonked", () => {
  const s = newGame(3, 0);
  const p = s.building.pot.findIndex((x) => x === 1);
  assert.ok(p >= 0, "this seed's first building has a pot");
  const pc = mid(potRect(s.building, p));
  const ev = tap(s, pc.x, pc.y, 10);
  assert.deepEqual([ev[0].t, ev[0].t === "smash" && ev[0].kind, s.building.pot[p], s.score], ["smash", "pot", 2, POINTS.pot]);
  // The pot gone, the same spot is the wall or its window, never the pot again.
  assert.notEqual(targetAt(s, pc.x, pc.y, 20).kind, "pot");
  // A window turns golden a few seconds in, for a short while.
  tick(s, 2600);
  const g = s.building.golden;
  assert.ok(g && s.building.win[g.i] === 0);
  const before = s.score;
  const gev = hitWindow(s, g.i, 2700);
  assert.ok(gev[0].t === "smash" && gev[0].kind === "golden");
  assert.equal(s.score - before, POINTS.golden * multOf(1));
  assert.equal(s.building.golden, null);
  // The car: once, then it is wailing and a second hit is a miss until it stops.
  assert.deepEqual(kinds(tap(s, mid(CAR).x, mid(CAR).y, 3000)), ["car"]);
  assert.deepEqual(kinds(tap(s, mid(CAR).x, mid(CAR).y, 3100)), ["miss"]);
  assert.deepEqual(kinds(tap(s, mid(CAR).x, mid(CAR).y, 3000 + ALARM_MS)), ["car"]);
  // The uncle: a bonk, and he ducks out of reach for a moment.
  const u = mid(uncleRect(s, 7000));
  assert.deepEqual(kinds(tap(s, u.x, u.y, 7000)), ["bonk"]);
  assert.equal(targetAt(s, mid(uncleRect(s, 7100)).x, mid(uncleRect(s, 7100)).y, 7100).kind === "uncle", false);
});

test("a building smashed whole pays a bonus and the next one is bigger", () => {
  const s = newGame(5, 0);
  let now = 0;
  let last: Ev[] = [];
  for (let i = 0; i < 9; i++) last = hitWindow(s, i, (now += 50));
  assert.deepEqual(kinds(last).filter((k) => k === "cleared"), ["cleared"]);
  // While the next building comes, a tap on the old glass is a miss and nothing breaks twice.
  assert.deepEqual(kinds(hitWindow(s, 0, now + 10)), ["miss"]);
  assert.deepEqual(kinds(tick(s, now + 699)), []);
  assert.deepEqual(kinds(tick(s, now + 700)), ["building"]);
  assert.deepEqual([s.building.level, s.building.cols, s.building.rows, s.building.win.every((w) => w === 0)], [2, 3, 4, true]);
});

test("the uncle gets angrier, and at 100 hits the slippers start: three of them landing ends the game", () => {
  assert.deepEqual([0, 9, 10, 29, 30, 59, 60, 99, 100, 5000].map(rageOf), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(SHOUTS.length, 5);
  const s = newGame(11, 0);
  let now = playTo(s, SLIPPERS_AT - 1, 0);
  assert.equal(s.slippers.length, 0);
  assert.equal(s.lives, LIVES);
  // Nothing can hurt you before the hundredth hit, however long you stand there.
  tick(s, now + 60_000);
  assert.deepEqual([s.lives, s.slippers.length, s.over], [LIVES, 0, false]);
  now += 60_000;
  const i = whole(s);
  const hundredth = hitWindow(s, i, now);
  assert.ok(hundredth.some((e) => e.t === "rage" && e.stage === 4));
  assert.deepEqual(kinds(tick(s, now + 1399)).filter((k) => k === "throw"), []);
  assert.deepEqual(kinds(tick(s, now + 1400)), ["throw"]);
  const sl = s.slippers[0];
  // It starts at the uncle and ends at the batter.
  assert.ok(slipperAt(sl, sl.born).y < 0.12 && slipperAt(sl, sl.lands).y > 0.8);
  // Tapped in the air: batted away, points, no life lost.
  const at = slipperAt(sl, sl.born + 400);
  assert.deepEqual(kinds(tap(s, at.x, at.y, sl.born + 400)).filter((k) => k === "deflect"), ["deflect"]);
  assert.equal(s.lives, LIVES);
  // Left alone, they land: three and it is over, and nothing happens after that.
  let t = sl.born + 400;
  const seen: string[] = [];
  for (let guard = 0; !s.over && guard < 4000; guard++) seen.push(...kinds(tick(s, (t += 50))));
  assert.equal(seen.filter((k) => k === "ouch").length, LIVES);
  assert.equal(seen.at(-1), "over");
  assert.deepEqual([s.over, s.lives, s.slippers.length], [true, 0, 0]);
  const frozen = JSON.stringify(s);
  assert.deepEqual(tap(s, 0.5, 0.5, t + 100), []);
  assert.deepEqual(tick(s, t + 99_999), []);
  assert.equal(JSON.stringify(s), frozen);
  // They come quicker the longer it goes on, down to a floor.
  assert.ok(slipperPace(100).every > slipperPace(200).every && slipperPace(100).flight > slipperPace(200).flight);
  assert.deepEqual(slipperPace(100_000), { every: 520, flight: 720 });
});

test("balls and bats unlock with the windows smashed on this phone, and what is kept reads whole or not at all", () => {
  assert.deepEqual(unlocked(BALLS, 0).map((g) => g.id), ["tennis"]);
  assert.deepEqual(unlocked(BATS, 0).map((g) => g.id), ["plank"]);
  assert.equal(unlocked(BALLS, 999_999).length, BALLS.length);
  assert.deepEqual(newlyUnlocked(30, 130).map((g) => g.name), ["Rubber ball", "Washing bat", "Tape ball"]);
  assert.deepEqual(newlyUnlocked(130, 130), []);
  assert.deepEqual(nextUnlock(0), { gear: BALLS[1], left: 40 });
  assert.equal(nextUnlock(1_000_000), null);
  const ids = [...BALLS, ...BATS].map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(KEPT_KEY, "tapturf_smash_v1");
  assert.deepEqual(readKept(null), NOTHING_KEPT);
  for (const bad of ["", "{", "[]", '{"v":2,"best":9}', "x".repeat(500)]) assert.deepEqual(readKept(bad), NOTHING_KEPT);
  // A ball not yet earned is not kept as picked; numbers are whole and never below zero.
  assert.deepEqual(readKept(JSON.stringify({ v: 1, best: 420.9, total: 45, ball: "disco", bat: "plank", mute: true })), { v: 1, best: 420, total: 45, ball: "tennis", bat: "plank", mute: true });
  assert.deepEqual(readKept(JSON.stringify({ v: 1, best: -5, total: "9", ball: "rubber", bat: "gold" })), NOTHING_KEPT);
  assert.equal(readKept(JSON.stringify({ v: 1, best: 1, total: 45, ball: "rubber", bat: "plank" })).ball, "rubber");
  assert.deepEqual(afterGame({ ...NOTHING_KEPT, best: 300, total: 10 }, { score: 250, windows: 31 }), { ...NOTHING_KEPT, best: 300, total: 41 });
  assert.equal(afterGame(NOTHING_KEPT, { score: 250, windows: 31 }).best, 250);
});

test("the share line says what happened in this game, and no word of the game says book or hurries anyone", () => {
  assert.equal(shareText({ score: 1840, windows: 143, bestCombo: 27, hits: 160 }), "I smashed 143 windows before uncle's chappal got me. Score 1840, best combo 27. Beat that on TapTurf Arcade:\nhttps://www.tapturf.in/arcade/smash-the-window");
  assert.equal(shareText({ score: 10, windows: 1, bestCombo: 1, hits: 1 }), "I smashed 1 window and uncle is still shouting. Score 10. Beat that on TapTurf Arcade:\nhttps://www.tapturf.in/arcade/smash-the-window");
  for (const w of [...SHOUTS.flat(), ...BALLS.map((g) => g.name), ...BATS.map((g) => g.name)]) assert.doesNotMatch(w, /\bbook|hurry|limited/i);
});
