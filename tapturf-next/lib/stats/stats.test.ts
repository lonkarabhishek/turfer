// Run with: npm run test:stats (compiles to .test-out/stats and runs node --test)
import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, check, derive, newMatch, type BallEvent, type BallWicket, type Match, type MatchEvent } from "../cricket/scoring";
import { BANNED_COPY } from "../seo/defaults";
import { FORM_MAX, NO_NUMBERS, STATS_COPY, STAT_LINES_MAX, careerOf, careersByKind, careerTiles, dayWords, entryLine, formOf, hasCareer, heroOf, readLine, readNumbers, readStatRows, resWord, rowLine, rowTitle, scorecardHref, type StatRow } from "./career";
import { statLines } from "./lines";

/* Titans (a): Amit a1 (@amit_k), Rahul a2, Karan a3
 * Strikers (b): Sameer b1 (@sameer_s), Vikas b2 (@vikas), Nikhil b3 */
const make = (): Match => newMatch({ teamA: "Titans", teamB: "Strikers", overs: 1, playersPerSide: 3, players: { a: ["Amit", "Rahul", "Karan"], b: ["Sameer", "Vikas", "Nikhil"] } }, { id: "t1", now: 0 });

const ball = (runs = 0, wicket?: BallWicket): BallEvent => ({ type: "ball", runs, extra: "none", extraRuns: 0, ...(wicket ? { wicket } : {}) });
const bat = (player: string): MatchEvent => ({ type: "setBatter", player });
const bowl = (player: string): MatchEvent => ({ type: "setBowler", player });
const tag = (team: "a" | "b", player: string, u: string | null): MatchEvent => ({ type: "tagPlayer", team, player, tag: u ? { u } : null });

function run(m: Match, ...events: MatchEvent[]): Match {
  for (const e of events) {
    const c = check(m, e);
    assert.equal(c.error, null, `${JSON.stringify(e)} refused: ${c.error}`);
    m = apply(m, e);
  }
  return m;
}

/** Titans 13/1 in the over; Strikers 14/1 in 3 balls and win. */
const firstInnings: MatchEvent[] = [
  tag("a", "a1", "amit_k"),
  tag("b", "b1", "sameer_s"),
  tag("b", "b2", "vikas"),
  bat("a1"),
  bat("a2"),
  bowl("b1"),
  ball(4),
  ball(6),
  ball(1),
  ball(0, { kind: "caught", fielder: "b2" }),
  bat("a3"),
  ball(2),
  ball(0),
];
const chase: MatchEvent[] = [bat("b1"), bat("b2"), bowl("a1"), ball(6), ball(6), ball(0, { kind: "stumped", fielder: "a2" }), bat("b3"), ball(2)];

const finished = () => run(make(), ...firstInnings, ...chase);

