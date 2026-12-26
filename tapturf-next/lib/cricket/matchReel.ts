import { derive, type BallChip, type Match } from "./scoring";
import { readKind, type MatchKind } from "./kind";
import { reelBall, type ReelBall } from "./overReel";

/**
 * A whole match as a highlights package (the site owner, 24 Dec 2026: "Highlights doesnt look like cricket
 * highlights it looks like an over", "It should be how Australian cricket on youtube put highlights for games in 5
 * mins", "Show key moments and all"). Pure. Both innings' key moments, in order, each with the scorecard's own
 * numbers (lib/cricket/overReel.ts reelBall): every wicket, every six, every milestone, the winning runs, the last
 * over of a close chase, and fours while there is room. The package never runs past HIGHLIGHTS_MAX_MS: fours give
 * way first (the earliest first), then the earliest sixes; wickets, milestones and the finish always stay. Replays
 * go to the biggest moments only (milestones, the winning hit, wickets of a batter on 20 or more), three an innings
 * at most. Around them: each innings' card and its summary (the scorecard's top batters and bowlers), the result
 * and the scorecard's player of the match. Nothing here is invented: what is animation is the shots (overReel.ts).
 */

export const HIGHLIGHTS_MAX_MS = 300_000;

/** About how long each kind of moment and card runs in the video (components/live/reel3d/over3d.ts keeps to these). */
export const MOMENT_MS = { six: 4900, four: 4500, wicket: 7200, other: 4200, replay: 3600 } as const;
export const CARD_MS = { title: 5000, innings: 3600, summary: 6500, result: 7000, outro: 5000 } as const;

export type Why = "wicket" | "six" | "four" | "milestone" | "finish" | "winning";

export type Moment = ReelBall & {
  innings: 0 | 1;
  /** Why it is in the highlights. */
  why: Why;
  /** 1-based over of the innings. */
  over: number;
  /** This over's chips up to and including this ball, for the score strip. */
  overChips: string[];
  /** In a chase, what was needed before the ball. */
  need: { runs: number; balls: number } | null;
  replay: boolean;
};

export type InningsReel = {
  index: 0 | 1;
  batting: { name: string; side: "a" | "b" };
  bowling: { name: string; side: "a" | "b" };
  total: { runs: number; wickets: number; overs: string };
  /** The chase's target, in the second innings. */
  target: number | null;
  maxBalls: number;
  /** The scorecard's top three batters and top two bowlers of the innings. */
  batters: { name: string; runs: number; balls: number; notOut: boolean }[];
  bowlers: { name: string; figures: string }[];
  /** Runs and wickets in each over (the scorecard's byOver), for the bar chart. */
  overs: { runs: number; wickets: number }[];
  /** The score ball by ball (the scorecard's worm), for the race of the two innings. */
  worm: { balls: number; runs: number }[];
  moments: Moment[];
};

export type MatchReel = {
  title: string;
  venue: string;
  kind: MatchKind | null;
  playersPerSide: number;
  oversPerSide: number;
  teams: { a: string; b: string };
  innings: InningsReel[];
  result: string | null;
  potm: { name: string; text: string } | null;
};

const momentMs = (m: Pick<Moment, "why" | "chip" | "replay">) =>
  (m.chip === "W" ? MOMENT_MS.wicket : m.chip === "6" ? MOMENT_MS.six : m.chip === "4" ? MOMENT_MS.four : MOMENT_MS.other) + (m.replay ? MOMENT_MS.replay : 0);

/** How long the package runs. */
export function highlightsMs(r: MatchReel): number {
  let ms = CARD_MS.title + CARD_MS.result + CARD_MS.outro;
  for (const inn of r.innings) ms += CARD_MS.innings + CARD_MS.summary + inn.moments.reduce((n, m) => n + momentMs(m), 0);
  return ms;
}

const toneWhy = (c: BallChip): Why | null => (c.tone === "wicket" ? "wicket" : c.tone === "six" ? "six" : c.tone === "four" ? "four" : null);

