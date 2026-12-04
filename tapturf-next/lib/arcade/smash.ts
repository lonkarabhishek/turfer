/**
 * Smash the Neighbour's Window, TapTurf's first arcade game (the site
 * owner, 4 Dec 2026: "make a ridiculously simple arcade ... You have a
 * cricket bat and an unlimited supply of tennis balls. Every tap smashes
 * a ball into a building. Windows shatter, flowerpots break, car alarms go
 * off, and an angry cartoon uncle gets progressively angrier. Broken
 * windows earn points. Consecutive hits trigger combos. Unlock
 * increasingly ridiculous balls and bats. At 100 hits, the uncle starts
 * throwing slippers back").
 *
 * This file is the whole game with no screen: the building, what a tap
 * hits, the score, the combo, the uncle's temper, the slippers, and what
 * is unlocked. Places are fractions of the scene (0 to 1 across and down),
 * so the screen (components/arcade/SmashGame.tsx) draws and hit-tests with
 * the same numbers at any size. Time is passed in, and chance comes from
 * the state's own seed, so a game replays exactly (smash.test.ts, npm run
 * test:arcade). Relative imports only.
 */

export type Rect = { x: number; y: number; w: number; h: number };

/** A window: 0 whole, 1 smashed. A pot under it: 0 none, 1 whole, 2 smashed. */
export type Building = { level: number; cols: number; rows: number; win: number[]; pot: number[]; golden: { i: number; until: number } | null; nextGoldenAt: number; clearedAt: number | null };

export type Slipper = { id: number; fromX: number; born: number; lands: number };

export type State = {
  seed: number;
  startedAt: number;
  score: number;
  /** Everything smashed this game: windows, pots, the car, the uncle, slippers. */
  hits: number;
  /** Windows alone, for the share line. */
  windows: number;
  combo: number;
  bestCombo: number;
  lives: number;
  over: boolean;
  lastHitAt: number;
  building: Building;
  alarmUntil: number;
  duckUntil: number;
  nextThrowAt: number;
  slippers: Slipper[];
  nextId: number;
  phase: number;
};

export type Ev =
  | { t: "smash"; kind: "window" | "golden" | "pot"; x: number; y: number; pts: number; mult: number }
  | { t: "car"; x: number; y: number; pts: number }
  | { t: "bonk"; x: number; y: number; pts: number }
  | { t: "deflect"; x: number; y: number; pts: number }
  | { t: "miss"; x: number; y: number }
  | { t: "combo"; n: number; mult: number }
  | { t: "rage"; stage: number }
  | { t: "throw"; id: number }
  | { t: "ouch"; lives: number }
  | { t: "cleared"; level: number; bonus: number }
  | { t: "building"; level: number }
  | { t: "over" };

export const LIVES = 3;
/** The hit at which the uncle has had enough. */
export const SLIPPERS_AT = 100;
export const POINTS = { window: 10, golden: 30, pot: 15, car: 5, bonk: 50, deflect: 20 } as const;
/** No smash for this long and the combo is gone. */
export const COMBO_IDLE_MS = 2500;
export const ALARM_MS = 3000;
export const DUCK_MS = 1500;
export const GOLDEN_MS = 2200;
const NEXT_BUILDING_MS = 700;

/** Where things are, as fractions of the scene. */
export const ROOF_Y = 0.105;
export const WALL: Rect = { x: 0.06, y: ROOF_Y, w: 0.88, h: 0.7 };
export const CAR: Rect = { x: 0.07, y: 0.815, w: 0.38, h: 0.085 };
export const BATTER = { x: 0.62, y: 0.95 };
export const UNCLE = { w: 0.17, h: 0.095 };
const GRID: Rect = { x: 0.1, y: 0.15, w: 0.8, h: 0.62 };

