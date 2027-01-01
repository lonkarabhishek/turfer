/**
 * A TapTurf Mini for a scoreboard match, football first (the site owner, 28 Dec 2026: "Can we make minis for other
 * sports too pls", "Football first"): the finished board's own timeline (lib/board deriveBoard) as scenes for
 * components/minis/boardFilm.js, with TapTurf's own synthesised sounds (components/live/reel3d/overSound.ts) on the
 * same clock. Only what the scoreboard saved is said: a goal is its timeline line ("Goal! Arjun", or "Goal! Red
 * Lions" when no name was typed) at its minute when the clock ran; cards only when the match kept them; the result is
 * the board's own words. Steps have the shape of lib/minis/story.ts's, so components/minis/sound.ts plays them. Pure.
 */
import type { Cue } from "../../components/live/reel3d/overSound";
import { deriveBoard } from "../board";
import type { Board, FootballRules, RallyRules, Side } from "../board/types";

export type Score = { a: number; b: number };
export type BoardMoment = {
  match: { home: string; away: string; sportLine: string; kindLine: string; sample: boolean; sport: string };
  sportName: string;
  title?: string;
  side?: Side;
  line?: string;
  when?: string | null;
  before?: Score;
  after?: Score;
  color?: "yellow" | "red";
  /** Which corner the goal goes in: -1 left, 1 right (it alternates, so a match of goals is not one shot again). */
  aim?: number;
  winner?: Side | null;
  resultText?: string;
  /** Racquet sports: the set this game is in, sets won so far, a break of serve, the result's set scores and words over it. */
  set?: number;
  sets?: Score;
  brk?: boolean;
  final?: string;
  kicker?: string;
  /** "SET" for padel and tennis, "GAME" for the point by point sports. */
  unit?: "SET" | "GAME";
  /** A run of a game: the scores the board saved after each of its points, in order ("3-1"). */
  seq?: Score[];
};
export type BoardStep = { kind: "title" | "goal" | "card" | "period" | "result" | "outro" | "rally" | "setWon" | "run"; ms: number; bug: boolean; data: BoardMoment; cues: Cue[]; group: number };
export type BoardStory = { steps: BoardStep[]; totalMs: number; moments: number };

/** The scoreboard sports that have a Mini. Others (basketball, volleyball, other) get no button. */
export const BOARD_MINI_SPORTS = ["football", "padel", "tennis", "badminton", "table-tennis", "pickleball"] as const;
export const hasBoardMini = (sport: string): boolean => (BOARD_MINI_SPORTS as readonly string[]).includes(sport);

/** Each scene's length, ms. */
export const BOARD_MS = { title: 3200, goal: 4600, card: 2600, period: 2300, result: 4300, outro: 2600, rally: 1900, setWon: 3000, run: 2800 } as const;
/** A game won with a break of serve gets a longer rally, for its word. */
export const BREAK_MS = 2500;
/** The goals shown at most; a match with more shows the last ones and says so nowhere it is not true. */
export const GOALS_MAX = 14;

const scoreOf = (s: string | null, prev: Score): Score => {
  const m = s ? /^(\d+)-(\d+)$/.exec(s) : null;
  return m ? { a: Number(m[1]), b: Number(m[2]) } : prev;
};

/** The very bottom line: the sport and its halves, from the board's rules ("FOOTBALL, 2 X 20 MIN"). */
export function footballKind(sportName: string, r: FootballRules): string {
  const halves = r.halves === 1 ? `ONE HALF OF ${r.halfMinutes} MIN` : `${r.halves} X ${r.halfMinutes} MIN`;
  return `${sportName.toUpperCase()}, ${halves}`;
}

