// The football Mini's story (lib/minis/boardStory.ts): from the board's own timeline, only what it saved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBoard, deriveBoard, newBoard } from "../board";
import type { Board, BoardEvent } from "../board/types";
import { boardStory, footballKind } from "./boardStory";

function played(events: object[], rules?: object): Board {
  let b = newBoard("football", { teamA: "Red Lions", teamB: "Blue Sharks", rules } as never, { id: "t1", now: 1_000_000 });
  let at = 1_000_000;
  for (const e of events) b = applyBoard(b, { ...e, at: (at += 180_000) } as BoardEvent);
  return b;
}

test("a finished match: title, each goal and card in order, the half, the result, the end", () => {
  const b = played([{ type: "clock", run: true }, { type: "point", side: "a", player: "Arjun" }, { type: "card", side: "b", color: "yellow", player: "Kabir" }, { type: "point", side: "b" }, { type: "period" }, { type: "point", side: "a" }, { type: "end" }], { cards: true });
  const s = boardStory(b, { sample: true })!;
  assert.deepEqual(s.steps.map((x) => x.kind), ["title", "goal", "card", "goal", "period", "goal", "result", "outro"]);
  const goals = s.steps.filter((x) => x.kind === "goal").map((x) => x.data);
  assert.deepEqual(goals.map((g) => g.line), ["Goal! Arjun", "Goal! Blue Sharks", "Goal! Red Lions"], "the board's words: a name only where one was typed");
  assert.deepEqual(goals.map((g) => g.after), [{ a: 1, b: 0 }, { a: 1, b: 1 }, { a: 2, b: 1 }]);
  assert.deepEqual(goals.map((g) => g.before), [{ a: 0, b: 0 }, { a: 1, b: 0 }, { a: 1, b: 1 }]);
  assert.equal(s.steps.find((x) => x.kind === "card")!.data.color, "yellow");
  const r = s.steps.find((x) => x.kind === "result")!.data;
  assert.equal(r.resultText, "Red Lions won 2-1");
  assert.equal(r.winner, "a");
  assert.equal(r.match.sample, true);
  assert.equal(s.totalMs, s.steps.reduce((n, x) => n + x.ms, 0));
  assert.ok(s.steps.every((x) => x.cues.every((q) => q.at >= 0 && q.at < x.ms)), "every sound inside its scene");
});

test("nothing for a match still going, or another sport", () => {
  assert.equal(boardStory(played([{ type: "point", side: "a" }])), null);
  const bb = newBoard("basketball", { teamA: "A", teamB: "B" } as never, { id: "t2", now: 1 });
  assert.equal(boardStory(bb), null);
});

test("cards a match did not keep are not shown; the bottom line names the halves", () => {
  const b = played([{ type: "card", side: "b", color: "red" }, { type: "end" }]);
  assert.ok(!boardStory(b)!.steps.some((x) => x.kind === "card"));
  assert.equal(footballKind("Football", { halves: 2, halfMinutes: 20, cards: false, penalties: false, shootoutKicks: 5 }), "FOOTBALL, 2 X 20 MIN");
  assert.equal(footballKind("Football", { halves: 1, halfMinutes: 25, cards: false, penalties: false, shootoutKicks: 5 }), "FOOTBALL, ONE HALF OF 25 MIN");
});

test("padel: a rally for each game, a break said where the board said it, each set, then the result", () => {
  let b = newBoard("padel", { teamA: "Asha / Ravi", teamB: "Kiran / Neha" } as never, { id: "p1", now: 1_000_000 });
  let at = 1_000_000;
  const ev = (e: object) => (b = applyBoard(b, { ...e, at: (at += 40_000) } as BoardEvent));
  ev({ type: "serve", side: "a" });
  const game = (w: "a" | "b") => { ev({ type: "point", side: w === "a" ? "b" : "a" }); for (let i = 0; i < 4; i++) ev({ type: "point", side: w }); };
  for (const w of ["a", "b", "a", "a", "b", "a", "b", "a", "a", "b", "a", "b", "a", "a", "b", "a", "a", "a"] as const) game(w);
  const s = boardStory(b, { sample: true })!;
  assert.ok(s, "a finished padel match has a Mini");
  const kinds = s.steps.map((x) => x.kind);
  assert.equal(kinds[0], "title");
  assert.deepEqual(kinds.slice(-2), ["result", "outro"]);
  assert.equal(kinds.filter((k) => k === "setWon").length, 1, "the first set's celebration; the second is the match");
  const rallies = s.steps.filter((x) => x.kind === "rally");
  assert.equal(rallies.length, 17, "every game but the one that won set 1, which has its celebration");
  assert.ok(rallies.slice(0, -1).every((r) => /^Game to /.test(r.data.line!)), "each rally is the board's own line");
  assert.equal(rallies.at(-1)!.data.line, "Match to Asha / Ravi, 6-3, 6-3", "the last game, in the board's words");
  assert.ok(rallies.some((r) => r.data.brk) && rallies.every((r) => r.data.brk === /break of serve/.test(r.data.line!)), "a break only where the board says so");
  const res = s.steps.find((x) => x.kind === "result")!.data;
  assert.equal(res.final, "6-3  6-3");
  assert.deepEqual(res.after, { a: 2, b: 0 });
  assert.match(res.match.kindLine, /^PADEL DOUBLES, BEST OF 3 SETS, STAR POINT$/);
});

test("badminton, pickleball, tennis and table tennis: every score shown is one the board had, ending in its result", () => {
  for (const sport of ["badminton", "pickleball", "tennis", "table-tennis"] as const) {
    let b = newBoard(sport, { teamA: "Asha", teamB: "Ravi" } as never, { id: "s1", now: 1_000_000 });
    let at = 1_000_000;
    const ev = (e: object) => (b = applyBoard(b, { ...e, at: (at += 20_000) } as BoardEvent));
    ev({ type: "serve", side: "a" });
    for (let n = 0; n < 800 && !boardStory(b); n++) ev({ type: "point", side: n % 7 < 4 ? "a" : "b" });
    const s = boardStory(b)!;
    assert.ok(s, `${sport}: a finished match has a Mini`);
    const had = new Set(deriveBoard(b).timeline.map((l) => l.score));
    const key = (x: { a: number; b: number }) => `${x.a}-${x.b}`;
    for (const st of s.steps.filter((x) => x.kind === "run" || x.kind === "rally" || x.kind === "setWon")) {
      assert.ok(had.has(key(st.data.after!)), `${sport}: ${key(st.data.after!)} is a score the board had`);
      for (const q of st.data.seq ?? []) assert.ok(had.has(key(q)), `${sport}: the run's ${key(q)} too`);
    }
    assert.deepEqual(s.steps.slice(-2).map((x) => x.kind), ["result", "outro"]);
    assert.equal(s.steps.at(-2)!.data.resultText, deriveBoard(b).result!.text, `${sport}: the result in the board's words`);
    assert.ok(s.steps.every((x) => x.cues.every((q) => q.at >= 0 && q.at < x.ms)), `${sport}: every sound inside its scene`);
  }
});
