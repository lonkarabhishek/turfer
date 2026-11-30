import { instant } from "../games/when";

/**
 * Match history kept with an account, and the players' numbers worked
 * out from it (the site owner, 30 Nov 2026: "Offer optional registration
 * to save match history and player statistics"). Signing in stays
 * optional: the scorers work exactly as before without it. Signed in, a
 * finished match is also kept with the account as a compact scorecard
 * (private.saved_matches, supabase/migrations/20261205_saved_matches.sql),
 * so the history and the stats are on any phone they sign in on. Shown to
 * that account alone.
 *
 * This file: the card's shape read back without trusting it, the list,
 * the stats and every word. Pure, no scoring engine (the server builds
 * the card, lib/matches/savedCard.ts), so the Me tab does not carry one.
 * Tested in saved.test.ts (npm run test:matches).
 */

/** The migration's own cap. */
export const SAVED_MAX = 300;
/** The history's rows the Me tab is sent, newest first, each with its scorecard. */
export const SAVED_LIST_MAX = 60;
/** Players listed in the stats, most runs first. */
export const STATS_MAX = 80;
/** The card as stored is refused past this many characters (the migration's 24000 bytes, with room for other scripts). */
export const SAVED_CARD_MAX_CHARS = 12_000;
const LIST_NAMES = 31;

/** One batter: name, runs, balls, fours, sixes, and how they got out (null: not out). */
export type SavedBat = { n: string; r: number; b: number; f: number; s: number; o: string | null };
/** One bowler: name, legal balls, runs conceded, wickets, maidens. */
export type SavedBowl = { n: string; b: number; r: number; w: number; m: number };
export type SavedInnings = { side: "a" | "b"; score: string; overs: string; bat: SavedBat[]; bowl: SavedBowl[] };
export type SavedCricket = { kind: "cricket"; a: string; b: string; line: string; result: string | null; innings: SavedInnings[]; potm: string | null };
export type SavedBoard = { kind: "board"; sport: string; a: string; b: string; line: string; result: string | null; score: [number, number]; unit: string; sets: string[]; players: { n: string; side: "a" | "b"; t: string }[] };
export type SavedCard = SavedCricket | SavedBoard;

export type SavedMatch = {
  /** The match's own id on the phone that scored it. */
  id: string;
  tool: "cricket" | "board";
  status: "live" | "done";
  /** When the match was started, ISO. */
  playedAt: string;
  card: SavedCard;
};

const ID_RE = /^[A-Za-z0-9]{1,24}$/;
const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const text = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const num = (x: unknown, max = 9999) => (typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= max ? x : 0);
const side = (x: unknown): "a" | "b" => (x === "b" ? "b" : "a");

function toInnings(x: unknown): SavedInnings | null {
  const o = obj(x);
  if (!o) return null;
  const bat: SavedBat[] = [];
  for (const b of Array.isArray(o.bat) ? o.bat.slice(0, LIST_NAMES) : []) {
    const v = obj(b);
    const n = text(v?.n, 40);
    if (v && n) bat.push({ n, r: num(v.r), b: num(v.b), f: num(v.f, 999), s: num(v.s, 999), o: v.o === null || v.o === undefined ? null : text(v.o, 60) || "out" });
  }
  const bowl: SavedBowl[] = [];
  for (const b of Array.isArray(o.bowl) ? o.bowl.slice(0, LIST_NAMES) : []) {
    const v = obj(b);
    const n = text(v?.n, 40);
    if (v && n) bowl.push({ n, b: num(v.b), r: num(v.r), w: num(v.w, 99), m: num(v.m, 99) });
  }
  return { side: side(o.side), score: text(o.score, 24), overs: text(o.overs, 12), bat, bowl };
}

/** A stored card, field by field; null for anything that is not one. */
export function toSavedCard(x: unknown): SavedCard | null {
  const o = obj(x);
  if (!o) return null;
  const a = text(o.a, 40);
  const b = text(o.b, 40);
  const line = text(o.line, 200);
  const result = text(o.result, 200) || null;
  if (o.kind === "board") {
    const s = Array.isArray(o.score) ? o.score : [];
    const players: SavedBoard["players"] = [];
    for (const p of Array.isArray(o.players) ? o.players.slice(0, 20) : []) {
      const v = obj(p);
      const n = text(v?.n, 40);
      if (v && n) players.push({ n, side: side(v.side), t: text(v.t, 80) });
    }
    return { kind: "board", sport: text(o.sport, 24), a, b, line, result, score: [num(s[0]), num(s[1])], unit: text(o.unit, 16), sets: (Array.isArray(o.sets) ? o.sets : []).slice(0, 9).map((v) => text(v, 12)).filter(Boolean), players };
  }
  if (o.kind !== "cricket") return null;
  const innings = (Array.isArray(o.innings) ? o.innings.slice(0, 4) : []).map(toInnings).filter((i): i is SavedInnings => !!i);
  return { kind: "cricket", a, b, line, result, innings, potm: text(o.potm, 120) || null };
}

