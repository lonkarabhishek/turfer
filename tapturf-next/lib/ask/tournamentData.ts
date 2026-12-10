import { battingAverage, bowlingAverage, economy, oversOf, strikeRate } from "../cricket/rates";
import type { MatchFact, TournamentFacts } from "./tournament";

// Relative imports only, so node --test runs this (lib/ask/tournamentData.test.ts, npm run test:ask).

/**
 * Analysis of a tournament's scorecards for Ask TapTurf (the site owner,
 * 10 Dec 2026, of "Can you group them by type of out" answered as a
 * request to change the tournament, and of a player's dismissals said as
 * one long sentence: "make sure we use gen ui to answer any tournament
 * related analysis questions. Our AI should be able to do any analysis
 * which the user is asking questions for").
 *
 * The rule that makes "any analysis" safe: the model never writes a
 * number. It picks WHAT to work out (a view: one of the tables below,
 * filters, what to group by, which measures, how to sort and how to show
 * it), and this file works it out from the facts the page already shows
 * (lib/ask/tournament.ts: every scorecard read ball by ball, every
 * result, the table). So a count, a sum, an average or a strike rate in
 * an answer is always the scorecards' own, and a view the model asked
 * for that this file does not know is simply not drawn.
 *
 * The tables are flat rows: one per batter's innings (batting), per
 * bowler's spell (bowling), per catch, stumping or run out (fielding),
 * per over (overs), per team's innings (team_innings), per match
 * (matches) and per team in the points table (teams). A dismissal is
 * read from the scorecard's own words ("c Sameer b Rahul": caught, by
 * Sameer, off Rahul). The scorer's quick-mode placeholders ("Batter 1")
 * are nobody: they are in no player table, and team totals come from
 * team_innings, which has every run.
 *
 * What comes out is an AskView: stat tiles, bars or a table, as display
 * text, which the chat draws (components/ask/AskViews.tsx). Pure.
 */

export type Cell = string | number | null;
export type Row = Record<string, Cell>;
export type TableName = "batting" | "bowling" | "fielding" | "overs" | "team_innings" | "matches" | "teams";

/** What the chat draws for one view. Every cell is display text; nothing is worked out in the browser. */
export type AskView = {
  title: string;
  kind: "tiles" | "bars" | "table";
  columns: { label: string; num: boolean }[];
  rows: string[][];
  /** For bars: each row's share of the largest value, 0 to 1. */
  bars: number[] | null;
  /** Rows that matched beyond the ones sent. */
  more: number;
  /** Where the numbers are from. */
  note: string | null;
};

export const VIEWS_MAX = 4;
export const ROWS_DEFAULT = 10;
export const ROWS_MAX = 30;
const TITLE_MAX = 80;

/* ------------------------------------------------------------------ */
/* A dismissal, from the scorecard's own words                         */
/* ------------------------------------------------------------------ */

/** How a batter's innings ended. how is one of HOW_VALUES; the bowler is the one credited, the fielder the catcher, keeper or thrower. */
export type Dismissal = { how: string; bowler: string | null; fielder: string | null };

export const HOW_VALUES = ["caught", "bowled", "lbw", "run out", "stumped", "hit wicket", "obstructing the field", "retired out", "retired hurt", "not out"] as const;
/** Ways out that are not a wicket against the batter's name in an average: still in, or went off hurt. */
const NOT_OUT_HOWS: ReadonlySet<string> = new Set(["not out", "retired hurt"]);

/**
 * The scorer's words (lib/cricket/scoring.ts howOutText) read back: "b
 * Vikas", "c Sameer b Rahul", "c & b Rahul", "caught b Rahul", "lbw b
 * Rahul", "st Sameer b Rahul", "hit wicket b Rahul", "run out (Sameer)",
 * "retired hurt", "retired out", "obstructing the field". null or "not
 * out": not out. Words it does not know are "out" with nobody credited,
 * never a guess. The last " b " splits the fielder from the bowler, so a
 * fielder called "Ravi B" is read whole.
 */
