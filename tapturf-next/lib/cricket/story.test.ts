// Run with: npm run test:scorer
import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, check, derive, newMatch, type BallEvent, type BallWicket, type Extra, type Match, type MatchEvent, type SetupInput } from "./scoring";
import { PROJECT_FROM_BALLS, storyOf } from "./story";

// The line at the top of a cricket score: what it says at each point of a match. The teams are scoring.test.ts's own.

const A = ["Amit", "Rahul", "Karan", "Dev", "Om", "Jay"];
const BS = ["Sameer", "Vikas", "Nikhil", "Arjun", "Ravi", "Sunny"];
const make = (over: SetupInput = {}): Match => newMatch({ teamA: "Titans", teamB: "Strikers", overs: 2, playersPerSide: 6, players: { a: A, b: BS }, ...over }, { id: "t", now: 0 });
const ball = (runs = 0, extra: Extra = "none", extraRuns = 0, wicket?: BallWicket): BallEvent => ({ type: "ball", runs, extra, extraRuns, ...(wicket ? { wicket } : {}) });
const bat = (player: string): MatchEvent => ({ type: "setBatter", player });
const bowl = (player: string): MatchEvent => ({ type: "setBowler", player });
function run(m: Match, ...events: MatchEvent[]): Match {
  for (const e of events) {
    assert.equal(check(m, e).error, null, JSON.stringify(e));
    m = apply(m, e);
  }
  return m;
}
const times = <T>(n: number, f: () => T): T[] => Array.from({ length: n }, f);
const story = (m: Match) => storyOf(derive(m));
const start = (over: SetupInput = {}) => run(make(over), bat("a1"), bat("a2"), bowl("b1"));
/** Titans 24/0 in their 2 overs (a four a ball in the first, dots in the second), then the chase is set up. */
const chaseOf = (over: SetupInput = {}) => {
  let m = run(start(over), ...times(6, () => ball(4)));
  m = run(m, bowl("b2"), ...times(6, () => ball(0)));
  return run(m, bat("b1"), bat("b2"), bowl("a1"));
};

test("before a ball and early on: who bats, then the score, and no projection from a ball or two", () => {
  const first = story(start());
  assert.deepEqual(first, { tone: "wait", main: "Titans bat first", notes: ["2 overs a side. First ball coming up."] });
  const early = story(run(start(), ball(6)));
  assert.equal(early.tone, "first");
  assert.equal(early.main, "Titans 6/0 (0.1 ov)", "one six is not a projection");
  assert.doesNotMatch(early.main, /heading/);
  assert.equal(early.notes[0], "Run rate 36.00 an over, 11 balls left.");
});

test("the first innings from an over in: the score it is heading for, the rate, the last over, wickets in hand", () => {
  const m = run(start({ overs: 4 }), ...times(6, () => ball(2)));
  assert.equal(derive(m).current.legalBalls, PROJECT_FROM_BALLS);
  const s = story(m);
  assert.equal(s.main, "Titans are heading for 48");
  assert.deepEqual(s.notes, ["At 12.00 an over, 18 balls left.", "Last over: 12 runs.", "5 wickets in hand."]);
  // A maiden, and a wicket in the over.
  const maiden = story(run(start({ overs: 4 }), ...times(6, () => ball(0))));
  assert.ok(maiden.notes.includes("Last over: a maiden."));
  const wkt = story(run(start({ overs: 4 }), ball(1), ball(0, "none", 0, { kind: "bowled" }), bat("a3"), ...times(4, () => ball(1))));
  assert.ok(wkt.notes.includes("Last over: 5 runs, 1 wicket."));
  assert.ok(wkt.notes.includes("4 wickets in hand."));
});

test("the first innings: a free hit, a batter near fifty and a stand are said", () => {
  const free = story(run(start({ overs: 4 }), ball(0, "noBall")));
  assert.equal(free.notes[0], "Free hit next ball.");
  // Amit hits the first over for six sixes, Rahul takes a single and Amit two more: 48, two short of fifty.
  let m = run(start({ overs: 6 }), ...times(6, () => ball(6)));
  m = run(m, bowl("b2"), ball(1), ball(6), ball(6));
  const s = story(m);
  assert.ok(s.notes.includes("Amit needs 2 for fifty."), s.notes.join(" | "));
  assert.ok(s.notes.includes("Partnership 49 off 9 balls."), s.notes.join(" | "));
});

