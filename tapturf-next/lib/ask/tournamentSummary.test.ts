// Run with: npm run test:ask
import { test } from "node:test";
import assert from "node:assert/strict";
import { tournamentFacts } from "./tournament";
import { CUP, LEAGUE, TYPED, type TournamentFixture } from "./tournament.fixtures";
import { awardInputOf, leadersOf } from "./tournamentAwards";
import { summaryOf } from "./tournamentSummary";
import { mvpPoints, playerTallies } from "../tournament/awards";
import { NO_SUMMARY, SUMMARY_ROWS, battingAverage, bowlingAverage, economy, hasSummary, oversOf, readSummary, strikeRate, summaryText } from "../tournament/summary";

const factsOf = (fx: TournamentFixture) => tournamentFacts({ status: "ok", view: fx.view, cards: fx.cards });

test("a tournament scored live: every table is the scorecards' own numbers, in the order Ask names them", () => {
  for (const fixture of [LEAGUE, CUP]) {
    const f = factsOf(fixture);
    const s = summaryOf(f);
    const stats = f.stats!;
    assert.deepEqual([s.played, s.total, s.scored, s.champion], [f.played, f.total, stats.matches, f.champion]);
    assert.ok(hasSummary(s));

    // Batting: most runs first, and each sum from that batter's own innings.
    assert.deepEqual(s.batting.map((r) => [r.name, r.team, r.runs]), stats.batters.slice(0, SUMMARY_ROWS).map((b) => [b.name, b.team, b.runs]));
    for (const [i, r] of s.batting.entries()) {
      const b = stats.batters[i];
      const notOut = b.games.filter((g) => g.notOut).length;
      assert.deepEqual([r.inns, r.no, r.balls, r.fours, r.sixes], [b.innings, notOut, b.balls, b.fours, b.sixes]);
      assert.equal(r.avg, battingAverage(b.runs, b.innings - notOut), `${r.name}: runs for each time out`);
      assert.equal(r.sr, strikeRate(b.runs, b.balls));
      assert.equal(r.hs, `${Math.max(...b.games.map((g) => g.runs))}${b.best.notOut ? "*" : ""}`);
      assert.ok(r.no <= r.inns);
    }

    // Bowling: most wickets first.
    const bowled = stats.bowlers.filter((b) => b.balls > 0).slice(0, SUMMARY_ROWS);
    assert.deepEqual(s.bowling.map((r) => [r.name, r.wickets, r.runs]), bowled.map((b) => [b.name, b.wickets, b.runs]));
    for (const [i, r] of s.bowling.entries()) {
      assert.equal(r.overs, oversOf(bowled[i].balls));
      assert.equal(r.econ, economy(bowled[i].runs, bowled[i].balls));
      assert.equal(r.avg, bowlingAverage(bowled[i].runs, bowled[i].wickets));
      assert.equal(r.best, bowled[i].best.figures);
    }

    // Fielding and MVP points are the awards' own tallies, so the tables agree with the awards.
    const tallies = playerTallies(awardInputOf(f));
    for (const r of s.fielding) {
      const t = tallies.find((x) => x.name === r.name && x.team === r.team)!;
      assert.deepEqual([r.c, r.st, r.ro, r.total], [t.c, t.st, t.ro, t.c + t.st + t.ro]);
      assert.ok(r.total > 0);
    }
    for (let i = 1; i < s.fielding.length; i++) assert.ok(s.fielding[i - 1].total >= s.fielding[i].total);
    for (const r of s.mvp) {
      const t = tallies.find((x) => x.name === r.name && x.team === r.team)!;
      assert.deepEqual({ bat: r.bat, bowl: r.bowl, field: r.field, total: r.total }, mvpPoints(t));
      assert.equal(r.total, r.bat + r.bowl + r.field);
    }
    for (let i = 1; i < s.mvp.length; i++) assert.ok(s.mvp[i - 1].total >= s.mvp[i].total);
    const l = leadersOf(f);
    assert.deepEqual([s.mvp[0].name, s.mvp[0].team], [l.mvp!.name, l.mvp!.team], "the MVP table's first row is the MVP award's leader");
    assert.ok(l.mvp!.text.startsWith(`${s.mvp[0].total} point`));
    if (l.fielder) assert.equal(s.fielding[0].name, l.fielder.name);

    // Totals: every innings of every scorecard read.
    const innings = f.matches.flatMap((m) => (m.card?.kind === "cricket" ? m.card.innings : []));
    assert.deepEqual(s.totals, { runs: innings.reduce((n, x) => n + x.runs, 0), wickets: innings.reduce((n, x) => n + x.wickets, 0), fours: stats.fours, sixes: stats.sixes });

    // Records: the highest innings and the best spell Ask names, and the team records from every result.
    const rec = Object.fromEntries(s.records.map((r) => [r.label, r.text]));
    assert.ok(rec["Highest score"].startsWith(`${stats.scores[0].name} (${stats.scores[0].team}) ${stats.scores[0].runs}`));
    assert.ok(rec["Best bowling"].includes(stats.spells[0].figures));
    assert.ok(rec["Highest team total"].startsWith(`${f.totals[0].team} ${f.totals[0].score}`));
    if (f.byRuns) assert.equal(rec["Biggest win by runs"], `${f.byRuns.winner} beat ${f.byRuns.loser} by ${f.byRuns.by} ${f.byRuns.by === 1 ? "run" : "runs"}, ${f.byRuns.match}`);
    // The scorer's placeholders are nobody.
    assert.doesNotMatch(JSON.stringify(s), /"(Batter|Bowler|Fielder) \d+"/);
    // What the route sends is what the browser reads.
    assert.deepEqual(readSummary(JSON.parse(JSON.stringify(s))), s);
    // And it shares as text, with the link last.
    const text = summaryText("Sunday Cup", s, "https://www.tapturf.in/tournament/abc");
    assert.ok(text.startsWith("Sunday Cup: tournament summary\n"));
    assert.ok(text.endsWith("\nhttps://www.tapturf.in/tournament/abc"));
    assert.match(text, new RegExp(`Most runs\\n1\\. ${s.batting[0].name} \\(${s.batting[0].team}\\): ${s.batting[0].runs}`));
    assert.match(text, /MVP points\n1\. /);
    assert.doesNotMatch(text, /!|\bbook/i);
  }
});