export function dismissalOf(out: string | null | undefined): Dismissal {
  const none = (how: string): Dismissal => ({ how, bowler: null, fielder: null });
  const t = (out ?? "").replace(/\s+/g, " ").trim();
  if (!t || /^not out$/i.test(t)) return none("not out");
  if (/^retired hurt/i.test(t)) return none("retired hurt");
  if (/^retired/i.test(t)) return none("retired out");
  if (/^obstruct/i.test(t)) return none("obstructing the field");
  const run = /^run out(?: \((.+)\))?$/i.exec(t);
  if (run) return { how: "run out", bowler: null, fielder: run[1]?.trim() || null };
  const cb = /^c ?(?:&|and) ?b (.+)$/i.exec(t);
  if (cb) return { how: "caught", bowler: cb[1].trim(), fielder: cb[1].trim() };
  const name = (s: string | undefined) => s?.trim() || null;
  const caught = /^c (.+) b (.+)$/.exec(t);
  if (caught) return { how: "caught", fielder: name(caught[1]), bowler: name(caught[2]) };
  const caughtBy = /^c (.+)$/.exec(t);
  if (caughtBy && !/ b /.test(t)) return { how: "caught", fielder: name(caughtBy[1]), bowler: null };
  const plain = /^caught(?: b (.+))?$/i.exec(t);
  if (plain) return { how: "caught", fielder: null, bowler: name(plain[1]) };
  const st = /^st (.+) b (.+)$/.exec(t);
  if (st) return { how: "stumped", fielder: name(st[1]), bowler: name(st[2]) };
  const stumped = /^(?:stumped|st)(?: b (.+))?$/i.exec(t);
  if (stumped) return { how: "stumped", fielder: null, bowler: name(stumped[1]) };
  const lbw = /^lbw(?: b (.+))?$/i.exec(t);
  if (lbw) return { how: "lbw", fielder: null, bowler: name(lbw[1]) };
  const hw = /^hit wicket(?: b (.+))?$/i.exec(t);
  if (hw) return { how: "hit wicket", fielder: null, bowler: name(hw[1]) };
  const bowled = /^b (.+)$/.exec(t);
  if (bowled) return { how: "bowled", fielder: null, bowler: name(bowled[1]) };
  return none("out");
}

/* ------------------------------------------------------------------ */
/* The rows                                                            */
/* ------------------------------------------------------------------ */

export type TournamentData = Record<TableName, Row[]> & {
  /** Cricket scorecards the player tables are from. */
  scored: number;
  /** Finished matches whose result was typed in, or whose scorecard is not read here: in matches and team_innings, in no player table. */
  unscored: number;
};

const PLACEHOLDER = /^(batter|bowler) \d+$/i;
const STAGE: Record<string, string> = { league: "league", semi: "semi-final", final: "final" };
const teamOfSide = (m: MatchFact, side: "a" | "b"): { team: string; against: string } => {
  const home = m.home ?? "";
  const away = m.away ?? "";
  return (side === "a") !== m.flip ? { team: home, against: away } : { team: away, against: home };
};
const resultFor = (m: MatchFact, team: string): string => (m.state !== "done" ? "in play" : m.winner === team ? "won" : m.loser === team ? "lost" : /\btie|tied\b/i.test(m.result ?? "") ? "tied" : "no result");
/** "7.4" overs as balls; 0 for anything else. */
const ballsOf = (overs: string): number => {
  const m = /^(\d+)(?:\.(\d))?$/.exec(overs.trim());
  return m ? Number(m[1]) * 6 + Number(m[2] ?? 0) : 0;
};