const CUES = {
  title: (): Cue[] => [{ at: 0, k: "sting" }, { at: 200, k: "music", ms: 2800 }],
  goal: (): Cue[] => [
    { at: 150, k: "step" }, { at: 400, k: "step" }, { at: 650, k: "step" }, { at: 880, k: "step" },
    { at: 1000, k: "tock" }, { at: 1020, k: "whoosh", ms: 500 },
    { at: 1550, k: "net", gain: 1 },
    { at: 1600, k: "cheer", ms: 2600, gain: 0.9 },
    { at: 1700, k: "dhol", ms: 2200 },
    { at: 2350, k: "claps", ms: 1800 },
  ],
  card: (): Cue[] => [{ at: 250, k: "ooh", ms: 1300 }, { at: 300, k: "sting" }],
  period: (): Cue[] => [{ at: 0, k: "sting" }, { at: 200, k: "claps", ms: 1500, gain: 0.5 }],
  result: (): Cue[] => [{ at: 0, k: "sting", big: true }, { at: 300, k: "cheer", ms: 3400, gain: 0.8 }, { at: 600, k: "claps", ms: 3000 }, { at: 800, k: "dhol", ms: 2600 }],
  outro: (): Cue[] => [{ at: 0, k: "music", ms: 2400 }],
  rally: (brk = false): Cue[] => [
    { at: 120, k: "tock" }, { at: 330, k: "bounce", gain: 0.6 }, { at: 550, k: "tock" }, { at: 770, k: "bounce", gain: 0.6 }, { at: 980, k: "crack", power: 0.5 },
    ...(brk ? ([{ at: 1350, k: "cheer", ms: 1100, gain: 0.7 }, { at: 1400, k: "dhol", ms: 900 }] as Cue[]) : ([{ at: 1350, k: "claps", ms: 500, gain: 0.5 }] as Cue[])),
  ],
  setWon: (): Cue[] => [{ at: 0, k: "sting", big: true }, { at: 150, k: "cheer", ms: 2600, gain: 0.85 }, { at: 300, k: "dhol", ms: 2200 }],
  run: (): Cue[] => [0, 455, 910, 1365, 1820, 2275].flatMap((at): Cue[] => [{ at, k: "tock" }, { at: at + 220, k: "bounce", gain: 0.5 }]),
};

/**
 * A racquet sport's bottom line from its rules: "PADEL DOUBLES, BEST OF 3 SETS, STAR POINT", "BADMINTON SINGLES, BEST
 * OF 3 GAMES TO 21", "PICKLEBALL DOUBLES, ONE GAME TO 11, SIDE-OUT SCORING".
 */
export function rallyKind(sportName: string, r: RallyRules & { deuce?: string; doubles?: boolean; bestOf?: number; points?: number; scoring?: string }): string {
  const parts = [`${sportName.toUpperCase()}${r.doubles ? " DOUBLES" : r.doubles === false ? " SINGLES" : ""}`];
  const to = typeof r.points === "number" ? ` TO ${r.points}` : "";
  if (r.bestOf) parts.push(typeof r.points === "number" ? (r.bestOf === 1 ? `ONE GAME${to}` : `BEST OF ${r.bestOf} GAMES${to}`) : r.bestOf === 1 ? "ONE SET" : `BEST OF ${r.bestOf} SETS`);
  if (r.scoring === "sideout") parts.push("SIDE-OUT SCORING");
  else if (r.scoring === "rally") parts.push("RALLY SCORING");
  if (r.deuce === "star") parts.push("STAR POINT");
  else if (r.deuce === "golden") parts.push("GOLDEN POINT");
  else if (r.deuce === "advantage") parts.push("ADVANTAGE");
  return parts.join(", ");
}

