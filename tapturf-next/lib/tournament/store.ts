import { readKind, type MatchKind } from "../cricket/kind";
import { readNameTags, type NameTag } from "../cricket/nameTags";
import { TOURNAMENT_CODE_RE, TOURNAMENT_SECRET_RE } from "./types";

/**
 * The organiser's record of their live tournaments, in this browser's
 * localStorage under TOURNAMENTS_KEY: per code, the secret that lets this
 * browser change it, its name (for the Me tab), when it was kept here, and
 * the account it was last kept with (acct), so it is offered to the
 * account once. And the hand-off "Score live" leaves for the Live Cricket
 * Scorer (SCORE_HANDOFF_KEY): which fixture, its teams and overs, and,
 * once the scorer has made its match, that match and the live code linked.
 * And every scored match that is a tournament's (SCORE_LINKS_KEY): the
 * hand-off is one slot, so the next "Score live" used to forget the match
 * before it; the list remembers each, so each is linked whenever its live
 * link comes on (the site owner, 10 Dec 2026: "linking should be super
 * simple for the scorer").
 * Pure but for the storage wrappers at the end (which never throw);
 * relative imports only, tested in store.test.ts (npm run test:tournament).
 */

export const TOURNAMENTS_KEY = "tapturf_tournaments_v1";
export const SCORE_HANDOFF_KEY = "tapturf_tournament_score_v1";
/** Kept here at most; the oldest go first. */
export const STORE_MAX = 30;
/** A "Score live" hand-off is taken by the scorer within this long, or not at all. */
export const HANDOFF_FOR_MS = 30 * 60_000;

/** role: this phone's secret is a helper's (a manager's or a scorer's, lib/tournament/helpers.ts); absent, the organiser's own. */
export type StoreEntry = { secret: string; name: string; at: number; acct?: string; role?: "manager" | "scorer" };
export type Store = { v: 1; list: Record<string, StoreEntry> };

const EMPTY: Store = { v: 1, list: {} };

/** The record as stored; anything malformed is left out, never thrown. */
export function readStore(raw: string | null): Store {
  if (!raw) return { v: 1, list: {} };
  try {
    const o = JSON.parse(raw) as { list?: unknown };
    const list: Record<string, StoreEntry> = {};
    if (o && typeof o === "object" && o.list && typeof o.list === "object") {
      for (const [code, v] of Object.entries(o.list as Record<string, unknown>)) {
        const e = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
        if (!TOURNAMENT_CODE_RE.test(code) || typeof e.secret !== "string" || !TOURNAMENT_SECRET_RE.test(e.secret)) continue;
        list[code] = {
          secret: e.secret,
          name: typeof e.name === "string" ? e.name.slice(0, 60) : "",
          at: typeof e.at === "number" && Number.isFinite(e.at) ? e.at : 0,
          ...(typeof e.acct === "string" && e.acct.length <= 64 ? { acct: e.acct } : {}),
          ...(e.role === "manager" || e.role === "scorer" ? { role: e.role } : {}),
        };
      }
    }
    return { v: 1, list };
  } catch {
    return { v: 1, list: {} };
  }
}

/** The record with this tournament kept (or changed), the newest STORE_MAX only. */
export function keep(s: Store, code: string, e: StoreEntry): Store {
  const all = Object.entries({ ...s.list, [code]: e })
    .sort((x, y) => y[1].at - x[1].at)
    .slice(0, STORE_MAX);
  return { v: 1, list: Object.fromEntries(all) };
}

/** What "Score live" hands the Live Cricket Scorer. */
export type ScoreHandoff = {
  code: string;
  fixture: number;
  /** The tournament's name and the match's number, for the scorer's title. */
  title: string;
  teamA: string;
  teamB: string;
  overs: number;
  venue: string;
  /** The teams to pin on the fixture when it is linked (a playoff filled from the table). */
  home: number | null;
  away: number | null;
  at: number;
  /** The two sides' players, when the tournament has squads from its player auction (lib/auction/squads.ts): the scorer's name lists start with them. */
  playersA?: string[];
  playersB?: string[];
  /** Of those players, the ones the auction links to a public TapTurf profile (lib/auction/squads.ts squadProfiles): the scorer tags them as the match starts, so it counts on their stats. */
  profilesA?: NameTag[];
  profilesB?: NameTag[];
  /** The tournament's kind of cricket (lib/cricket/kind.ts), when it said one: the scorer's setup starts with it. */
  kind?: MatchKind;
  /** Set by the scorer: the match it made for this fixture, and the live code once the fixture is linked to it. */
  matchId?: string;
  linked?: string;
};