/** The match's highlights, or null when no ball has been bowled. */
export function matchReel(match: Match, maxMs = HIGHLIGHTS_MAX_MS): MatchReel | null {
  const all = derive(match);
  if (!all.innings.length || !all.innings[0].byOver.length) return null;
  const s = match.setup;
  const lastInn = all.innings[all.innings.length - 1];
  const lastOver = lastInn.byOver[lastInn.byOver.length - 1];
  const lastChip = lastOver?.balls[lastOver.balls.length - 1];
  const finished = !!all.result;
  const innings: InningsReel[] = [];
  for (const inn of all.innings) {
    const picks: { chip: BallChip; over: number; why: Why; chips: string[] }[] = [];
    const chase = inn.index === 1 && inn.target !== null;
    for (const o of inn.byOver) {
      const chips: string[] = [];
      // A close chase: the last over in full, when it started with the result still open.
      const closeFinish = chase && finished && o === lastOver && inn === lastInn && o.totalRuns - o.runs < (inn.target ?? 0) && (inn.target ?? 0) - (o.totalRuns - o.runs) <= 18;
      for (const c of o.balls) {
        chips.push(c.chip);
        let why = toneWhy(c);
        if (closeFinish && !why) why = "finish";
        if (finished && c === lastChip && all.result?.kind === "wickets") why = "winning";
        if (why) picks.push({ chip: c, over: o.number, why, chips: [...chips] });
      }
    }
    const moments: Moment[] = [];
    for (const p of picks) {
      const b = reelBall(match, inn.index, p.chip);
      if (!b) continue;
      const why: Why = b.milestone && p.why !== "wicket" ? "milestone" : p.why;
      const need = chase && inn.target !== null ? { runs: inn.target - b.before.runs, balls: Math.max(0, inn.maxBalls - ballsOf(b.before.overs)) } : null;
      moments.push({ ...b, innings: inn.index, why, over: p.over, overChips: p.chips, need, replay: false });
    }
    // Replays for the biggest moments: milestones, the winning hit, a big batter's wicket (three at most).
    const big = moments.filter((m) => m.why === "milestone" || m.why === "winning" || (m.why === "wicket" && m.strikerStats.before.runs >= 20));
    for (const m of big.slice(-3)) m.replay = true;
    const batters = [...inn.batters].sort((x, y) => y.runs - x.runs || x.balls - y.balls).slice(0, 3).map((b) => ({ name: b.name, runs: b.runs, balls: b.balls, notOut: b.status !== "out" }));
    const bowlers = [...inn.bowlers].sort((x, y) => y.wickets - x.wickets || x.runs - y.runs).slice(0, 2).map((b) => ({ name: b.name, figures: `${b.wickets}-${b.runs} (${b.overs})` }));
    innings.push({
      index: inn.index,
      batting: { name: inn.battingName, side: inn.batting },
      bowling: { name: inn.bowlingName, side: inn.bowling },
      total: { runs: inn.runs, wickets: inn.wickets, overs: inn.overs },
      target: inn.target,
      maxBalls: inn.maxBalls,
      batters,
      bowlers,
      overs: inn.byOver.map((o) => ({ runs: o.runs, wickets: o.wickets })),
      worm: inn.worm.map((w) => ({ balls: w.balls, runs: w.runs })),
      moments,
    });
  }
  const reel: MatchReel = {
    title: s.title,
    venue: s.venue,
    kind: readKind(s.kind),
    playersPerSide: s.playersPerSide,
    oversPerSide: s.overs,
    teams: { a: s.teamA, b: s.teamB },
    innings,
    result: all.result?.text ?? null,
    potm: all.awards.potm ? { name: all.awards.potm.name, text: all.awards.potm.text } : null,
  };
  fit(reel, maxMs);
  return reel;
}

/** "3.4" overs as legal balls. */
function ballsOf(overs: string): number {
  const [o, b = "0"] = overs.split(".");
  return Number(o) * 6 + Number(b);
}

/** Keep under the cap: drop the earliest fours, then the earliest sixes; never a wicket, milestone or the finish. */
function fit(r: MatchReel, maxMs: number): void {
  for (const kind of ["four", "six"] as const) {
    while (highlightsMs(r) > maxMs) {
      const inn = r.innings.find((i) => i.moments.some((m) => m.why === kind));
      if (!inn) break;
      const i = inn.moments.findIndex((m) => m.why === kind);
      inn.moments.splice(i, 1);
    }
  }
}
