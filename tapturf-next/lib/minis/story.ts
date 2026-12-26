/**
 * TapTurf Minis, a whole match (the site owner, 26 Dec 2026: "Full match story"): the title, each innings with its
 * key moments told by kind of ball, the innings' summary, the chase, the winning ball, the result and the player of
 * the match, each a step the Minis studio draws (components/minis/film.js). Pure.
 *
 * Everything said is the scorecard's: names, scores, overs, each batter's line, how each wicket fell and who took
 * it, the result. What is animated and never said: which way a shot went (the scorecard does not keep it), how
 * anyone looks, shirt numbers. Which six ending plays is picked from the ball's place in the match, so the same
 * match always tells the same story.
 */
import type { Cue } from "../../components/live/reel3d/overSound";
import { GROUNDS, SECOND, groundOf, secondOf, type MatchKind } from "../cricket/kind";
import { matchReel, type MatchReel, type Moment } from "../cricket/matchReel";
import type { Match } from "../cricket/scoring";
import { clubOf, titleOf, type MiniLine } from "./six";

export type MiniMoment = {
  batter: string;
  bowler: string;
  club: string;
  top: string;
  home: string;
  away: string;
  id: string;
  number: string;
  before: MiniLine;
  after: MiniLine;
  endLine: string;
  /** The ball's own label ("3.6"), for the delivery's board: after a no-ball or a wicket it is not the overs after. */
  ball?: string;
  /** In a chase: what was needed before the ball and after it (runs, legal balls left), from the scorecard. */
  chase?: { before: { runs: number; balls: number }; after: { runs: number; balls: number } };
  /** The match type for the very bottom line, only where the scorecard saved one ("OVERARM BOX CRICKET"). */
  kindLine?: string;
  /** "a" or "b": whose colours are batting. */
  batting: "a" | "b";
  /** The strip's tag and when (on the step's own clock) it shows the score after the ball. */
  tag?: string;
  tagAt?: number;
  fielder?: string;
  out?: string;
  outLine?: string;
  ran?: number;
  extra?: string;
  inningsLine?: string;
  resultLine?: string;
  lines?: string[];
  potm?: string;
  potmLine?: string;
  potmSide?: "a" | "b";
};

/** `group` is the moment (or card) a step belongs to: a new group starts with a wipe. */
export type MiniStep = { kind: string; ms: number; from?: number; bug: boolean; data: MiniMoment; cues: Cue[]; group: number };
export type MiniStory = { steps: MiniStep[]; totalMs: number; moments: number };

/** Steps' lengths, ms. The six's scenes are the file's own (its timeline from 3.33 s: delivery, strike, flight, net). */
export const MINI_MS = {
  title: 3200,
  innings: 2300,
  summary: 3600,
  result: 3800,
  potm: 3200,
  outro: 2600,
  deliver: 1010,
  fourShot: 900,
  boundary: 2300,
  chase: 2300,
  gap: 2100,
  catchIt: 2700,
  diveCatch: 2300,
  caughtAndBowled: 2100,
  lbw: 2500,
  stumped: 2200,
  walkOff: 2100,
  runOut: 2600,
  bowled: 2200,
  outGeneric: 2000,
  running: 2100,
  signal: 1800,
  victory: 4300,
} as const;
/** The whole story's target length; sixes, then fours, spread over the match, leave the cut until it fits. */
export const MINI_TARGET_MS = 180000;

const shirt = (name: string) => {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return String(1 + ((h >>> 0) % 98));
};
const lineOf = (l: { runs: number; balls: number }, notOut = true) => `${l.runs}${notOut ? "*" : ""} (${l.balls})`;