test("a finished match gives each tagged player the scorecard's own numbers", () => {
  const view = derive(finished());
  assert.equal(view.status, "done");
  assert.equal(view.result?.winner, "b");
  const lines = statLines(view);
  assert.deepEqual(lines.map((l) => l.u).sort(), ["amit_k", "sameer_s", "vikas"]);
  const by = new Map(lines.map((l) => [l.u, l]));

  const amit = by.get("amit_k")!;
  assert.deepEqual({ team: amit.team, vs: amit.vs, res: amit.res }, { team: "Titans", vs: "Strikers", res: "l" });
  assert.deepEqual({ bi: amit.bi, bo: amit.bo, r: amit.r, b: amit.b, f4: amit.f4, s6: amit.s6, hs: amit.hs, hso: amit.hso }, { bi: 1, bo: 0, r: 11, b: 3, f4: 1, s6: 1, hs: 11, hso: false });
  assert.deepEqual({ wi: amit.wi, wb: amit.wb, wr: amit.wr, w: amit.w, bw: amit.bw, br: amit.br }, { wi: 1, wb: 4, wr: 14, w: 1, bw: 1, br: 14 });

  const sameer = by.get("sameer_s")!;
  assert.equal(sameer.res, "w");
  assert.deepEqual({ bi: sameer.bi, bo: sameer.bo, r: sameer.r, b: sameer.b, s6: sameer.s6, hs: sameer.hs, hso: sameer.hso }, { bi: 1, bo: 1, r: 12, b: 3, s6: 2, hs: 12, hso: true });
  assert.deepEqual({ wi: sameer.wi, wb: sameer.wb, wr: sameer.wr, w: sameer.w }, { wi: 1, wb: 6, wr: 13, w: 1 });

  // Came in, faced nothing, took the catch.
  const vikas = by.get("vikas")!;
  assert.deepEqual({ bi: vikas.bi, bo: vikas.bo, r: vikas.r, b: vikas.b, c: vikas.c, st: vikas.st, wi: vikas.wi }, { bi: 1, bo: 0, r: 0, b: 0, c: 1, st: 0, wi: 0 });

  // Every line is the batting and bowling card's own row.
  for (const inn of view.innings) {
    for (const b of inn.batters) if (b.tag) assert.equal(by.get(b.tag.u)!.r, b.runs);
    for (const b of inn.bowlers) if (b.tag) assert.equal(by.get(b.tag.u)!.w, b.wickets);
  }
  // The scorecard's player of the match, and nobody else.
  const potm = view.awards.potm?.tag?.u;
  assert.deepEqual(lines.filter((l) => l.pm).map((l) => l.u), potm ? [potm] : []);
});

test("only a tag gives a line", () => {
  // The stumping was by Rahul, who has no tag: nobody is credited. Nikhil hit the winning runs untagged.
  const lines = statLines(derive(finished()));
  assert.equal(lines.reduce((n, l) => n + l.st, 0), 0);
  assert.ok(!lines.some((l) => l.team === "Strikers" && l.r === 2));
  // No tags at all: no lines.
  const plain = run(make(), ...firstInnings.slice(3), ...chase);
  assert.equal(derive(plain).status, "done");
  assert.deepEqual(statLines(derive(plain)), []);
  // A fielder who is only a typed name is nobody, even when the name is a tagged player's.
  const typed = run(make(), ...firstInnings.slice(0, 9), ball(0, { kind: "caught", fielder: "Vikas" }), ...firstInnings.slice(10), ...chase);
  assert.equal(statLines(derive(typed)).find((l) => l.u === "vikas")!.c, 0);
});

test("a tag taken off before the end gives no line; a tagged player who did nothing still played", () => {
  const m = run(make(), ...firstInnings, tag("b", "b2", null), tag("b", "b3", "nikhil9"), bat("b1"), bat("b2"), bowl("a1"), ball(6), ball(6), ball(2));
  const lines = statLines(derive(m));
  assert.deepEqual(lines.map((l) => l.u).sort(), ["amit_k", "nikhil9", "sameer_s"]);
  const nikhil = lines.find((l) => l.u === "nikhil9")!;
  assert.deepEqual({ bi: nikhil.bi, wi: nikhil.wi, c: nikhil.c, res: nikhil.res, team: nikhil.team }, { bi: 0, wi: 0, c: 0, res: "w", team: "Strikers" });
  assert.equal(rowLine(nikhil), "Did not bat or bowl");
});

test("nothing before the match is finished, or for one with no ball bowled", () => {
  assert.deepEqual(statLines(derive(run(make(), ...firstInnings))), []);
  assert.deepEqual(statLines(derive(run(make(), ...firstInnings, ...chase.slice(0, 4)))), []);
  const off = run(make(), tag("a", "a1", "amit_k"), { type: "endInnings", reason: "abandoned" });
  assert.deepEqual(statLines(derive(off)), []);
});

test("one profile on both sides is one line with both innings and no win or loss", () => {
  const m = run(make(), tag("a", "a1", "amit_k"), tag("b", "b1", "amit_k"), bat("a1"), bat("a2"), bowl("b1"), ball(4), ball(1), ball(1), ball(0), ball(0), ball(1), bat("b1"), bat("b2"), bowl("a1"), ball(6), ball(2));
  const view = derive(m);
  assert.equal(view.status, "done");
  const lines = statLines(view);
  assert.equal(lines.length, 1);
  const l = lines[0];
  assert.deepEqual({ u: l.u, team: l.team, vs: l.vs, res: l.res, bi: l.bi, wi: l.wi }, { u: "amit_k", team: "Titans and Strikers", vs: "", res: "n", bi: 2, wi: 2 });
  assert.equal(l.r, view.innings[0].batters[0].runs + view.innings[1].batters[0].runs);
  assert.equal(l.hs, Math.max(view.innings[0].batters[0].runs, view.innings[1].batters[0].runs));
});

