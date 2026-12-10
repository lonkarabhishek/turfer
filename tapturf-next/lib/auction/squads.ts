import { squadOf } from "./rules";
import { namesWithOwner, type OwnerTags, type PlayerTags } from "./tags";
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

/**
 * The squad's members who are linked to a public TapTurf profile, by the name the squad lists them under: the
 * players the auction tags (lib/auction/tags.ts PlayerTags, by player id) and, when the team's owner also plays and
 * is tagged, the owner. What "Score live" hands the scorer so those players start the match tagged, and their
 * numbers count on their stats (lib/cricket/squadTags.ts). Empty when no team has that name.
 */
export function squadProfiles(a: Pick<Auction, "teams" | "players">, teamName: string, tags: PlayerTags, ownerTags: OwnerTags = {}, ownerPlays: readonly number[] = []): { name: string; u: string }[] {
  const team = a.teams.find((t) => key(t.name) === key(teamName));
  if (!team) return [];
  const out: { name: string; u: string }[] = [];
  const owner = ownerTags[team.id];
  if (team.owner && owner && ownerPlays.includes(team.id)) out.push({ name: team.owner, u: owner.u });
  for (const p of squadOf(a, team.id)) {
    const t = tags[p.id];
    if (t) out.push({ name: p.name, u: t.u });
  }
  return out;
}

/** The teams to start a tournament with: each auction team's name and short code. */
export function teamsForTournament(a: Pick<Auction, "teams">): { name: string; short: string }[] {
  return a.teams.map((t) => ({ name: t.name.slice(0, 30), short: (t.short ?? "").slice(0, 4) }));
}