/** The Mini for a finished football board; null for any other sport, or a match that is not over. */
export function boardStory(board: Board, o: { sample?: boolean } = {}): BoardStory | null {
  if (board.sport === "padel" || board.sport === "tennis") return racquetStory(board, o);
  if (board.sport === "badminton" || board.sport === "table-tennis" || board.sport === "pickleball") return pointStory(board, o);
  if (board.sport !== "football") return null;
  const view = deriveBoard(board);
  if (view.status !== "done" || !view.result) return null;
  const match = {
    home: view.teams.a.name,
    away: view.teams.b.name,
    sportLine: view.setup.title || view.sportName,
    kindLine: footballKind(view.sportName, view.setup.rules as FootballRules),
    sample: !!o.sample,
    sport: "football",
  };
  const base = { match, sportName: view.sportName };
  const steps: BoardStep[] = [];
  let group = 0;
  const add = (kind: BoardStep["kind"], data: Omit<BoardMoment, "match" | "sportName">, bug = false) =>
    steps.push({ kind, ms: BOARD_MS[kind], bug, data: { ...base, ...data }, cues: CUES[kind](), group: group++ });

  add("title", { title: view.setup.title || undefined, after: { a: 0, b: 0 } });
  let score: Score = { a: 0, b: 0 };
  const moments: BoardStep[] = [];
  let goals = 0;
  for (const l of view.timeline) {
    const before = score;
    score = scoreOf(l.score, score);
    if (l.tone === "score" && l.side) {
      moments.push({ kind: "goal", ms: BOARD_MS.goal, bug: true, data: { ...base, side: l.side, line: l.text, when: l.when, before, after: score, aim: goals++ % 2 ? 1 : -1 }, cues: CUES.goal(), group: 0 });
    } else if (l.tone === "card" && l.side) {
      const color = /^red/i.test(l.text) ? "red" : "yellow";
      moments.push({ kind: "card", ms: BOARD_MS.card, bug: true, data: { ...base, side: l.side, line: l.text, when: l.when, before, after: score, color }, cues: CUES.card(), group: 0 });
    } else if (l.tone === "info" && /^half time$/i.test(l.text)) {
      moments.push({ kind: "period", ms: BOARD_MS.period, bug: false, data: { ...base, line: l.text, after: score }, cues: CUES.period(), group: 0 });
    }
  }
  // Many goals: the last GOALS_MAX of them (cards and the half kept), so the video stays a Mini.
  let skip = Math.max(0, moments.filter((m) => m.kind === "goal").length - GOALS_MAX);
  for (const m of moments) {
    if (m.kind === "goal" && skip > 0) {
      skip--;
      continue;
    }
    steps.push({ ...m, group: group++ });
  }
  add("result", { after: score, winner: view.result.winner, resultText: view.result.text });
  add("outro", {});
  return { steps, totalMs: steps.reduce((n, s) => n + s.ms, 0), moments: steps.length };
}

/**
 * Padel (the site owner, 28 Dec 2026: "Add for racquet sports"; padel first, as it leads the Score tab abroad): a short
 * rally for each game in the board's timeline ("Game to Asha / Ravi"), a longer one with its word for a break of
 * serve, a celebration for each set ("Set 1 to Asha / Ravi, 6-3"), then the result in the board's own words with every
 * set's games. Only what the board saved.
 */
function racquetStory(board: Board, o: { sample?: boolean }): BoardStory | null {
  const view = deriveBoard(board);
  if (view.status !== "done" || !view.result) return null;
  const match = {
    home: view.teams.a.name,
    away: view.teams.b.name,
    sportLine: view.setup.title || view.sportName,
    kindLine: rallyKind(view.sportName, view.setup.rules as RallyRules),
    sample: !!o.sample,
    sport: board.sport,
  };
  const base = { match, sportName: view.sportName };
  const steps: BoardStep[] = [];
  let group = 0;
  const push = (kind: BoardStep["kind"], ms: number, data: Omit<BoardMoment, "match" | "sportName">, cues: Cue[], bug = true) =>
    steps.push({ kind, ms, bug, data: { ...base, ...data }, cues, group: group++ });
  push("title", BOARD_MS.title, { title: view.setup.title || undefined, after: { a: 0, b: 0 } }, CUES.title(), false);
  let games: Score = { a: 0, b: 0 };
  const sets: Score = { a: 0, b: 0 };
  let period = 0;
  let aim = 1;
  for (const l of view.timeline) {
    // The match's last game is the board's end line ("Match to Asha / Ravi, 6-3, 6-3"): its rally, then the result.
    const last = l.tone === "end" && !!l.side && /^match to /i.test(l.text);
    if ((l.tone !== "score" && !last) || !l.side) continue;
    if (l.period !== period) {
      period = l.period;
      games = { a: 0, b: 0 };
    }
    const before = games;
    games = scoreOf(l.score, games);
    const setNo = l.period + 1;
    if (last) {
      push("rally", BOARD_MS.rally, { side: l.side, line: l.text, before, after: games, set: setNo, sets: { ...sets }, brk: false, aim: -aim, unit: "SET" }, CUES.rally(true));
    } else if (/^set \d+ to /i.test(l.text)) {
      sets[l.side]++;
      push("setWon", BOARD_MS.setWon, { side: l.side, line: l.text, before, after: games, set: setNo, sets: { ...sets }, unit: "SET" }, CUES.setWon());
    } else {
      const brk = /break of serve/i.test(l.text);
      aim = -aim;
      push("rally", brk ? BREAK_MS : BOARD_MS.rally, { side: l.side, line: l.text, before, after: games, set: setNo, sets: { ...sets }, brk, aim, unit: "SET" }, CUES.rally(brk));
    }
  }
  const final = view.sets.filter((x) => x.a + x.b > 0).map((x) => `${x.a}-${x.b}`).join("  ");
  push("result", BOARD_MS.result, { after: { a: view.teams.a.score, b: view.teams.b.score }, winner: view.result.winner, resultText: view.result.text, final, kicker: "GAME, SET AND MATCH" }, CUES.result(), false);
  push("outro", BOARD_MS.outro, {}, CUES.outro(), false);
  return { steps, totalMs: steps.reduce((n, x) => n + x.ms, 0), moments: steps.length };
}