test("the cup that is over names its champion; the league still on does not", () => {
  const cup = summaryOf(factsOf(CUP));
  assert.ok(cup.champion && cup.played === cup.total, "every match played, a winner");
  assert.match(summaryText("Cup", cup, "u"), new RegExp(`^Cup: tournament summary\\nChampions: ${cup.champion}\\n`));
  const league = summaryOf(factsOf(LEAGUE));
  assert.equal(league.champion, null);
  assert.ok(league.played < league.total);
});

test("typed results only: no player tables, the team records still", () => {
  const f = factsOf(TYPED);
  const s = summaryOf(f);
  assert.deepEqual([s.scored, s.totals, s.batting, s.bowling, s.fielding, s.mvp], [0, null, [], [], [], []]);
  assert.ok(s.played > 0);
  assert.deepEqual(s.records.map((r) => r.label).filter((l) => /score|bowling|sixes|fours/i.test(l)), [], "nothing about a player");
  assert.ok(s.records.some((r) => r.label === "Highest team total"));
  assert.ok(hasSummary(s));
  const text = summaryText("Typed Cup", s, "u");
  assert.doesNotMatch(text, /Most runs|Most wickets|MVP/);
  assert.match(text, /Highest team total: /);
});

test("no tournament: no summary", () => {
  const s = summaryOf(tournamentFacts({ status: "missing" }));
  assert.deepEqual(s, NO_SUMMARY);
  assert.equal(hasSummary(s), false);
});
