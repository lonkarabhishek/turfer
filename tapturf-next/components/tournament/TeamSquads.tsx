import { ChevronRight } from "lucide-react";
import { SQUAD_COPY, squadOf } from "@/lib/tournament/squads";
import { namesWithOwner, ownerOf } from "@/lib/tournament/owners";
import type { Tournament } from "@/lib/tournament/types";

/**
 * Each team's players as the organiser typed them (lib/tournament/squads.ts),
 * under the table: one fold per team, open when there are three teams or
 * fewer. Shown only when no player auction has given the tournament its
 * squads (TournamentSquads then shows those). An owner who also plays
 * leads the team's list, as in the scorer. Nothing when no team has
 * players. Names the organiser typed, never accounts: no links, no photos.
 */
export function TeamSquads({ t, className = "" }: { t: Tournament; className?: string }) {
  const squads = t.teams
    .map((team) => ({ team, players: namesWithOwner(squadOf(t.settings, team.id), ownerOf(t.settings, team.id)), typed: squadOf(t.settings, team.id).length }))
    .filter((s) => s.typed > 0);
  if (squads.length === 0) return null;
  return (
    <section aria-labelledby="t-team-squads" data-team-squads="" className={`mx-auto mt-8 max-w-5xl px-4 ${className}`} data-nosnippet>
      <h2 id="t-team-squads" className="text-[18px] font-bold text-primary-900">
        {SQUAD_COPY.title}
      </h2>
      <p className="text-[13px] text-primary-600">{SQUAD_COPY.sub}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {squads.map(({ team, players }) => (
          <details key={team.id} className="group rounded-2xl border border-primary-200 bg-white open:shadow-soft" open={squads.length <= 3}>
            <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold text-primary-900">{team.name}</span>
                <span className="block text-[12px] text-primary-500">{SQUAD_COPY.count(players.length)}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-primary-400 transition-transform group-open:rotate-90" aria-hidden />
            </summary>
            <ol className="border-t border-primary-100 px-4 py-2">
              {players.map((name, i) => (
                <li key={`${i}:${name}`} className="flex items-baseline gap-2 py-1.5 text-[14px]">
                  <span className="w-5 shrink-0 text-right tabular-nums text-primary-400">{i + 1}</span>
                  <span className="min-w-0 flex-1 break-words font-semibold text-primary-900">{name}</span>
                </li>
              ))}
            </ol>
          </details>
        ))}
      </div>
    </section>
  );
}
