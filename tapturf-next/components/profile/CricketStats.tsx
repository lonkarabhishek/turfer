import { Trophy } from "lucide-react";
import { STATS_COPY, careerTiles, type Career, type StatTile } from "@/lib/stats/career";

/**
 * A player's cricket totals (lib/stats/career.ts): batting, bowling and
 * fielding, from matches scored live on TapTurf where they were tagged
 * with their profile. Shared by the public profile, which renders it on
 * the server, and the Me tab's Passport. No state. A block with nothing
 * in it (never bowled, no catch) is not drawn.
 */
export function CricketStats({ career, mine = false }: { career: Career; mine?: boolean }) {
  const tiles = careerTiles(career);
  const record = STATS_COPY.record(career);
  const blocks: { title: string; tiles: StatTile[]; cols: string }[] = [
    { title: STATS_COPY.batting, tiles: tiles.batting, cols: "grid-cols-4" },
    { title: STATS_COPY.bowling, tiles: tiles.bowling, cols: "grid-cols-4" },
    { title: STATS_COPY.fielding, tiles: tiles.fielding, cols: "grid-cols-3" },
  ];
  return (
    <div data-cricket-stats>
      <p className="text-[14px] leading-snug text-primary-600">
        {mine ? STATS_COPY.fromMine(career.matches) : STATS_COPY.from(career.matches)}
        {record && <span className="font-semibold text-primary-900"> {record}</span>}
      </p>
      {blocks.map(
        (b) =>
          b.tiles.length > 0 && (
            <div key={b.title} className="mt-4">
              <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-primary-500">{b.title}</h3>
              <dl className={`grid ${b.cols} gap-2`}>
                {b.tiles.map((t) => (
                  // Number over label; a dl keeps "Runs 245" one fact for a screen reader.
                  <div key={t.label} className="flex min-w-0 flex-col-reverse rounded-2xl border border-primary-200 bg-white px-1 py-3 text-center">
                    <dt className="mt-1 text-[12px] font-medium leading-tight text-primary-500">{t.label}</dt>
                    <dd className="font-display text-[20px] font-semibold leading-none text-primary-900 tabular-nums">{t.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ),
      )}
      {career.potm > 0 && (
        <p className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-[14px] font-semibold text-amber-900">
          <Trophy className="h-4 w-4 shrink-0" aria-hidden />
          {STATS_COPY.potm(career.potm)}
        </p>
      )}
    </div>
  );
}
