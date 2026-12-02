// Relative imports only, so the scorer's tests run this (lib/cricket/story.test.ts).
import { wicketLimit, type InningsView, type MatchView } from "./scoring";

/**
 * The line at the top of a cricket score, and the few short lines under it
 * (the site owner, 2 Dec 2026: "make the cricket score more fun? Meaning xyz
 * team needs x runs to win from x balls at the top. If first innings,
 * projected score x etc etc").
 *
 * Everything said is worked out from the match as it stands (derive() in
 * scoring.ts) and is true of it: what is needed and from how many balls,
 * the rate that takes, what one hit would do, the score the first innings
 * is heading for. Nothing here guesses who will win. Pure: no clock, no
 * storage, no network.
 */

export type StoryTone = "wait" | "first" | "break" | "chase" | "result";
export type Story = {
  tone: StoryTone;
  /** The big line: "Titans need 24 runs from 18 balls". */
  main: string;
  /** Short lines under it, the most telling first. The scorer shows the first, a follower's page up to three. */
  notes: string[];
};

/** A projection is said only from here: one over in, so a first-ball six is not "Projected 720". */
export const PROJECT_FROM_BALLS = 6;
/** A partnership is worth a line from this many runs. */
export const STAND_FROM_RUNS = 30;

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const rate = (r: number) => r.toFixed(2);

/** "Free hit next ball." or "Rahul is on a hat-trick." Both, when both. */
function alerts(view: MatchView): string[] {
  const out: string[] = [];
  if (view.freeHit) out.push("Free hit next ball.");
  if (view.onHatTrick && view.current.bowler) out.push(`${view.current.bowler.name} is on a hat-trick.`);
  return out;
}

/** "Amit needs 3 for his fifty." for a batter at the crease within five of fifty or a hundred. */
function milestone(inn: InningsView): string | null {
  for (const b of [inn.striker, inn.nonStriker]) {
    if (!b) continue;
    for (const mark of [50, 100]) {
      const short = mark - b.runs;
      if (short >= 1 && short <= 5) return `${b.name} needs ${short} for ${mark === 50 ? "fifty" : "a hundred"}.`;
    }
  }
  return null;
}

/** "7 wickets in hand." Null when the innings has no wicket left to lose or the limit is not known. */
function wicketsInHand(view: MatchView, inn: InningsView): string | null {
  const left = wicketLimit(view.setup) - inn.wickets;
  if (left <= 0) return null;
  return left === 1 ? "Last wicket standing." : `${left} wickets in hand.`;
}

function chaseStory(view: MatchView): Story {
  const inn = view.current;
  const c = view.chase!;
  const team = inn.battingName;
  const need = c.runsNeeded;
  const balls = c.ballsLeft;
  if (need <= 0) return { tone: "chase", main: "Target reached", notes: [] };

  let main: string;
  if (balls === 1) main = `${team} need ${need} off the last ball`;
  else if (balls === 6 && inn.legalBalls > 0) main = `${team} need ${count(need, "run")} from the last over`;
  else main = `${team} need ${count(need, "run")} from ${count(balls, "ball")}`;
  if (need === 1) main = `Scores level. ${main}`;

  const notes = alerts(view);
  // The pace it takes.
  let pace: string | null = null;
  if (balls > 1) {
    const going = inn.crr !== null && inn.legalBalls >= PROJECT_FROM_BALLS ? `, going at ${rate(inn.crr)}` : "";
    if (need < balls) pace = `Less than a run a ball${going}.`;
    else if (need === balls) pace = `A run a ball${going}.`;
    else if (c.rrr !== null) pace = `Required rate ${rate(c.rrr)} an over${going}.`;
  }
  // What one hit, or a few, would do.
  let hit: string | null = null;
  if (balls === 1 && need >= 2) hit = `${count(need - 1, "run")} ties it.`;
  else if (need === 1 && balls > 1) hit = "Any run wins it.";
  else if (need >= 2 && need <= 4) hit = "A four wins it.";
  else if (need === 5 || need === 6) hit = "A six wins it.";
  else if (need > 6) {
    const sixes = Math.ceil(need / 6);
    if (sixes <= balls && sixes <= 6) hit = `${count(sixes, "six", "sixes")} would do it.`;
  }
  // One hit from winning, the hit is the news; before that, the rate is.
  for (const line of need <= 6 ? [hit, pace] : [pace, hit]) if (line) notes.push(line);
  const hand = wicketsInHand(view, inn);
  if (hand) notes.push(hand);
  if (c.sameStage && inn.legalBalls > 0) {
    const first = view.innings[0];
    const gap = inn.runs - c.sameStage.runs;
    const where = gap > 0 ? `${team} are ${gap} ahead` : gap < 0 ? `${team} are ${-gap} behind` : "level";
    notes.push(`${first.battingName} were ${c.sameStage.runs}/${c.sameStage.wickets} at this stage: ${where}.`);
  }
  return { tone: "chase", main, notes };
}

function firstStory(view: MatchView): Story {
  const inn = view.current;
  const overs = view.setup.overs;
  if (inn.legalBalls === 0 && inn.runs === 0) {
    return { tone: "wait", main: `${inn.battingName} bat first`, notes: [`${count(overs, "over")} a side. First ball coming up.`] };
  }
  const projecting = inn.projected !== null && inn.ballsLeft > 0 && inn.legalBalls >= PROJECT_FROM_BALLS;
  const main = projecting ? `${inn.battingName} are heading for ${inn.projected}` : inn.summary;
  const notes = alerts(view);
  if (inn.crr !== null && inn.ballsLeft > 0) notes.push(`${projecting ? "At" : "Run rate"} ${rate(inn.crr)} an over, ${count(inn.ballsLeft, "ball")} left.`);
  const mark = milestone(inn);
  if (mark) notes.push(mark);
  const done = inn.byOver.filter((o) => o.complete);
  const last = done[done.length - 1];
  if (last) notes.push(last.wickets > 0 ? `Last over: ${count(last.runs, "run")}, ${count(last.wickets, "wicket")}.` : last.runs === 0 ? "Last over: a maiden." : `Last over: ${count(last.runs, "run")}.`);
  const stand = inn.partnership;
  if (stand && stand.unbroken && stand.runs >= STAND_FROM_RUNS) notes.push(`Partnership ${stand.runs} off ${count(stand.balls, "ball")}.`);
  const hand = wicketsInHand(view, inn);
  if (hand) notes.push(hand);
  return { tone: "first", main, notes };
}

/** What the top of the score says right now. */
export function storyOf(view: MatchView): Story {
  if (view.result) {
    const potm = view.awards.potm;
    return { tone: "result", main: view.result.text, notes: potm ? [`Player of the match: ${potm.text}.`] : [] };
  }
  if (view.chase && view.inningsBreak) {
    const c = view.chase;
    const notes = c.rrr !== null ? [`That is ${rate(c.rrr)} an over.`] : [];
    return { tone: "break", main: `${view.current.battingName} need ${c.target} to win from ${count(c.ballsLeft, "ball")}`, notes };
  }
  if (view.chase) return chaseStory(view);
  return firstStory(view);
}
