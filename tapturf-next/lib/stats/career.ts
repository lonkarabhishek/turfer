import { KIND_NOT_SET, kindLabel, readKind, type MatchKind } from "../cricket/kind";
import { USERNAME_RE } from "../account/tag";
import { battingAverage, bowlingAverage, economy, oversOf, strikeRate } from "../cricket/rates";

/**
 * A player's cricket stats on TapTurf: what one finished match gave them
 * (a line), and their totals over every such match (a career).
 *
 * What counts, and nothing else: a match scored to the end on the Live
 * Cricket Scorer with its live link on (those are the only matches
 * TapTurf's server ever sees), for a player the scorer tagged with a
 * TapTurf profile that is public ("Let others find and tag me" on, which
 * the server checks on every write of the match). A name that was only
 * typed is nobody's stats, and a match kept on the scorer's phone is
 * never counted. The player can take any match out of their own stats.
 *
 * Pure, relative imports only (npm run test:stats). The lines are made
 * from a scorecard in lines.ts, which is the only file here that needs
 * the scoring engine; this one is safe for a page or the browser.
 */

export type Res = "w" | "l" | "t" | "n";

/** The numbers of one player in one match. Short keys: they travel to the database and back as they are. */
export type StatNumbers = {
  /** Innings they came in to bat (two only for someone who played for both sides), and how often they were out. */
  bi: number;
  bo: number;
  /** Runs, balls faced, fours, sixes. */
  r: number;
  b: number;
  f4: number;
  s6: number;
  /** Their highest score of the match, and whether they were out for it. */
  hs: number;
  hso: boolean;
  /** Innings they bowled in, legal balls, runs given, wickets, maidens. */
  wi: number;
  wb: number;
  wr: number;
  w: number;
  m: number;
  /** Their best figures in one innings of the match: wickets, for runs. */
  bw: number;
  br: number;
  /** Catches, stumpings, run outs. */
  c: number;
  st: number;
  ro: number;
  /** The scorecard's player of the match. */
  pm: boolean;
};

/** One tagged player's line of one finished match, as the server sends it to be kept. */
export type StatLine = StatNumbers & { u: string; team: string; vs: string; res: Res };

/** A kept line as the player's own list reads it. code and match name the scorecard; on is India's date. */
export type StatRow = StatNumbers & { code: string; match: string; on: string; team: string; vs: string; res: Res; hidden: boolean; /** What kind of cricket (lib/cricket/kind.ts), stamped on the line by the database from its scorecard or tournament; null when never said. */ kind?: MatchKind | null };

/** At most this many tagged players in one match are kept (two full sides and spare). */
export const STAT_LINES_MAX = 40;
/** A player's list holds their newest this many matches; the totals are over the same rows. */
export const STAT_ROWS_MAX = 500;
/** Team names are cut to this before they are kept. */
export const STAT_NAME_MAX = 40;

export const NO_NUMBERS: StatNumbers = { bi: 0, bo: 0, r: 0, b: 0, f4: 0, s6: 0, hs: 0, hso: false, wi: 0, wb: 0, wr: 0, w: 0, m: 0, bw: 0, br: 0, c: 0, st: 0, ro: 0, pm: false };

const int = (x: unknown, max: number): number => (typeof x === "number" && Number.isFinite(x) ? Math.min(max, Math.max(0, Math.floor(x))) : 0);
const text = (x: unknown): string => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, STAT_NAME_MAX) : "");
const isRes = (x: unknown): x is Res => x === "w" || x === "l" || x === "t" || x === "n";

