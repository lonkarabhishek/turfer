// Run with: npm run test:tournament
import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedLegs, allowedPlayoffs, byesIn, circleRounds, eachChoices, eachOf, eachOk, eachRounds, fixtureCount, legsOf, makeFixtures, playoffPart, PLAYOFF_NAMES, snapEach } from "./fixtures";
import { MAX_EACH, MAX_FIXTURES, MAX_ROUND, type Settings } from "./types";

const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const pairKey = (a: number, b: number) => [a, b].sort((x, y) => x - y).join("-");
const league = (over: Partial<Settings> = {}) => ({ format: "league" as const, legs: 1 as const, matches: 0, playoffs: "none" as const, ...over });

for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]) {
  test(`circle method, ${n} teams: every pair once, nobody twice in a round`, () => {
    const rounds = circleRounds(ids(n));
    assert.equal(rounds.length, n % 2 ? n : n - 1, "rounds");
    const seen = new Map<string, number>();
    for (const r of rounds) {
      const playing = r.flatMap((p) => [p.home, p.away]);
      assert.equal(new Set(playing).size, playing.length, "nobody plays twice in a round");
      assert.equal(r.length, Math.floor(n / 2), "every team that can play does");
      for (const p of r) {
        assert.notEqual(p.home, p.away);
        seen.set(pairKey(p.home, p.away), (seen.get(pairKey(p.home, p.away)) ?? 0) + 1);
      }
    }
    assert.equal(seen.size, (n * (n - 1)) / 2, "every pair meets");
    assert.ok([...seen.values()].every((c) => c === 1), "exactly once");
  });
}

test("odd teams: each has exactly one bye, one a round", () => {
  for (const n of [3, 5, 7, 9]) {
    const fx = makeFixtures(league(), ids(n));
    const rounds = [...new Set(fx.map((f) => f.round))];
    assert.equal(rounds.length, n);
    const byes = rounds.flatMap((r) => byesIn(fx, r, ids(n)));
    assert.equal(byes.length, n, `${n}: one bye a round`);
    assert.deepEqual([...byes].sort((a, b) => a - b), ids(n), `${n}: each team once`);
  }
  // Even: nobody sits out.
  const fx = makeFixtures(league(), ids(6));
  assert.deepEqual([1, 2, 3, 4, 5].flatMap((r) => byesIn(fx, r, ids(6))), []);
  assert.deepEqual(byesIn(fx, 42, ids(6)), [], "a round with no matches has no byes");
});

test("home and away stay roughly even", () => {
  for (const n of [4, 5, 6, 8, 10, 16]) {
    const fx = makeFixtures(league(), ids(n));
    const home = new Map<number, number>();
    for (const f of fx) home.set(f.home!, (home.get(f.home!) ?? 0) + 1);
    const games = n - 1;
    for (const id of ids(n)) {
      const h = home.get(id) ?? 0;
      assert.ok(Math.abs(h - games / 2) <= Math.ceil(games / 2), `${n} teams, team ${id}: ${h} first of ${games}`);
    }
  }
});

test("a second leg plays every pairing again, home and away swapped", () => {
  const fx = makeFixtures(league({ legs: 2 }), ids(4));
  assert.equal(fx.length, 12);
  const first = fx.filter((f) => f.round <= 3);
  const second = fx.filter((f) => f.round > 3);
  assert.equal(second.length, 6);
  for (const f of first) assert.ok(second.some((g) => g.home === f.away && g.away === f.home), "swapped");
  assert.deepEqual([...new Set(fx.map((f) => f.round))], [1, 2, 3, 4, 5, 6]);
});

test("numbered from 1 in order, nothing filled in", () => {
  const fx = makeFixtures(league({ playoffs: "semis" }), ids(5));
  assert.deepEqual(fx.map((f) => f.id), ids(fx.length));
  assert.deepEqual(fx.map((f) => f.seq), fx.map((_, i) => i));
  assert.ok(fx.every((f) => f.result === null && f.day === null && f.time === null));
  // Rounds never go back.
  assert.ok(fx.every((f, i) => i === 0 || f.round >= fx[i - 1].round));
});

