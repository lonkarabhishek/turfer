// Run with: npm run test:tournament
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PLAYER_POINTS } from "./awards";
import { NO_SUMMARY, SUMMARY_COPY, SUMMARY_ROWS, SUMMARY_TABS, battingAverage, bowlingAverage, economy, hasSummary, oversOf, readSummary, strikeRate, summaryText, summaryUrl, summaryWords, totalsLine, type TournamentSummary } from "./summary";

const S: TournamentSummary = {
  played: 12,
  total: 12,
  scored: 10,
  champion: "Titans",
  totals: { runs: 1840, wickets: 96, fours: 120, sixes: 54 },
  batting: [
    { name: "Asha", team: "Titans", inns: 5, no: 2, runs: 187, balls: 120, avg: "62.33", sr: "155.8", hs: "62*", fours: 14, sixes: 9 },
    { name: "Ravi", team: "Kings", inns: 4, no: 4, runs: 90, balls: 60, avg: "-", sr: "150.0", hs: "40*", fours: 6, sixes: 4 },
  ],
  bowling: [{ name: "Dev", team: "Kings", inns: 5, overs: "9.4", runs: 71, wickets: 9, econ: "7.34", avg: "7.89", best: "3/12" }],
  fielding: [{ name: "Mira", team: "Titans", c: 3, st: 1, ro: 1, total: 5 }],
  mvp: [{ name: "Dev", team: "Kings", bat: 40, bowl: 180, field: 8, total: 228 }],
  records: [{ label: "Highest score", text: "Asha (Titans) 62* off 31 balls v Kings, Final" }],
};

test("the sums: average, strike rate, economy, overs", () => {
  assert.equal(battingAverage(187, 3), "62.33");
  assert.equal(battingAverage(90, 0), "-", "never out: no average is made up");
  assert.equal(battingAverage(0, 2), "0.00");
  assert.equal(strikeRate(187, 120), "155.8");
  assert.equal(strikeRate(0, 0), "-");
  assert.equal(economy(71, 58), "7.34");
  assert.equal(economy(0, 0), "-");
  assert.equal(bowlingAverage(71, 9), "7.89");
  assert.equal(bowlingAverage(30, 0), "-");
  assert.deepEqual([oversOf(58), oversOf(48), oversOf(5), oversOf(0)], ["9.4", "8", "0.5", "0"]);
});

test("the words: totals in a line, where the numbers come from, and the MVP's sums as the awards have them", () => {
  assert.equal(totalsLine({ ...S, scored: 12 }), "12 matches · 1,840 runs · 96 wickets · 54 sixes · 120 fours");
  assert.equal(totalsLine(S), "12 matches · In the 10 scored live: 1,840 runs · 96 wickets · 54 sixes · 120 fours", "typed results have no runs to add: said so");
  assert.equal(totalsLine({ played: 1, scored: 1, totals: { runs: 1, wickets: 1, fours: 0, sixes: 0 } }), "1 match · 1 run · 1 wicket");
  assert.equal(totalsLine({ played: 3, scored: 0, totals: null }), "3 matches");
  assert.equal(SUMMARY_COPY.from(12, 12), "From the scorecards of all 12 matches, scored live on TapTurf.");
  assert.equal(SUMMARY_COPY.from(1, 1), "From the scorecards of the match, scored live on TapTurf.");
  assert.equal(SUMMARY_COPY.from(10, 12), "From the 10 matches scored live on TapTurf, of 12 played. A result that was typed in has no scorecard, so its players are not counted.");
  assert.equal(SUMMARY_COPY.mvpHow, `MVP points: ${PLAYER_POINTS.run} for a run, ${PLAYER_POINTS.wicket} for a wicket, ${PLAYER_POINTS.field} for a catch, stumping or run out.`);
  assert.deepEqual([...SUMMARY_TABS], ["batting", "bowling", "fielding", "mvp"]);
  assert.deepEqual(SUMMARY_TABS.map((t) => SUMMARY_COPY.tabs[t]), ["Batting", "Bowling", "Fielding", "MVP points"]);
  const said = [SUMMARY_COPY.heading, SUMMARY_COPY.noCards, SUMMARY_COPY.mvpHow, SUMMARY_COPY.loading, SUMMARY_COPY.failed, SUMMARY_COPY.share, SUMMARY_COPY.copied, SUMMARY_COPY.from(3, 5), SUMMARY_COPY.champions("Titans"), SUMMARY_COPY.shared].join(" ");
  assert.doesNotMatch(said, /!|\bbook/i);
});

