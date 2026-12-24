import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { derive, type Match } from "./scoring";
import { HIGHLIGHTS_MAX_MS, highlightsMs, matchReel } from "./matchReel";
import { commentaryFor, outLine } from "./commentary";

// The same real box match as overReel's test, with made-up names, teams and venue (its numbers as scored).
const match = JSON.parse(readFileSync(join(process.cwd(), "lib/cricket/overReel.fixture.json"), "utf8")) as Match;

test("the highlights hold every wicket and six of both innings, in order, and the finish", () => {
  const r = matchReel(match)!;
  const v = derive(match);
  assert.equal(r.innings.length, 2);
  for (const inn of r.innings) {
    const real = v.innings[inn.index];
    const wickets = real.byOver.flatMap((o) => o.balls).filter((b) => b.tone === "wicket").length;
    const sixes = real.byOver.flatMap((o) => o.balls).filter((b) => b.tone === "six").length;
    assert.equal(inn.moments.filter((m) => m.wicket).length, wickets, `innings ${inn.index} wickets`);
    assert.equal(inn.moments.filter((m) => m.runs >= 6).length, sixes, `innings ${inn.index} sixes`);
    // In the order they happened.
    const events = inn.moments.map((m) => m.event);
    assert.deepEqual(events, [...events].sort((a, b) => a - b));
    // The score after each is the scorecard's.
    for (const m of inn.moments) assert.equal(m.after.runs - m.before.runs, m.total);
    assert.ok(inn.moments.filter((m) => m.replay).length <= 3);
  }
  // The fifty is a milestone with a replay; the chase's last ball wins it, and has one too.
  const fifty = r.innings[0].moments.find((m) => m.why === "milestone")!;
  assert.equal(fifty.milestone, "Vikram Shinde reaches 50 off 17 balls");
  assert.ok(fifty.replay);
  const last = r.innings[1].moments[r.innings[1].moments.length - 1];
  assert.equal(last.why, "winning");
  assert.ok(last.replay);
  assert.equal(last.after.runs, r.innings[1].target);
});

test("the chase says what was needed before each ball, from the scorecard's target", () => {
  const r = matchReel(match)!;
  const chase = r.innings[1];
  assert.equal(chase.target, r.innings[0].total.runs + 1);
  for (const m of chase.moments) {
    assert.ok(m.need);
    assert.equal(m.need!.runs, chase.target! - m.before.runs);
  }
  assert.equal(r.innings[0].moments.every((m) => m.need === null), true);
});

test("the cards are the scorecard's: totals, top batters and bowlers, the result and player of the match", () => {
  const r = matchReel(match)!;
  const v = derive(match);
  r.innings.forEach((inn) => {
    assert.equal(inn.total.runs, v.innings[inn.index].runs);
    assert.ok(inn.batters.length > 0 && inn.batters.length <= 3);
    assert.ok(inn.batters[0].runs >= (inn.batters[1]?.runs ?? 0));
    assert.ok(inn.bowlers.length > 0 && inn.bowlers.length <= 2);
  });
  assert.equal(r.innings[0].batters[0].name, "Vikram Shinde");
  assert.equal(r.result, v.result?.text);
  assert.equal(r.potm?.name, v.awards.potm?.name);
});

test("never past five minutes: fours give way first, and wickets and the finish always stay", () => {
  const r = matchReel(match)!;
  assert.ok(highlightsMs(r) <= HIGHLIGHTS_MAX_MS);
  // A tighter cap: the fours go first, then the earliest sixes; every wicket, milestone and the finish stay.
  const full = r.innings.flatMap((i) => i.moments);
  const tight = matchReel(match, 150_000)!;
  const kept = tight.innings.flatMap((i) => i.moments);
  assert.ok(highlightsMs(tight) <= 150_000 || kept.every((m) => m.why !== "four" && m.why !== "six"));
  assert.ok(kept.length < full.length);
  assert.equal(kept.filter((m) => m.why === "four").length, 0, "fours give way first");
  for (const m of full.filter((x) => x.wicket || x.why === "milestone" || x.why === "winning" || x.why === "finish")) assert.ok(kept.some((k2) => k2.event === m.event), `${m.label} kept`);
  // The sixes that stay are the latest ones.
  const sixesFull = full.filter((m) => m.why === "six").map((m) => m.event);
  const sixesKept = kept.filter((m) => m.why === "six").map((m) => m.event);
  assert.deepEqual(sixesKept, sixesKept.length ? sixesFull.slice(-sixesKept.length) : []);
  assert.equal(matchReel({ ...match, events: [] }), null);
});

test("the charts are the scorecard's: runs and wickets by over, and the worm", () => {
  const r = matchReel(match)!;
  const v = derive(match);
  r.innings.forEach((inn) => {
    const real = v.innings[inn.index];
    assert.deepEqual(inn.overs, real.byOver.map((o) => ({ runs: o.runs, wickets: o.wickets })));
    assert.equal(inn.overs.reduce((n, o) => n + o.runs, 0), inn.total.runs);
    assert.equal(inn.worm[inn.worm.length - 1].runs, inn.total.runs);
  });
});

test("the commentary only says what the scorecard says: its names and numbers", () => {
  const r = matchReel(match)!;
  for (const inn of r.innings)
    for (const m of inn.moments) {
      const line = commentaryFor(m, inn.batting.name);
      assert.ok(line.length > 0 && line.length < 160, line);
      // Every number in the line is one of the moment's own.
      const allowed = new Set<number>([outLine(m).runs, outLine(m).balls, m.strikerStats.after.runs, m.strikerStats.after.balls, m.strikerStats.after.sixes, m.strikerLine.runs, m.strikerLine.balls, m.bowlerLine.wickets, m.total, 50, 100, 17]);
      if (m.need) {
        allowed.add(Math.max(0, m.need.runs - m.total));
        allowed.add(Math.max(0, m.need.balls - (m.legal ? 1 : 0)));
      }
      for (const n of (line.match(/\d+/g) ?? []).map(Number)) assert.ok(allowed.has(n), `${n} in "${line}"`);
      assert.ok(line.includes(m.striker) || line.includes(m.bowler) || line.includes(inn.batting.name), line);
      assert.doesNotMatch(line, /\b(km\/h|mph|nervous|pressure|angry|happy)\b/i);
    }
  const win = r.innings[1].moments[r.innings[1].moments.length - 1];
  assert.match(commentaryFor(win, r.innings[1].batting.name), /win with 1 ball to spare!$/);
  const fifty = r.innings[0].moments.find((m) => m.why === "milestone")!;
  assert.match(commentaryFor(fifty, r.innings[0].batting.name), /^Vikram Shinde reaches 50 off 17 balls! \d+ sixes in it\.$/);
  const caught = r.innings[0].moments.find((m) => m.wicket?.kind === "caught")!;
  assert.match(commentaryFor(caught, r.innings[0].batting.name), new RegExp(`holds on! Gone for ${caught.strikerLine.runs} \\(${caught.strikerLine.balls}\\)`));
});

test("a run out names the batter who was out, with that batter's own score", () => {
  const r = matchReel(match)!;
  const ro = r.innings.flatMap((i) => i.moments).find((m) => m.wicket?.kind === "runOut")!;
  const line = commentaryFor(ro, "");
  assert.ok(line.startsWith(`Run out! ${ro.wicket!.out} goes for`));
  const own = ro.wicket!.out === ro.nonStriker && ro.wicket!.out !== ro.striker ? ro.nonStrikerLine : ro.strikerLine;
  assert.ok(line.includes(`${own.runs} (${own.balls})`));
});
