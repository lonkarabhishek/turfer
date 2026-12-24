import { derive, type BallEvent, type Extra, type Match, type MatchView, type WicketKind } from "./scoring";
import { readKind, type MatchKind } from "./kind";

/**
 * One over of a match as a script for the 3D match highlights (the site owner, 24 Dec 2026: "Can we make something
 * like a video game highlight like players and bowlers bowling and batting actually", "Just like cricket highlights
 * of international cricketers", "Also its Turf Cricket so according to the game type okay"). Pure.
 *
 * What is real and what is not, which the video must say (OVER_REEL_HONEST): every ball's result is the scorecard's
 * own (runs, extras, the wicket and how, who bowled, who faced, the score after it), worked out by the scorer's own
 * derive() from the ball by ball list. Nothing in a scorecard says what the shot was, where it went or how the ball
 * was bowled, so `shot` and `angle` are picked here from the result alone (a six is a lofted hit, a catch is a skier
 * towards a fielder), the same way every time for the same ball (hash, no randomness).
 */

export const OVER_REEL_HONEST = "Every ball's result is from the live scorecard. The players, shots and camera are animated.";

export type Shot = "defend" | "leave" | "push" | "drive" | "loft" | "skier" | "bowled" | "pad" | "runOut" | "stumped";

export type ReelBall = {
  /** "3.3" */
  label: string;
  event: number;
  bowler: string;
  striker: string;
  nonStriker: string;
  /** Runs off the bat. */
  runs: number;
  extra: Extra;
  /** Every run this ball added to the score. */
  total: number;
  legal: boolean;
  wicket: { kind: WicketKind; out: string; fielder: string | null; howOut: string } | null;
  /** Animated, not recorded (see the file's note). */
  shot: Shot;
  /** Where the animated shot goes, in degrees: 0 straight back past the bowler, 90 to the leg side, -90 to the off side. */
  angle: number;
  /** The batting side's score before and after. */
  before: { runs: number; wickets: number; overs: string };
  after: { runs: number; wickets: number; overs: string };
  /** The striker's line after the ball (the batter who was out, on a wicket). */
  strikerLine: { runs: number; balls: number };
  nonStrikerLine: { runs: number; balls: number };
  bowlerLine: { wickets: number; runs: number; overs: string };
  /** The striker's full line, before and after the ball: for the TV cards. */
  strikerStats: { before: BatStats; after: BatStats };
  /** The partnership at the crease, before and after (a wicket ends it: after is the one that ended). */
  partnership: { before: { runs: number; balls: number }; after: { runs: number; balls: number } };
  /** Run rate after the ball, and the projected total (the scorecard's own). */
  runRate: number | null;
  projected: number | null;
  /** On a wicket: the fall of wicket, "60-1 (Vikram Shinde, 4.0 ov)". */
  fow: string | null;
  /** The same three lines before the ball. */
  strikerBefore: { runs: number; balls: number };
  nonStrikerBefore: { runs: number; balls: number };
  bowlerBefore: { wickets: number; runs: number; overs: string };
  /** The commentary's own words: "Rahul Thorat to Vikram Shinde, SIX". */
  commentary: string;
  /** A milestone the commentary names: "Vikram Shinde reaches 50 off 17 balls". */
  milestone: string | null;
  /** The chip the scorecard shows: "6", "W", "1", ".", "1wd". */
  chip: string;
};

export type BatStats = { runs: number; balls: number; fours: number; sixes: number; sr: number | null };

export type OverReel = {
  code?: string;
  title: string;
  venue: string;
  kind: MatchKind | null;
  playersPerSide: number;
  oversPerSide: number;
  batting: { name: string; side: "a" | "b" };
  bowling: { name: string; side: "a" | "b" };
  innings: 0 | 1;
  over: number;
  bowlerName: string;
  /** The bowler's figures before the over: "0-7 (1.0)", economy. */
  bowlerStart: { wickets: number; runs: number; overs: string; econ: number | null };
  balls: ReelBall[];
  runs: number;
  wickets: number;
  /** The chase, in the second innings: "Need 23 off 12" before the over. */
  target: number | null;
  /** The match's result line, when it is finished. */
  result: string | null;
};

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
};