/** The numbers of a line or a row, each within what one match can hold; anything else is 0. */
export function readNumbers(x: unknown): StatNumbers {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  return {
    bi: int(o.bi, 2),
    bo: int(o.bo, 2),
    r: int(o.r, 999),
    b: int(o.b, 999),
    f4: int(o.f4, 999),
    s6: int(o.s6, 999),
    hs: int(o.hs, 999),
    hso: o.hso === true,
    wi: int(o.wi, 2),
    wb: int(o.wb, 999),
    wr: int(o.wr, 999),
    w: int(o.w, 20),
    m: int(o.m, 99),
    bw: int(o.bw, 10),
    br: int(o.br, 999),
    c: int(o.c, 20),
    st: int(o.st, 20),
    ro: int(o.ro, 20),
    pm: o.pm === true,
  };
}

/** A player's kept lines as public.player_stats_of answers them; a row that is not one is left out. */
export function readStatRows(x: unknown): StatRow[] {
  if (!Array.isArray(x)) return [];
  const out: StatRow[] = [];
  for (const raw of x) {
    if (out.length >= STAT_ROWS_MAX) break;
    const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    if (typeof o.code !== "string" || !/^[a-z0-9]{12}$/.test(o.code)) continue;
    if (typeof o.match !== "string" || !/^[a-z0-9]{1,24}$/i.test(o.match)) continue;
    if (typeof o.on !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.on)) continue;
    out.push({ ...readNumbers(o), code: o.code, match: o.match, on: o.on, team: text(o.team), vs: text(o.vs), res: isRes(o.res) ? o.res : "n", hidden: o.hidden === true, kind: readKind(o.k) });
  }
  return out;
}

/** A line fit to be kept: a real username and numbers within bounds. Null for anything else. */
export function readLine(x: unknown): StatLine | null {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  if (typeof o.u !== "string" || !USERNAME_RE.test(o.u)) return null;
  return { ...readNumbers(o), u: o.u, team: text(o.team), vs: text(o.vs), res: isRes(o.res) ? o.res : "n" };
}

export type Career = {
  /** Matches counted, and how they went for the player's side. */
  matches: number;
  won: number;
  lost: number;
  tied: number;
  bat: { inns: number; notOut: number; runs: number; balls: number; best: string | null; avg: string; sr: string; fours: number; sixes: number };
  bowl: { inns: number; balls: number; overs: string; runs: number; wickets: number; best: string | null; econ: string; avg: string; maidens: number };
  field: { catches: number; stumpings: number; runOuts: number; total: number };
  potm: number;
  /**
   * The same matches by what kind of cricket they were (the site owner, 16 Dec 2026: "once players are scored show
   * that difference"), most matches first, the ones with no type last. Absent when no counted match has a type, so a
   * player whose matches were all scored before the question sees nothing new.
   */
  byKind?: KindLine[];
};

/** One kind of cricket in a player's totals: matches, runs and wickets from those matches only. */
export type KindLine = { kind: MatchKind | null; label: string; matches: number; runs: number; wickets: number };

/**
 * The totals over a player's matches. A match they took out (hidden) is
 * no part of any number. Highest score: the most runs in one innings, not
 * out ahead of out on the same runs. Best bowling: the most wickets in
 * one innings, then the fewest runs. The average and rates are the
 * tournament summary's own sums (lib/cricket/rates.ts), so one player
 * reads the same in both.
 */
