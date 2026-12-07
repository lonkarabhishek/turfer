import { fieldText } from "./awards";

/**
 * A tournament's summary once it is done (the site owner, 7 Dec 2026:
 * "once tournament is done a detailed summary. Most runs, avg, wickets,
 * fielding, etc etc"): the batting, bowling and fielding tables, the MVP
 * points behind the MVP award (lib/tournament/awards.ts PLAYER_POINTS),
 * the tournament's totals and its records. The player numbers come from
 * the matches scored ball by ball on TapTurf and from nothing else; a
 * result that was typed in has a score and a margin, so it counts in the
 * team records only, and the page says how many matches the tables stand
 * on. Nothing is stored: lib/ask/tournamentSummary.ts builds it from the
 * facts Ask TapTurf already reads, GET /api/tournament/<code>/summary
 * serves it, and this file is its shape, its sums, the way the browser
 * reads it again, and every word people read.
 *
 * Pure, relative imports only, tested in summary.test.ts
 * (npm run test:tournament).
 */

/** Rows a table shows at most. */
export const SUMMARY_ROWS = 10;

export type BatRow = { name: string; team: string; inns: number; no: number; runs: number; balls: number; avg: string; sr: string; hs: string; fours: number; sixes: number };
export type BowlRow = { name: string; team: string; inns: number; overs: string; runs: number; wickets: number; econ: string; avg: string; best: string };
export type FieldRow = { name: string; team: string; c: number; st: number; ro: number; total: number };
export type MvpRow = { name: string; team: string; bat: number; bowl: number; field: number; total: number };
export type SummaryRecord = { label: string; text: string };

export type TournamentSummary = {
  /** Matches with a result, and matches in all. */
  played: number;
  total: number;
  /** Cricket scorecards the player numbers come from. */
  scored: number;
  /** The winner's name, "shared", or null while undecided. */
  champion: string | null;
  /** From the scorecards read; null with none. */
  totals: { runs: number; wickets: number; fours: number; sixes: number } | null;
  batting: BatRow[];
  bowling: BowlRow[];
  fielding: FieldRow[];
  mvp: MvpRow[];
  records: SummaryRecord[];
};

export const NO_SUMMARY: TournamentSummary = { played: 0, total: 0, scored: 0, champion: null, totals: null, batting: [], bowling: [], fielding: [], mvp: [], records: [] };

/* ------------------------------------------------------------------ */
/* The sums                                                            */
/* ------------------------------------------------------------------ */

/** Runs for each time out, two decimals; "-" for a batter never out. */
export const battingAverage = (runs: number, outs: number): string => (outs > 0 ? (runs / outs).toFixed(2) : "-");
/** Runs per 100 balls, one decimal; "-" with no ball faced. */
export const strikeRate = (runs: number, balls: number): string => (balls > 0 ? ((runs * 100) / balls).toFixed(1) : "-");
/** Runs an over, two decimals; "-" with no ball bowled. */
export const economy = (runs: number, balls: number): string => (balls > 0 ? ((runs * 6) / balls).toFixed(2) : "-");
/** Runs for each wicket, two decimals; "-" with no wicket. */
export const bowlingAverage = (runs: number, wickets: number): string => (wickets > 0 ? (runs / wickets).toFixed(2) : "-");
/** "7.4" from 46 balls, "8" from 48. */
export const oversOf = (balls: number): string => (balls % 6 === 0 ? String(balls / 6) : `${Math.floor(balls / 6)}.${balls % 6}`);

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

const n = (x: number) => x.toLocaleString("en-IN");
const count = (x: number, one: string, many = `${one}s`) => `${n(x)} ${x === 1 ? one : many}`;

export type SummaryTab = "batting" | "bowling" | "fielding" | "mvp";
export const SUMMARY_TABS: readonly SummaryTab[] = ["batting", "bowling", "fielding", "mvp"];

export const SUMMARY_COPY = {
  heading: "Tournament summary",
  tabs: { batting: "Batting", bowling: "Bowling", fielding: "Fielding", mvp: "MVP points" } as Record<SummaryTab, string>,
  records: "Records",
  champions: (name: string) => `Champions: ${name}`,
  shared: "Title shared",
  /** Where the player numbers come from, said under the tables. */
  from: (scored: number, played: number) =>
    scored >= played
      ? `From the scorecards of ${scored === 1 ? "the match" : `all ${n(scored)} matches`}, scored live on TapTurf.`
      : `From the ${count(scored, "match", "matches")} scored live on TapTurf, of ${n(played)} played. A result that was typed in has no scorecard, so its players are not counted.`,
  /** A tournament of typed results only. */
  noCards: "Batting, bowling and fielding numbers come from matches scored live on TapTurf. This tournament's results were typed in, so there are none.",
  mvpHow: "MVP points: 1 for a run, 20 for a wicket, 8 for a catch, stumping or run out.",
  loading: "Working out the summary",
  failed: "The summary could not be read just now.",
  share: "Share summary",
  copied: "Summary copied",
  /** Column heads, each with what it stands for (read out, and the cell's title). */
  cols: {
    inns: ["Inns", "Innings"],
    no: ["NO", "Not out"],
    runs: ["Runs", "Runs"],
    avg: ["Avg", "Average"],
    sr: ["SR", "Strike rate: runs per 100 balls"],
    hs: ["HS", "Highest score"],
    fours: ["4s", "Fours"],
    sixes: ["6s", "Sixes"],
    overs: ["Ov", "Overs"],
    wickets: ["Wkts", "Wickets"],
    econ: ["Econ", "Economy: runs an over"],
    best: ["Best", "Best bowling in a match"],
    c: ["Ct", "Catches"],
    st: ["St", "Stumpings"],
    ro: ["RO", "Run outs"],
    total: ["Total", "Total"],
    bat: ["Bat", "Batting points"],
    bowl: ["Bowl", "Bowling points"],
    field: ["Field", "Fielding points"],
    pts: ["Pts", "MVP points"],
  } as Record<string, readonly [string, string]>,
} as const;