function pickShot(e: BallEvent, seed: string): { shot: Shot; angle: number } {
  const r = hash(seed);
  const side = r < 0.5 ? -1 : 1;
  const w = e.wicket?.kind;
  if (w === "caught") return { shot: "skier", angle: side * (35 + r * 50) };
  if (w === "bowled" || w === "hitWicket") return { shot: "bowled", angle: 0 };
  if (w === "lbw") return { shot: "pad", angle: 0 };
  if (w === "stumped") return { shot: "stumped", angle: 0 };
  if (w === "runOut" || w === "obstructing") return { shot: "runOut", angle: side * (30 + r * 50) };
  if (e.extra === "wide") return { shot: "leave", angle: 0 };
  const runs = e.runs;
  if (runs >= 6) return { shot: "loft", angle: [0, 60, -45, 80, -70, 25][Math.floor(r * 6)] };
  if (runs === 4 || runs === 5) return { shot: "drive", angle: side * (20 + r * 70) };
  if (runs >= 1) return { shot: "push", angle: side * (40 + r * 60) };
  return { shot: r < 0.7 ? "defend" : "leave", angle: 0 };
}

const statsOf = (v: MatchView, inn: number, id: string | null | undefined): BatStats => {
  const b = v.innings[inn]?.batters.find((x) => x.id === id);
  return { runs: b?.runs ?? 0, balls: b?.balls ?? 0, fours: b?.fours ?? 0, sixes: b?.sixes ?? 0, sr: b?.sr ?? null };
};
const partOf = (v: MatchView, inn: number) => {
  const p = v.innings[inn]?.partnership ?? v.innings[inn]?.partnerships.slice(-1)[0];
  return { runs: p?.runs ?? 0, balls: p?.balls ?? 0 };
};

const lineOf = (v: MatchView, inn: number, id: string | null | undefined) => {
  const b = v.innings[inn]?.batters.find((x) => x.id === id);
  return { runs: b?.runs ?? 0, balls: b?.balls ?? 0 };
};

/** One ball of an innings as the reel's script (the same for an over's reel and a match's). */
export function reelBall(
  match: Match,
  innings: 0 | 1,
  chip: { event: number; label: string; legal: boolean; chip: string },
  fallbackBowler = "",
): ReelBall | null {
  const prefix = (n: number): MatchView => derive({ ...match, events: match.events.slice(0, n) });
  const e = match.events[chip.event] as BallEvent;
  if (!e || e.type !== "ball") return null;
  const before = prefix(chip.event);
  const after = prefix(chip.event + 1);
  const bi = before.innings[innings];
  const ai = after.innings[innings];
  const strikerId = bi.striker?.id ?? null;
  const nonStrikerId = bi.nonStriker?.id ?? null;
  const outLine = e.wicket
    ? ai.batters.find(
        (b) =>
          b.status === "out" && b.dismissal && (b.id === strikerId || b.id === nonStrikerId) && !bi.batters.find((x) => x.id === b.id && x.status === "out"),
      )
    : null;
  const line = ai.commentary.find((c) => c.event === chip.event && c.kind === "ball");
  const text = line?.text ?? "";
  const milestone = /\. ([^.]*(reaches|fifty|hundred|hat-trick)[^.]*)$/i.exec(text)?.[1] ?? null;
  const { shot, angle } = pickShot(e, `${match.id}:${chip.event}`);
  const bowler = bi.bowler;
  const bl = ai.bowlers.find((x) => x.id === bowler?.id);
  return {
    label: chip.label,
    event: chip.event,
    bowler: bowler?.name ?? fallbackBowler,
    striker: bi.striker?.name ?? "",
    nonStriker: bi.nonStriker?.name ?? "",
    runs: e.runs,
    extra: e.extra,
    total: ai.runs - bi.runs,
    legal: chip.legal,
    wicket: e.wicket
      ? { kind: e.wicket.kind, out: outLine?.name ?? bi.striker?.name ?? "", fielder: outLine?.dismissal?.fielderName || null, howOut: outLine?.howOut ?? "" }
      : null,
    shot,
    angle,
    before: { runs: bi.runs, wickets: bi.wickets, overs: bi.overs },
    after: { runs: ai.runs, wickets: ai.wickets, overs: ai.overs },
    strikerLine: lineOf(after, innings, strikerId),
    nonStrikerLine: lineOf(after, innings, nonStrikerId),
    bowlerLine: { wickets: bl?.wickets ?? 0, runs: bl?.runs ?? 0, overs: bl?.overs ?? "0" },
    strikerStats: { before: statsOf(before, innings, strikerId), after: statsOf(after, innings, strikerId) },
    partnership: {
      before: partOf(before, innings),
      // On a wicket, the stand it ended (the last one that is no longer unbroken), not the new one starting.
      after: (() => {
        if (!e.wicket) return partOf(after, innings);
        const ended = ai.partnerships.filter((x) => !x.unbroken).slice(-1)[0];
        return ended ? { runs: ended.runs, balls: ended.balls } : partOf(after, innings);
      })(),
    },
    runRate: ai.crr,
    projected: ai.projected,
    fow: e.wicket ? (ai.fow.slice(-1)[0]?.text ?? null) : null,
    strikerBefore: lineOf(before, innings, strikerId),
    nonStrikerBefore: lineOf(before, innings, nonStrikerId),
    bowlerBefore: { wickets: bowler?.wickets ?? 0, runs: bowler?.runs ?? 0, overs: bowler?.overs ?? "0" },
    commentary: line ? `${text.split(". ")[0]}` : "",
    milestone,
    chip: chip.chip,
  };
}

