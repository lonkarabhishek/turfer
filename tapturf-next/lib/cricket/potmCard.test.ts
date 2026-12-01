// Run with: npm run test:scorer
import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, check, derive, newMatch, type BallEvent, type BallWicket, type Match, type MatchEvent, type SetupInput } from "./scoring";
import { POTM_COPY, potmCardOf } from "./potmCard";

// The Player of the Match card: what it says for a finished match. The match is scoring.test.ts's own.

const A = ["Amit", "Rahul", "Karan", "Dev", "Om", "Jay"];
const BS = ["Sameer", "Vikas", "Nikhil", "Arjun", "Ravi", "Sunny"];
const make = (over: SetupInput = {}): Match => newMatch({ teamA: "Titans", teamB: "Strikers", overs: 2, playersPerSide: 6, players: { a: A, b: BS }, ...over }, { id: "t", now: 0 });
const ball = (runs = 0, wicket?: BallWicket): BallEvent => ({ type: "ball", runs, extra: "none", extraRuns: 0, ...(wicket ? { wicket } : {}) });
const bat = (player: string): MatchEvent => ({ type: "setBatter", player });
const bowl = (player: string): MatchEvent => ({ type: "setBowler", player });
function run(m: Match, ...events: MatchEvent[]): Match {
  for (const e of events) {
    assert.equal(check(m, e).error, null, JSON.stringify(e));
    m = apply(m, e);
  }
  return m;
}
/** Titans 14/2 in 2 overs; Strikers chase it in four balls, Vikas 14* (3) after 1/5 with the ball and a catch. */
function played(over: SetupInput = {}): Match {
  let m = run(make(over), bat("a1"), bat("a2"), bowl("b1"));
  m = run(m, ball(4), ball(1), ball(0, { kind: "caught", fielder: "b2" }), bat("a3"), ball(2), ball(0), ball(1));
  m = run(m, bowl("b2"), ball(1), ball(0), ball(4), { type: "ball", runs: 0, extra: "legBye", extraRuns: 1 }, ball(0), ball(0, { kind: "bowled" }));
  return run(m, bat("b1"), bat("b2"), bowl("a1"), ball(1), ball(6), ball(4), ball(4));
}

test("a finished match: the pick, what they did, the result and both innings", () => {
  const v = derive(played({ title: "Sunday Box League", venue: "Kothrud Turf" }));
  assert.equal(v.status, "done");
  const c = potmCardOf(v);
  assert.ok(c);
  assert.equal(c.eyebrow, "PLAYER OF THE MATCH");
  assert.equal(c.name, "Vikas");
  assert.equal(c.initials, "VI");
  assert.equal(c.team, "Strikers");
  assert.deepEqual(c.stats, ["14* (3) with the bat", "1/5 with the ball", "1 catch"]);
  assert.equal(c.result, "Strikers won by 5 wickets with 8 balls left");
  assert.deepEqual(c.scores, ["Titans 14/2 (2.0 ov)", "Strikers 15/0 (0.4 ov)"]);
  assert.equal(c.title, "Sunday Box League · Kothrud Turf");
  assert.equal(c.fileName, "player-of-the-match-vikas.png");
  assert.equal(c.shareText, "Player of the match: Vikas (Strikers), 14* (3) and 1/5 and 1 catch. Strikers won by 5 wickets with 8 balls left.");
  // It is the scorecard's own pick, word for word.
  assert.equal(v.awards.potm?.text, "Vikas, 14* (3) and 1/5 and 1 catch");
  // No title or venue: none on the card.
  assert.equal(potmCardOf(derive(played()))?.title, null);
});

test("no card while the match is on, or for a name that is nobody's", () => {
  let m = run(make(), bat("a1"), bat("a2"), bowl("b1"), ball(4));
  assert.equal(potmCardOf(derive(m)), null, "not over yet");
  // Quick mode's placeholder names: the pick would be "Batter 2", so there is nothing to share.
  m = played({ players: { a: ["Batter 1", "Batter 2", "Batter 3"], b: ["Bowler 1", "Batter 2", "Bowler 3"] } });
  const v = derive(m);
  assert.equal(v.status, "done");
  assert.match(v.awards.potm?.name ?? "", /^(Batter|Bowler) \d$/);
  assert.equal(potmCardOf(v), null);
});

test("names in any script: a badge only where letters can stand in, a file name that is always safe", () => {
  const v = derive(played({ players: { a: A, b: ["Sameer", "विकास पाटील", "Nikhil"] } }));
  const c = potmCardOf(v);
  assert.ok(c);
  assert.equal(c.name, "विकास पाटील");
  assert.equal(c.initials, "", "the card draws a star instead");
  assert.equal(c.fileName, "player-of-the-match.png");
  const two = potmCardOf(derive(played({ players: { a: A, b: ["Sameer", "Vikas Patil Jr", "Nikhil"] } })));
  assert.equal(two?.initials, "VJ");
  assert.equal(two?.fileName, "player-of-the-match-vikas-patil-jr.png");
  for (const w of Object.values(POTM_COPY)) assert.doesNotMatch(w, /\bbook|[—–]/i);
});