test("the innings break: what the chase needs", () => {
  let m = run(start(), ...times(6, () => ball(4)));
  m = run(m, bowl("b2"), ...times(6, () => ball(0)));
  const s = story(m);
  assert.deepEqual(s, { tone: "break", main: "Strikers need 25 to win from 12 balls", notes: ["That is 12.50 an over."] });
});

test("the chase: runs from balls, the rate, what a hit would do, wickets in hand, the same stage", () => {
  const begun = story(chaseOf());
  assert.equal(begun.tone, "chase");
  assert.equal(begun.main, "Strikers need 25 runs from 12 balls");
  assert.deepEqual(begun.notes, ["Required rate 12.50 an over.", "5 sixes would do it.", "5 wickets in hand."]);
  // 13 off the first over: 12 needed from the last over.
  let m = run(chaseOf(), ball(6), ball(6), ball(1), ball(0), ball(0), ball(0));
  let s = story(m);
  assert.equal(s.main, "Strikers need 12 runs from the last over");
  assert.equal(s.notes[0], "Required rate 12.00 an over, going at 13.00.");
  assert.equal(s.notes[1], "2 sixes would do it.");
  assert.ok(s.notes.includes("Titans were 24/0 at this stage: Strikers are 11 behind."));
  // 6 needed off 5, then 2 off 1.
  m = run(m, bowl("a2"), ball(6));
  s = story(m);
  assert.equal(s.main, "Strikers need 6 runs from 5 balls");
  assert.deepEqual(s.notes.slice(0, 2), ["A six wins it.", "Required rate 7.20 an over, going at 16.29."], "one hit from winning, the hit comes first");
  m = run(m, ball(0), ball(0), ball(4), ball(0));
  s = story(m);
  assert.equal(s.main, "Strikers need 2 off the last ball");
  assert.deepEqual(s.notes.slice(0, 1), ["1 run ties it."]);
});

test("the chase: level scores, a run a ball, less than a run a ball", () => {
  // Titans 6/0 off two overs of singles: 7 to win from 12.
  let m = run(start(), ball(1), ball(1), ball(1), ball(0), ball(0), ball(0));
  m = run(m, bowl("b2"), ball(1), ball(1), ball(1), ball(0), ball(0), ball(0));
  m = run(m, bat("b1"), bat("b2"), bowl("a1"));
  assert.equal(story(m).notes[0], "Less than a run a ball.");
  m = run(m, ball(6));
  const level = story(m);
  assert.equal(level.main, "Scores level. Strikers need 1 run from 11 balls");
  assert.deepEqual(level.notes.slice(0, 2), ["Any run wins it.", "Less than a run a ball."]);
  // 12 needed from 12.
  let n = run(start(), ...times(5, () => ball(2)), ball(1));
  n = run(n, bowl("b2"), ...times(6, () => ball(0)));
  n = run(n, bat("b1"), bat("b2"), bowl("a1"));
  assert.equal(story(n).main, "Strikers need 12 runs from 12 balls");
  assert.equal(story(n).notes[0], "A run a ball.");
});

test("a finished match: the result, and the player of the match", () => {
  const m = run(chaseOf(), ball(6), ball(6), ball(6), ball(6), ball(4));
  const v = derive(m);
  assert.equal(v.status, "done");
  const s = storyOf(v);
  assert.equal(s.tone, "result");
  assert.equal(s.main, v.result?.text);
  assert.match(s.notes[0] ?? "", /^Player of the match: \w+/);
});

test("it never says who will win, and never the word book", () => {
  const all = [story(start()), story(run(start(), ball(6))), story(chaseOf()), story(run(chaseOf(), ball(6), ball(6)))];
  for (const s of all) for (const line of [s.main, ...s.notes]) assert.doesNotMatch(line, /will win|should win|favourites?|likely|book/i, line);
});