test("while matches are still to play it is the leaderboard, and says so far", () => {
  const board = summaryWords(false);
  const done = summaryWords(true);
  assert.deepEqual([done.heading, board.heading], ["Tournament summary", "Leaderboard"]);
  assert.deepEqual([done.share, done.copied, done.loading, done.failed], [SUMMARY_COPY.share, SUMMARY_COPY.copied, SUMMARY_COPY.loading, SUMMARY_COPY.failed]);
  assert.deepEqual([board.share, board.copied, board.loading], ["Share leaderboard", "Leaderboard copied", "Working out the leaderboard"]);
  assert.equal(done.from(12, 12), SUMMARY_COPY.from(12, 12));
  assert.equal(board.from(3, 3), "From the 3 matches played so far, scored live on TapTurf. Updated after each match.");
  assert.equal(board.from(1, 1), "From the one match played so far, scored live on TapTurf. Updated after each match.");
  assert.equal(board.from(2, 3), "From the 2 matches scored live on TapTurf, of 3 played so far. A result that was typed in has no scorecard, so its players are not counted. Updated after each match.");
  assert.match(board.noCards, /The results so far were typed in, so there are none yet\.$/);
  assert.match(SUMMARY_COPY.waiting, /after the first match/);
  // Shared before the last match: the first line says how many matches it stands on, and no champion is said until there is one.
  const soFar = summaryText("Sunday Cup", { ...S, played: 3, champion: null }, "u", false).split("\n");
  assert.equal(soFar[0], "Sunday Cup: leaderboard after 3 matches");
  assert.ok(!soFar.some((l) => l.startsWith("Champions")));
  assert.equal(summaryText("Cup", { ...S, played: 1 }, "u", false).split("\n")[0], "Cup: leaderboard after 1 match");
  assert.equal(summaryText("Sunday Cup", S, "u", true).split("\n")[0], "Sunday Cup: tournament summary");
  const said = [board.heading, board.share, board.copied, board.loading, board.failed, board.noCards, board.from(2, 3), SUMMARY_COPY.waiting].join(" ");
  assert.doesNotMatch(said, /!|\bbook/i);
});

test("shared as text: the top three of each table, the records, the link last", () => {
  assert.equal(
    summaryText("Sunday Cup", S, "https://www.tapturf.in/tournament/abc"),
    [
      "Sunday Cup: tournament summary",
      "Champions: Titans",
      "12 matches · In the 10 scored live: 1,840 runs · 96 wickets · 54 sixes · 120 fours",
      "",
      "Most runs",
      "1. Asha (Titans): 187, average 62.33",
      "2. Ravi (Kings): 90",
      "",
      "Most wickets",
      "1. Dev (Kings): 9, economy 7.34",
      "",
      "In the field",
      "1. Mira (Titans): 3 catches, 1 stumping and 1 run out",
      "",
      "MVP points",
      "1. Dev (Kings): 228",
      "",
      "Highest score: Asha (Titans) 62* off 31 balls v Kings, Final",
      "",
      "https://www.tapturf.in/tournament/abc",
    ].join("\n"),
  );
  assert.match(summaryText("Cup", { ...S, champion: "shared" }, "u"), /\nTitle shared\n/);
});

test("the route's answer read again in the browser: only what is one, within limits", () => {
  assert.deepEqual(readSummary(JSON.parse(JSON.stringify(S))), S);
  for (const none of [null, undefined, "x", 7, [], { error: "unavailable" }]) assert.deepEqual(readSummary(none), NO_SUMMARY, JSON.stringify(none));
  const odd = readSummary({
    played: -3,
    scored: "many",
    champion: 7,
    totals: { runs: 1.5, wickets: 2 },
    batting: [{ name: "", runs: 9 }, "x", { name: "Asha\nRao", team: 3, runs: 12, avg: "<b>", sr: "150.0", hs: "12*" }, ...Array.from({ length: 30 }, (_, i) => ({ name: `P${i}` }))],
    records: [{ label: "Highest score" }, { label: "L", text: "T" }, 7],
  });
  assert.deepEqual([odd.played, odd.scored, odd.champion, odd.totals], [0, 0, null, { runs: 0, wickets: 2, fours: 0, sixes: 0 }]);
  assert.equal(odd.batting.length, SUMMARY_ROWS);
  assert.deepEqual(odd.batting[0], { name: "Asha Rao", team: "", inns: 0, no: 0, runs: 12, balls: 0, avg: "-", sr: "150.0", hs: "12*", fours: 0, sixes: 0 });
  assert.deepEqual(odd.records, [{ label: "L", text: "T" }]);
  assert.equal(hasSummary(NO_SUMMARY), false);
  assert.equal(hasSummary({ ...NO_SUMMARY, played: 3, records: [{ label: "L", text: "T" }] }), true, "typed results: the team records are a summary");
  assert.equal(hasSummary({ ...NO_SUMMARY, played: 3 }), false);
});

test("where the summary shows, and how it is asked for", () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  const page = read("components/tournament/TournamentFollow.tsx");
  // From the first match played (the site owner, 10 Dec 2026: "show leaderboard from start as well instead of at the last"), and never on a timer.
  assert.match(page, /const over = res\.total > 0 && res\.played >= res\.total;/);
  assert.match(page, /const started = res\.played > 0;/);
  assert.match(page, /useTournamentSummary\(code, started, res\.played\)/);
  assert.match(page, /\{res\.total > 0 && <TournamentSummary\b[^\n]* over=\{over\} started=\{started\} \/>\}/);
  const ui = read("components/tournament/TournamentSummary.tsx");
  assert.doesNotMatch(ui, /setInterval|setTimeout/);
  assert.match(ui, /data-nosnippet/);
  assert.match(ui, /if \(!wanted \|\| asked\.current === key\) return;/);
  // Asked at an address of its own for each count of matches played, so a copy from before a match ended is never the answer after it.
  assert.match(ui, /fetch\(summaryUrl\(code, played\)\)/);
  assert.equal(summaryUrl("abc", 3), "/api/tournament/abc/summary?p=3");
  assert.match(ui, /\{!started \? \(/);
  // One shared copy for a minute, never indexed, and no database function of its own.
  const route = read("app/api/tournament/[code]/summary/route.ts");
  assert.match(route, /s-maxage=\$\{SUMMARY_FRESH_S\}/);
  assert.match(route, /"X-Robots-Tag": "noindex"/);
  assert.doesNotMatch(route, /\.rpc\(/);
});