/** A small seeded generator (mulberry32): the same seed, the same game. */
function rand(s: State): number {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** The grid a building of this level has: 3 by 3, then taller and wider up to 4 by 5. */
export function gridOf(level: number): { cols: number; rows: number } {
  return level <= 1 ? { cols: 3, rows: 3 } : level === 2 ? { cols: 3, rows: 4 } : level === 3 ? { cols: 4, rows: 4 } : { cols: 4, rows: 5 };
}

function makeBuilding(s: State, level: number, now: number): Building {
  const { cols, rows } = gridOf(level);
  const n = cols * rows;
  const pot = Array.from({ length: n }, () => (rand(s) < 0.34 ? 1 : 0));
  return { level, cols, rows, win: new Array<number>(n).fill(0), pot, golden: null, nextGoldenAt: now + 2500, clearedAt: null };
}

export function newGame(seed: number, now: number): State {
  const s: State = { seed: seed | 0, startedAt: now, score: 0, hits: 0, windows: 0, combo: 0, bestCombo: 0, lives: LIVES, over: false, lastHitAt: now, building: null as unknown as Building, alarmUntil: 0, duckUntil: 0, nextThrowAt: 0, slippers: [], nextId: 1, phase: 0 };
  s.phase = rand(s) * 6.28;
  s.building = makeBuilding(s, 1, now);
  return s;
}

/** Window i's glass. */
export function windowRect(b: Pick<Building, "cols" | "rows">, i: number): Rect {
  const cw = GRID.w / b.cols;
  const ch = GRID.h / b.rows;
  const c = i % b.cols;
  const r = Math.floor(i / b.cols);
  return { x: GRID.x + c * cw + cw * 0.14, y: GRID.y + r * ch + ch * 0.1, w: cw * 0.72, h: ch * 0.6 };
}

/** The flowerpot on window i's sill. */
export function potRect(b: Pick<Building, "cols" | "rows">, i: number): Rect {
  const w = windowRect(b, i);
  const ch = GRID.h / b.rows;
  return { x: w.x + w.w * 0.3, y: w.y + w.h + ch * 0.02, w: w.w * 0.4, h: ch * 0.2 };
}

/** The uncle walks the roof, side to side. */
export function uncleX(s: Pick<State, "phase">, now: number): number {
  return 0.5 + 0.3 * Math.sin(now / 1700 + s.phase);
}
export function uncleRect(s: Pick<State, "phase">, now: number): Rect {
  return { x: uncleX(s, now) - UNCLE.w / 2, y: ROOF_Y - UNCLE.h, w: UNCLE.w, h: UNCLE.h };
}

/** How cross he is: 0 calm, 1 annoyed, 2 angry, 3 furious, 4 throwing slippers. */
export function rageOf(hits: number): number {
  return hits >= SLIPPERS_AT ? 4 : hits >= 60 ? 3 : hits >= 30 ? 2 : hits >= 10 ? 1 : 0;
}
export const SHOUTS: readonly string[][] = [
  ["Arre!", "Kaun hai?"],
  ["Oye! Kaun hai re?", "Meri khidki!"],
  ["Ruk ja badmash!", "Abhi aata hoon!"],
  ["Tere papa ko bolta hoon!", "Bas! Bahut ho gaya!"],
  ["Ye le chappal!", "Chappal aa rahi hai!"],
];

/** The score's multiplier for a combo: one more for every five in a row, up to five times. */
export function multOf(combo: number): number {
  return Math.min(5, 1 + Math.floor(combo / 5));
}

/** Where a slipper is now: 0 at the uncle's hand, 1 at the batter. */
export function slipperAt(sl: Slipper, now: number): { x: number; y: number; k: number } {
  const k = Math.max(0, Math.min(1, (now - sl.born) / (sl.lands - sl.born)));
  // It comes in a lob: quick across, slow to drop, then down on your head.
  return { x: sl.fromX + (BATTER.x - 0.12 - sl.fromX) * k, y: ROOF_Y - 0.03 + (BATTER.y - 0.06 - ROOF_Y) * k * k - 0.05 * Math.sin(Math.PI * k), k };
}

/** How often he throws and how long a slipper is in the air, quicker the more you have smashed. */
export function slipperPace(hits: number): { every: number; flight: number } {
  const over = Math.max(0, hits - SLIPPERS_AT);
  return { every: Math.max(520, 1700 - over * 7), flight: Math.max(720, 1500 - over * 4) };
}

const inside = (r: Rect, x: number, y: number, pad = 0) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;

export type Target = { kind: "slipper"; id: number } | { kind: "uncle" } | { kind: "pot"; i: number } | { kind: "window"; i: number } | { kind: "car" } | { kind: "wall" };

/** What a tap at (x, y) is aimed at. A slipper first (it is coming for you), then the uncle, a pot, a window, the car. */
export function targetAt(s: State, x: number, y: number, now: number): Target {
  for (const sl of s.slippers) {
    const p = slipperAt(sl, now);
    if (Math.hypot(x - p.x, (y - p.y) * 1.2) <= 0.1) return { kind: "slipper", id: sl.id };
  }
  if (now >= s.duckUntil && inside(uncleRect(s, now), x, y, 0.01)) return { kind: "uncle" };
  const b = s.building;
  for (let i = 0; i < b.win.length; i++) if (b.pot[i] === 1 && inside(potRect(b, i), x, y, 0.012)) return { kind: "pot", i };
  for (let i = 0; i < b.win.length; i++) if (inside(windowRect(b, i), x, y, 0.012)) return { kind: "window", i };
  if (inside(CAR, x, y, 0.005)) return { kind: "car" };
  return { kind: "wall" };
}

const centre = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

function scored(s: State, base: number, now: number, out: Ev[]): { pts: number; mult: number } {
  const mult = multOf(s.combo);
  const before = rageOf(s.hits);
  s.combo += 1;
  s.bestCombo = Math.max(s.bestCombo, s.combo);
  s.hits += 1;
  s.lastHitAt = now;
  const pts = base * mult;
  s.score += pts;
  if (s.combo % 5 === 0) out.push({ t: "combo", n: s.combo, mult: multOf(s.combo) });
  const after = rageOf(s.hits);
  if (after !== before) {
    out.push({ t: "rage", stage: after });
    if (after === 4) s.nextThrowAt = now + 1400;
  }
  return { pts, mult };
}

function miss(s: State, x: number, y: number, out: Ev[]) {
  s.combo = 0;
  out.push({ t: "miss", x, y });
}

/** One tap. The state changes; what happened comes back for the screen to show and sound. */
export function tap(s: State, x: number, y: number, now: number): Ev[] {
  const out: Ev[] = [];
  if (s.over) return out;
  const b = s.building;
  // What the hit sets off (a combo, the uncle's temper), said after the hit itself.
  const after: Ev[] = [];
  const target = targetAt(s, x, y, now);
  switch (target.kind) {
    case "slipper": {
      const sl = s.slippers.find((q) => q.id === target.id)!;
      const p = slipperAt(sl, now);
      s.slippers = s.slippers.filter((q) => q.id !== target.id);
      out.push({ t: "deflect", x: p.x, y: p.y, pts: scored(s, POINTS.deflect, now, after).pts });
      break;
    }
    case "uncle": {
      const c = centre(uncleRect(s, now));
      s.duckUntil = now + DUCK_MS;
      if (s.nextThrowAt) s.nextThrowAt = Math.max(s.nextThrowAt, now + DUCK_MS);
      out.push({ t: "bonk", x: c.x, y: c.y, pts: scored(s, POINTS.bonk, now, after).pts });
      break;
    }
    case "pot": {
      b.pot[target.i] = 2;
      const c = centre(potRect(b, target.i));
      const r = scored(s, POINTS.pot, now, after);
      out.push({ t: "smash", kind: "pot", ...c, ...r });
      break;
    }
    case "window": {
      if (b.win[target.i] || b.clearedAt !== null) {
        miss(s, x, y, out);
        break;
      }
      const golden = b.golden !== null && b.golden.i === target.i && now < b.golden.until;
      b.win[target.i] = 1;
      if (b.golden?.i === target.i) b.golden = null;
      s.windows += 1;
      const c = centre(windowRect(b, target.i));
      const r = scored(s, golden ? POINTS.golden : POINTS.window, now, after);
      out.push({ t: "smash", kind: golden ? "golden" : "window", ...c, ...r });
      if (b.win.every((w) => w === 1)) {
        const bonus = 50 * b.level;
        s.score += bonus;
        b.clearedAt = now;
        after.push({ t: "cleared", level: b.level, bonus });
      }
      break;
    }
    case "car": {
      // A car already wailing has nothing more to say.
      if (now < s.alarmUntil) {
        miss(s, x, y, out);
        break;
      }
      s.alarmUntil = now + ALARM_MS;
      out.push({ t: "car", ...centre(CAR), pts: scored(s, POINTS.car, now, after).pts });
      break;
    }
    default:
      miss(s, x, y, out);
  }
  return [...out, ...after];
}

/** Time passing: the combo going cold, a window turning golden, the next building, slippers thrown and landing. */
export function tick(s: State, now: number): Ev[] {
  const out: Ev[] = [];
  if (s.over) return out;
  if (s.combo && now - s.lastHitAt > COMBO_IDLE_MS) s.combo = 0;
  const b = s.building;
  if (b.clearedAt !== null) {
    if (now - b.clearedAt >= NEXT_BUILDING_MS) {
      s.building = makeBuilding(s, b.level + 1, now);
      out.push({ t: "building", level: s.building.level });
    }
  } else {
    if (b.golden && now >= b.golden.until) b.golden = null;
    if (!b.golden && now >= b.nextGoldenAt) {
      const whole = b.win.map((w, i) => (w ? -1 : i)).filter((i) => i >= 0);
      if (whole.length > 1) b.golden = { i: whole[Math.floor(rand(s) * whole.length)], until: now + GOLDEN_MS };
      b.nextGoldenAt = now + 3800 + rand(s) * 1500;
    }
  }
  if (s.hits >= SLIPPERS_AT && now >= s.nextThrowAt && now >= s.duckUntil) {
    const pace = slipperPace(s.hits);
    const sl: Slipper = { id: s.nextId++, fromX: uncleX(s, now), born: now, lands: now + pace.flight };
    s.slippers.push(sl);
    s.nextThrowAt = now + pace.every * (0.8 + rand(s) * 0.4);
    out.push({ t: "throw", id: sl.id });
  }
  const landed = s.slippers.filter((sl) => now >= sl.lands);
  if (landed.length) {
    s.slippers = s.slippers.filter((sl) => now < sl.lands);
    for (let i = 0; i < landed.length && !s.over; i++) {
      s.lives -= 1;
      s.combo = 0;
      out.push({ t: "ouch", lives: s.lives });
      if (s.lives <= 0) {
        s.over = true;
        s.slippers = [];
        out.push({ t: "over" });
      }
    }
  }
  return out;
}

/** Balls and bats, each unlocked by the windows smashed across every game on this phone. */
export type Gear = { id: string; name: string; at: number; fill: string; line: string };
export const BALLS: readonly Gear[] = [
  { id: "tennis", name: "Tennis ball", at: 0, fill: "#d9f24b", line: "#ffffff" },
  { id: "rubber", name: "Rubber ball", at: 40, fill: "#e5484d", line: "#8f1d22" },
  { id: "tape", name: "Tape ball", at: 120, fill: "#f4f4f5", line: "#d4302f" },
  { id: "coconut", name: "Coconut", at: 280, fill: "#7a4a21", line: "#3d2410" },
  { id: "laddoo", name: "Laddoo", at: 500, fill: "#f5a524", line: "#b86b00" },
  { id: "watermelon", name: "Watermelon", at: 900, fill: "#2f9e44", line: "#0b5d1e" },
  { id: "disco", name: "Disco ball", at: 1600, fill: "#c7d2fe", line: "#6366f1" },
];
export const BATS: readonly Gear[] = [
  { id: "plank", name: "Wooden plank", at: 0, fill: "#c99a5b", line: "#7c5a2c" },
  { id: "dhobi", name: "Washing bat", at: 80, fill: "#a1887f", line: "#5d4037" },
  { id: "willow", name: "Kashmir willow", at: 200, fill: "#f1dfb6", line: "#b08d4a" },
  { id: "belan", name: "Belan", at: 400, fill: "#deb887", line: "#8b5a2b" },
  { id: "tawa", name: "Tawa", at: 700, fill: "#3f3f46", line: "#18181b" },
  { id: "gold", name: "Golden bat", at: 1200, fill: "#facc15", line: "#a16207" },
];

export const unlocked = (list: readonly Gear[], total: number): Gear[] => list.filter((g) => total >= g.at);
/** What a game unlocked: everything between the total before it and the total after. */
export const newlyUnlocked = (before: number, after: number): Gear[] => [...BALLS, ...BATS].filter((g) => g.at > before && g.at <= after).sort((a, b) => a.at - b.at);
/** The next thing to unlock and how many windows away it is; null when everything is. */
export function nextUnlock(total: number): { gear: Gear; left: number } | null {
  const next = [...BALLS, ...BATS].filter((g) => g.at > total).sort((a, b) => a.at - b.at)[0];
  return next ? { gear: next, left: next.at - total } : null;
}

/** What this phone keeps: the best score, the windows smashed in all, the ball and bat picked, and whether sound is off. */
export type Kept = { v: 1; best: number; total: number; ball: string; bat: string; mute: boolean };
export const KEPT_KEY = "tapturf_smash_v1";
export const NOTHING_KEPT: Kept = { v: 1, best: 0, total: 0, ball: "tennis", bat: "plank", mute: false };

const count = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.min(Math.floor(x), 9_999_999) : 0);

