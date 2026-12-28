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
import type { Board, FootballRules, Side } from "../board/types";

export type Score = { a: number; b: number };
export type BoardMoment = {
  match: { home: string; away: string; sportLine: string; kindLine: string; sample: boolean };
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
};
export type BoardStep = { kind: "title" | "goal" | "card" | "period" | "result" | "outro"; ms: number; bug: boolean; data: BoardMoment; cues: Cue[]; group: number };
export type BoardStory = { steps: BoardStep[]; totalMs: number; moments: number };

/** Each scene's length, ms. */
export const BOARD_MS = { title: 3200, goal: 4600, card: 2600, period: 2300, result: 4300, outro: 2600 } as const;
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
};

/** The Mini for a finished football board; null for any other sport, or a match that is not over. */
export function boardStory(board: Board, o: { sample?: boolean } = {}): BoardStory | null {
  if (board.sport !== "football") return null;
  const view = deriveBoard(board);
  if (view.status !== "done" || !view.result) return null;
  const match = {
    home: view.teams.a.name,
    away: view.teams.b.name,
    sportLine: view.setup.title || view.sportName,
    kindLine: footballKind(view.sportName, view.setup.rules as FootballRules),
    sample: !!o.sample,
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