/** public.matches_saved's list (or the route's), row by row; anything that is not a kept match is left out, never thrown. */
export function toSavedMatches(list: unknown): SavedMatch[] {
  const out: SavedMatch[] = [];
  for (const row of Array.isArray(list) ? list : []) {
    const x = obj(row);
    const at = instant(x?.played_at ?? x?.playedAt);
    const card = toSavedCard(x?.card);
    if (!x || typeof x.id !== "string" || !ID_RE.test(x.id) || at === null || !card || out.some((m) => m.id === x.id)) continue;
    out.push({ id: x.id, tool: x.tool === "board" ? "board" : "cricket", status: x.status === "live" ? "live" : "done", playedAt: new Date(at).toISOString(), card });
    if (out.length >= SAVED_MAX) break;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Player stats                                                        */
/* ------------------------------------------------------------------ */

export type PlayerStat = {
  name: string;
  /** Matches they batted or bowled in. */
  matches: number;
  /** Innings batted. */
  innings: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  outs: number;
  /** Best score, and whether it was not out. */
  best: number;
  bestNotOut: boolean;
  wickets: number;
  ballsBowled: number;
  conceded: number;
  /** Best bowling in a match innings: most wickets, then fewest runs. null: never bowled. */
  bestBowl: { w: number; r: number } | null;
};

/** The scorer's quick-mode placeholders ("Batter 1", "Bowler 2"): nobody's name, so nobody's numbers. */
const PLACEHOLDER = /^(batter|bowler|player) \d+$/i;
const keyOf = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Each named player's numbers across the kept cricket matches, by the
 * name the scorer typed (the same name in two matches is one player; a
 * different spelling is another). Most runs first, then most wickets,
 * then the name. A scoreboard's match has no batting or bowling and adds
 * nothing.
 */
export function playerStats(matches: readonly SavedMatch[]): PlayerStat[] {
  const by = new Map<string, PlayerStat & { seen: Set<string> }>();
  const of = (name: string) => {
    const k = keyOf(name);
    let p = by.get(k);
    if (!p) {
      p = { name: name.trim(), matches: 0, innings: 0, runs: 0, balls: 0, fours: 0, sixes: 0, outs: 0, best: 0, bestNotOut: false, wickets: 0, ballsBowled: 0, conceded: 0, bestBowl: null, seen: new Set() };
      by.set(k, p);
    }
    return p;
  };
  for (const m of matches) {
    if (m.card.kind !== "cricket") continue;
    for (const inn of m.card.innings) {
      for (const b of inn.bat) {
        if (PLACEHOLDER.test(b.n.trim())) continue;
        const p = of(b.n);
        p.seen.add(m.id);
        p.innings++;
        p.runs += b.r;
        p.balls += b.b;
        p.fours += b.f;
        p.sixes += b.s;
        if (b.o !== null) p.outs++;
        if (b.r > p.best || (b.r === p.best && b.o === null && !p.bestNotOut)) {
          p.best = b.r;
          p.bestNotOut = b.o === null;
        }
      }
      for (const b of inn.bowl) {
        if (PLACEHOLDER.test(b.n.trim()) || b.b === 0) continue;
        const p = of(b.n);
        p.seen.add(m.id);
        p.wickets += b.w;
        p.ballsBowled += b.b;
        p.conceded += b.r;
        if (!p.bestBowl || b.w > p.bestBowl.w || (b.w === p.bestBowl.w && b.r < p.bestBowl.r)) p.bestBowl = { w: b.w, r: b.r };
      }
    }
  }
  return [...by.values()]
    .map(({ seen, ...p }) => ({ ...p, matches: seen.size }))
    .sort((x, y) => y.runs - x.runs || y.wickets - x.wickets || (keyOf(x.name) < keyOf(y.name) ? -1 : 1))
    .slice(0, STATS_MAX);
}

const one = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
/** Runs per 100 balls: "136.4"; "-" with no ball faced. */
export const strikeRate = (p: Pick<PlayerStat, "runs" | "balls">): string => (p.balls > 0 ? one((p.runs * 100) / p.balls) : "-");
/** Runs per time out: "24.5"; "-" when never out. */
export const battingAverage = (p: Pick<PlayerStat, "runs" | "outs">): string => (p.outs > 0 ? one(p.runs / p.outs) : "-");
/** Runs conceded per over: "7.5"; "-" with no ball bowled. */
export const economy = (p: Pick<PlayerStat, "conceded" | "ballsBowled">): string => (p.ballsBowled > 0 ? one((p.conceded * 6) / p.ballsBowled) : "-");
/** "45*", "45". */
export const bestScore = (p: Pick<PlayerStat, "best" | "bestNotOut" | "innings">): string => (p.innings > 0 ? `${p.best}${p.bestNotOut ? "*" : ""}` : "-");
/** "3/12"; "-" when they never bowled. */
export const bestBowling = (p: Pick<PlayerStat, "bestBowl">): string => (p.bestBowl ? `${p.bestBowl.w}/${p.bestBowl.r}` : "-");
/** Overs as cricket writes them: 14 balls is "2.2". */
export const oversOf = (balls: number): string => `${Math.floor(balls / 6)}.${balls % 6}`;

/* ------------------------------------------------------------------ */
/* The route's answers, and the words                                  */
/* ------------------------------------------------------------------ */

/** GET /api/matches. list null: the history can't be read right now (before the migration too). total: every match kept, the list being the newest SAVED_LIST_MAX. */
export type SavedResponse = { list: SavedMatch[] | null; total: number; stats: PlayerStat[] };
/** POST /api/matches' answer. off: the database has no history yet. not_finished: only a finished match is kept. */
export type SaveResult = "ok" | "login" | "off" | "full" | "removed" | "not_finished" | "bad" | "slow" | "unavailable";

/** GET /api/matches' body as the browser reads it. */
export function readSaved(body: unknown): SavedResponse | null {
  const o = obj(body);
  if (!o) return null;
  if (o.list === null) return { list: null, total: 0, stats: [] };
  if (!Array.isArray(o.list)) return null;
  const list = toSavedMatches(o.list).slice(0, SAVED_LIST_MAX);
  const stats: PlayerStat[] = [];
  for (const row of Array.isArray(o.stats) ? o.stats.slice(0, STATS_MAX) : []) {
    const v = obj(row);
    const name = text(v?.name, 40);
    if (!v || !name) continue;
    const bb = obj(v.bestBowl);
    stats.push({ name, matches: num(v.matches), innings: num(v.innings), runs: num(v.runs, 999_999), balls: num(v.balls, 999_999), fours: num(v.fours), sixes: num(v.sixes), outs: num(v.outs), best: num(v.best), bestNotOut: v.bestNotOut === true, wickets: num(v.wickets), ballsBowled: num(v.ballsBowled, 999_999), conceded: num(v.conceded, 999_999), bestBowl: bb ? { w: num(bb.w, 99), r: num(bb.r) } : null });
  }
  return { list, total: Math.max(num(o.total), list.length), stats };
}

export const SAVED_COPY = {
  history: "Match history",
  historySub: "Finished matches you scored while signed in. Saved to your account, so they are here on any phone.",
  stats: "Player stats",
  statsSub: "From every cricket match in your history, by the names typed in the scorer. The same name in two matches is one player.",
  cols: { player: "Player", matches: "M", runs: "Runs", best: "Best", sr: "SR", avg: "Avg", wickets: "Wkts", bb: "Best", econ: "Econ" },
  colSays: { matches: "Matches", runs: "Runs", best: "Best score", sr: "Strike rate", avg: "Batting average", wickets: "Wickets", bb: "Best bowling", econ: "Economy" },
  batting: "Batting",
  bowling: "Bowling",
  noStats: "Stats show once a match in your history has named players.",
  /** Nothing kept yet. */
  none: "No matches saved yet. Finish a match in the scorer while signed in and it is saved here.",
  showMore: "Show more",
  showAll: "Show all players",
  /** The list is the newest SAVED_LIST_MAX of more. */
  latest: (shown: number, total: number) => `The latest ${shown} of ${total} matches.`,
  remove: "Remove from history",
  removeSure: "Remove this match from your history? Its saved scorecard is cleared from your account. The match on the phone that scored it is not touched.",
  removed: "Removed from your history.",
  failed: "Couldn't do that. Check your connection and try again.",
  open: "Scorecard",
  /** Matches on this phone that are finished and not in the account yet. */
  backfill: (n: number) => `Save ${n} finished ${n === 1 ? "match" : "matches"} from this phone to your account`,
  backfilling: "Saving…",
  backfilled: (n: number) => `${n} ${n === 1 ? "match" : "matches"} saved to your account.`,
  full: "Your history is full (300 matches). Remove one to save more.",
  /** In the scorers, signed out: optional, never in the way. */
  offer: "Sign in to save your matches and player stats",
  offerSub: "Optional. Finished matches are kept with your account, so your history and each player's runs and wickets are on any phone. The scorer works the same without it.",
  offerButton: "Sign in",
  /** In the scorers, signed in. */
  kept: "Finished matches are saved to your account.",
  keptLink: "See your history and player stats",
  href: "/dashboard?tab=matches#history",
} as const;

/** "Titans vs Royals"; one side alone; "A match" when neither was named. */
export function savedTitle(c: Pick<SavedCard, "a" | "b">): string {
  return c.a && c.b ? `${c.a} vs ${c.b}` : c.a || c.b || "A match";
}