test("league + top-4 playoffs: two semis then a final, teams left for the table", () => {
  const fx = makeFixtures(league({ playoffs: "semis" }), ids(5));
  assert.equal(fx.filter((f) => f.stage === "league").length, 10);
  const po = fx.filter((f) => f.stage !== "league");
  assert.deepEqual(po.map((f) => [f.stage, f.slot, f.round, f.home, f.away]), [
    ["semi", "s1", 6, null, null],
    ["semi", "s2", 6, null, null],
    ["final", "f", 7, null, null],
  ]);
  const top2 = makeFixtures(league({ playoffs: "final" }), ids(6)).filter((f) => f.stage !== "league");
  assert.deepEqual(top2.map((f) => [f.stage, f.slot, f.round]), [["final", "f", 6]]);
});

test("playoffs need enough teams", () => {
  assert.deepEqual(allowedPlayoffs({ format: "league" }, 3), ["none", "final"]);
  assert.deepEqual(allowedPlayoffs({ format: "league" }, 4), ["none", "final", "semis", "ipl"]);
  assert.deepEqual(allowedPlayoffs({ format: "tri" }, 3), ["none", "final"]);
  assert.deepEqual(allowedPlayoffs({ format: "bilateral" }, 2), ["none"]);
  // Semis asked for three teams: left out, the league stands.
  const fx = makeFixtures(league({ playoffs: "semis" }), ids(3));
  assert.equal(fx.filter((f) => f.stage !== "league").length, 0);
});

test("tri-series: three matches (six home and away), a final if asked", () => {
  const tri = (over: Partial<Settings>) => makeFixtures({ format: "tri", legs: 1, matches: 0, playoffs: "none", ...over }, ids(3));
  assert.equal(tri({}).length, 3);
  assert.equal(tri({ legs: 2 }).length, 6);
  const withFinal = tri({ playoffs: "final" });
  assert.equal(withFinal.length, 4);
  assert.equal(withFinal[3].stage, "final");
});

test("bilateral series: the matches in order, taking turns", () => {
  const fx = makeFixtures({ format: "bilateral", legs: 1, matches: 5, playoffs: "semis" }, [1, 2]);
  assert.equal(fx.length, 5, "playoffs ignored");
  assert.deepEqual(fx.map((f) => [f.round, f.home, f.away]), [[1, 1, 2], [2, 2, 1], [3, 1, 2], [4, 2, 1], [5, 1, 2]]);
  assert.equal(makeFixtures({ format: "bilateral", legs: 1, matches: 40, playoffs: "none" }, [1, 2]).length, 9, "at most 9");
  assert.equal(makeFixtures({ format: "bilateral", legs: 1, matches: 0, playoffs: "none" }, [1, 2]).length, 1, "at least 1");
  assert.deepEqual(makeFixtures({ format: "bilateral", legs: 1, matches: 3, playoffs: "none" }, [1]), [], "two teams needed");
});

test("fixture counts for the setup screen", () => {
  assert.deepEqual(fixtureCount(league({ playoffs: "semis" }), 5), { league: 10, playoffs: 3 });
  assert.deepEqual(fixtureCount(league({ legs: 2 }), 16), { league: 240, playoffs: 0 });
  assert.deepEqual(fixtureCount(league({ playoffs: "final" }), 8), { league: 28, playoffs: 1 });
});

test("a tri-series goes round up to four times: 3, 6, 9 or 12 league matches, then the final for the top two", () => {
  const tri = (legs: 1 | 2 | 3 | 4, playoffs: "none" | "final" = "final") => makeFixtures({ format: "tri", legs, matches: 0, playoffs }, ids(3));
  for (const legs of [1, 2, 3, 4] as const) {
    const fx = tri(legs);
    const lg = fx.filter((f) => f.stage === "league");
    assert.equal(lg.length, 3 * legs, `${legs} times round`);
    const met = new Map<string, number>();
    for (const f of lg) met.set(pairKey(f.home!, f.away!), (met.get(pairKey(f.home!, f.away!)) ?? 0) + 1);
    assert.deepEqual([...met.values()], [legs, legs, legs], "every pair meets that many times");
    // One match a round, so nobody plays twice in a round, and the ids run in playing order.
    assert.deepEqual(lg.map((f) => f.round), Array.from({ length: 3 * legs }, (_, i) => i + 1));
    assert.deepEqual(fx.map((f) => f.id), Array.from({ length: fx.length }, (_, i) => i + 1));
    const po = fx.filter((f) => f.stage !== "league");
    assert.deepEqual(po.map((f) => [f.stage, f.slot, f.round, f.home, f.away]), [["final", "f", 3 * legs + 1, null, null]], "one final, its teams to come from the table");
    assert.deepEqual(fixtureCount({ format: "tri", legs, matches: 0, playoffs: "final" }, 3), { league: 3 * legs, playoffs: 1 });
  }
  assert.equal(tri(2, "none").length, 6, "no final when it is turned off");
  // Each time round, the pair swap who is listed first.
  const four = tri(4, "none");
  const first = four.slice(0, 3).map((f) => [f.home, f.away]);
  assert.deepEqual(four.slice(3, 6).map((f) => [f.away, f.home]), first);
  assert.deepEqual(four.slice(6, 9).map((f) => [f.home, f.away]), first);
  assert.deepEqual(four.slice(9, 12).map((f) => [f.away, f.home]), first);
});

