/**
 * From the highlights' moment (lib/cricket/matchReel.ts, itself from the scorer's own scorecard) to what the replay
 * engine needs: the two sides and their players, the ball, and the strip either side of it. Pure. A free hit is the
 * scorecard's: the ball before was a no-ball and the match plays free hits.
 */
import type { MatchReel, Moment } from "../../../lib/cricket/matchReel";
import type { Match } from "../../../lib/cricket/scoring";

import type { Preset } from "./light";
import type { ReplayInput } from "./types";
import { shortOf, type StripState } from "./strip";

const show = (chip: string) => (chip === "." ? "•" : chip);

export function replayInputFor(match: Match, reel: MatchReel, m: Moment, o: { width: number; height: number; preset?: Preset; colors: { a: string; b: string }; trims?: { a: string; b: string } }): ReplayInput {
  const inn = reel.innings.find((i) => i.index === m.innings) ?? reel.innings[0];
  const batSide = inn.batting.side;
  const bowlSide = batSide === "a" ? "b" : "a";
  const names = (side: "a" | "b") => (match.setup.players?.[side] ?? []).map((p) => p.name).filter(Boolean);
  const trims = o.trims ?? { a: "#c6f432", b: "#0b1530" };
  const batting = { name: inn.batting.name, players: names(batSide), color: o.colors[batSide], trim: trims[batSide] };
  const bowling = { name: inn.bowling.name, players: names(bowlSide), color: o.colors[bowlSide], trim: trims[bowlSide] };
  // The ball before this one, in the match's own events: a no-ball makes this one a free hit, where the match says so.
  const events = match.events;
  let prev: (typeof events)[number] | undefined;
  for (let i = m.event - 1; i >= 0; i--)
    if (events[i].type === "ball") {
      prev = events[i];
      break;
    }
  const freeHit = !!match.setup.rules?.freeHit && !!prev && (prev as { extra?: string }).extra === "noBall";
  const side = { name: inn.batting.name, short: shortOf(inn.batting.name), color: batting.color };
  const chipsBefore = m.overChips.slice(0, -1).map(show);
  const before: StripState = {
    batting: side,
    score: m.before,
    striker: { name: m.striker, ...m.strikerBefore },
    nonStriker: { name: m.nonStriker, ...m.nonStrikerBefore },
    bowler: { name: m.bowler, ...m.bowlerBefore },
    over: chipsBefore,
    freeHit,
    target: inn.target,
  };
  const after: StripState = {
    batting: side,
    score: m.after,
    striker: { name: m.striker, ...m.strikerLine },
    nonStriker: { name: m.nonStriker, ...m.nonStrikerLine },
    bowler: { name: m.bowler, ...m.bowlerLine },
    over: m.overChips.map(show),
    freeHit: false,
    target: inn.target,
  };
  const [tournament, ...rest] = reel.title.split("·").map((s) => s.trim());
  return {
    title: rest.length ? `${tournament} · ${rest.join(" · ")}` : reel.title,
    match: `${reel.teams.a} v ${reel.teams.b}`,
    venue: reel.venue ?? "TapTurf",
    at: match.createdAt ?? null,
    batting,
    bowling,
    ball: { label: m.label, runs: m.runs, striker: m.striker, nonStriker: m.nonStriker, bowler: m.bowler, before, after },
    width: o.width,
    height: o.height,
    preset: o.preset,
  };
}
