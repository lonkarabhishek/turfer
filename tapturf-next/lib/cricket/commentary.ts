import type { Moment } from "./matchReel";

/**
 * A commentator's line for each moment of the match highlights (the site owner, 24 Dec 2026: "You can even add
 * commentary if you want"). Pure, and the same every time for the same ball. Every name and number is the
 * scorecard's (the moment's own lines); the only words that are not are about the shot itself, which the video
 * says is animated ("into the net", "goes big"). Never a speed, a direction a scorer did not record, or a word
 * about what anyone felt.
 */

const pick = (event: number, options: string[]) => options[event % options.length];
const balls = (n: number) => `${n} ball${n === 1 ? "" : "s"}`;

/** The dismissed batter's own line: the non-striker's when the non-striker was run out. */
export const outLine = (m: Moment) => (m.wicket && m.wicket.out === m.nonStriker && m.wicket.out !== m.striker ? m.nonStrikerLine : m.strikerLine);

export function commentaryFor(m: Moment, battingName: string): string {
  const S = m.striker;
  const B = m.bowler;
  const st = m.strikerStats.after;
  const left = m.need ? Math.max(0, m.need.runs - m.total) : null;
  const ballsLeft = m.need ? Math.max(0, m.need.balls - (m.legal ? 1 : 0)) : null;
  const chase = left !== null && left > 0 && ballsLeft !== null ? ` ${left} needed off ${balls(ballsLeft)}.` : "";
  if (m.why === "winning") {
    const spare = ballsLeft ?? 0;
    return `${S} gets them home! ${battingName} win${spare > 0 ? ` with ${balls(spare)} to spare` : " off the last ball"}!`;
  }
  if (m.wicket) {
    const w = m.wicket;
    const ol = outLine(m);
    const out = w.out === S ? `Gone for ${ol.runs} (${ol.balls}).` : `${w.out} goes for ${ol.runs} (${ol.balls}).`;
    const haul = m.bowlerLine.wickets >= 2 ? ` That's ${m.bowlerLine.wickets} for ${B}.` : "";
    if (w.kind === "caught") return `${S} goes big... and ${w.fielder ?? "the fielder"} holds on! ${out}${haul}${chase}`;
    if (w.kind === "bowled") return `Bowled him! ${B} knocks back the stumps. ${out}${haul}${chase}`;
    if (w.kind === "lbw") return `Trapped in front! ${out}${haul}${chase}`;
    if (w.kind === "runOut") return `Run out! ${w.out} goes for ${ol.runs} (${ol.balls}).${chase}`;
    if (w.kind === "stumped") return `Stumped! ${out}${haul}${chase}`;
    return `Out! ${out}${haul}${chase}`;
  }
  if (m.milestone) return `${m.milestone}! ${st.sixes} six${st.sixes === 1 ? "" : "es"} in it.${chase}`;
  if (m.runs >= 6) {
    const lead = pick(m.event, [`${S} launches it into the net!`, `Up and over from ${S}!`, `${S} clears the field. Six!`, `That's huge from ${S}!`]);
    const count = st.sixes >= 3 ? ` Six number ${st.sixes},` : " Now";
    return `${lead}${count} ${st.runs} off ${balls(st.balls)}.${chase}`;
  }
  if (m.runs === 4) return `${pick(m.event, [`${S} drills it into the net for four.`, `Four! ${S} finds the gap.`, `${S} punches it away for four.`])} ${st.runs} off ${balls(st.balls)}.${chase}`;
  if (m.extra === "wide") return `A wide from ${B}.${chase}`;
  if (m.extra === "noBall") return `No-ball from ${B}.${chase}`;
  if (m.total === 0) return `Dot ball from ${B}!${chase}`;
  return `${S} takes ${m.total === 1 ? "a single" : `${m.total}`}.${chase}`;
}