test("no more lines than a match can hold", () => {
  assert.ok(STAT_LINES_MAX >= 22);
});

const row = (over: Partial<StatRow>): StatRow => ({ ...NO_NUMBERS, code: "abcdefghijkl", match: "m1", on: "2026-12-05", team: "Titans", vs: "Strikers", res: "w", hidden: false, ...over });

test("career totals", () => {
  const rows = [
    row({ bi: 1, bo: 1, r: 30, b: 20, f4: 3, s6: 1, hs: 30, hso: true, wi: 1, wb: 12, wr: 18, w: 2, bw: 2, br: 18, c: 1, pm: true }),
    row({ match: "m2", res: "l", bi: 1, bo: 0, r: 30, b: 15, s6: 3, hs: 30, hso: false, wi: 1, wb: 6, wr: 4, w: 2, m: 1, bw: 2, br: 4, ro: 1 }),
    row({ match: "m3", res: "t", bi: 1, bo: 1, r: 0, b: 1, hs: 0, hso: true }),
    row({ match: "m4", res: "n" }),
    row({ match: "m5", hidden: true, bi: 1, bo: 1, r: 99, b: 30, hs: 99, hso: true, wi: 1, wb: 6, wr: 0, w: 5, bw: 5, br: 0, c: 3, pm: true }),
  ];
  const c = careerOf(rows);
  assert.deepEqual({ matches: c.matches, won: c.won, lost: c.lost, tied: c.tied, potm: c.potm }, { matches: 4, won: 1, lost: 1, tied: 1, potm: 1 });
  assert.deepEqual(c.bat, { inns: 3, notOut: 1, runs: 60, balls: 36, best: "30*", avg: "30.00", sr: "166.7", fours: 3, sixes: 4 });
  assert.deepEqual(c.bowl, { inns: 2, balls: 18, overs: "3", runs: 22, wickets: 4, best: "2/4", econ: "7.33", avg: "5.50", maidens: 1 });
  assert.deepEqual(c.field, { catches: 1, stumpings: 0, runOuts: 1, total: 2 });
  assert.ok(hasCareer(c));
  assert.equal(STATS_COPY.record(c), "1 won · 1 lost · 1 tied");

  const tiles = careerTiles(c);
  assert.deepEqual(tiles.batting.slice(0, 3), [{ label: "Runs", value: "60" }, { label: "Innings", value: "3" }, { label: "Highest", value: "30*" }]);
  assert.equal(tiles.bowling[0].value, "4");
  assert.deepEqual(tiles.fielding.map((t) => t.label), ["Catch", "Stumpings", "Run out"]);

  // Nothing counted: no career, and every block is empty.
  const none = careerOf([row({ hidden: true })]);
  assert.equal(hasCareer(none), false);
  assert.deepEqual(careerTiles(none), { batting: [], bowling: [], fielding: [] });
  assert.deepEqual(none.bat.best, null);
  assert.equal(none.bat.avg, "-");
  // Never out: no average to give.
  assert.equal(careerOf([row({ bi: 1, r: 12, b: 6, hs: 12 })]).bat.avg, "-");
});

