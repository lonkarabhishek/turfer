import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_NUMBERS, careerOf, type StatRow } from "../stats/career";
import { GLANCE_COPY, PLAY_LABELS, cricketTiles, glanceEmpty, playTiles, rowLabel } from "./glance";

// The numbers at a glance (lib/profile/glance.ts): which tiles, in which order, and every word.

const row = (o: Partial<StatRow>): StatRow => ({ ...NO_NUMBERS, code: "l00000000001", match: "m1", on: "2026-12-09", team: "Royals", vs: "Kings", res: "w", hidden: false, ...o });
const pairs = (t: readonly { label: string; value: string }[] | null) => t?.map((x) => [x.label, x.value]) ?? null;

test("the first row: games, Turfers, medals, and a streak only while it is alive", () => {
  assert.equal(playTiles(null), null, "before the summary is in there are no numbers, never zeros");
  assert.deepEqual(pairs(playTiles({ games: 12, people: 34, medals: 7, streakWeeks: 4 })), [["Games", "12"], ["Turfers", "34"], ["Medals", "7"], ["Wk streak", "4"]]);
  assert.deepEqual(pairs(playTiles({ games: 1, people: 1, medals: 1, streakWeeks: 1 })), [["Game", "1"], ["Turfer", "1"], ["Medal", "1"]], "one of each is singular; a one-week streak is not a streak");
  assert.deepEqual(pairs(playTiles({ games: 0, people: 0, medals: 0, streakWeeks: 0 })), [["Games", "0"], ["Turfers", "0"], ["Medals", "0"]]);
  assert.deepEqual(pairs(playTiles({ games: 1234, people: 2, medals: 3, streakWeeks: "x" })), [["Games", "1,234"], ["Turfers", "2"], ["Medals", "3"]], "India's grouping; a streak that is no number is none");
  assert.deepEqual(pairs(playTiles({ games: -3, people: Number.NaN, medals: 2.9, streakWeeks: 2 })), [["Games", "0"], ["Turfers", "0"], ["Medals", "2"], ["Wk streak", "2"]], "an odd count reads as none or is made whole");
  assert.deepEqual(playTiles({ games: 2, people: 3, medals: 0, streakWeeks: 0 })?.map((t) => t.label), [...PLAY_LABELS], "the labels shown while loading are the real ones");
  assert.match(playTiles({ games: 2, people: 3, medals: 0, streakWeeks: 0 })?.[1].meaning ?? "", /^Turfers: people you have played with/);
});

test("the cricket row: matches, runs, wickets and one best, only with a counted match", () => {
  assert.equal(cricketTiles(null), null);
  assert.equal(cricketTiles(careerOf([])), null, "no match, no row");
  assert.equal(cricketTiles(careerOf([row({ hidden: true, bi: 1, r: 40, b: 20, hs: 40 })])), null, "a match they took out is no match");
  const both = careerOf([
    row({ match: "m1", bi: 1, bo: 1, r: 45, b: 30, hs: 45, hso: true, wi: 1, wb: 12, wr: 14, w: 2, bw: 2, br: 14 }),
    row({ match: "m2", bi: 1, bo: 0, r: 45, b: 28, hs: 45, hso: false, wi: 1, wb: 12, wr: 9, w: 1, bw: 1, br: 9, res: "l" }),
  ]);
  assert.deepEqual(pairs(cricketTiles(both)), [["Matches", "2"], ["Runs", "90"], ["Wickets", "3"], ["Highest", "45*"]], "a batter's best is their highest score, not out ahead of out");
  const bowler = careerOf([row({ wi: 1, wb: 12, wr: 14, w: 1, bw: 1, br: 14 })]);
  assert.deepEqual(pairs(cricketTiles(bowler)), [["Match", "1"], ["Runs", "0"], ["Wicket", "1"], ["Best", "1/14"]], "someone who only bowled: their best bowling");
  const fielder = careerOf([row({ c: 2 })]);
  assert.deepEqual(pairs(cricketTiles(fielder)), [["Match", "1"], ["Runs", "0"], ["Wickets", "0"]], "neither batted nor bowled: three tiles");
});

test("empty, and a row said whole", () => {
  const none = { games: 0, people: 0, medals: 0, streakWeeks: 0 };
  assert.equal(glanceEmpty(none, null), true);
  assert.equal(glanceEmpty(null, null), false, "not known yet is not empty");
  assert.equal(glanceEmpty({ ...none, medals: 1 }, null), false, "a tool medal alone is something");
  assert.equal(glanceEmpty(none, careerOf([row({ bi: 1, r: 3, b: 4, hs: 3 })])), false, "a counted match alone is something");
  assert.equal(rowLabel(GLANCE_COPY.playLabel, playTiles({ games: 12, people: 34, medals: 7, streakWeeks: 0 }) ?? [], GLANCE_COPY.playOpen), "On TapTurf: 12 Games, 34 Turfers, 7 Medals. Open Passport");
  assert.equal(rowLabel(GLANCE_COPY.playLabel, playTiles({ games: 1, people: 2, medals: 0, streakWeeks: 3 }) ?? [], GLANCE_COPY.playOpen), "On TapTurf: 1 Game, 2 Turfers, 0 Medals, 3 week streak. Open Passport", "the short label is said in full");
  assert.ok(Math.max(...(playTiles({ games: 1, people: 2, medals: 0, streakWeeks: 3 }) ?? []).map((t) => t.label.length)) <= 9, "every label fits a quarter of a narrow card");
});

test("the words: plain, a source on the cricket row, never book or a made-up hurry", () => {
  assert.equal(GLANCE_COPY.cricketSource, "Scored on TapTurf");
  for (const s of Object.values(GLANCE_COPY)) {
    assert.doesNotMatch(s, /book/i, s);
    assert.doesNotMatch(s, /!|hurry|—|–/, s);
  }
});
