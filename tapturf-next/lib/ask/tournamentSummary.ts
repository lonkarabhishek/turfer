import { byFielding, byPoints, mvpPoints, playerTallies } from "../tournament/awards";
import { SUMMARY_ROWS, battingAverage, bowlingAverage, economy, oversOf, strikeRate, type SummaryRecord, type TournamentSummary } from "../tournament/summary";
import type { TournamentFacts } from "./tournament";
import { awardInputOf } from "./tournamentAwards";

/**
 * A tournament's summary (lib/tournament/summary.ts) from the facts Ask
 * already builds from its scorecards and results (lib/ask/tournament.ts):
 * the batters' and bowlers' totals, every dismissal's words for the
 * field, every result's score for the team records. Nothing is read
 * here, and nothing is worked out twice: the fielding and the MVP points
 * are the awards' own tallies (lib/tournament/awards.ts playerTallies,
 * mvpPoints), so the MVP table's first row is the MVP award's leader.
 * Pure, relative imports only, tested in tournamentSummary.test.ts
 * (npm run test:ask).
 */
export function summaryOf(f: TournamentFacts): TournamentSummary {
  const stats = f.stats;
  const who = (p: { name: string; team: string }) => `${p.name}${p.team ? ` (${p.team})` : ""}`;
  const tallies = stats ? playerTallies(awardInputOf(f)) : [];

  let runs = 0;
  let wickets = 0;
  for (const m of f.matches) {
    if (!m.card || m.card.kind !== "cricket" || !m.home || !m.away) continue;
    for (const inn of m.card.innings) {
      runs += inn.runs;
      wickets += inn.wickets;
    }
  }

  const records: SummaryRecord[] = [];
  const top = stats?.scores[0];
  if (top && top.runs > 0) records.push({ label: "Highest score", text: `${who(top)} ${top.runs}${top.notOut ? "*" : ""} off ${top.balls} ${top.balls === 1 ? "ball" : "balls"} v ${top.against}, ${top.match}` });
  const spell = stats?.spells[0];
  if (spell && spell.wickets > 0) records.push({ label: "Best bowling", text: `${who(spell)} ${spell.figures} v ${spell.against}, ${spell.match}` });
  const most = (pick: (b: { sixes: number; fours: number }) => number) => [...(stats?.batters ?? [])].sort((x, y) => pick(y) - pick(x) || x.balls - y.balls || x.name.localeCompare(y.name))[0];
  const sixes = most((b) => b.sixes);
  if (sixes && sixes.sixes > 0) records.push({ label: "Most sixes", text: `${who(sixes)}, ${sixes.sixes}` });
  const fours = most((b) => b.fours);
  if (fours && fours.fours > 0) records.push({ label: "Most fours", text: `${who(fours)}, ${fours.fours}` });
  const total = f.totals[0];
  if (total) records.push({ label: "Highest team total", text: `${total.team} ${total.score}${total.overs ? ` (${total.overs} ov)` : ""} v ${total.against}, ${total.match}` });
  if (f.byRuns) records.push({ label: "Biggest win by runs", text: `${f.byRuns.winner} beat ${f.byRuns.loser} by ${f.byRuns.by} ${f.byRuns.by === 1 ? "run" : "runs"}, ${f.byRuns.match}` });
  if (f.byWickets) records.push({ label: "Biggest win by wickets", text: `${f.byWickets.winner} beat ${f.byWickets.loser} by ${f.byWickets.by} ${f.byWickets.by === 1 ? "wicket" : "wickets"}, ${f.byWickets.match}` });

  return {
    played: f.played,
    total: f.total,
    scored: stats?.matches ?? 0,
    champion: f.champion,
    totals: stats ? { runs, wickets, fours: stats.fours, sixes: stats.sixes } : null,
    batting: (stats?.batters ?? []).slice(0, SUMMARY_ROWS).map((b) => {
      const no = b.games.filter((g) => g.notOut).length;
      return { name: b.name, team: b.team, inns: b.innings, no, runs: b.runs, balls: b.balls, avg: battingAverage(b.runs, b.innings - no), sr: strikeRate(b.runs, b.balls), hs: `${b.best.runs}${b.best.notOut ? "*" : ""}`, fours: b.fours, sixes: b.sixes };
    }),
    bowling: (stats?.bowlers ?? [])
      .filter((b) => b.balls > 0)
      .slice(0, SUMMARY_ROWS)
      .map((b) => ({ name: b.name, team: b.team, inns: b.innings, overs: oversOf(b.balls), runs: b.runs, wickets: b.wickets, econ: economy(b.runs, b.balls), avg: bowlingAverage(b.runs, b.wickets), best: b.best.figures })),
    fielding: tallies
      .filter((t) => t.c + t.st + t.ro > 0)
      .sort(byFielding)
      .slice(0, SUMMARY_ROWS)
      .map((t) => ({ name: t.name, team: t.team, c: t.c, st: t.st, ro: t.ro, total: t.c + t.st + t.ro })),
    mvp: tallies
      .filter((t) => mvpPoints(t).total > 0)
      .sort(byPoints)
      .slice(0, SUMMARY_ROWS)
      .map((t) => ({ name: t.name, team: t.team, ...mvpPoints(t) })),
    records,
  };
}