test("the card: matches, runs and wickets, then a line each for the bat, the ball and the field", () => {
  const c = careerOf([
    row({ bi: 1, bo: 1, r: 30, b: 20, f4: 3, s6: 1, hs: 30, hso: true, wi: 1, wb: 12, wr: 18, w: 2, bw: 2, br: 18, c: 1, st: 2 }),
    row({ match: "m2", res: "l", bi: 1, bo: 0, r: 45, b: 30, hs: 45, wi: 1, wb: 7, wr: 9, w: 1, bw: 1, br: 9, ro: 1 }),
  ]);
  assert.deepEqual(heroOf(c), {
    big: [{ label: "Matches", value: "2" }, { label: "Runs", value: "75" }, { label: "Wickets", value: "3" }],
    lines: [
      { label: "Bat", parts: ["Highest 45*", "Avg 75.00", "SR 150.0"] },
      { label: "Bowl", parts: ["Best 2/18", "Econ 8.53", "3.1 ov"] },
      { label: "Field", parts: ["1 catch", "2 stumpings", "1 run out"] },
    ],
  });
  assert.equal(entryLine(c), "2 matches · 75 runs · 3 wickets");
  // Never out: no average is said. Never bowled, nothing in the field: no such line, and the row leaves wickets out.
  const bat = careerOf([row({ bi: 1, r: 12, b: 6, hs: 12 })]);
  assert.deepEqual(heroOf(bat), { big: [{ label: "Match", value: "1" }, { label: "Runs", value: "12" }, { label: "Wickets", value: "0" }], lines: [{ label: "Bat", parts: ["Highest 12*", "SR 200.0"] }] });
  assert.equal(entryLine(bat), "1 match · 12 runs");
  // In the side, did nothing: the card still has its three numbers and no line.
  const none = careerOf([row({})]);
  assert.deepEqual(heroOf(none).lines, []);
  assert.equal(entryLine(none), "1 match");
  assert.equal(heroOf(careerOf([row({ wi: 1, wb: 6, wr: 4, w: 1, bw: 1, br: 4 })])).big[2].label, "Wicket");
});

test("form: the last five counted matches, newest first", () => {
  const rows = ["w", "l", "t", "n", "w", "w", "l"].map((res, i) => row({ match: `m${i}`, res: res as "w", hidden: i === 1 }));
  assert.equal(FORM_MAX, 5);
  assert.deepEqual(formOf(rows), ["w", "t", "n", "w", "w"], "a match taken out is no part of it");
  assert.deepEqual(formOf(rows, 2), ["w", "t"]);
  assert.deepEqual(formOf([]), []);
});

test("a match's scorecard is linked only while it is still kept", () => {
  const r = row({ on: "2026-12-01" });
  assert.equal(scorecardHref(r, "2026-12-01"), "/live/abcdefghijkl");
  assert.equal(scorecardHref(r, "2026-12-29"), "/live/abcdefghijkl");
  assert.equal(scorecardHref(r, "2027-12-30"), "/live/abcdefghijkl", "scorecards are kept: a year on it still links");
  assert.equal(scorecardHref(r, "2026-11-30"), null, "a day that has not come is no day");
  assert.equal(scorecardHref(r, "soon"), null);
});

test("reading what the database answers", () => {
  const good = { code: "abcdefghijkl", match: "m1", on: "2026-12-05", team: "  Titans ", vs: "Strikers", res: "w", bi: 1, bo: 1, r: 34, b: 21, f4: 2, s6: 3, hs: 34, hso: true, wi: 1, wb: 12, wr: 12, w: 2, m: 0, bw: 2, br: 12, c: 1, st: 0, ro: 0, pm: true, hidden: false };
  const rows = readStatRows([good, { ...good, code: "NOPE" }, { ...good, on: "5 Dec" }, null, { ...good, match: "m2", r: -4, b: 1e9, res: "x", hidden: true, pm: "yes" }]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].team, "Titans");
  assert.deepEqual({ r: rows[1].r, b: rows[1].b, res: rows[1].res, hidden: rows[1].hidden, pm: rows[1].pm }, { r: 0, b: 999, res: "n", hidden: true, pm: false });
  assert.deepEqual(readStatRows("x"), []);
  assert.deepEqual(readNumbers(null), NO_NUMBERS);
  assert.equal(readLine({ ...good, u: "Not A Name" }), null);
  assert.equal(readLine({ ...good, u: "asha_rao" })!.u, "asha_rao");
});