/** The over, or null when the innings or over is not in the match. */
export function overReel(match: Match, innings: 0 | 1, over: number): OverReel | null {
  const all = derive(match);
  const inn = all.innings[innings];
  const o = inn?.byOver.find((x) => x.number === over);
  if (!inn || !o || !o.balls.length) return null;
  const prefix = (n: number): MatchView => derive({ ...match, events: match.events.slice(0, n) });
  const balls: ReelBall[] = [];
  const startView = prefix(o.balls[0].event);
  const startInn = startView.innings[innings];
  for (const chip of o.balls) {
    const b = reelBall(match, innings, chip, o.bowlerName);
    if (b) balls.push(b);
  }
  const s = match.setup;
  return {
    title: s.title,
    venue: s.venue,
    kind: readKind(s.kind),
    playersPerSide: s.playersPerSide,
    oversPerSide: s.overs,
    batting: { name: inn.battingName, side: inn.batting },
    bowling: { name: inn.bowlingName, side: inn.bowling },
    innings,
    over,
    bowlerName: o.bowlerName,
    bowlerStart: (() => {
      const bw = startInn?.bowlers.find((x) => x.name === o.bowlerName);
      return { wickets: bw?.wickets ?? 0, runs: bw?.runs ?? 0, overs: bw?.overs ?? "0", econ: bw?.econ ?? null };
    })(),
    balls,
    runs: o.runs,
    wickets: o.wickets,
    target: startInn?.target ?? null,
    result: all.result?.text ?? null,
  };
}

/** The over most worth showing: the most sixes and wickets, then the most runs (for the sample's pick). */
export function bestOver(match: Match): { innings: 0 | 1; over: number } | null {
  const v = derive(match);
  let best: { innings: 0 | 1; over: number; score: number } | null = null;
  for (const inn of v.innings)
    for (const o of inn.byOver) {
      const sixes = o.balls.filter((b) => b.tone === "six").length;
      const fours = o.balls.filter((b) => b.tone === "four").length;
      const score = sixes * 10 + o.wickets * 12 + fours * 4 + o.runs;
      if (!best || score > best.score) best = { innings: inn.index, over: o.number, score };
    }
  return best ? { innings: best.innings, over: best.over } : null;
}