export function careerOf(rows: readonly StatRow[]): Career {
  let matches = 0, won = 0, lost = 0, tied = 0, potm = 0;
  let bi = 0, bo = 0, r = 0, b = 0, f4 = 0, s6 = 0;
  let hs: { runs: number; out: boolean } | null = null;
  let wi = 0, wb = 0, wr = 0, w = 0, m = 0;
  let best: { w: number; r: number } | null = null;
  let c = 0, st = 0, ro = 0;
  for (const x of rows) {
    if (x.hidden) continue;
    matches++;
    if (x.res === "w") won++;
    else if (x.res === "l") lost++;
    else if (x.res === "t") tied++;
    if (x.pm) potm++;
    bi += x.bi;
    bo += Math.min(x.bo, x.bi);
    r += x.r;
    b += x.b;
    f4 += x.f4;
    s6 += x.s6;
    if (x.bi > 0 && (!hs || x.hs > hs.runs || (x.hs === hs.runs && hs.out && !x.hso))) hs = { runs: x.hs, out: x.hso };
    wi += x.wi;
    wb += x.wb;
    wr += x.wr;
    w += x.w;
    m += x.m;
    if (x.wi > 0 && x.wb > 0 && (!best || x.bw > best.w || (x.bw === best.w && x.br < best.r))) best = { w: x.bw, r: x.br };
    c += x.c;
    st += x.st;
    ro += x.ro;
  }
  const byKind = kindLines(rows);
  return {
    matches,
    won,
    lost,
    tied,
    ...(byKind ? { byKind } : {}),
    bat: { inns: bi, notOut: bi - bo, runs: r, balls: b, best: hs ? `${hs.runs}${hs.out ? "" : "*"}` : null, avg: battingAverage(r, bo), sr: strikeRate(r, b), fours: f4, sixes: s6 },
    bowl: { inns: wi, balls: wb, overs: oversOf(wb), runs: wr, wickets: w, best: best ? `${best.w}/${best.r}` : null, econ: economy(wr, wb), avg: bowlingAverage(wr, w), maidens: m },
    field: { catches: c, stumpings: st, runOuts: ro, total: c + st + ro },
    potm,
  };
}

function kindLines(rows: readonly StatRow[]): KindLine[] | undefined {
  const counted = rows.filter((x) => !x.hidden);
  if (!counted.some((x) => x.kind)) return undefined;
  const by = new Map<string, KindLine>();
  for (const x of counted) {
    const key = x.kind ?? "";
    const line = by.get(key) ?? { kind: x.kind ?? null, label: x.kind ? kindLabel(x.kind) : KIND_NOT_SET, matches: 0, runs: 0, wickets: 0 };
    line.matches++;
    line.runs += x.r;
    line.wickets += x.w;
    by.set(key, line);
  }
  return [...by.values()].sort((a, b) => (a.kind === null ? 1 : 0) - (b.kind === null ? 1 : 0) || b.matches - a.matches);
}

/**
 * The whole career for each type of cricket played (only typed matches; a match with no type counts in the totals
 * alone), most matches first: what a stats filter shows when one type is picked (the site owner, 16 Dec 2026:
 * "Instead of this, give nice filter ... For stats"). Absent when no counted match has a type.
 */
export function careersByKind(rows: readonly StatRow[]): { kind: MatchKind; career: Career }[] | undefined {
  const kinds = [...new Set(rows.filter((x) => !x.hidden && x.kind).map((x) => x.kind as MatchKind))];
  if (!kinds.length) return undefined;
  return kinds
    .map((kind) => ({ kind, career: careerOf(rows.filter((x) => x.kind === kind)) }))
    .filter((x) => x.career.matches > 0)
    .sort((a, b) => b.career.matches - a.career.matches);
}

/** "8 matches · 210 runs · 6 wickets". */
export function kindLineWords(l: KindLine): string {
  return [count(l.matches, "match", "matches"), count(l.runs, "run"), count(l.wickets, "wicket")].join(" · ");
}

/** There is a match to show. */
export const hasCareer = (c: Career | null | undefined): c is Career => !!c && c.matches > 0;

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