export function matchStory(match: Match): MiniStory | null {
  const reel = matchReel(match);
  if (!reel) return null;
  const { top, id } = titleOf(reel.title);
  const kindLine = reel.kind ? kindWords(reel.kind) : undefined;
  const sideOf = (name: string): "a" | "b" => (name === reel.teams.b ? "b" : "a");
  const base = (m: Moment): MiniMoment => {
    const inn = reel.innings.find((i) => i.index === m.innings) ?? reel.innings[0];
    const out = !!m.wicket && m.wicket.out === m.striker;
    return {
      batter: m.striker,
      bowler: m.bowler,
      club: clubOf(inn.batting.name),
      top,
      home: inn.batting.name.toUpperCase(),
      away: inn.bowling.name.toUpperCase(),
      id,
      number: shirt(m.bowler),
      before: { score: `${m.before.runs}/${m.before.wickets}`, over: m.before.overs, batting: lineOf(m.strikerBefore) },
      after: { score: `${m.after.runs}/${m.after.wickets}`, over: m.after.overs, batting: lineOf(m.strikerLine, !out) },
      endLine: `${m.strikerLine.runs}*   OFF   ${m.strikerLine.balls}   BALL${m.strikerLine.balls === 1 ? "" : "S"}`,
      ball: m.label,
      batting: sideOf(inn.batting.name),
      ...(m.need && inn.target !== null ? { chase: { before: m.need, after: { runs: inn.target - m.after.runs, balls: Math.max(0, inn.maxBalls - ballsOf(m.after.overs)) } } } : {}),
      ...(kindLine ? { kindLine } : {}),
    };
  };
  const steps: MiniStep[] = [];
  let group = 0;
  const add = (kind: string, ms: number, data: MiniMoment, o: { from?: number; bug?: boolean; cues?: Cue[] } = {}) =>
    steps.push({ kind, ms, from: o.from, bug: o.bug ?? true, data, cues: o.cues ?? [], group });
  const deliverCues: Cue[] = [
    { at: 250, k: "step", gain: 0.6 },
    { at: 480, k: "step", gain: 0.7 },
    { at: 560, k: "whoosh", gain: 0.6 },
    { at: 900, k: "bounce", gain: 0.8 },
  ];

  /** One key moment, as its kind of ball tells it. Stories of one kind take turns, so a match is not one story over and over. */
  const turn = { six: 0, four: 0, caught: 0 };
  const moment = (m: Moment, first: boolean) => {
    group++;
    const d = base(m);
    const w = m.wicket;
    const deliver = () => add("deliver", MINI_MS.deliver, { ...d, tag: "", tagAt: 99 }, { cues: deliverCues });
    if (w) {
      const outLine = `${w.howOut.toUpperCase()}  /  ${lineOf(w.out === m.nonStriker && w.out !== m.striker ? m.nonStrikerLine : m.strikerLine, false)}`;
      const dw: MiniMoment = { ...d, tag: "OUT", fielder: w.fielder ?? m.bowler, out: w.out, outLine };
      deliver();
      const hit = () => add("six", 860, { ...dw, tagAt: 99 }, { from: 4.34, cues: [{ at: 430, k: "crack", power: 0.8 }] });
      if (w.kind === "caught" && w.fielder && w.fielder === m.bowler) {
        hit();
        add("caughtAndBowled", MINI_MS.caughtAndBowled, { ...dw, tagAt: 0.62 }, { cues: [{ at: 620, k: "glove", gain: 1 }, { at: 660, k: "cheer", ms: 2200, gain: 0.9 }] });
      } else if (w.kind === "caught") {
        hit();
        if (turn.caught++ % 2 === 0) add("catchIt", MINI_MS.catchIt, { ...dw, tagAt: 1.5 }, { cues: [{ at: 300, k: "ooh", ms: 1100 }, { at: 1500, k: "glove", gain: 1 }, { at: 1550, k: "cheer", ms: 2600, gain: 0.9 }] });
        else add("diveCatch", MINI_MS.diveCatch, { ...dw, tagAt: 0.75 }, { cues: [{ at: 150, k: "whoosh", gain: 0.6 }, { at: 750, k: "glove", gain: 1 }, { at: 800, k: "cheer", ms: 2400, gain: 0.9 }] });
      } else if (w.kind === "runOut") {
        add("runOut", MINI_MS.runOut, { ...dw, tagAt: 1.55 }, { cues: [{ at: 1550, k: "stumps" }, { at: 1600, k: "cheer", ms: 2400, gain: 0.9 }] });
      } else if (w.kind === "bowled") {
        add("bowled", MINI_MS.bowled, { ...dw, tagAt: 0.45 }, { cues: [{ at: 450, k: "stumps" }, { at: 520, k: "cheer", ms: 2400, gain: 0.9 }] });
      } else if (w.kind === "lbw") {
        add("lbw", MINI_MS.lbw, { ...dw, tagAt: 1.35 }, { cues: [{ at: 420, k: "tock" }, { at: 460, k: "ooh", ms: 900 }, { at: 1350, k: "cheer", ms: 2200, gain: 0.9 }] });
      } else if (w.kind === "stumped") {
        add("stumped", MINI_MS.stumped, { ...dw, tagAt: 0.75 }, { cues: [{ at: 300, k: "whoosh", gain: 0.5 }, { at: 750, k: "stumps" }, { at: 800, k: "cheer", ms: 2200, gain: 0.9 }] });
      } else {
        add("outGeneric", MINI_MS.outGeneric, { ...dw, tagAt: 0.3 }, { cues: [{ at: 300, k: "cheer", ms: 2000, gain: 0.8 }] });
      }
      add("walkOff", MINI_MS.walkOff, { ...dw, tagAt: 0 }, { cues: [{ at: 200, k: "claps", ms: 1800, gain: 0.5 }] });
      return;
    }
    if (m.runs >= 6) {
      // The file's six; the first of an innings with the batter's and bowler's introductions; three endings, by turn.
      const from = first ? 0 : 3.33;
      const ending = m.milestone ? "finish" : (["cap", "shades", "short"] as const)[turn.six++ % 3];
      const to = ending === "cap" ? 8.8 : 7.12;
      // Cues on the six's own clock (seconds), then on this step's: the release, the bounce, the bat, the net.
      const at = (sec: number) => Math.round((sec - from) * 1000);
      const cues: Cue[] = [
        { at: at(3.58), k: "step", gain: 0.6 },
        { at: at(3.81), k: "step", gain: 0.7 },
        { at: at(3.9), k: "whoosh", gain: 0.6 },
        { at: at(4.5), k: "bounce", gain: 0.8 },
        { at: at(4.78), k: "crack", power: 1 },
        { at: at(6.25), k: "cheer", ms: 3000, gain: 1 },
        { at: at(6.27), k: "net", gain: 1 },
      ];
      // A six off a no-ball is 7: the strip says so.
      const six = { ...d, tag: m.extra === "noBall" ? "NB+6" : "SIX" };
      add("six", Math.round((to - from) * 1000), six, { from, cues });
      if (ending === "finish" || ending === "shades") {
        const endLine = m.milestone ? `${m.milestone.toUpperCase().replace(/^.*?REACHES\s+/, "").replace(/\s+/g, "  ")}` : d.endLine;
        const ms = ending === "finish" ? 4400 : 2600;
        add("six", ms, { ...six, endLine, tagAt: 0 }, { from: 8.8, cues: [{ at: 100, k: "dhol", ms: ms - 200 }, { at: 300, k: "claps", ms: ms - 600, gain: 0.8 }] });
      }
      return;
    }
    deliver();
    if (m.runs === 4) {
      const tag = m.extra === "noBall" ? "NB+4" : "FOUR";
      add("fourShot", MINI_MS.fourShot, { ...d, tag, tagAt: 99 }, { cues: [{ at: 300, k: "crack", power: 0.75 }] });
      const which = turn.four++ % 3;
      if (which === 0) add("boundary", MINI_MS.boundary, { ...d, tag, tagAt: 1.28 }, { cues: [{ at: 1250, k: "net", gain: 0.7 }, { at: 1280, k: "cheer", ms: 2200, gain: 0.8 }] });
      else if (which === 1) add("chase", MINI_MS.chase, { ...d, tag, tagAt: 1.22 }, { cues: [{ at: 200, k: "step", gain: 0.5 }, { at: 500, k: "step", gain: 0.5 }, { at: 1200, k: "net", gain: 0.7 }, { at: 1220, k: "cheer", ms: 2000, gain: 0.8 }] });
      else add("gap", MINI_MS.gap, { ...d, tag, tagAt: 1.0 }, { cues: [{ at: 900, k: "glove", gain: 0.8 }, { at: 1000, k: "cheer", ms: 1900, gain: 0.8 }] });
      return;
    }
    if (m.extra === "wide" || m.extra === "noBall") {
      add("signal", MINI_MS.signal, { ...d, extra: m.extra, tag: tagOf(m), tagAt: 0.4 }, { cues: [{ at: 200, k: "glove", gain: 0.6 }] });
      return;
    }
    add("running", MINI_MS.running, { ...d, ran: m.runs, tag: tagOf(m), tagAt: 0.6 }, { cues: [{ at: 150, k: "tock" }, { at: 600, k: "step", gain: 0.6 }, { at: 1100, k: "step", gain: 0.6 }] });
  };

  // Which moments: every wicket, milestone, finish and the winning ball; sixes and fours until the story is full.
  const all = reel.innings.flatMap((i) => i.moments);
  const est = (m: Moment) => (m.wicket ? 7400 : m.runs >= 6 ? 5500 : m.runs === 4 ? 4300 : 3200);
  const cards = MINI_MS.title + MINI_MS.innings * reel.innings.length + MINI_MS.summary + MINI_MS.result + MINI_MS.potm + MINI_MS.outro + MINI_MS.victory;
  const keep = new Set(all);
  let total = cards + all.reduce((a, m) => a + est(m), 0);
  // Left out first: sixes, then fours, every other one first so what is left is spread over the innings, never an
  // innings' first six (the file's own story, with the batter and the bowler introduced).
  const firstSix = new Set(reel.innings.map((i) => i.moments.find((m) => m.runs >= 6 && !m.wicket)).filter(Boolean));
  for (const kind of [6, 4]) {
    const can = all.filter((m) => m.runs === kind && !m.wicket && !m.milestone && m.why !== "finish" && m.why !== "winning" && !firstSix.has(m));
    for (const m of [...can.filter((_, i) => i % 2 === 0), ...can.filter((_, i) => i % 2 === 1)]) {
      if (total <= MINI_TARGET_MS) break;
      keep.delete(m);
      total -= est(m);
    }
  }

  // The title, then each innings.
  const teams = { home: reel.teams.a.toUpperCase(), away: reel.teams.b.toUpperCase() };
  const card = (over: Partial<MiniMoment>): MiniMoment => ({ batter: "", bowler: "", club: "", top, home: teams.home, away: teams.away, id, number: "", before: { score: "", over: "", batting: "" }, after: { score: "", over: "", batting: "" }, endLine: "", batting: "a", ...(kindLine ? { kindLine } : {}), ...over });
  group++;
  add("title", MINI_MS.title, card({}), { bug: false, cues: [{ at: 0, k: "sting", big: true }] });
  for (const inn of reel.innings) {
    const side = sideOf(inn.batting.name);
    const chase = inn.target ? `CHASING ${inn.target}  /  ${inn.maxBalls} BALLS` : `${ordinal(inn.index + 1)} INNINGS  /  BATTING`;
    group++;
    add("inningsCard", MINI_MS.innings, card({ home: inn.batting.name.toUpperCase(), batting: side, inningsLine: chase }), { bug: false, cues: [{ at: 0, k: "sting" }] });
    let first = true;
    for (const m of inn.moments) {
      if (!keep.has(m)) continue;
      const isSix = m.runs >= 6 && !m.wicket;
      moment(m, isSix && first);
      if (isSix) first = false;
      if (m.why === "winning") {
        const winner = inn.batting.name.toUpperCase();
        group++;
        add("victory", MINI_MS.victory, { ...base(m), home: winner, resultLine: resultWords(reel), tag: m.wicket ? "OUT" : m.runs >= 6 && m.extra === "none" ? "SIX" : m.runs === 4 && m.extra === "none" ? "FOUR" : tagOf(m), tagAt: 0 }, { cues: [{ at: 0, k: "cheer", ms: 4000, gain: 1 }, { at: 200, k: "dhol", ms: 3800 }, { at: 400, k: "music", ms: 3800 }] });
      }
    }
    if (inn.index === 0) {
      const lines = [inn.batters[0] ? `${inn.batters[0].name}  ${inn.batters[0].runs} (${inn.batters[0].balls})` : "", inn.bowlers[0] ? `${inn.bowlers[0].name}  ${inn.bowlers[0].figures}` : ""].filter(Boolean);
      group++;
      add("summary", MINI_MS.summary, card({ home: inn.batting.name.toUpperCase(), batting: side, inningsLine: "1ST INNINGS", after: { score: `${inn.total.runs}/${inn.total.wickets}`, over: inn.total.overs, batting: "" }, lines }), { bug: false, cues: [{ at: 0, k: "sting" }] });
    }
  }
  // The result, the player of the match, the end.
  const winner = reel.result ? (reel.result.toUpperCase().startsWith(teams.away) ? teams.away : reel.result.toUpperCase().startsWith(teams.home) ? teams.home : "") : "";
  const scores = reel.innings.map((i) => `${i.batting.name.toUpperCase()}  ${i.total.runs}/${i.total.wickets} (${i.total.overs})`);
  group++;
  add("resultCard", MINI_MS.result, card({ home: winner || "RESULT", resultLine: resultWords(reel), lines: scores, batting: winner === teams.away ? "b" : "a" }), { bug: false, cues: [{ at: 0, k: "sting", big: true }, { at: 300, k: "claps", ms: 3000, gain: 0.7 }] });
  if (reel.potm) {
    const potmSide = reel.innings.some((i) => i.batting.side === "b" && i.batters.some((b) => b.name === reel.potm!.name)) || reel.innings.some((i) => i.bowling.side === "b" && i.bowlers.some((b) => b.name === reel.potm!.name)) ? "b" : "a";
    const potmLine = reel.potm.text.startsWith(`${reel.potm.name}, `) ? reel.potm.text.slice(reel.potm.name.length + 2) : reel.potm.text;
    group++;
    add("potm", MINI_MS.potm, card({ potm: reel.potm.name, potmLine, potmSide }), { bug: false, cues: [{ at: 0, k: "claps", ms: 2600, gain: 0.8 }] });
  }
  group++;
  add("outro", MINI_MS.outro, card({}), { bug: false, cues: [{ at: 0, k: "sting" }] });
  return { steps, totalMs: steps.reduce((a, s) => a + s.ms, 0), moments: keep.size };
}