/**
 * "12 matches · 1,840 runs · 96 wickets · 54 sixes · 120 fours", only what
 * there is. When some results were typed in, the runs are said to be the
 * scored matches' own: "9 matches · In the 3 scored live: 227 runs · ...".
 */
export function totalsLine(s: Pick<TournamentSummary, "played" | "scored" | "totals">): string {
  const t = s.totals;
  const matches = count(s.played, "match", "matches");
  if (!t) return matches;
  const numbers = [count(t.runs, "run"), count(t.wickets, "wicket"), ...(t.sixes ? [count(t.sixes, "six", "sixes")] : []), ...(t.fours ? [count(t.fours, "four")] : [])].join(" · ");
  return s.scored < s.played ? `${matches} · In the ${n(s.scored)} scored live: ${numbers}` : `${matches} · ${numbers}`;
}

/** Whether there is anything to show. */
export const hasSummary = (s: TournamentSummary): boolean => s.played > 0 && (s.scored > 0 || s.records.length > 0);

/**
 * The summary as plain text for a share sheet or WhatsApp: the name, the
 * champion, the totals, the top three of each table and the records, then
 * the tournament's link.
 */
export function summaryText(name: string, s: TournamentSummary, url: string): string {
  const out: string[] = [`${name}: tournament summary`];
  if (s.champion) out.push(s.champion === "shared" ? SUMMARY_COPY.shared : SUMMARY_COPY.champions(s.champion));
  out.push(totalsLine(s));
  const who = (r: { name: string; team: string }) => `${r.name}${r.team ? ` (${r.team})` : ""}`;
  const block = <T extends { name: string; team: string }>(title: string, rows: T[], said: (r: T) => string) => {
    if (!rows.length) return;
    out.push("", title, ...rows.slice(0, 3).map((r, i) => `${i + 1}. ${who(r)}: ${said(r)}`));
  };
  block("Most runs", s.batting.filter((r) => r.runs > 0), (r) => `${n(r.runs)}${r.avg !== "-" ? `, average ${r.avg}` : ""}`);
  block("Most wickets", s.bowling.filter((r) => r.wickets > 0), (r) => `${n(r.wickets)}, economy ${r.econ}`);
  block("In the field", s.fielding, (r) => fieldText(r));
  block("MVP points", s.mvp, (r) => n(r.total));
  if (s.records.length) out.push("", ...s.records.map((r) => `${r.label}: ${r.text}`));
  out.push("", url);
  return out.join("\n");
}

/* ------------------------------------------------------------------ */
/* The route's answer, read again in the browser                       */
/* ------------------------------------------------------------------ */

const oneLine = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const int = (x: unknown) => (typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= 1_000_000 ? x : 0);
const stat = (x: unknown) => {
  const s = oneLine(x, 12);
  return /^(-|\d{1,6}(\.\d{1,2})?\*?|\d{1,2}\/\d{1,4})$/.test(s) ? s : "-";
};
const rows = <T>(x: unknown, read: (o: Record<string, unknown>, name: string, team: string) => T): T[] =>
  (Array.isArray(x) ? x : [])
    .slice(0, SUMMARY_ROWS * 4)
    .flatMap((v) => {
      if (!v || typeof v !== "object") return [];
      const o = v as Record<string, unknown>;
      const name = oneLine(o.name, 60);
      return name ? [read(o, name, oneLine(o.team, 40))] : [];
    })
    .slice(0, SUMMARY_ROWS);

/** GET /api/tournament/<code>/summary's answer; anything that is not one is no summary. */
export function readSummary(x: unknown): TournamentSummary {
  if (!x || typeof x !== "object" || Array.isArray(x)) return NO_SUMMARY;
  const o = x as Record<string, unknown>;
  const t = o.totals && typeof o.totals === "object" ? (o.totals as Record<string, unknown>) : null;
  return {
    played: int(o.played),
    total: int(o.total),
    scored: int(o.scored),
    champion: oneLine(o.champion, 60) || null,
    totals: t ? { runs: int(t.runs), wickets: int(t.wickets), fours: int(t.fours), sixes: int(t.sixes) } : null,
    batting: rows(o.batting, (r, name, team) => ({ name, team, inns: int(r.inns), no: int(r.no), runs: int(r.runs), balls: int(r.balls), avg: stat(r.avg), sr: stat(r.sr), hs: stat(r.hs), fours: int(r.fours), sixes: int(r.sixes) })),
    bowling: rows(o.bowling, (r, name, team) => ({ name, team, inns: int(r.inns), overs: stat(r.overs), runs: int(r.runs), wickets: int(r.wickets), econ: stat(r.econ), avg: stat(r.avg), best: stat(r.best) })),
    fielding: rows(o.fielding, (r, name, team) => ({ name, team, c: int(r.c), st: int(r.st), ro: int(r.ro), total: int(r.total) })),
    mvp: rows(o.mvp, (r, name, team) => ({ name, team, bat: int(r.bat), bowl: int(r.bowl), field: int(r.field), total: int(r.total) })),
    records: (Array.isArray(o.records) ? o.records : []).slice(0, 12).flatMap((v) => {
      const r = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
      const label = oneLine(r.label, 40);
      const text = oneLine(r.text, 200);
      return label && text ? [{ label, text }] : [];
    }),
  };
}
