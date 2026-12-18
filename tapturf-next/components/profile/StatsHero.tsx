import { Fragment } from "react";
import { BadgeCheck, Trophy } from "lucide-react";
import { STATS_COPY, heroOf, kindLineWords, resWord, type Career, type Res } from "@/lib/stats/career";
import { SOURCE_COPY } from "@/lib/stats/imported";

const FORM_TONE: Record<Res, string> = {
  w: "bg-accent-400 text-accent-950",
  l: "bg-white/15 text-white",
  t: "bg-amber-300 text-amber-950",
  n: "bg-white/10 text-white/70",
};
const FORM_LETTER: Record<Res, string> = { w: "W", l: "L", t: "T", n: "-" };

/**
 * A player's cricket card: matches, runs and wickets large, the lines a
 * cricketer reads first under them (highest, average, strike rate; best
 * bowling, economy; the field), how their side did as one thin bar, and
 * player of the match. Every number is careerOf's own (lib/stats/career.ts
 * heroOf has the words). form: the player's own last matches, newest
 * first, drawn only where it is theirs to see. No state: the public
 * profile renders it on the server. children: what goes at the foot (a
 * link, on the cards that open the full stats).
 */
export function StatsHero({ career, form, children }: { career: Career; form?: readonly Res[]; children?: React.ReactNode }) {
  const hero = heroOf(career);
  const decided = career.won + career.lost + career.tied;
  return (
    <div data-stats-hero className="relative overflow-hidden rounded-3xl bg-primary-900 px-5 pb-5 pt-4 text-white">
      {/* A wash of the turf's green from one corner, for depth. */}
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(120% 70% at 100% 0%, rgba(34, 197, 94, 0.22), transparent 62%)" }} />
      <div className="relative">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent-300">{STATS_COPY.cardLabel}</p>
          {/* Where these numbers are from, on the card itself: never shown without it (lib/stats/imported.ts SOURCE_COPY). */}
          <p className="inline-flex items-center gap-1 text-[12px] font-medium text-white/75">
            <BadgeCheck className="h-3.5 w-3.5 text-accent-300" aria-hidden />
            {SOURCE_COPY.tapturf}
          </p>
        </div>

        <dl className="mt-3 grid grid-cols-3 gap-2">
          {hero.big.map((b) => (
            <div key={b.label} className="flex min-w-0 flex-col-reverse">
              <dt className="mt-1 text-[13px] font-medium text-white/65">{b.label}</dt>
              <dd className="font-display text-[34px] font-semibold leading-none tabular-nums min-[360px]:text-[38px]">{b.value}</dd>
            </div>
          ))}
        </dl>

        {hero.lines.length > 0 && (
          <ul className="mt-4 space-y-1.5 border-t border-white/10 pt-3 text-[14px] leading-snug text-white/85">
            {hero.lines.map((l) => (
              <li key={l.label} className="flex gap-2">
                <span className="w-[62px] shrink-0 text-[12px] font-semibold uppercase tracking-[0.08em] text-white/50 pt-[2px]">{l.label}</span>
                <span className="min-w-0 tabular-nums">
                  {l.parts.map((part, i) => (
                    // Each fact stays whole, and the dot stays with the fact before it, so no line starts with one.
                    <Fragment key={part}>
                      <span className="whitespace-nowrap">
                        {part}
                        {i < l.parts.length - 1 ? " ·" : ""}
                      </span>{" "}
                    </Fragment>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}

        {decided > 0 && (
          <div className="mt-4">
            {/* How their side did, to scale. The words under it say the same, so colour is never the only sign. */}
            <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-white/10">
              {career.won > 0 && <span className="bg-accent-400" style={{ width: `${(career.won / decided) * 100}%` }} />}
              {career.tied > 0 && <span className="bg-amber-300" style={{ width: `${(career.tied / decided) * 100}%` }} />}
            </div>
            <p className="mt-1.5 text-[13px] text-white/70">{STATS_COPY.record(career)}</p>
          </div>
        )}

        {/* By type of cricket (lib/stats/career.ts byKind): only once a counted match has one. */}
        {career.byKind && career.byKind.length > 0 && (
          <div className="mt-4 border-t border-white/10 pt-3">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-white/50">{STATS_COPY.byKind}</p>
            <ul className="mt-1.5 space-y-1 text-[14px] leading-snug">
              {career.byKind.map((k) => (
                <li key={k.kind ?? "none"} className="flex flex-wrap justify-between gap-x-3">
                  <span className={k.kind ? "font-semibold text-white" : "text-white/60"}>{k.label}</span>
                  <span className="tabular-nums text-white/80">{kindLineWords(k)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {form && form.length > 0 && (
          <div className="mt-3 flex items-center gap-2">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-white/50">{STATS_COPY.form}</p>
            <ol className="flex gap-1" aria-label={`${STATS_COPY.formLabel}: ${form.map((r) => resWord(r) || "No result").join(", ")}`}>
              {form.map((r, i) => (
                <li key={i} aria-hidden className={`grid h-6 w-6 place-items-center rounded-full text-[12px] font-bold ${FORM_TONE[r]}`}>
                  {FORM_LETTER[r]}
                </li>
              ))}
            </ol>
          </div>
        )}

        {career.potm > 0 && (
          <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-amber-300/15 px-3 py-1.5 text-[13px] font-semibold text-amber-200">
            <Trophy className="h-4 w-4 shrink-0" aria-hidden />
            {STATS_COPY.potm(career.potm)}
          </p>
        )}

        {children && <div className="mt-4">{children}</div>}
      </div>
    </div>
  );
}
