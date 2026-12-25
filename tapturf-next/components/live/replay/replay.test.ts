/**
 * TapTurf Replay's pure parts: the ball does what the scorecard says (a six reaches the net on the full, from the
 * bowler's hand), and the strip either side of the ball is the scorecard's own (scores, lines, this over, a free hit).
 * The match is the anonymised real box match of lib/cricket/overReel.fixture.json.
 */
import assert from "node:assert/strict";
import test from "node:test";

import fixture from "../../../lib/cricket/overReel.fixture.json";
import { matchReel } from "../../../lib/cricket/matchReel";
import type { Match } from "../../../lib/cricket/scoring";
import { solveDelivery } from "./ball";
import { replayInputFor } from "./input";

const match = fixture as unknown as Match;

test("a six's flight: out of the hand, pitches where planned, meets the bat, reaches the net on the full", () => {
  const box = { halfX: 11, halfZ: 17, netH: 9 };
  const f = solveDelivery({ kind: "tennis", releaseAt: 1, releaseP: { x: 0.4, y: 2.1, z: -7.7 }, speed: 23, pitchP: { x: 0.06, y: 0, z: 5.9 }, shot: { kind: "loft", target: { x: 1.6, y: 6.3, z: -16.7 }, speed: 31 }, contactZ: 7.27, box });
  const kinds = f.events.map((e) => e.kind);
  assert.deepEqual(kinds.slice(0, 4), ["release", "pitch", "bat", "net"]);
  const pitch = f.events[1].p;
  assert.ok(Math.abs(pitch.z - 5.9) < 0.05 && Math.abs(pitch.x - 0.06) < 0.05, `pitched at ${pitch.x}, ${pitch.z}`);
  const net = f.events[3].p;
  assert.ok(Math.abs(net.z) > box.halfZ - 0.6, "hits the back net");
  assert.ok(net.y > 3, "on the full, high up the net");
  // Nothing touched the ground between the bat and the net.
  for (let t = f.contact + 0.01; t < (f.impact ?? 0); t += 0.01) assert.ok(f.at(t).p.y > 0.1);
  // It never leaves the box.
  for (let t = f.release; t < f.end; t += 0.05) {
    const p = f.at(t).p;
    assert.ok(Math.abs(p.x) <= box.halfX + 0.5 && Math.abs(p.z) <= box.halfZ + 0.5, `inside at ${t}`);
  }
  // The same plan is the same flight: a preview and the export are the same frames.
  const g = solveDelivery({ kind: "tennis", releaseAt: 1, releaseP: { x: 0.4, y: 2.1, z: -7.7 }, speed: 23, pitchP: { x: 0.06, y: 0, z: 5.9 }, shot: { kind: "loft", target: { x: 1.6, y: 6.3, z: -16.7 }, speed: 31 }, contactZ: 7.27, box });
  assert.deepEqual(g.at(2.2).p, f.at(2.2).p);
});

test("the strip either side of a ball is the scorecard's: score, lines, this over, a free hit after a no-ball", () => {
  const reel = matchReel(match)!;
  const m = reel.innings[0].moments.find((x) => x.label === "0.2")!;
  const inp = replayInputFor(match, reel, m, { width: 1080, height: 1920, colors: { a: "#1f5fbf", b: "#e8742a" } });
  const { before, after } = inp.ball;
  assert.deepEqual(before.score, { runs: 4, wickets: 0, overs: "0.1" });
  assert.deepEqual(after.score, { runs: 10, wickets: 0, overs: "0.2" });
  assert.equal(before.striker.runs, 0);
  assert.equal(before.striker.balls, 2);
  assert.equal(after.striker.runs, 6);
  assert.equal(after.striker.balls, 3);
  assert.deepEqual([before.bowler.runs, before.bowler.wickets, before.bowler.overs], [4, 0, "0.1"]);
  assert.deepEqual([after.bowler.runs, after.bowler.wickets, after.bowler.overs], [10, 0, "0.2"]);
  assert.deepEqual(before.over, ["Wd", "Wd", "•", "Wd", "Nb"]);
  assert.deepEqual(after.over, ["Wd", "Wd", "•", "Wd", "Nb", "6"]);
  assert.equal(before.freeHit, true, "the ball before was a no-ball and the match plays free hits");
  assert.equal(inp.ball.runs, 6);
  assert.equal(inp.ball.striker, m.striker);
  assert.equal(inp.ball.bowler, m.bowler);
  // The players are the scorecard's two sides.
  assert.ok(inp.batting.players.includes(m.striker) && inp.batting.players.includes(m.nonStriker));
  assert.ok(inp.bowling.players.includes(m.bowler));
});

test("no free hit on a ball after a legal delivery", () => {
  const reel = matchReel(match)!;
  const m = reel.innings[0].moments.find((x) => x.label === "0.4")!;
  const inp = replayInputFor(match, reel, m, { width: 1080, height: 1920, colors: { a: "#1f5fbf", b: "#e8742a" } });
  assert.equal(inp.ball.before.freeHit, false);
});