test("words", () => {
  assert.equal(rowLine(row({ bi: 1, bo: 0, r: 34, b: 21, wi: 1, wb: 12, wr: 12, w: 2, c: 1 })), "34* off 21 · 2/12 · 1 catch");
  assert.equal(rowLine(row({ bi: 1, bo: 1, r: 0, b: 1, st: 2, ro: 1 })), "0 off 1 · 2 stumpings · 1 run out");
  assert.equal(rowTitle(row({})), "Titans v Strikers");
  assert.equal(rowTitle(row({ team: "Titans and Strikers", vs: "" })), "Titans and Strikers");
  assert.equal(rowTitle(row({ team: "", vs: "" })), "Cricket match");
  assert.deepEqual(["w", "l", "t", "n"].map((r) => resWord(r as "w")), ["Won", "Lost", "Tied", ""]);
  assert.equal(dayWords("2026-12-05"), "Sat 5 Dec 2026");
  assert.equal(dayWords("nope"), "");
  assert.equal(STATS_COPY.potm(1), "Player of the match once");
  assert.equal(STATS_COPY.potm(3), "Player of the match 3 times");
  // The house rules for words people read.
  const said = Object.values(STATS_COPY)
    .map((v) => (typeof v === "function" ? (v as (n: never) => string)(2 as never) : v))
    .join(" ");
  for (const re of BANNED_COPY) assert.ok(!re.test(said), said);
  assert.ok(!said.includes("!"));
});

import { careerOf as careerByKindOf, kindLineWords, readStatRows as readRowsByKind } from "./career";

test("totals by kind of cricket", () => {
  const row = (code: string, k: unknown, r: number, w: number, hidden = false) => ({ code, match: "m1", on: "2026-12-10", r, w, bi: 1, b: 10, wi: 1, wb: 6, k, hidden });
  const rows = readRowsByKind([row("aaaaaaaaaaaa", "box-overarm", 30, 1), row("bbbbbbbbbbbb", "box-overarm", 20, 2), row("cccccccccccc", null, 5, 0), row("dddddddddddd", "open-tennis", 40, 0), row("eeeeeeeeeeee", "open-tennis", 99, 9, true), row("ffffffffffff", "nonsense", 1, 0)]);
  const c = careerByKindOf(rows);
  assert.deepEqual(
    c.byKind?.map((k) => [k.label, k.matches, k.runs, k.wickets]),
    [
      ["Turf (box cricket) · Overarm", 2, 50, 3],
      ["Open ground · Tennis ball", 1, 40, 0],
      ["Type not set", 2, 6, 0],
    ],
    "most matches first, no type last; a hidden match counts nowhere; an unknown value is no type",
  );
  assert.equal(kindLineWords(c.byKind![0]), "2 matches · 50 runs · 3 wickets");
  assert.equal(careerByKindOf(readRowsByKind([row("aaaaaaaaaaaa", null, 1, 0)])).byKind, undefined, "nothing typed: no breakdown");
});

test("a career for each type of cricket, for the stats filter", () => {
  const rows = readStatRows([
    { code: "aaaaaaaaaaaa", match: "m1", on: "2026-12-01", team: "A", vs: "B", res: "w", r: 30, b: 20, k: "box-overarm" },
    { code: "bbbbbbbbbbbb", match: "m2", on: "2026-12-02", team: "A", vs: "B", res: "l", r: 10, b: 8, k: "box-overarm" },
    { code: "cccccccccccc", match: "m3", on: "2026-12-03", team: "A", vs: "B", res: "w", r: 50, b: 30, k: "open-cork" },
    { code: "dddddddddddd", match: "m4", on: "2026-12-04", team: "A", vs: "B", res: "w", r: 5, b: 5 },
  ]);
  const by = careersByKind(rows)!;
  assert.deepEqual(by.map((x) => [x.kind, x.career.matches, x.career.bat.runs]), [["box-overarm", 2, 40], ["open-cork", 1, 50]], "most matches first; an untyped match is in no type");
  assert.equal(careersByKind(readStatRows([{ code: "dddddddddddd", match: "m4", on: "2026-12-04", team: "A", vs: "B", res: "w", r: 5, b: 5 }])), undefined);
});