/**
 * Badminton, table tennis and pickleball keep every point ("Point to Asha", "Game 1 to Asha, 21-15", "Game 2 and the
 * match to Asha, 21-15"; pickleball's side outs are lines of their own, not points). A rally for each of 60 points
 * would be no Mini, so each game is: a run through its scores as the board saved them, point by point, then its last
 * two points as rallies, then the point that won it (the game's celebration, or the match's last rally and the
 * result). Every score shown is one the board had.
 */
function pointStory(board: Board, o: { sample?: boolean }): BoardStory | null {
  const view = deriveBoard(board);
  if (view.status !== "done" || !view.result) return null;
  const match = {
    home: view.teams.a.name,
    away: view.teams.b.name,
    sportLine: view.setup.title || view.sportName,
    kindLine: rallyKind(view.sportName, view.setup.rules as RallyRules),
    sample: !!o.sample,
    sport: board.sport,
  };
  const base = { match, sportName: view.sportName };
  const steps: BoardStep[] = [];
  let group = 0;
  const push = (kind: BoardStep["kind"], ms: number, data: Omit<BoardMoment, "match" | "sportName">, cues: Cue[], bug = true) =>
    steps.push({ kind, ms, bug, data: { ...base, unit: "GAME", ...data }, cues, group: group++ });
  push("title", BOARD_MS.title, { title: view.setup.title || undefined, after: { a: 0, b: 0 } }, CUES.title(), false);
  // The board's points, game by game: its score lines and the end line (the match's last point).
  const games = new Map<number, typeof view.timeline>();
  for (const l of view.timeline) {
    const point = (l.tone === "score" || (l.tone === "end" && /match to /i.test(l.text))) && !!l.side;
    if (point) games.set(l.period, [...(games.get(l.period) ?? []), l]);
  }
  const sets: Score = { a: 0, b: 0 };
  let aim = 1;
  for (const [period, lines] of [...games.entries()].sort((a, b) => a[0] - b[0])) {
    const set = period + 1;
    const scores = lines.map((l) => scoreOf(l.score, { a: 0, b: 0 }));
    const last = lines.length - 1;
    const runTo = Math.max(0, last - 2);
    if (runTo > 0) push("run", BOARD_MS.run, { before: { a: 0, b: 0 }, after: scores[runTo - 1], seq: scores.slice(0, runTo), set, sets: { ...sets } }, CUES.run());
    for (let i = runTo; i < last; i++) {
      aim = -aim;
      push("rally", BOARD_MS.rally, { side: lines[i].side!, line: lines[i].text, before: i ? scores[i - 1] : { a: 0, b: 0 }, after: scores[i], set, sets: { ...sets }, brk: false, aim }, CUES.rally(false));
    }
    const won = lines[last];
    const before = last ? scores[last - 1] : { a: 0, b: 0 };
    sets[won.side!]++;
    if (won.tone === "end") {
      aim = -aim;
      push("rally", BOARD_MS.rally, { side: won.side!, line: won.text, before, after: scores[last], set, sets: { ...sets }, brk: false, aim }, CUES.rally(true));
    } else {
      push("setWon", BOARD_MS.setWon, { side: won.side!, line: won.text, before, after: scores[last], set, sets: { ...sets } }, CUES.setWon());
    }
  }
  const final = view.sets.filter((x) => x.a + x.b > 0).map((x) => `${x.a}-${x.b}`).join("  ");
  push("result", BOARD_MS.result, { after: { a: view.teams.a.score, b: view.teams.b.score }, winner: view.result.winner, resultText: view.result.text, final, kicker: "GAME AND MATCH" }, CUES.result(), false);
  push("outro", BOARD_MS.outro, {}, CUES.outro(), false);
  return { steps, totalMs: steps.reduce((n, x) => n + x.ms, 0), moments: steps.length };
}