/** A side's player names as handed over: up to 30, each a short line of text. */
function readNames(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const out = v.filter((x): x is string => typeof x === "string" && x.trim().length >= 1 && x.length <= 40 && !/[\r\n,]/.test(x)).slice(0, 30);
  return out.length ? out : null;
}

export function readHandoff(raw: string | null): ScoreHandoff | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    const str = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : "");
    const team = (x: unknown) => (typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= 16 ? x : null);
    if (typeof o.code !== "string" || !TOURNAMENT_CODE_RE.test(o.code)) return null;
    if (typeof o.fixture !== "number" || !Number.isInteger(o.fixture) || o.fixture < 1) return null;
    if (typeof o.at !== "number" || !Number.isFinite(o.at)) return null;
    const teamA = str(o.teamA, 40);
    const teamB = str(o.teamB, 40);
    if (!teamA || !teamB) return null;
    const overs = typeof o.overs === "number" && Number.isInteger(o.overs) && o.overs >= 1 && o.overs <= 50 ? o.overs : 6;
    return {
      code: o.code,
      fixture: o.fixture,
      title: str(o.title, 60),
      teamA,
      teamB,
      overs,
      venue: str(o.venue, 48),
      home: team(o.home),
      away: team(o.away),
      at: o.at,
      ...(readKind(o.kind) ? { kind: readKind(o.kind)! } : {}),
      ...(readNames(o.playersA) ? { playersA: readNames(o.playersA) as string[] } : {}),
      ...(readNames(o.playersB) ? { playersB: readNames(o.playersB) as string[] } : {}),
      ...(readNameTags(o.profilesA).length ? { profilesA: readNameTags(o.profilesA) } : {}),
      ...(readNameTags(o.profilesB).length ? { profilesB: readNameTags(o.profilesB) } : {}),
      ...(typeof o.matchId === "string" && o.matchId.length <= 40 ? { matchId: o.matchId } : {}),
      ...(typeof o.linked === "string" && /^[a-z0-9]{12}$/.test(o.linked) ? { linked: o.linked } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * The hand-off the scorer should take for ?tournament=<code>&fixture=<id>:
 * the one kept for that fixture, made within HANDOFF_FOR_MS and not yet
 * given a match. Anything else is not for this visit.
 */
export function takeHandoff(h: ScoreHandoff | null, code: string | null, fixture: number | null, now: number): ScoreHandoff | null {
  if (!h || !code || fixture === null) return null;
  if (h.code !== code || h.fixture !== fixture || h.matchId) return null;
  return now >= h.at && now - h.at < HANDOFF_FOR_MS ? h : null;
}

/* ------------------------------------------------------------------ */
/* Every scored match that is a tournament's                           */
/* ------------------------------------------------------------------ */

export const SCORE_LINKS_KEY = "tapturf_tournament_score_links_v1";
/** Kept at most; the oldest go first. */
export const SCORE_LINKS_MAX = 30;

/** One match on this phone that was started for a tournament's fixture: which, and the live code the fixture is linked to once it is. */
export type ScoreBinding = { matchId: string; code: string; fixture: number; title: string; home: number | null; away: number | null; at: number; linked?: string };

/** The list as stored, newest first; anything malformed is left out, never thrown. */
export function readBindings(raw: string | null): ScoreBinding[] {
  if (!raw) return [];
  try {
    const o = JSON.parse(raw) as { list?: unknown };
    const team = (x: unknown) => (typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= 16 ? x : null);
    const out: ScoreBinding[] = [];
    for (const v of Array.isArray(o?.list) ? o.list : []) {
      const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
      if (typeof x.matchId !== "string" || !x.matchId || x.matchId.length > 40 || out.some((y) => y.matchId === x.matchId)) continue;
      if (typeof x.code !== "string" || !TOURNAMENT_CODE_RE.test(x.code)) continue;
      if (typeof x.fixture !== "number" || !Number.isInteger(x.fixture) || x.fixture < 1 || x.fixture > 300) continue;
      if (typeof x.at !== "number" || !Number.isFinite(x.at)) continue;
      out.push({
        matchId: x.matchId,
        code: x.code,
        fixture: x.fixture,
        title: typeof x.title === "string" ? x.title.slice(0, 60) : "",
        home: team(x.home),
        away: team(x.away),
        at: x.at,
        ...(typeof x.linked === "string" && /^[a-z0-9]{12}$/.test(x.linked) ? { linked: x.linked } : {}),
      });
    }
    return out.sort((a, b) => b.at - a.at).slice(0, SCORE_LINKS_MAX);
  } catch {
    return [];
  }
}

/**
 * The list with this match noted. A fixture has one match at a time: an
 * earlier match noted for the same fixture is forgotten (the scorer
 * started it again), so the old one can never link itself over the new.
 */
export function withBinding(list: ScoreBinding[], b: ScoreBinding): ScoreBinding[] {
  return [b, ...list.filter((x) => x.matchId !== b.matchId && !(x.code === b.code && x.fixture === b.fixture))].sort((x, y) => y.at - x.at).slice(0, SCORE_LINKS_MAX);
}

/** The binding of a hand-off the scorer has given a match (the one slot from before the list). */
export function bindingOfHandoff(h: ScoreHandoff | null): ScoreBinding | null {
  if (!h || !h.matchId) return null;
  return { matchId: h.matchId, code: h.code, fixture: h.fixture, title: h.title, home: h.home, away: h.away, at: h.at, ...(h.linked ? { linked: h.linked } : {}) };
}

/** Whether the binding's fixture is linked to this live code: a link turned off and a new one started is linked again. */
export const bindingLinked = (b: ScoreBinding, live: string | null): boolean => !!b.linked && (live === null || live === b.linked);

/**
 * The next match to link: the newest whose live link has a code the
 * fixture is not linked to yet, on a phone that still holds its
 * tournament's secret. null: nothing to do.
 */
export function dueBinding(list: ScoreBinding[], codeOf: (matchId: string) => string | null, secretOf: (code: string) => string | null): { binding: ScoreBinding; live: string; secret: string } | null {
  for (const b of list) {
    const live = codeOf(b.matchId);
    if (!live || bindingLinked(b, live)) continue;
    const secret = secretOf(b.code);
    if (secret) return { binding: b, live, secret };
  }
  return null;
}

/** The scorer's ?tournament=<code>&fixture=<id>, and the query string without them. */
export function readScoreAsk(search: string): { code: string | null; fixture: number | null; rest: string } {
  const q = new URLSearchParams(search);
  const code = q.get("tournament");
  const f = Number(q.get("fixture"));
  q.delete("tournament");
  q.delete("fixture");
  const rest = q.toString();
  return { code: code && TOURNAMENT_CODE_RE.test(code) ? code : null, fixture: Number.isInteger(f) && f >= 1 && f <= 300 ? f : null, rest: rest ? `?${rest}` : "" };
}

/* ------------------------------------------------------------------ */
/* Browser storage                                                     */
/* ------------------------------------------------------------------ */

const get = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage blocked: this visit still works, it just will not remember */
  }
};