/** Every table's rows, from the facts as they stand. Matches in the organiser's order, innings and players in the scorecard's. */
export function tournamentData(f: TournamentFacts): TournamentData {
  const d: TournamentData = { batting: [], bowling: [], fielding: [], overs: [], team_innings: [], matches: [], teams: [], scored: 0, unscored: 0 };
  for (const r of f.table) {
    d.teams.push({ position: r.pos, team: r.team, played: r.played, won: r.won, lost: r.lost, tied: r.tied, no_result: r.nr, points: r.points, nrr: r.nrr, runs_for: r.runsFor, runs_against: r.runsAgainst });
  }
  for (const m of f.matches) {
    if (m.state === "scheduled" || !m.home || !m.away) continue;
    const base = { match: m.title, stage: STAGE[m.stage] ?? m.stage };
    const card = m.card?.kind === "cricket" ? m.card : null;
    if (m.state === "done") {
      d.matches.push({ ...base, home: m.home, away: m.away, winner: m.winner, loser: m.loser, result: m.result, home_score: m.a?.score ?? null, away_score: m.b?.score ?? null, scorecard: card ? "ball by ball" : m.note === "board" ? "scoreboard" : "typed" });
      if (!card) d.unscored++;
      for (const [team, against, s] of [[m.home, m.away, m.a], [m.away, m.home, m.b]] as const) {
        if (!s) continue;
        d.team_innings.push({ ...base, team, against, runs: s.runs, wickets: Number(s.score.split("/")[1]) || 0, overs: s.overs, balls: ballsOf(s.overs), score: s.score, result: resultFor(m, team) });
      }
    }
    if (!card) continue;
    d.scored++;
    card.innings.forEach((inn, n) => {
      const { team, against } = teamOfSide(m, inn.side);
      const innings = n === 0 ? "1st" : "2nd";
      inn.batters.forEach((b, i) => {
        if (PLACEHOLDER.test(b.name.trim())) return;
        const out = dismissalOf(b.notOut && !b.out ? null : b.out);
        d.batting.push({
          ...base, innings, player: b.name, team, against, position: b.order ?? i + 1, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes, dots: b.dots ?? null,
          how: out.how, bowler: out.bowler, fielder: out.fielder, dismissal: b.out ?? "not out", result: resultFor(m, team),
        });
        const kind = out.how === "caught" ? "catch" : out.how === "stumped" ? "stumping" : out.how === "run out" ? "run out" : null;
        if (kind && out.fielder && !PLACEHOLDER.test(out.fielder)) d.fielding.push({ ...base, player: out.fielder, team: against, against: team, kind, batter: b.name, bowler: out.bowler });
      });
      for (const w of inn.bowlers) {
        if (PLACEHOLDER.test(w.name.trim())) continue;
        d.bowling.push({
          ...base, innings, player: w.name, team: against, against: team, overs: w.overs, balls: w.balls, runs: w.runs, wickets: w.wickets, maidens: w.maidens,
          dots: w.dots ?? null, wides: w.wides ?? null, no_balls: w.noBalls ?? null, figures: w.figures, result: resultFor(m, against),
        });
      }
      for (const o of inn.byOver ?? []) d.overs.push({ ...base, innings, team, against, over: o.n, bowler: o.bowler && !PLACEHOLDER.test(o.bowler) ? o.bowler : null, runs: o.runs, wickets: o.wickets });
    });
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* What each table has                                                 */
/* ------------------------------------------------------------------ */

type Field = { label: string; num?: boolean };
type Measured = { n: number | null; text: string };
type Measure = { label: string; of: (rows: Row[]) => Measured };
type TableDef = { about: string; fields: Record<string, Field>; measures: Record<string, Measure>; columns: string[] };

const num = (v: Cell): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const sum = (rows: Row[], f: string) => rows.reduce((n, r) => n + num(r[f]), 0);
const said = (n: number): Measured => ({ n, text: n.toLocaleString("en-IN") });
const counted = (label: string, pick: (r: Row) => boolean = () => true): Measure => ({ label, of: (rows) => said(rows.filter(pick).length) });
const total = (label: string, f: string): Measure => ({ label, of: (rows) => said(sum(rows, f)) });
/** A rate the page's own helpers word ("-" when it cannot be worked out); sorted by its number, nothing for "-". */
const rate = (label: string, of: (rows: Row[]) => string): Measure => ({ label, of: (rows) => { const text = of(rows); return { n: text === "-" ? null : Number(text), text }; } });
const isOut = (r: Row) => !NOT_OUT_HOWS.has(String(r.how));

const MATCH_FIELDS: Record<string, Field> = { match: { label: "Match" }, stage: { label: "Stage" } };

export const TABLES: Record<TableName, TableDef> = {
  batting: {
    about: "one row for each innings a named batter played, from matches scored ball by ball",
    fields: {
      player: { label: "Batter" }, team: { label: "Team" }, against: { label: "Against" }, ...MATCH_FIELDS, innings: { label: "Innings" }, position: { label: "Position", num: true },
      runs: { label: "Runs", num: true }, balls: { label: "Balls", num: true }, fours: { label: "Fours", num: true }, sixes: { label: "Sixes", num: true }, dots: { label: "Dots", num: true },
      how: { label: "How out" }, bowler: { label: "Bowler" }, fielder: { label: "Fielder" }, dismissal: { label: "Dismissal" }, result: { label: "Result" },
    },
    measures: {
      innings: counted("Innings"),
      runs: total("Runs", "runs"),
      balls: total("Balls", "balls"),
      fours: total("Fours", "fours"),
      sixes: total("Sixes", "sixes"),
      boundaries: { label: "Boundaries", of: (rows) => said(sum(rows, "fours") + sum(rows, "sixes")) },
      dots: total("Dots", "dots"),
      outs: counted("Outs", isOut),
      not_outs: counted("Not out", (r) => !isOut(r)),
      ducks: counted("Ducks", (r) => isOut(r) && num(r.runs) === 0),
      thirties: counted("30s", (r) => num(r.runs) >= 30),
      fifties: counted("50s", (r) => num(r.runs) >= 50),
      highest: {
        label: "Highest",
        of: (rows) => {
          let best: Row | null = null;
          for (const r of rows) if (!best || num(r.runs) > num(best.runs) || (num(r.runs) === num(best.runs) && !isOut(r) && isOut(best))) best = r;
          return best ? { n: num(best.runs), text: `${num(best.runs)}${isOut(best) ? "" : "*"}` } : { n: null, text: "-" };
        },
      },
      average: rate("Average", (rows) => battingAverage(sum(rows, "runs"), rows.filter(isOut).length)),
      strike_rate: rate("Strike rate", (rows) => strikeRate(sum(rows, "runs"), sum(rows, "balls"))),
    },
    columns: ["match", "against", "runs", "balls", "dismissal"],
  },
  bowling: {
    about: "one row for each innings a named bowler bowled in, from matches scored ball by ball",
    fields: {
      player: { label: "Bowler" }, team: { label: "Team" }, against: { label: "Against" }, ...MATCH_FIELDS, innings: { label: "Innings" }, overs: { label: "Overs" }, balls: { label: "Balls", num: true },
      runs: { label: "Runs", num: true }, wickets: { label: "Wickets", num: true }, maidens: { label: "Maidens", num: true }, dots: { label: "Dots", num: true }, wides: { label: "Wides", num: true },
      no_balls: { label: "No-balls", num: true }, figures: { label: "Figures" }, result: { label: "Result" },
    },
    measures: {
      innings: counted("Innings"),
      overs: { label: "Overs", of: (rows) => { const b = sum(rows, "balls"); return { n: b / 6, text: oversOf(b) }; } },
      balls: total("Balls", "balls"),
      runs: total("Runs", "runs"),
      wickets: total("Wickets", "wickets"),
      maidens: total("Maidens", "maidens"),
      dots: total("Dots", "dots"),
      wides: total("Wides", "wides"),
      no_balls: total("No-balls", "no_balls"),
      economy: rate("Economy", (rows) => economy(sum(rows, "runs"), sum(rows, "balls"))),
      average: rate("Average", (rows) => bowlingAverage(sum(rows, "runs"), sum(rows, "wickets"))),
      strike_rate: rate("Balls a wicket", (rows) => (sum(rows, "wickets") > 0 ? (sum(rows, "balls") / sum(rows, "wickets")).toFixed(1) : "-")),
      best: {
        label: "Best",
        of: (rows) => {
          let best: Row | null = null;
          for (const r of rows) if (num(r.balls) > 0 && (!best || num(r.wickets) > num(best.wickets) || (num(r.wickets) === num(best.wickets) && num(r.runs) < num(best.runs)))) best = r;
          return best ? { n: num(best.wickets) * 1000 - num(best.runs), text: `${num(best.wickets)}/${num(best.runs)}` } : { n: null, text: "-" };
        },
      },
    },
    columns: ["match", "against", "overs", "runs", "wickets"],
  },
  fielding: {
    about: "one row for each catch, stumping and run out a named fielder made, from matches scored ball by ball",
    fields: { player: { label: "Fielder" }, team: { label: "Team" }, against: { label: "Against" }, ...MATCH_FIELDS, kind: { label: "Kind" }, batter: { label: "Batter" }, bowler: { label: "Bowler" } },
    measures: {
      dismissals: counted("Dismissals"),
      catches: counted("Catches", (r) => r.kind === "catch"),
      stumpings: counted("Stumpings", (r) => r.kind === "stumping"),
      run_outs: counted("Run outs", (r) => r.kind === "run out"),
    },
    columns: ["match", "player", "kind", "batter"],
  },
  overs: {
    about: "one row for each over bowled, from matches scored ball by ball",
    fields: { team: { label: "Batting" }, against: { label: "Bowling" }, ...MATCH_FIELDS, innings: { label: "Innings" }, over: { label: "Over", num: true }, bowler: { label: "Bowler" }, runs: { label: "Runs", num: true }, wickets: { label: "Wickets", num: true } },
    measures: {
      overs: counted("Overs"),
      runs: total("Runs", "runs"),
      wickets: total("Wickets", "wickets"),
      highest: { label: "Most in an over", of: (rows) => (rows.length ? said(Math.max(...rows.map((r) => num(r.runs)))) : { n: null, text: "-" }) },
      run_rate: rate("Runs an over", (rows) => (rows.length ? (sum(rows, "runs") / rows.length).toFixed(2) : "-")),
    },
    columns: ["match", "team", "over", "bowler", "runs", "wickets"],
  },
  team_innings: {
    about: "one row for each team's innings in every finished match with a score, typed results too",
    fields: { team: { label: "Team" }, against: { label: "Against" }, ...MATCH_FIELDS, runs: { label: "Runs", num: true }, wickets: { label: "Wickets", num: true }, overs: { label: "Overs" }, score: { label: "Score" }, result: { label: "Result" } },
    measures: {
      innings: counted("Innings"),
      runs: total("Runs", "runs"),
      wickets: total("Wickets lost", "wickets"),
      highest: { label: "Highest", of: (rows) => (rows.length ? said(Math.max(...rows.map((r) => num(r.runs)))) : { n: null, text: "-" }) },
      lowest: { label: "Lowest", of: (rows) => (rows.length ? said(Math.min(...rows.map((r) => num(r.runs)))) : { n: null, text: "-" }) },
      run_rate: rate("Runs an over", (rows) => economy(sum(rows, "runs"), sum(rows, "balls"))),
      wins: counted("Won", (r) => r.result === "won"),
    },
    columns: ["match", "team", "score", "overs", "result"],
  },
  matches: {
    about: "one row for each finished match",
    fields: { ...MATCH_FIELDS, home: { label: "Home" }, away: { label: "Away" }, winner: { label: "Winner" }, loser: { label: "Lost" }, result: { label: "Result" }, home_score: { label: "Home score" }, away_score: { label: "Away score" }, scorecard: { label: "Scored" } },
    measures: { matches: counted("Matches") },
    columns: ["match", "home", "away", "result"],
  },
  teams: {
    about: "one row for each team in the points table, in table order",
    fields: {
      position: { label: "Pos", num: true }, team: { label: "Team" }, played: { label: "P", num: true }, won: { label: "W", num: true }, lost: { label: "L", num: true }, tied: { label: "T", num: true },
      no_result: { label: "NR", num: true }, points: { label: "Pts", num: true }, nrr: { label: "NRR" }, runs_for: { label: "Runs for", num: true }, runs_against: { label: "Runs against", num: true },
    },
    measures: { teams: counted("Teams") },
    columns: ["position", "team", "played", "won", "lost", "points", "nrr"],
  },
};

export const TABLE_NAMES = Object.keys(TABLES) as TableName[];

/* ------------------------------------------------------------------ */
/* A view asked for, and working it out                                */
/* ------------------------------------------------------------------ */

export type FilterOp = "is" | "not" | "gt" | "gte" | "lt" | "lte";
export type ViewSpec = {
  title: string;
  table: string;
  filters?: { field: string; op: string; value: string | number }[];
  /** Fields to group by, two at most. */
  group?: string[];
  /** Measure names of the table. */
  measures?: string[];
  /** With no group and no measure: the fields to list. */
  columns?: string[];
  /** Groups kept only where a measure passes: "at least 10 balls". */
  having?: { measure: string; op: string; value: number }[];
  sort?: { by: string; dir?: string } | null;
  limit?: number | null;
  show?: string | null;
};

const simple = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
const OPS: ReadonlySet<string> = new Set(["is", "not", "gt", "gte", "lt", "lte"]);
const cmp = (a: number, op: string, b: number) => (op === "gt" ? a > b : op === "gte" ? a >= b : op === "lt" ? a < b : op === "lte" ? a <= b : op === "not" ? a !== b : a === b);

/**
 * The values of a text field that a filter's words mean: the exact one
 * (however it is cased or spaced), else every value that has each word
 * asked for as a word or the start of one ("abhishek" is Abhishek
 * Lonkar, "parate" is Parate Warriors). Empty: nothing by that name.
 */
function meant(rows: Row[], field: string, asked: string): Set<string> {
  const want = simple(asked);
  const values = [...new Set(rows.map((r) => r[field]).filter((v): v is string => typeof v === "string" && v !== ""))];
  const exact = values.filter((v) => simple(v) === want);
  if (exact.length) return new Set(exact);
  const words = want.split(" ").filter(Boolean);
  if (!words.length) return new Set();
  return new Set(values.filter((v) => { const have = simple(v).split(" "); return words.every((w) => have.some((h) => h === w || (w.length >= 3 && h.startsWith(w)))); }));
}

const clean = (s: string, max: number) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const cellText = (v: Cell): string => (v === null || v === "" ? "-" : typeof v === "number" ? v.toLocaleString("en-IN") : v);

/** Where a table's numbers are from, said under every view. */
export function viewNote(table: TableName, d: Pick<TournamentData, "scored" | "unscored">): string {
  const matches = (n: number) => `${n} ${n === 1 ? "match" : "matches"}`;
  if (table === "teams") return "The points table as it stands.";
  if (table === "matches" || table === "team_innings") return "From every finished match with a result.";
  return `From ${matches(d.scored)} scored ball by ball.${d.unscored ? ` ${matches(d.unscored)} with a typed result ${d.unscored === 1 ? "has" : "have"} no scorecard and ${d.unscored === 1 ? "is" : "are"} not counted.` : ""}`;
}

/**
 * One view worked out. null when the view asks for something this file
 * does not have (an unknown table, field, measure or operator): it is
 * not drawn, never half drawn. A view that matches nothing comes back
 * with no rows, so the answer can say so.
 */
export function runView(spec: ViewSpec, d: TournamentData): AskView | null {
  if (!spec || typeof spec !== "object" || !Object.hasOwn(TABLES, spec.table)) return null;
  const name = spec.table as TableName;
  const def = TABLES[name];
  const field = (f: unknown): f is string => typeof f === "string" && Object.hasOwn(def.fields, f);
  const measure = (m: unknown): m is string => typeof m === "string" && Object.hasOwn(def.measures, m);

  let rows = d[name];
  for (const f of spec.filters ?? []) {
    if (!f || !field(f.field) || !OPS.has(f.op)) return null;
    const isNum = !!def.fields[f.field].num;
    if (f.op === "is" || f.op === "not") {
      if (isNum) {
        const want = Number(f.value);
        if (!Number.isFinite(want)) return null;
        rows = rows.filter((r) => cmp(num(r[f.field]), f.op, want));
      } else {
        // "Titans|Kings": either of them.
        const set = new Set(String(f.value).split("|").flatMap((v) => [...meant(d[name], f.field, v)]));
        rows = rows.filter((r) => (typeof r[f.field] === "string" && set.has(r[f.field] as string)) === (f.op === "is"));
      }
    } else {
      const want = Number(f.value);
      if (!isNum || !Number.isFinite(want)) return null;
      rows = rows.filter((r) => r[f.field] !== null && cmp(num(r[f.field]), f.op, want));
    }
  }

  const group = spec.group ?? [];
  const measures = spec.measures ?? [];
  if (group.length > 2 || !group.every(field) || measures.length > 6 || !measures.every(measure)) return null;
  const limit = Math.max(1, Math.min(ROWS_MAX, Math.floor(Number(spec.limit)) || ROWS_DEFAULT));
  const title = clean(spec.title ?? "", TITLE_MAX) || "From the scorecards";
  const note = viewNote(name, d);
  const dir = spec.sort?.dir === "asc" ? 1 : -1;

  // A plain list of rows.
  if (!group.length && !measures.length) {
    const cols = (spec.columns ?? []).filter(field).slice(0, 8);
    const shown = cols.length ? cols : def.columns;
    const by = spec.sort && field(spec.sort.by) ? spec.sort.by : null;
    const sorted = by ? [...rows].sort((a, b) => (def.fields[by].num ? (num(a[by]) - num(b[by])) * dir : String(a[by] ?? "").localeCompare(String(b[by] ?? "")) * dir)) : rows;
    return {
      title,
      kind: "table",
      columns: shown.map((c) => ({ label: def.fields[c].label, num: !!def.fields[c].num })),
      rows: sorted.slice(0, limit).map((r) => shown.map((c) => cellText(r[c]))),
      bars: null,
      more: Math.max(0, sorted.length - limit),
      note,
    };
  }

  // Grouped, or one row of totals.
  const used = measures.length ? measures : [Object.keys(def.measures)[0]];
  const groups = new Map<string, { keys: Cell[]; rows: Row[] }>();
  for (const r of rows) {
    const keys = group.map((g) => r[g]);
    const k = keys.map((x) => (x === null ? "" : String(x))).join("\u0001");
    const g = groups.get(k);
    if (g) g.rows.push(r);
    else groups.set(k, { keys, rows: [r] });
  }
  if (!group.length && !groups.size) groups.set("", { keys: [], rows: [] });
  let out = [...groups.values()].map((g) => ({ keys: g.keys, vals: used.map((m) => def.measures[m].of(g.rows)), all: g.rows }));
  for (const h of spec.having ?? []) {
    if (!h || !measure(h.measure) || !OPS.has(h.op) || !Number.isFinite(Number(h.value))) return null;
    out = out.filter((g) => { const v = def.measures[h.measure].of(g.all).n; return v !== null && cmp(v, h.op, Number(h.value)); });
  }
  const by = spec.sort?.by;
  const at = by && measure(by) ? used.indexOf(by) : -1;
  const gAt = by && field(by) ? group.indexOf(by) : -1;
  if (gAt >= 0) {
    const numeric = !!def.fields[group[gAt]].num;
    out.sort((a, b) => (numeric ? (num(a.keys[gAt]) - num(b.keys[gAt])) * dir : String(a.keys[gAt] ?? "").localeCompare(String(b.keys[gAt] ?? "")) * dir));
  } else {
    // By the measure asked for (worked out even when it is not shown), else the first one shown; a value that cannot be worked out goes last.
    const pick = (g: (typeof out)[number]) => (at >= 0 ? g.vals[at].n : by && measure(by) ? def.measures[by].of(g.all).n : g.vals[0].n);
    out.sort((a, b) => { const x = pick(a); const y = pick(b); return x === null ? (y === null ? 0 : 1) : y === null ? -1 : (x - y) * dir; });
  }
  const total = out.length;
  if (group.length) out = out.slice(0, limit);
  const columns = [...group.map((g) => ({ label: def.fields[g].label, num: false })), ...used.map((m) => ({ label: def.measures[m].label, num: true }))];
  const body = out.map((g) => [...g.keys.map(cellText), ...g.vals.map((v) => v.text)]);
  const wanted = spec.show === "tiles" || spec.show === "bars" || spec.show === "table" ? spec.show : null;
  const kind: AskView["kind"] = !group.length ? "tiles" : used.length === 1 && wanted !== "table" ? "bars" : "table";
  const top = Math.max(0, ...out.map((g) => g.vals[0].n ?? 0));
  return {
    title,
    kind,
    columns,
    rows: body,
    bars: kind === "bars" ? out.map((g) => (top > 0 ? Math.max(0, g.vals[0].n ?? 0) / top : 0)) : null,
    more: group.length ? Math.max(0, total - limit) : 0,
    note,
  };
}

/** Every view asked for that can be worked out, VIEWS_MAX at most. */
export function runViews(specs: readonly ViewSpec[] | null | undefined, d: TournamentData): AskView[] {
  const out: AskView[] = [];
  for (const s of specs ?? []) {
    const v = runView(s, d);
    if (v && out.length < VIEWS_MAX) out.push(v);
  }
  return out;
}

/** A view has something to show. Tiles of all zeros from no rows do not. */
export const viewHasRows = (v: AskView): boolean => v.rows.length > 0 && !(v.kind === "tiles" && v.rows[0].every((c) => c === "0" || c === "-"));

/**
 * A view's numbers in a few words, for the reply's own sentence (and for
 * whoever reads the chat without the pictures): bars "caught 3, run out
 * 1"; tiles "44 runs, 6 innings"; nothing for a table.
 */
export function viewSummary(v: AskView, max = 6): string {
  if (!viewHasRows(v)) return "";
  if (v.kind === "tiles") return v.columns.map((c, i) => `${v.rows[0][i]} ${c.label.toLowerCase()}`).join(", ");
  if (v.kind === "bars") {
    const said = v.rows.slice(0, max).map((r) => `${r.slice(0, -1).join(", ")} ${r[r.length - 1]}`);
    const left = v.rows.length + v.more - said.length;
    return `${said.join(", ")}${left > 0 ? ` and ${left} more` : ""}`;
  }
  return "";
}

/* ------------------------------------------------------------------ */
/* What the model is told it can ask for                               */
/* ------------------------------------------------------------------ */

/** The tables, their fields and measures as text for the model's instructions: built from TABLES, so they cannot drift apart. */
export function tablesGuide(): string {
  return TABLE_NAMES.map((t) => {
    const def = TABLES[t];
    return `${t}: ${def.about}. Fields: ${Object.keys(def.fields).join(", ")}. Measures: ${Object.keys(def.measures).join(", ")}.`;
  }).join("\n");
}

/** The values a few fields take, for the same instructions. */
export const VALUES_GUIDE = `how (batting): ${HOW_VALUES.join(", ")}. kind (fielding): catch, stumping, run out. result: won, lost, tied, no result, in play. innings: 1st, 2nd. stage: league, semi-final, final.`;

/* ------------------------------------------------------------------ */
/* Views built in code for the usual questions                         */
/* ------------------------------------------------------------------ */

const is = (field: string, value: string) => ({ field, op: "is", value });

/** A player's numbers: batting tiles and innings, bowling tiles and spells. Only what they did. */
export function playerSpecs(p: { name: string; team: string }): ViewSpec[] {
  const mine = [is("player", p.name), is("team", p.team)];
  return [
    { title: `${p.name}: batting`, table: "batting", filters: mine, measures: ["innings", "runs", "highest", "average", "strike_rate", "boundaries"] },
    { title: `${p.name}: each innings`, table: "batting", filters: mine, columns: ["match", "against", "runs", "balls", "dismissal"], limit: ROWS_MAX },
    { title: `${p.name}: bowling`, table: "bowling", filters: mine, measures: ["overs", "wickets", "runs", "economy", "best"] },
    { title: `${p.name}: each spell`, table: "bowling", filters: mine, columns: ["match", "against", "overs", "runs", "wickets"], limit: ROWS_MAX },
  ];
}

/** How a player got out, by type and innings by innings; with no player, every dismissal in the tournament by type. */
export function outsSpecs(p: { name: string; team: string } | null): ViewSpec[] {
  if (!p) return [{ title: "Dismissals by type", table: "batting", filters: [{ field: "how", op: "not", value: "not out" }], group: ["how"], measures: ["innings"], show: "bars" }];
  const mine = [is("player", p.name), is("team", p.team)];
  return [
    { title: `How ${p.name} got out`, table: "batting", filters: mine, group: ["how"], measures: ["innings"], show: "bars" },
    { title: `${p.name}: each innings`, table: "batting", filters: mine, columns: ["match", "against", "runs", "balls", "dismissal"], limit: ROWS_MAX },
  ];
}

/** The usual lists as pictures: who has the most of something. */
export const LIST_SPECS: Record<string, ViewSpec> = {
  topScorer: { title: "Most runs", table: "batting", group: ["player", "team"], measures: ["runs"], limit: 5, show: "bars" },
  topBowler: { title: "Most wickets", table: "bowling", group: ["player", "team"], measures: ["wickets"], having: [{ measure: "wickets", op: "gt", value: 0 }], limit: 5, show: "bars" },
  sixes: { title: "Most sixes", table: "batting", group: ["player", "team"], measures: ["sixes"], having: [{ measure: "sixes", op: "gt", value: 0 }], limit: 5, show: "bars" },
  fours: { title: "Most fours", table: "batting", group: ["player", "team"], measures: ["fours"], having: [{ measure: "fours", op: "gt", value: 0 }], limit: 5, show: "bars" },
  table: { title: "Points table", table: "teams", columns: ["position", "team", "played", "won", "lost", "points", "nrr"], limit: ROWS_MAX },
};
