/**
 * The Minis six from a real scorecard: the anonymised real box match (lib/cricket/overReel.fixture.json), whose
 * ball 0.2 is the six the site owner's file shows. Every value the film draws must be the scorecard's.
 */
import assert from "node:assert/strict";
import test from "node:test";

import fixture from "../cricket/overReel.fixture.json";
import { matchReel } from "../cricket/matchReel";
import type { Match } from "../cricket/scoring";
import { clubOf, miniSixOf, titleOf } from "./six";

const match = fixture as unknown as Match;

test("ball 0.2's six, as the Minis film draws it, is the scorecard's", () => {
  const reel = matchReel(match)!;
  const m = reel.innings[0].moments.find((x) => x.label === "0.2")!;
  const six = miniSixOf(reel, m);
  assert.equal(six.batter, m.striker);
  assert.equal(six.bowler, m.bowler);
  assert.deepEqual(six.before, { score: "4/0", over: "0.1", batting: "0* (2)" });
  assert.deepEqual(six.after, { score: "10/0", over: "0.2", batting: "6* (3)" });
  assert.equal(six.endLine, "6*   OFF   3   BALLS");
  assert.equal(six.home, reel.innings[0].batting.name.toUpperCase());
  assert.equal(six.away, reel.innings[0].bowling.name.toUpperCase());
});

test("the strip's short name and the tournament lines, as the file writes them", () => {
  assert.equal(clubOf("K.R.S Boys"), "KRSB");
  assert.equal(clubOf("MP Strikers"), "MPS");
  assert.equal(clubOf("Royal Challengers"), "RC");
  assert.equal(clubOf("Titans"), "TITA");
  assert.deepEqual(titleOf("Riverside Premier League S3 · Match 15"), { top: "RIVERSIDE PREMIER LEAGUE", id: "S3    /    MATCH 15" });
  assert.deepEqual(titleOf("Friendly"), { top: "FRIENDLY", id: "" });
});
