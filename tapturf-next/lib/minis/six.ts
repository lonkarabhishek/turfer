/**
 * The Minis six's match object from a real scorecard ball (lib/cricket/matchReel.ts moment): who, the score and the
 * batter's line either side of the ball, the teams and the tournament. Pure. Everything here is the scorecard's,
 * except `number`, the bowler's shirt number on his back, which the scorecard does not have (made up, stable from
 * his name).
 */
import type { MatchReel, Moment } from "../cricket/matchReel";

export type MiniLine = { score: string; over: string; batting: string };
export type MiniMatch = {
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
};

/**
 * The short form of a team's name, at most four letters: each word's initial, a short word in capitals kept whole
 * ("K.R.S Boys": KRSB, "MP Strikers": MPS), or a one-word name's first four letters.
 */
export function clubOf(name: string): string {
  const words = name.replace(/[^A-Za-z0-9 .]/g, " ").split(/[\s.]+/).filter(Boolean);
  if (words.length >= 2) return words.map((w) => (w.length <= 3 && w === w.toUpperCase() ? w : w[0])).join("").slice(0, 4).toUpperCase();
  return (words[0] ?? name).slice(0, 4).toUpperCase();
}

/** The tournament line and the match line: "Riverside Premier League S3 · Match 15" as the file shows it. */
export function titleOf(title: string): { top: string; id: string } {
  const [name, ...rest] = title.split("·").map((s) => s.trim());
  const season = /\s+(S\d+|Season\s+\d+)$/i.exec(name);
  const top = (season ? name.slice(0, season.index) : name).toUpperCase();
  const parts = [season?.[1], rest.join(" · ")].filter(Boolean).map((s) => s!.toUpperCase());
  return { top, id: parts.join("    /    ") };
}

const shirt = (name: string) => {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return String(1 + ((h >>> 0) % 98));
};

export function miniSixOf(reel: MatchReel, m: Moment): MiniMatch {
  const inn = reel.innings.find((i) => i.index === m.innings) ?? reel.innings[0];
  const { top, id } = titleOf(reel.title);
  const line = (l: { runs: number; balls: number }) => `${l.runs}* (${l.balls})`;
  return {
    batter: m.striker,
    bowler: m.bowler,
    club: clubOf(inn.batting.name),
    top,
    home: inn.batting.name.toUpperCase(),
    away: inn.bowling.name.toUpperCase(),
    id,
    number: shirt(m.bowler),
    before: { score: `${m.before.runs}/${m.before.wickets}`, over: m.before.overs, batting: line(m.strikerBefore) },
    after: { score: `${m.after.runs}/${m.after.wickets}`, over: m.after.overs, batting: line(m.strikerLine) },
    endLine: `${m.strikerLine.runs}*   OFF   ${m.strikerLine.balls}   BALL${m.strikerLine.balls === 1 ? "" : "S"}`,
  };
}
