import { isTag } from "../account/tag";
import type { MatchView, Side } from "../cricket/scoring";
import { NO_NUMBERS, STAT_LINES_MAX, STAT_NAME_MAX, type Res, type StatLine } from "./career";

/**
 * What a finished scorecard gives each player tagged with a TapTurf
 * profile (career.ts says what counts). Read from derive()'s view alone,
 * so a line is exactly what the scorecard shows: nothing is worked out a
 * second way. Pure, relative imports only (npm run test:stats).
 *
 * Who gets a line: every player on either side's list who carries a tag,
 * whether or not they batted or bowled (they played the match). Only a
 * tag gives a line: a fielder who is just a typed name, or a player with
 * no tag, is nobody here. Someone tagged on both sides (a common player)
 * gets one line with both innings in it and no win or loss.
 *
 * Nothing for a match that is not finished, or one finished without a
 * legal ball (called off before it began).
 */
export function statLines(view: MatchView): StatLine[] {
  if (view.status !== "done") return [];
  if (!view.innings.some((i) => i.legalBalls > 0)) return [];

  const name = (side: Side) => view.teams[side].name.replace(/\s+/g, " ").trim().slice(0, STAT_NAME_MAX);
  const other = (side: Side): Side => (side === "a" ? "b" : "a");
  const resFor = (side: Side): Res => {
    const r = view.result;
    if (!r || r.kind === "noResult") return "n";
    if (r.kind === "tie") return "t";
    return r.winner === side ? "w" : "l";
  };

  /** Player id to username, per side: ids are a side's letter and a number, never shared. */
  const tagOf = new Map<string, string>();
  const lines = new Map<string, StatLine>();
  const sides = new Map<string, Set<Side>>();
  for (const side of ["a", "b"] as const) {
    for (const p of view.teams[side].players) {
      if (!isTag(p.tag)) continue;
      tagOf.set(p.id, p.tag.u);
      if (!lines.has(p.tag.u)) {
        if (lines.size >= STAT_LINES_MAX) continue;
        lines.set(p.tag.u, { ...NO_NUMBERS, u: p.tag.u, team: name(side), vs: name(other(side)), res: resFor(side) });
        sides.set(p.tag.u, new Set([side]));
      } else sides.get(p.tag.u)?.add(side);
    }
  }
  if (lines.size === 0) return [];
  const lineOf = (id: string | null | undefined): StatLine | undefined => {
    const u = id ? tagOf.get(id) : undefined;
    return u ? lines.get(u) : undefined;
  };

  for (const inn of view.innings) {
    for (const bat of inn.batters) {
      const l = lineOf(bat.id);
      if (l) {
        const out = bat.status === "out";
        // The highest score of the match, not out ahead of out on the same runs.
        if (l.bi === 0 || bat.runs > l.hs || (bat.runs === l.hs && l.hso && !out)) {
          l.hs = bat.runs;
          l.hso = out;
        }
        l.bi += 1;
        if (out) l.bo += 1;
        l.r += bat.runs;
        l.b += bat.balls;
        l.f4 += bat.fours;
        l.s6 += bat.sixes;
      }
      // The field: the catcher, the keeper or the fielder, when they are a tagged player of the fielding side.
      const how = bat.dismissal;
      if (!how || !how.fielder) continue;
      if (!view.teams[inn.bowling].players.some((p) => p.id === how.fielder)) continue;
      const f = lineOf(how.fielder);
      if (!f) continue;
      if (how.kind === "caught") f.c += 1;
      else if (how.kind === "stumped") f.st += 1;
      else if (how.kind === "runOut") f.ro += 1;
    }
    for (const bowl of inn.bowlers) {
      const l = lineOf(bowl.id);
      if (!l || bowl.balls + bowl.wides + bowl.noBalls === 0) continue;
      // The best figures of the match: the most wickets, then the fewest runs.
      if (l.wi === 0 || bowl.wickets > l.bw || (bowl.wickets === l.bw && bowl.runs < l.br)) {
        l.bw = bowl.wickets;
        l.br = bowl.runs;
      }
      l.wi += 1;
      l.wb += bowl.balls;
      l.wr += bowl.runs;
      l.w += bowl.wickets;
      l.m += bowl.maidens;
    }
  }

  const potm = view.awards.potm?.tag;
  if (isTag(potm)) {
    const l = lines.get(potm.u);
    if (l) l.pm = true;
  }
  // On both sides' lists: the match is theirs, the win or loss is not.
  for (const [u, s] of sides) {
    const l = lines.get(u);
    if (l && s.size > 1) {
      l.team = `${name("a")} and ${name("b")}`.slice(0, STAT_NAME_MAX);
      l.vs = "";
      l.res = "n";
    }
  }
  return [...lines.values()];
}
