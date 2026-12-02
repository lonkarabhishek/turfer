// No imports, so the tools' tests run this (lib/umpire/counter.test.ts).

/**
 * The Umpire Counter (/tools/umpire-counter; the site owner, 2 Dec 2026:
 * "Simple one-handed ball, over, wicket and extras tracking with undo,
 * configurable rules, offline support, automatic saving and haptic
 * feedback where supported. Should show activity of the umpire too to
 * solve disputes").
 *
 * What it keeps is a list of taps, each with the time it was made. The
 * count on the screen is always worked out from that list (countOf), so a
 * tap is never lost and never counted twice, and the same list is the
 * activity the umpire can show when a ball or an over is argued about. An
 * undo is a tap too: the tap it takes back stays in the activity, marked
 * as taken back, so the record shows what happened and not only how it
 * ended.
 *
 * It counts balls, not runs: the scorer has the runs. Everything is kept
 * in this browser only (UMPIRE_KEY); nothing is sent anywhere. Pure: no
 * clock, no storage, no network here.
 */

export const UMPIRE_KEY = "tapturf_umpire_v1";
export const TOOL_PATH = "/tools/umpire-counter";
/** The two switches that are about the phone and not the match: kept apart, so a new match never resets them. */
export const PREFS_KEY = "tapturf_umpire_prefs_v1";
/** The page's own service worker, which lets it open with no network (public/umpire-sw.js). */
export const WORKER_URL = "/umpire-sw.js";
/** Taps kept. A long day of matches is a few hundred; past this the oldest go. */
export const TAPS_MAX = 3000;

export type UmpireRules = {
  /** Legal balls in an over. */
  ballsPerOver: number;
  /** Overs in the innings; null for no limit. */
  overs: number | null;
  /** Wickets that end the innings; null for no limit. */
  wickets: number | null;
  /** A wide is bowled again: it is not one of the over's balls. Off: it counts as a ball (many box cricket games). */
  wideRebowled: boolean;
  /** A no-ball is bowled again. Off: it counts as a ball. */
  noBallRebowled: boolean;
  /** Say that the ball after a no-ball is a free hit. */
  freeHit: boolean;
};

export const DEFAULT_RULES: UmpireRules = { ballsPerOver: 6, overs: null, wickets: null, wideRebowled: true, noBallRebowled: true, freeHit: true };
export const RULE_LIMITS = { ballsPerOver: [1, 10], overs: [1, 50], wickets: [1, 15] } as const;

/** What the umpire can tap. `wicketOnly`: a wicket on a ball that is not one of the over's (a run out off a wide). `dead`: noted, counts as nothing. */
export const TAP_KINDS = ["ball", "wide", "noBall", "wicket", "bye", "legBye", "wicketOnly", "dead"] as const;
export type TapKind = (typeof TAP_KINDS)[number];

export type UmpireTap =
  | { k: TapKind; at: number }
  | { k: "undo"; at: number }
  /** A new innings: the count starts over, the activity goes on. */
  | { k: "innings"; at: number }
  /** The rules were changed here, part of the way through. */
  | { k: "rules"; at: number; rules: UmpireRules };

export type UmpireState = { rules: UmpireRules; taps: UmpireTap[] };

export const TAP_LABELS: Record<UmpireTap["k"], string> = {
  ball: "Ball",
  wide: "Wide",
  noBall: "No ball",
  wicket: "Wicket",
  bye: "Bye",
  legBye: "Leg bye",
  wicketOnly: "Wicket (no ball counted)",
  dead: "Dead ball",
  undo: "Undo",
  innings: "New innings",
  rules: "Rules changed",
};

/** A short mark for the row of this over's deliveries. */
export const TAP_MARKS: Record<TapKind, string> = { ball: "•", wide: "wd", noBall: "nb", wicket: "W", bye: "b", legBye: "lb", wicketOnly: "W", dead: "d" };

