// The football Mini's story (lib/minis/boardStory.ts): from the board's own timeline, only what it saved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBoard, newBoard } from "../board";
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