/** What was kept, read whole or not at all; a ball or bat not yet unlocked falls back to the first. */
export function readKept(raw: string | null): Kept {
  if (!raw || raw.length > 400) return { ...NOTHING_KEPT };
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== "object" || o.v !== 1) return { ...NOTHING_KEPT };
    const total = count(o.total);
    const pick = (list: readonly Gear[], id: unknown) => unlocked(list, total).find((g) => g.id === id)?.id ?? list[0].id;
    return { v: 1, best: count(o.best), total, ball: pick(BALLS, o.ball), bat: pick(BATS, o.bat), mute: o.mute === true };
  } catch {
    return { ...NOTHING_KEPT };
  }
}

/** After a game: the best score and the lifetime windows moved on. */
export function afterGame(k: Kept, s: Pick<State, "score" | "windows">): Kept {
  return { ...k, best: Math.max(k.best, s.score), total: Math.min(9_999_999, k.total + s.windows) };
}

export const ARCADE_URL = "https://www.tapturf.in/arcade/smash-the-window";

/** What Share sends. It says what happened in this game and nothing else. */
export function shareText(s: Pick<State, "score" | "windows" | "bestCombo" | "hits">): string {
  const how = s.hits >= SLIPPERS_AT ? "before uncle's chappal got me" : "and uncle is still shouting";
  return `I smashed ${s.windows} ${s.windows === 1 ? "window" : "windows"} ${how}. Score ${s.score}${s.bestCombo >= 5 ? `, best combo ${s.bestCombo}` : ""}. Beat that on TapTurf Arcade:\n${ARCADE_URL}`;
}
