import { awardLeaders, type AwardInput, type AwardLeaders } from "../tournament/awards";
import type { TournamentFacts } from "./tournament";

/**
 * A tournament's award leaders from the facts Ask already builds from its
 * scorecards (lib/ask/tournament.ts): the batters' and bowlers' totals,
 * every dismissal's words with the side that was fielding (for catches,
 * stumpings and run outs), and each finished scorecard's own player of
 * the match. Nothing is read here; lib/tournament/awards.ts awardLeaders
 * does the picking. Pure, relative imports only, tested in
 * tournamentAwards.test.ts (npm run test:ask).
 */
export function awardInputOf(f: TournamentFacts): AwardInput {
  const outs: AwardInput["outs"] = [];
  const potm: AwardInput["potm"] = [];
  for (const m of f.matches) {
    const card = m.card;
    if (!card || card.kind !== "cricket" || !m.home || !m.away) continue;
    for (const inn of card.innings) {
      // The scorecard's side a is the fixture's home team unless it was scored the other way round (flip).
      const battingIsHome = (inn.side === "a") !== m.flip;
      const fielding = battingIsHome ? m.away : m.home;
      for (const b of inn.batters) if (b.out) outs.push({ how: b.out, team: fielding });
    }
    if (card.state === "done" && card.potm) potm.push({ fixture: m.id, text: card.potm.text });
  }
  return {
    matches: f.stats?.matches ?? 0,
    batters: (f.stats?.batters ?? []).map((b) => ({ name: b.name, team: b.team, runs: b.runs, balls: b.balls, innings: b.innings })),
    bowlers: (f.stats?.bowlers ?? []).map((b) => ({ name: b.name, team: b.team, wickets: b.wickets, runs: b.runs, innings: b.innings })),
    outs,
    potm,
  };
}

/** Who leads each award, as the tournament's scorecards stand. */
export function leadersOf(f: TournamentFacts): AwardLeaders {
  return awardLeaders(awardInputOf(f));
}
