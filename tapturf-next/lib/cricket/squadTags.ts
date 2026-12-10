import type { NameTag } from "./nameTags";
import { derive, type Match, type Side, type TagPlayerEvent } from "./scoring";

export { NAME_TAGS_MAX, readNameTags, type NameTag } from "./nameTags";

/**
 * Tagging a match's players from a squad list (the site owner, 10 Dec
 * 2026, of a tournament whose nine matches gave nobody any stats: every
 * player had come to the scorer as a typed name, though the tournament's
 * player auction linked 13 of them to a TapTurf profile). A squad says
 * which name is which profile; this file turns that into the scorer's own
 * tagPlayer events for the players on a side's list who carry no tag yet.
 * It never guesses: a name is tagged only when exactly one player on that
 * side has it and exactly one profile claims it, a profile goes on one
 * player a side, and a tag the scorer put on by hand is never changed.
 *
 * Used when "Score live" on a tournament's match starts a new match
 * (components/tools/LiveScorer.tsx) and when a tournament's finished
 * matches are counted afterwards (lib/stats/tournament.server.ts). Pure,
 * relative imports only (npm run test:scorer, squadTags.test.ts).
 */

const key = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * The tagPlayer events that tag this match's untagged players from the
 * two sides' squads. Empty when there is nothing to tag.
 */
export function squadTagEvents(match: Match, squads: Partial<Record<Side, readonly NameTag[]>>, at?: number): TagPlayerEvent[] {
  const view = derive(match);
  const events: TagPlayerEvent[] = [];
  for (const side of ["a", "b"] as const) {
    const squad = squads[side] ?? [];
    if (!squad.length) continue;
    // One name, one profile: a name two profiles claim says nothing.
    const byName = new Map<string, string | null>();
    for (const s of squad) {
      const k = key(s.name);
      byName.set(k, byName.has(k) && byName.get(k) !== s.u ? null : s.u);
    }
    const players = view.teams[side].players;
    const count = new Map<string, number>();
    for (const p of players) count.set(key(p.name), (count.get(key(p.name)) ?? 0) + 1);
    // A profile already on someone of this side stays where the scorer put it.
    const used = new Set(players.flatMap((p) => (p.tag ? [p.tag.u] : [])));
    for (const p of players) {
      if (p.tag) continue;
      const u = byName.get(key(p.name));
      if (!u || count.get(key(p.name)) !== 1 || used.has(u)) continue;
      // The same profile under two different names in the squad: only the first player found takes it.
      used.add(u);
      events.push({ type: "tagPlayer", team: side, player: p.id, tag: { u }, ...(at === undefined ? {} : { at }) });
    }
  }
  return events;
}

/** The match with those tags on (the same match when there is nothing to tag). */
export function withSquadTags(match: Match, squads: Partial<Record<Side, readonly NameTag[]>>, at?: number): Match {
  const events = squadTagEvents(match, squads, at);
  return events.length ? { ...match, events: [...match.events, ...events] } : match;
}