export const loadStore = (): Store => (typeof window === "undefined" ? EMPTY : readStore(get(TOURNAMENTS_KEY)));
export const saveEntry = (code: string, e: StoreEntry) => set(TOURNAMENTS_KEY, JSON.stringify(keep(loadStore(), code, e)));
/** This phone keeps the tournament no longer (a helper taken off: its secret is of no use). */
export const forgetEntry = (code: string) => {
  const s = loadStore();
  if (!s.list[code]) return;
  const { [code]: _gone, ...rest } = s.list;
  void _gone;
  set(TOURNAMENTS_KEY, JSON.stringify({ v: 1, list: rest } satisfies Store));
};
export const secretFor = (code: string): string | null => loadStore().list[code]?.secret ?? null;
export const loadHandoff = (): ScoreHandoff | null => readHandoff(get(SCORE_HANDOFF_KEY));
export const saveHandoff = (h: ScoreHandoff) => set(SCORE_HANDOFF_KEY, JSON.stringify(h));
/** Every tournament match this phone started; a match noted in the one slot from before the list is among them. */
export function loadBindings(): ScoreBinding[] {
  if (typeof window === "undefined") return [];
  const list = readBindings(get(SCORE_LINKS_KEY));
  const old = bindingOfHandoff(loadHandoff());
  return old && !list.some((b) => b.matchId === old.matchId || (b.code === old.code && b.fixture === old.fixture)) ? withBinding(list, old) : list;
}
export const saveBindings = (list: ScoreBinding[]) => set(SCORE_LINKS_KEY, JSON.stringify({ v: 1, list }));

/** 32 random bytes as hex: a new organiser secret. */
export function newSecret(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}