test("only a tri-series goes round three or four times: a league asked for more plays once", () => {
  assert.deepEqual(allowedLegs("tri"), [1, 2, 3, 4]);
  assert.deepEqual(allowedLegs("league"), [1, 2]);
  assert.deepEqual(allowedLegs("bilateral"), [1]);
  assert.equal(legsOf({ format: "league", legs: 3 }), 1);
  assert.equal(legsOf({ format: "league", legs: 2 }), 2);
  assert.equal(legsOf({ format: "tri", legs: 4 }), 4);
  assert.equal(makeFixtures(league({ legs: 4 }), ids(4)).length, 6);
  // The most a league can make stays far under the 300 a tournament holds.
  assert.equal(makeFixtures(league({ legs: 2, playoffs: "ipl" }), ids(16)).length, 244);
});

test("the IPL's playoffs: Qualifier 1, Eliminator, Qualifier 2 and the final, after the league", () => {
  const fx = makeFixtures(league({ playoffs: "ipl" }), ids(5));
  assert.equal(fx.filter((f) => f.stage === "league").length, 10);
  const po = fx.filter((f) => f.stage !== "league");
  assert.deepEqual(po.map((f) => [f.stage, f.slot, f.round, f.home, f.away]), [
    ["semi", "s1", 6, null, null],
    ["semi", "s2", 6, null, null],
    ["semi", null, 7, null, null],
    ["final", "f", 8, null, null],
  ]);
  assert.deepEqual(po.map((f) => PLAYOFF_NAMES[playoffPart(f, "ipl")!]), ["Qualifier 1", "Eliminator", "Qualifier 2", "Final"]);
  assert.deepEqual(fixtureCount(league({ playoffs: "ipl" }), 5), { league: 10, playoffs: 4 });
  // Three teams cannot play them: left out, the league stands.
  assert.ok(makeFixtures(league({ playoffs: "ipl" }), ids(3)).every((f) => f.stage === "league"));
  assert.ok(!allowedPlayoffs({ format: "tri" }, 3).includes("ipl"));
  // The same fixtures without the IPL's setting are plain semi-finals; a league match is no playoff.
  assert.deepEqual(po.map((f) => playoffPart(f, "semis")), ["sf1", "sf2", "sf1", "final"]);
  assert.equal(playoffPart(fx[0], "ipl"), null);
});

