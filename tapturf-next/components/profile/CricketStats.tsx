import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { STATS_COPY, careerTiles, type Career, type Res, type StatTile } from "@/lib/stats/career";
import { SOURCE_COPY } from "@/lib/stats/imported";
import { StatsHero } from "./StatsHero";

/**
 * A player's cricket stats (lib/stats/career.ts), from matches scored
 * live on TapTurf where they were tagged with their profile: the card
 * (StatsHero: the numbers a cricketer reads first), then "All numbers",
 * every batting, bowling and fielding total, folded away until it is
 * asked for (a plain details element: it opens with no script, so the
 * public profile renders it on the server). A block with nothing in it
 * (never bowled, no catch) is not drawn. form: the player's own last
 * matches, passed only where it is theirs to see.
 */
export function CricketStats({ career, name, form }: { career: Career; name?: string; form?: readonly Res[] }) {
  // name: whose public profile this is; left out on the player's own tab.
  const [before, after] = SOURCE_COPY.from(career.matches, name ?? null);
  const tiles = careerTiles(career);
  const blocks: { title: string; tiles: StatTile[]; cols: string }[] = [
    { title: STATS_COPY.batting, tiles: tiles.batting, cols: "grid-cols-4" },
    { title: STATS_COPY.bowling, tiles: tiles.bowling, cols: "grid-cols-4" },
    { title: STATS_COPY.fielding, tiles: tiles.fielding, cols: "grid-cols-3" },
  ].filter((b) => b.tiles.length > 0);
  return (
    <div data-cricket-stats>
      <StatsHero career={career} form={form} />
      {/* The source in words, with the scorer it was scored on as a link. */}
      <p className="mt-2 px-1 text-[13px] leading-snug text-primary-600">
        {before}
        <Link href={SOURCE_COPY.scorerHref} prefetch={false} className="font-semibold text-accent-700 underline underline-offset-2">
          {SOURCE_COPY.scorerLabel}
        </Link>
        {after}
      </p>
      {blocks.length > 0 && (
        <details className="group mt-1">
          <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center gap-1.5 rounded-lg px-1 text-[14px] font-semibold text-accent-700 hover:text-accent-800 focus-neon [&::-webkit-details-marker]:hidden">
            {STATS_COPY.allNumbers}
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          {blocks.map((b) => (
            <div key={b.title} className="mt-2 first-of-type:mt-1">
              <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-primary-500">{b.title}</h3>
              <dl className={`grid ${b.cols} gap-2`}>
                {b.tiles.map((t) => (
                  // Number over label; a dl keeps "Runs 245" one fact for a screen reader.
                  <div key={t.label} className="flex min-w-0 flex-col-reverse rounded-2xl border border-primary-200 bg-white px-1 py-3 text-center">
                    <dt className="mt-1 text-[12px] font-medium leading-tight text-primary-500">{t.label}</dt>
                    <dd className="font-display text-[16px] font-semibold leading-none text-primary-900 tabular-nums min-[360px]:text-[20px]">{t.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