export const STATS_COPY = {
  heading: "Cricket stats",
  record: (c: Pick<Career, "won" | "lost" | "tied">) => [c.won ? `${c.won} won` : "", c.lost ? `${c.lost} lost` : "", c.tied ? `${c.tied} tied` : ""].filter(Boolean).join(" · "),
  batting: "Batting",
  bowling: "Bowling",
  fielding: "Fielding",
  potm: (n: number) => `Player of the match ${n === 1 ? "once" : `${n} times`}`,
  /** The player's own tab, with nothing counted yet. */
  none: "No stats yet.",
  how: "When someone scores a cricket match on TapTurf with its live link on and tags you with your profile, your runs, wickets and catches from it are added here once the match is finished.",
  howTag: "Only matches where you are tagged count. A name that is only typed is nobody's stats.",
  /** A profile that is not public cannot be tagged. */
  needsPublic: "To be tagged, turn on “Let others find and tag me” in Profile.",
  matchesHeading: "Your matches",
  matchesNote: "Only you see this list. Your public profile shows the totals.",
  notMe: "Not me",
  notMeHint: "Take this match out of your stats",
  countAgain: "Count it",
  takenOut: "Not counted",
  /** Every match taken out. */
  allOut: "None of your matches is counted right now. Tap Count it on one to bring it back.",
  failed: "That didn't save. Try again.",
  showAll: (n: number) => `Show all ${n} matches`,
  unavailable: "Stats aren't available right now.",
  /** The card (components/profile/StatsHero.tsx). */
  cardLabel: "Cricket",
  form: "Last 5",
  formLabel: "Your last matches, newest first",
  allNumbers: "All numbers",
  /** The Me card's row, the Passport's and the home's card. */
  entryTitle: "Cricket stats",
  seeAll: "See all your stats",
  homeTitle: "Your cricket",
  /** The card's breakdown by kind of cricket (lib/cricket/kind.ts). */
  byKind: "By type of cricket",
  /** In the scorer, under a tagged player. */
  scorerNote: "With the live link on, this match counts on their TapTurf stats once it is finished.",
} as const;

/**
 * The scorecard of a match in the player's own list: /live/<code>. Shown to that player alone (they were tagged in
 * it, and need to see it to say "Not me"), never on a public page. Scorecards are kept (20270121_live_keep_scorecards.sql;
 * the site owner, 16 Dec 2026: "Keep forever"), so every match links to its own; one cleared before that, or turned off
 * by its scorer, says so on its page. null for a day that has not come. today: India's date.
 */
export function scorecardHref(row: Pick<StatRow, "code" | "on">, today: string): string | null {
  const a = Date.parse(`${row.on}T00:00:00Z`);
  const b = Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86_400_000) >= 0 ? `/live/${row.code}` : null;
}

/** "Titans v Strikers", or what there is of it. */
export const rowTitle = (x: Pick<StatRow, "team" | "vs">): string => (x.team && x.vs ? `${x.team} v ${x.vs}` : x.team || x.vs || "Cricket match");

/** "Won", "Lost", "Tied" or nothing for a match with no result. */
export const resWord = (res: Res): string => (res === "w" ? "Won" : res === "l" ? "Lost" : res === "t" ? "Tied" : "");

