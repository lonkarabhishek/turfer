import { squadOf } from "./rules";
import { namesWithOwner } from "./tags";
import type { Auction, Player, Team } from "./types";

/**
 * An auction's squads for a tournament's teams. The two are separate
 * things with their own team lists, so they are matched by name (any
 * case, spaces tidied): a tournament made from an auction has the same
 * names, and one whose names were changed since simply shows the
 * auction's teams as they were. Pure, relative imports only
 * (npm run test:auction).
 */

const key = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

export type TeamSquad = { team: Team; players: Player[] };

/** Every auction team that holds anyone, with its players (kept ones first, then as bought). */
export function auctionSquads(a: Pick<Auction, "teams" | "players">): TeamSquad[] {
  return a.teams.map((team) => ({ team, players: squadOf(a, team.id) })).filter((s) => s.players.length > 0);
}

/**
 * The names of the squad whose auction team has this name, in order; empty when no team matches. ownerPlays: the ids
 * of the auction's teams whose owner also plays (lib/auction/tags.ts): that owner's name leads the list.
 */
export function squadNames(a: Pick<Auction, "teams" | "players">, teamName: string, ownerPlays: readonly number[] = []): string[] {
  const team = a.teams.find((t) => key(t.name) === key(teamName));
  return team ? namesWithOwner(squadOf(a, team.id).map((p) => p.name), team.owner, ownerPlays.includes(team.id)) : [];
}

/** The teams to start a tournament with: each auction team's name and short code. */
export function teamsForTournament(a: Pick<Auction, "teams">): { name: string; short: string }[] {
  return a.teams.map((t) => ({ name: t.name.slice(0, 30), short: (t.short ?? "").slice(0, 4) }));
}
