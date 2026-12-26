/**
 * TapTurf Minis, a whole match: every step's numbers are the scorecard's (the anonymised real match of
 * lib/cricket/overReel.fixture.json), the story runs in order and fits its length.
 */
import assert from "node:assert/strict";
import test from "node:test";

import fixture from "../cricket/overReel.fixture.json";
import { matchReel } from "../cricket/matchReel";
import type { Match } from "../cricket/scoring";
import { MINI_TARGET_MS, kindWords, matchStory } from "./story";
import { derive } from "../cricket/scoring";

const match = fixture as unknown as Match;

test("a whole match: title, both innings, every wicket, the winning ball, the result, in that order", () => {
  const st = matchStory(match)!;
  const kinds = st.steps.map((s) => s.kind);
  assert.equal(kinds[0], "title");
  assert.equal(kinds[1], "inningsCard");
  assert.equal(kinds.filter((k) => k === "inningsCard").length, 2);
  assert.ok(kinds.indexOf("summary") > 1 && kinds.indexOf("summary") < kinds.lastIndexOf("inningsCard"));
  assert.equal(kinds.at(-1), "outro");
  assert.ok(kinds.includes("victory") && kinds.indexOf("victory") < kinds.indexOf("resultCard"));
  const reel = matchReel(match)!;
  const wickets = reel.innings.flatMap((i) => i.moments).filter((m) => m.wicket).length;
  assert.equal(kinds.filter((k) => k === "walkOff").length, wickets, "every wicket is told");
  assert.ok(st.totalMs <= MINI_TARGET_MS + 15000, `${st.totalMs} ms`);
});

test("each moment's strip is that ball's: the score before and after, the batter's line, its tag", () => {
  const st = matchStory(match)!;
  const reel = matchReel(match)!;
  const moments = reel.innings.flatMap((i) => i.moments);
  for (const s of st.steps.filter((x) => x.bug)) {
    const d = s.data;
    const m = moments.find((x) => x.striker === d.batter && `${x.after.runs}/${x.after.wickets}` === d.after.score && x.after.overs === d.after.over);
    assert.ok(m, `${s.kind} ${d.after.score} ${d.after.over}`);
    assert.equal(d.before.score, `${m!.before.runs}/${m!.before.wickets}`);
    assert.equal(d.before.over, m!.before.overs);
    assert.equal(d.bowler, m!.bowler);
    assert.equal(d.ball, m!.label);
    if (d.tag === "SIX") assert.ok(m!.runs === 6 && m!.extra === "none");
    if (d.tag === "NB+6") assert.ok(m!.runs === 6 && m!.extra === "noBall");
    if (d.tag === "FOUR") assert.equal(m!.runs, 4);
    if (d.tag === "OUT") assert.ok(m!.wicket);
    if (d.out) assert.equal(d.out, m!.wicket!.out);
  }
  // The summary and the result are the innings' totals.
  const sum = st.steps.find((s) => s.kind === "summary")!.data;
  assert.equal(sum.after.score, `${reel.innings[0].total.runs}/${reel.innings[0].total.wickets}`);
  const res = st.steps.find((s) => s.kind === "resultCard")!.data;
  assert.deepEqual(res.lines, reel.innings.map((i) => `${i.batting.name.toUpperCase()}  ${i.total.runs}/${i.total.wickets} (${i.total.overs})`));
});

test("an innings' first six is always told, with the batter and the bowler introduced", () => {
  const st = matchStory(match)!;
  const reel = matchReel(match)!;
  for (const inn of reel.innings) {
    const first = inn.moments.find((m) => m.runs >= 6 && !m.wicket);
    if (!first) continue;
    const step = st.steps.find((s) => s.kind === "six" && s.from === 0 && s.data.batter === first.striker && s.data.after.over === first.after.overs);
    assert.ok(step, `innings ${inn.index + 1}: ${first.label}`);
  }
});

test("the same match always tells the same story", () => {
  assert.deepEqual(JSON.stringify(matchStory(match)), JSON.stringify(matchStory(match)));
});

test("the chase on the strip: runs and balls needed before and after each ball are the scorecard's", () => {
  const st = matchStory(match)!;
  const reel = matchReel(match)!;
  const chase = reel.innings[1];
  const target = derive(match).innings[0].runs + 1;
  assert.equal(chase.target, target);
  const second = st.steps.filter((s) => s.bug && s.data.home === chase.batting.name.toUpperCase());
  assert.ok(second.length > 5);
  const balls = (o: string) => Number(o.split(".")[0]) * 6 + Number(o.split(".")[1] ?? 0);
  for (const s of second) {
    const d = s.data;
    assert.ok(d.chase, `${s.kind} ${d.after.over}`);
    assert.deepEqual(d.chase!.before, { runs: target - Number(d.before.score.split("/")[0]), balls: chase.maxBalls - balls(d.before.over) });
    assert.deepEqual(d.chase!.after, { runs: target - Number(d.after.score.split("/")[0]), balls: Math.max(0, chase.maxBalls - balls(d.after.over)) });
  }
  // The first innings has no chase.
  assert.ok(st.steps.filter((s) => s.bug && s.data.home === reel.innings[0].batting.name.toUpperCase()).every((s) => !s.data.chase));
});

test("the match type at the very bottom: only what the scorecard saved, in the Minis' words", () => {
  assert.equal(kindWords("box-overarm"), "OVERARM BOX CRICKET");
  assert.equal(kindWords("box"), "BOX CRICKET");
  assert.equal(kindWords("open-tennis"), "OPEN GROUND  /  TENNIS BALL");
  assert.equal(kindWords("gully-proper"), "GULLY CRICKET  /  PROPER BOWLING");
  const saved = matchStory(match)!;
  const kind = matchReel(match)!.kind;
  assert.ok(saved.steps.every((s) => s.data.kindLine === (kind ? kindWords(kind) : undefined)));
  const unset = matchStory({ ...match, setup: { ...match.setup, kind: undefined } } as unknown as Match)!;
  assert.ok(unset.steps.every((s) => s.data.kindLine === undefined));
});