/** What the player did in one match: "34* off 21 · 2/12 · 1 catch". "Did not bat or bowl" when there is nothing to say. */
export function rowLine(x: StatNumbers): string {
  const parts: string[] = [];
  if (x.bi > 0) parts.push(`${x.r}${x.bo >= x.bi ? "" : "*"} off ${x.b}`);
  if (x.wb > 0) parts.push(`${x.w}/${x.wr}`);
  if (x.c) parts.push(count(x.c, "catch", "catches"));
  if (x.st) parts.push(count(x.st, "stumping"));
  if (x.ro) parts.push(count(x.ro, "run out"));
  return parts.length ? parts.join(" · ") : "Did not bat or bowl";
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Sat 5 Dec 2026" from an India date. Written out by hand, so a server and a phone say the same. */
export function dayWords(on: string): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(on) ? new Date(`${on}T00:00:00Z`) : new Date(NaN);
  return Number.isNaN(d.getTime()) ? "" : `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export type StatTile = { label: string; value: string };

/** How many of a player's last matches the card shows as form. */
export const FORM_MAX = 5;

/** How their side did in their last counted matches, newest first (the rows come newest first). */
export function formOf(rows: readonly StatRow[], max = FORM_MAX): Res[] {
  return rows
    .filter((r) => !r.hidden)
    .slice(0, max)
    .map((r) => r.res);
}

/** "12 matches · 245 runs · 9 wickets": runs only for someone who batted, wickets only for someone who bowled. */
export function entryLine(c: Career): string {
  return [count(c.matches, "match", "matches"), c.bat.inns > 0 ? count(c.bat.runs, "run") : "", c.bowl.balls > 0 ? count(c.bowl.wickets, "wicket") : ""].filter(Boolean).join(" · ");
}

/** parts: the facts of a line, each kept whole when the line wraps. */
export type Hero = { big: StatTile[]; lines: { label: string; parts: string[] }[] };

/**
 * The card's numbers: matches, runs and wickets large, then one line
 * each for the bat, the ball and the field, only where there is
 * something to say (no average for a batter never out, no bowling line
 * for someone who never bowled).
 */
export function heroOf(c: Career): Hero {
  const n = (x: number) => x.toLocaleString("en-IN");
  const lines: Hero["lines"] = [];
  if (c.bat.inns > 0) {
    lines.push({ label: "Bat", parts: [`Highest ${c.bat.best ?? "-"}`, c.bat.avg !== "-" ? `Avg ${c.bat.avg}` : "", c.bat.sr !== "-" ? `SR ${c.bat.sr}` : ""].filter(Boolean) });
  }
  if (c.bowl.balls > 0) {
    lines.push({ label: "Bowl", parts: [`Best ${c.bowl.best ?? "-"}`, `Econ ${c.bowl.econ}`, `${c.bowl.overs} ov`] });
  }
  if (c.field.total > 0) {
    lines.push({ label: "Field", parts: [c.field.catches ? count(c.field.catches, "catch", "catches") : "", c.field.stumpings ? count(c.field.stumpings, "stumping") : "", c.field.runOuts ? count(c.field.runOuts, "run out") : ""].filter(Boolean) });
  }
  return {
    big: [
      { label: c.matches === 1 ? "Match" : "Matches", value: n(c.matches) },
      { label: "Runs", value: n(c.bat.runs) },
      { label: c.bowl.wickets === 1 ? "Wicket" : "Wickets", value: n(c.bowl.wickets) },
    ],
    lines,
  };
}

/** The tiles of each block, in the order they are shown. A block with nothing in it is an empty list. */
export function careerTiles(c: Career): { batting: StatTile[]; bowling: StatTile[]; fielding: StatTile[] } {
  const n = (x: number) => x.toLocaleString("en-IN");
  return {
    batting:
      c.bat.inns > 0
        ? [
            { label: "Runs", value: n(c.bat.runs) },
            { label: "Innings", value: n(c.bat.inns) },
            { label: "Highest", value: c.bat.best ?? "-" },
            { label: "Average", value: c.bat.avg },
            { label: "Strike rate", value: c.bat.sr },
            { label: "Not out", value: n(c.bat.notOut) },
            { label: "Fours", value: n(c.bat.fours) },
            { label: "Sixes", value: n(c.bat.sixes) },
          ]
        : [],
    bowling:
      c.bowl.balls > 0
        ? [
            { label: "Wickets", value: n(c.bowl.wickets) },
            { label: "Overs", value: c.bowl.overs },
            { label: "Best", value: c.bowl.best ?? "-" },
            { label: "Economy", value: c.bowl.econ },
            { label: "Average", value: c.bowl.avg },
            { label: "Runs given", value: n(c.bowl.runs) },
            { label: "Maidens", value: n(c.bowl.maidens) },
          ]
        : [],
    fielding:
      c.field.total > 0
        ? [
            { label: c.field.catches === 1 ? "Catch" : "Catches", value: n(c.field.catches) },
            { label: c.field.stumpings === 1 ? "Stumping" : "Stumpings", value: n(c.field.stumpings) },
            { label: c.field.runOuts === 1 ? "Run out" : "Run outs", value: n(c.field.runOuts) },
          ]
        : [],
  };
}