const isKind = (v: unknown): v is TapKind => (TAP_KINDS as readonly unknown[]).includes(v);
const whole = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/** Rules as kept: anything out of range or not a rule falls back to the default. */
export function toRules(v: unknown): UmpireRules {
  const o = (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
  const flag = (x: unknown, dflt: boolean) => (typeof x === "boolean" ? x : dflt);
  return {
    ballsPerOver: whole(o.ballsPerOver, ...RULE_LIMITS.ballsPerOver) ?? DEFAULT_RULES.ballsPerOver,
    overs: o.overs === null ? null : whole(o.overs, ...RULE_LIMITS.overs) ?? DEFAULT_RULES.overs,
    wickets: o.wickets === null ? null : whole(o.wickets, ...RULE_LIMITS.wickets) ?? DEFAULT_RULES.wickets,
    wideRebowled: flag(o.wideRebowled, DEFAULT_RULES.wideRebowled),
    noBallRebowled: flag(o.noBallRebowled, DEFAULT_RULES.noBallRebowled),
    freeHit: flag(o.freeHit, DEFAULT_RULES.freeHit),
  };
}

const sameRules = (a: UmpireRules, b: UmpireRules) =>
  a.ballsPerOver === b.ballsPerOver && a.overs === b.overs && a.wickets === b.wickets && a.wideRebowled === b.wideRebowled && a.noBallRebowled === b.noBallRebowled && a.freeHit === b.freeHit;

function toTap(v: unknown): UmpireTap | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.at !== "number" || !Number.isFinite(o.at) || o.at <= 0) return null;
  if (isKind(o.k)) return { k: o.k, at: o.at };
  if (o.k === "undo" || o.k === "innings") return { k: o.k, at: o.at };
  if (o.k === "rules") return { k: "rules", at: o.at, rules: toRules(o.rules) };
  return null;
}

export const newState = (): UmpireState => ({ rules: { ...DEFAULT_RULES }, taps: [] });

/** What was kept, read back; anything that is not a tap is left out, junk is a fresh counter. */
export function parseState(raw: string | null | undefined): UmpireState {
  if (!raw || raw.length > 400_000) return newState();
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== "object" || !Array.isArray(o.taps)) return newState();
    return { rules: toRules(o.rules), taps: o.taps.map(toTap).filter((t): t is UmpireTap => t !== null).slice(-TAPS_MAX) };
  } catch {
    return newState();
  }
}

export const stateJson = (s: UmpireState): string => JSON.stringify({ v: 1, rules: s.rules, taps: s.taps });

export type UmpirePrefs = { buzz: boolean; awake: boolean };
export const DEFAULT_PREFS: UmpirePrefs = { buzz: true, awake: true };

export function parsePrefs(raw: string | null | undefined): UmpirePrefs {
  if (!raw || raw.length > 200) return { ...DEFAULT_PREFS };
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== "object") return { ...DEFAULT_PREFS };
    return { buzz: typeof o.buzz === "boolean" ? o.buzz : DEFAULT_PREFS.buzz, awake: typeof o.awake === "boolean" ? o.awake : DEFAULT_PREFS.awake };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

/** The state with one more tap. */
export function withTap(s: UmpireState, k: TapKind | "undo" | "innings", at: number): UmpireState {
  return { rules: s.rules, taps: [...s.taps, { k, at } as UmpireTap].slice(-TAPS_MAX) };
}

/** The state under new rules; noted in the activity when anything was tapped before and the rules really changed. */
export function withRules(s: UmpireState, rules: UmpireRules, at: number): UmpireState {
  const next = toRules(rules);
  if (sameRules(next, s.rules)) return s;
  const taps = s.taps.length ? [...s.taps, { k: "rules", at, rules: next } as UmpireTap].slice(-TAPS_MAX) : s.taps;
  return { rules: next, taps };
}

/** One line of the activity. */
export type ActivityLine = {
  /** Its place in the list of taps, so a row has a steady key. */
  n: number;
  at: number;
  k: UmpireTap["k"];
  label: string;
  /** "Innings 1 · 3.4": where the count stood after it. Empty for a tap that was taken back. */
  where: string;
  /** This tap was taken back by a later undo. */
  undone: boolean;
};

export type UmpireCount = {
  innings: number;
  /** Legal balls of this innings. */
  balls: number;
  /** Overs finished, and balls into the one being bowled. */
  over: number;
  ball: number;
  /** "3.4" */
  overs: string;
  wickets: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  dead: number;
  /** Everything bowled this innings: the over's balls and the ones bowled again. */
  deliveries: number;
  /** The deliveries of the over being bowled (or the one just finished, until the next ball), oldest first. */
  thisOver: TapKind[];
  /** The last tap finished an over. */
  overDone: boolean;
  /** The overs are bowled, or the wickets are down. */
  inningsDone: "overs" | "wickets" | null;
  /** The next ball is a free hit. */
  freeHit: boolean;
  /** What an undo would take back, or null when there is nothing to. */
  canUndo: string | null;
  /** Every tap, oldest first. */
  activity: ActivityLine[];
};