test("matches per team: a whole number, an even total, at most four times round", () => {
  // The site owner, 4 Dec 2026: "say i want 4 matches per team before playoffs".
  assert.deepEqual(eachChoices(5), [2, 4, 6, 8, 10, 12, 14, 16]);
  assert.deepEqual(eachChoices(4), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(eachChoices(16).at(-1), MAX_EACH);
  assert.deepEqual(eachChoices(2), []);
  for (const bad of [0, -2, 2.5, "4", null, undefined, 31]) assert.equal(eachOk(8, bad), false);
  assert.equal(eachOk(5, 3), false);
  assert.equal(eachOk(8, 4), true);
  assert.equal(snapEach(5, 3), 4);
  assert.equal(snapEach(5, 1), 2);
  assert.equal(snapEach(6, 3), 3);
  assert.equal(snapEach(4, 40), 12);
  assert.equal(snapEach(2, 3), null);
  assert.equal(eachOf({ format: "league", legs: 1, each: 4 }, 8), 4);
  assert.equal(eachOf({ format: "league", legs: 2 }, 8), 14);
  assert.equal(eachOf({ format: "league", legs: 1, each: 3 }, 5), 4);
  assert.equal(eachOf({ format: "tri", legs: 3, each: 4 }, 3), 6);
});

for (let n = 3; n <= 16; n++) {
  test(`matches per team, ${n} teams: every team plays exactly that many, nobody twice in a round, no pair far more often than another`, () => {
    for (const k of eachChoices(n)) {
      const rounds = eachRounds(ids(n), k);
      const played = new Map<number, number>();
      const first = new Map<number, number>();
      const met = new Map<string, number>();
      for (const pairs of rounds) {
        assert.ok(pairs.length > 0, `${n} teams, ${k} each: no empty round`);
        const seen = new Set<number>();
        for (const p of pairs) {
          assert.notEqual(p.home, p.away);
          assert.ok(!seen.has(p.home) && !seen.has(p.away), `${n} teams, ${k} each: a team twice in a round`);
          seen.add(p.home).add(p.away);
          played.set(p.home, (played.get(p.home) ?? 0) + 1);
          played.set(p.away, (played.get(p.away) ?? 0) + 1);
          first.set(p.home, (first.get(p.home) ?? 0) + 1);
          met.set(pairKey(p.home, p.away), (met.get(pairKey(p.home, p.away)) ?? 0) + 1);
        }
      }
      for (const id of ids(n)) assert.equal(played.get(id), k, `${n} teams, ${k} each: team ${id}`);
      // No pair meets more than one time more often than any other pair.
      const counts = ids(n).flatMap((a) => ids(n).filter((b) => b > a).map((b) => met.get(pairKey(a, b)) ?? 0));
      assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, `${n} teams, ${k} each: pairs`);
      // Nobody is listed first in nearly all of their matches.
      for (const id of ids(n)) assert.ok(Math.abs((first.get(id) ?? 0) * 2 - k) <= Math.max(2, Math.ceil(k / 2)), `${n} teams, ${k} each: team ${id} listed first ${first.get(id) ?? 0} times`);
      const made = makeFixtures(league({ each: k, playoffs: n >= 4 ? "ipl" : "final" }), ids(n));
      assert.equal(made.filter((f) => f.stage === "league").length, (n * k) / 2);
      assert.ok(made.length <= MAX_FIXTURES && Math.max(...made.map((f) => f.round)) <= MAX_ROUND);
      assert.deepEqual(made.map((f) => f.id), made.map((_, i) => i + 1));
    }
  });
}

test("matches per team: once and twice round are the fixtures they always were, and the playoffs follow the last league round", () => {
  for (const n of [3, 4, 5, 8, 9, 16]) {
    const strip = (settings: Parameters<typeof makeFixtures>[0]) => makeFixtures(settings, ids(n)).map((f) => [f.stage, f.slot, f.round, f.home, f.away]);
    assert.deepEqual(strip(league({ each: n - 1, playoffs: "final" })), strip(league({ legs: 1, playoffs: "final" })));
    assert.deepEqual(strip(league({ each: 2 * (n - 1), playoffs: "final" })), strip(league({ legs: 2, playoffs: "final" })));
  }
  // Eight teams, four matches each, then the IPL's playoffs: 16 league matches in four rounds, 20 in all.
  const made = makeFixtures(league({ each: 4, playoffs: "ipl" }), ids(8));
  assert.deepEqual(fixtureCount(league({ each: 4, playoffs: "ipl" }), 8), { league: 16, playoffs: 4 });
  assert.deepEqual([...new Set(made.filter((f) => f.stage === "league").map((f) => f.round))], [1, 2, 3, 4]);
  assert.deepEqual(made.filter((f) => f.stage !== "league").map((f) => [f.stage, f.slot, f.round]), [["semi", "s1", 5], ["semi", "s2", 5], ["semi", null, 6], ["final", "f", 7]]);
  // Five teams, two each: five matches, one a round, opening with the first two teams.
  assert.deepEqual(makeFixtures(league({ each: 2 }), ids(5)).map((f) => [f.round, f.home, f.away]), [[1, 1, 2], [2, 4, 5], [3, 2, 3], [4, 5, 1], [5, 3, 4]]);
  // A number the teams cannot all be given is not used: the times round decide, as before.
  assert.equal(makeFixtures(league({ each: 3 }), ids(5)).length, 10);
  // Only a league reads it.
  assert.equal(makeFixtures({ format: "tri", legs: 1, matches: 0, playoffs: "none", each: 4 }, ids(3)).length, 3);
});