/** The strip's tag for a ball that is not a boundary or a wicket. */
function tagOf(m: Moment): string {
  if (m.extra === "wide") return "WD";
  if (m.extra === "noBall") return m.runs ? `NB+${m.runs}` : "NB";
  return m.runs ? String(m.runs) : "•";
}

const ordinal = (n: number) => (n === 1 ? "1ST" : n === 2 ? "2ND" : `${n}TH`);

/** The result as the scorecard says it, short: "WON BY 2 WICKETS  /  1 BALL LEFT". */
export function resultWords(reel: MatchReel): string {
  const r = reel.result ?? "";
  const m = /\b(won|win|wins)\b\s*(.*)$/i.exec(r);
  const rest = (m ? m[2] : r).replace(/\s+with\s+/i, "  /  ").replace(/\s+/g, " ").trim();
  return rest ? rest.toUpperCase().replace(/ \/ /g, "  /  ") : "MATCH OVER";
}

/** Legal balls from an overs string ("3.2" is 20), as matchReel counts them. */
function ballsOf(overs: string): number {
  const [o, b = "0"] = overs.split(".");
  return Number(o) * 6 + Number(b);
}

/** The match type in the Minis' words: "OVERARM BOX CRICKET", "OPEN GROUND / TENNIS BALL", "BOX CRICKET". */
export function kindWords(k: MatchKind): string {
  const g = groundOf(k);
  const ground = { open: "OPEN GROUND", box: "BOX CRICKET", gully: "GULLY CRICKET" }[g] ?? GROUNDS.find((x) => x.value === g)?.label.toUpperCase() ?? "";
  const s = secondOf(k);
  const second = s ? SECOND[g].options.find((o) => o.value === s)?.label.toUpperCase() : null;
  if (!second) return ground;
  return s === "underarm" || s === "overarm" ? `${second} ${ground}` : `${ground}  /  ${second}`;
}
