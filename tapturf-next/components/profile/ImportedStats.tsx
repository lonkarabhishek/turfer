import { ExternalLink, PenLine } from "lucide-react";
import { dayWords } from "@/lib/stats/career";
import { IMPORT_COPY, importedTiles, type ImportTile, type Imported } from "@/lib/stats/imported";

/**
 * A player's self-declared career numbers from CricHeroes
 * (lib/stats/imported.ts), always apart from the stats scored on TapTurf
 * and never looking like them: a plain white card with a dashed edge and
 * a "Self-declared" mark, saying in words whose numbers they are, the day
 * they were given, and the link to the player's CricHeroes profile so
 * anyone can check (a new tab, and nothing of TapTurf is passed along).
 * Only what the player gave is drawn. No state: the public profile
 * renders it on the server. name: whose profile it is; left out on the
 * player's own tab. children: the player's own buttons.
 */
export function ImportedStats({ imported, name, children }: { imported: Imported; name?: string; children?: React.ReactNode }) {
  const tiles = importedTiles(imported.n);
  const blocks: { title: string; tiles: ImportTile[] }[] = [
    { title: "Batting", tiles: tiles.batting },
    { title: "Bowling", tiles: tiles.bowling },
    { title: "Fielding", tiles: tiles.fielding },
  ].filter((b) => b.tiles.length > 0);
  const day = dayWords(imported.on);
  return (
    <div data-imported-stats className="rounded-3xl border-2 border-dashed border-primary-300 bg-white px-4 pb-4 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <h3 className="font-display text-[18px] font-semibold leading-tight text-primary-900">{IMPORT_COPY.heading}</h3>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-[12px] font-semibold text-amber-900">
          <PenLine className="h-3.5 w-3.5" aria-hidden />
          {IMPORT_COPY.badge}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2">
        {tiles.head.map((t) => (
          <div key={t.label} className="flex min-w-0 flex-col-reverse">
            <dt className="mt-1 text-[13px] font-medium text-primary-500">{t.label}</dt>
            <dd className="font-display text-[28px] font-semibold leading-none text-primary-900 tabular-nums">{t.value}</dd>
          </div>
        ))}
      </dl>

      {blocks.map((b) => (
        <div key={b.title} className="mt-4">
          <h4 className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.1em] text-primary-500">{b.title}</h4>
          <dl className="grid grid-cols-3 gap-x-3 gap-y-2 min-[380px]:grid-cols-4">
            {b.tiles.map((t) => (
              <div key={t.label} className="flex min-w-0 flex-col-reverse">
                <dt className="text-[12px] leading-tight text-primary-500">{t.label}</dt>
                <dd className="text-[16px] font-semibold leading-snug text-primary-900 tabular-nums">{t.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}

      <div className="mt-4 border-t border-primary-200 pt-3 text-[13px] leading-snug text-primary-600">
        <p>{name ? IMPORT_COPY.line(name) : IMPORT_COPY.lineMine}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          {imported.link ? (
            <a
              href={imported.link}
              target="_blank"
              rel="nofollow noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-accent-700 underline underline-offset-2 hover:text-accent-800 focus-neon rounded"
            >
              {IMPORT_COPY.linkLabel}
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              <span className="sr-only"> (opens cricheroes.com in a new tab)</span>
            </a>
          ) : (
            <span>{IMPORT_COPY.noLink}</span>
          )}
          {day && <span className="text-primary-500">{IMPORT_COPY.asOf(day)}</span>}
        </p>
      </div>

      {children && <div className="mt-2 flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