/** Does this delivery count as one of the over's balls under these rules? */
export function isLegal(k: TapKind, rules: UmpireRules): boolean {
  if (k === "wide") return !rules.wideRebowled;
  if (k === "noBall") return !rules.noBallRebowled;
  return k === "ball" || k === "wicket" || k === "bye" || k === "legBye";
}

/** The count, worked out from the taps. */
export function countOf(s: UmpireState): UmpireCount {
  // Which taps stand: an undo takes back the latest standing tap before it (never a rules change, which is undone by changing the rules back).
  const undone = new Array<boolean>(s.taps.length).fill(false);
  /** For an undo: the tap it took back. */
  const took = new Map<number, number>();
  const stack: number[] = [];
  s.taps.forEach((t, i) => {
    if (t.k === "undo") {
      const j = stack.pop();
      if (j !== undefined) {
        undone[j] = true;
        took.set(i, j);
      }
    } else if (t.k !== "rules") stack.push(i);
  });

  // The whole innings is counted under the rules as they are now. A change part of the way through is a line of
  // its own in the activity, with its time and the new rules, so the record shows when the count's rules moved.
  const rules = s.rules;

  const c = { innings: 1, balls: 0, wickets: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0, dead: 0, deliveries: 0 };
  let thisOver: TapKind[] = [];
  let overDone = false;
  let freeHit = false;
  const B = rules.ballsPerOver;
  const overs = () => `${Math.floor(c.balls / B)}.${c.balls % B}`;
  const activity: ActivityLine[] = [];

  s.taps.forEach((t, i) => {
    const line: ActivityLine = { n: i, at: t.at, k: t.k, label: TAP_LABELS[t.k], where: "", undone: undone[i] };
    activity.push(line);
    if (t.k === "undo") {
      const j = took.get(i);
      line.label = j === undefined ? "Undo (nothing to take back)" : `Undo: ${TAP_LABELS[s.taps[j].k]}`;
      return;
    }
    if (t.k === "rules") {
      line.label = `Rules changed: ${rulesWords(t.rules)}`;
      return;
    }
    if (undone[i]) return;
    if (t.k === "innings") {
      c.innings += 1;
      c.balls = c.wickets = c.wides = c.noBalls = c.byes = c.legByes = c.dead = c.deliveries = 0;
      thisOver = [];
      overDone = false;
      freeHit = false;
      line.where = `Innings ${c.innings}`;
      return;
    }
    if (overDone) {
      thisOver = [];
      overDone = false;
    }
    if (t.k === "dead") {
      c.dead += 1;
      thisOver.push(t.k);
      line.where = `Innings ${c.innings} · ${overs()}`;
      return;
    }
    c.deliveries += t.k === "wicketOnly" ? 0 : 1;
    if (t.k === "wide") c.wides += 1;
    if (t.k === "noBall") c.noBalls += 1;
    if (t.k === "bye") c.byes += 1;
    if (t.k === "legBye") c.legByes += 1;
    if (t.k === "wicket" || t.k === "wicketOnly") c.wickets += 1;
    thisOver.push(t.k);
    if (isLegal(t.k, rules)) {
      c.balls += 1;
      if (c.balls % B === 0) overDone = true;
    }
    // A free hit follows a no-ball, and stays on through a wide or another no-ball.
    if (t.k === "noBall") freeHit = rules.freeHit;
    else if (t.k !== "wide" && t.k !== "wicketOnly") freeHit = false;
    line.where = `Innings ${c.innings} · ${overs()}`;
  });

  const inningsDone: UmpireCount["inningsDone"] = rules.wickets !== null && c.wickets >= rules.wickets ? "wickets" : rules.overs !== null && c.balls >= rules.overs * B ? "overs" : null;
  const top = stack[stack.length - 1];
  return {
    ...c,
    over: Math.floor(c.balls / B),
    ball: c.balls % B,
    overs: overs(),
    thisOver,
    overDone,
    inningsDone,
    freeHit: freeHit && !inningsDone,
    canUndo: top === undefined ? null : TAP_LABELS[s.taps[top].k],
    activity,
  };
}

/** "Over 4, ball 3 of 6" for the big line; "Over 3 done" right after an over's last ball. */
export function placeWords(c: UmpireCount, rules: UmpireRules): { over: string; ball: string } {
  if (c.overDone) return { over: `Over ${c.over} done`, ball: rules.overs !== null && c.over >= rules.overs ? "Innings over" : `Next: over ${c.over + 1}` };
  return { over: `Over ${c.over + 1}`, ball: `Ball ${c.ball} of ${rules.ballsPerOver}` };
}

/** "Wides 3 · No balls 1 · Byes 2" with only what happened, or "No extras". */
export function extrasWords(c: UmpireCount): string {
  const parts = [c.wides ? `Wides ${c.wides}` : null, c.noBalls ? `No balls ${c.noBalls}` : null, c.byes ? `Byes ${c.byes}` : null, c.legByes ? `Leg byes ${c.legByes}` : null, c.dead ? `Dead balls ${c.dead}` : null].filter(Boolean);
  return parts.length ? parts.join(" · ") : "No extras";
}

/** The rules in a line, for the screen and for the shared activity. */
export function rulesWords(r: UmpireRules): string {
  return [
    `${r.ballsPerOver} balls an over`,
    r.overs !== null ? `${r.overs} overs` : null,
    r.wickets !== null ? `${r.wickets} wickets` : null,
    r.wideRebowled ? "wides bowled again" : "a wide counts as a ball",
    r.noBallRebowled ? "no-balls bowled again" : "a no-ball counts as a ball",
    r.freeHit ? "free hit after a no-ball" : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** A WhatsApp link carries only so much: the newest taps go in it, and the text says how many of how many. */
export const SHARE_LINK_TAPS = 60;

/**
 * The activity as plain text, oldest first, for the group: one line a tap, with the time `clock` gives it.
 * `last` keeps only the newest that many taps, and says so.
 */
export function activityText(s: UmpireState, clock: (at: number) => string, last?: number): string {
  const c = countOf(s);
  const all = c.activity.map((l) => `${clock(l.at)}  ${l.label}${l.undone && l.k !== "undo" ? " (taken back)" : ""}${l.where ? `  [${l.where}]` : ""}`);
  const cut = last !== undefined && all.length > last;
  const lines = cut ? [`(the last ${last} of ${all.length} taps)`, ...all.slice(-last!)] : all;
  return [`Umpire Counter on TapTurf`, `Rules: ${rulesWords(s.rules)}`, `Now: innings ${c.innings}, ${c.overs} overs, ${c.wickets} ${c.wickets === 1 ? "wicket" : "wickets"}. ${extrasWords(c)}.`, "", ...lines, "", `https://www.tapturf.in${TOOL_PATH}`].join("\n");
}

/** How the phone buzzes for a tap, where it can: a short tick for a ball, more for what matters more. */
export const BUZZ: Record<"ball" | "extra" | "wicket" | "over" | "undo" | "innings", number[]> = {
  ball: [14],
  extra: [10, 40, 10],
  wicket: [40, 60, 40],
  over: [70, 60, 70, 60, 160],
  undo: [30],
  innings: [160],
};

export const UMPIRE_COPY = {
  ball: "Ball",
  undo: "Undo",
  nothingToUndo: "Nothing to undo",
  freeHit: "Free hit next ball",
  overDone: (n: number) => `Over ${n} done`,
  inningsDone: { overs: "All overs bowled", wickets: "All out" } as const,
  newInnings: "Start next innings",
  nextInnings: "Next innings",
  newMatch: "New match",
  newMatchAsk: "Start a new match? The count and the activity on this phone are cleared. The rules stay.",
  newMatchYes: "Yes, clear it",
  keep: "Keep it",
  more: "Bye, leg bye, dead ball",
  wicketOnlyHint: "A run out off a wide or a no-ball: tap the wide or no-ball, then this.",
  rules: "Rules",
  rulesNote: "Change them any time. A change part of the way through is noted in the activity.",
  ballsPerOver: "Balls an over",
  overs: "Overs in the innings",
  wickets: "Wickets that end the innings",
  noLimit: "No limit",
  wideRebowled: "A wide is bowled again",
  noBallRebowled: "A no-ball is bowled again",
  freeHitRule: "Free hit after a no-ball",
  activity: "Activity",
  activityNote: "Every tap with its time, undos too. Kept on this phone only.",
  noActivity: "Nothing tapped yet.",
  takenBack: "taken back",
  copy: "Copy activity",
  copied: "Copied",
  share: "Share",
  whatsapp: "Share on WhatsApp",
  saved: "Saved on this phone after every tap.",
  offline: "This page now opens with no network.",
  haptics: "Buzz on every tap",
  noHaptics: "This browser cannot buzz the phone.",
  awake: "Keep the screen on",
  noAwake: "This browser cannot keep the screen on.",
} as const;
