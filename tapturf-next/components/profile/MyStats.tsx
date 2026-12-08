"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, ChevronDown, ChevronRight } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { STATS_COPY, dayWords, formOf, resWord, rowLine, rowTitle, scorecardHref, type StatRow } from "@/lib/stats/career";
import { SOURCE_COPY } from "@/lib/stats/imported";
import { hideMyStat } from "@/lib/stats/client";
import { CricketStats } from "./CricketStats";
import { StatsHero } from "./StatsHero";
import { useMyStats } from "./useMyStats";

/** Matches listed before "Show all". */
const FIRST = 5;

const keyOf = (r: Pick<StatRow, "code" | "match">) => `${r.code}:${r.match}`;

function Head({ id }: { id: string }) {
  return (
    <h2 id={id} className="mb-3 flex items-center gap-2 whitespace-nowrap font-display text-[20px] font-semibold leading-tight text-primary-900">
      <span className="text-accent-600" aria-hidden>
        <BarChart3 className="h-5 w-5" />
      </span>
      {STATS_COPY.heading}
    </h2>
  );
}

/**
 * The player's own cricket stats, on the Me tab's Matches (#stats): the
 * card with their last five results, "All numbers", then every match
 * they were tagged in, each with "Not me" to take it out of their stats
 * (and "Count it" to put it back). Their own only (lib/stats/client.ts,
 * the read every view on the page shares). Draws nothing for a player
 * with no match (MyStatsHow says how to get some), and nothing at all
 * while stats are not available, so the tab looks as it did.
 */
export function MyStats({ className = "" }: { className?: string }) {
  const { getToken } = useAuth();
  const { userId, rows, career } = useMyStats();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  // A link to this part (a notice's "See your stats", the Me card's row) lands on it once it is drawn.
  const drawn = !!rows && rows.length > 0;
  useEffect(() => {
    if (!drawn || window.location.hash !== "#stats") return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("stats")?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
  }, [drawn]);

  if (!rows || rows.length === 0 || !userId) return null;

  async function setHidden(row: StatRow, hide: boolean) {
    if (!userId) return;
    const key = keyOf(row);
    setBusy(key);
    setFailed(null);
    const ok = await hideMyStat(userId, getToken, row, hide);
    setBusy(null);
    if (!ok) setFailed(key);
  }

  const shown = all ? rows : rows.slice(0, FIRST);
  // India's date, for which scorecards are still kept (worked out after the first render: this section is never server HTML).
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

  return (
    <section id="stats" aria-labelledby="me-stats" className={`scroll-mt-24 ${className}`}>
      <Head id="me-stats" />
      {career ? (
        <CricketStats career={career} form={formOf(rows)} />
      ) : (
        // Every match taken out: nothing is counted, and the list below is how to count one again.
        <p className="rounded-2xl border border-primary-200 bg-white px-4 py-3 text-[14px] leading-snug text-primary-600">{STATS_COPY.allOut}</p>
      )}

      <div className="mt-4">
        <h3 className="text-[15px] font-semibold text-primary-900">{STATS_COPY.matchesHeading}</h3>
        <p className="mt-0.5 text-[13px] text-primary-500">{STATS_COPY.matchesNote}</p>
        <ul className="mt-2 divide-y divide-primary-100 rounded-2xl border border-primary-200 bg-white">
          {shown.map((r) => {
            const key = keyOf(r);
            const res = resWord(r.res);
            return (
              <li key={key} className="flex items-center gap-3 px-4 py-3">
                <div className={`min-w-0 flex-1 ${r.hidden ? "opacity-60" : ""}`}>
                  <p className="truncate text-[15px] font-semibold text-primary-900">{rowTitle(r)}</p>
                  <p className="text-[13px] text-primary-500">{[dayWords(r.on), res, r.pm ? "Player of the match" : ""].filter(Boolean).join(" · ")}</p>
                  <p className="mt-0.5 text-[14px] text-primary-700 tabular-nums">{rowLine(r)}</p>
                  {scorecardHref(r, today) && (
                    // Their own match's scorecard, to them alone, while it is still kept.
                    <Link href={scorecardHref(r, today) as string} prefetch={false} className="mt-0.5 inline-flex min-h-[32px] items-center gap-1 text-[13px] font-semibold text-accent-700 underline underline-offset-2">
                      {SOURCE_COPY.scorecard}
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                    </Link>
                  )}
                  {r.hidden && <p className="mt-0.5 text-[13px] font-medium text-primary-600">{STATS_COPY.takenOut}</p>}
                  {failed === key && (
                    <p role="alert" className="mt-0.5 text-[13px] font-medium text-red-700">
                      {STATS_COPY.failed}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy === key}
                  onClick={() => void setHidden(r, !r.hidden)}
                  title={r.hidden ? undefined : STATS_COPY.notMeHint}
                  className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-full border border-primary-300 px-3.5 text-[14px] font-semibold text-primary-800 transition-colors hover:border-primary-500 focus-neon disabled:cursor-default disabled:opacity-50"
                >
                  {r.hidden ? STATS_COPY.countAgain : STATS_COPY.notMe}
                  <span className="sr-only">: {rowTitle(r)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {rows.length > FIRST && !all && (
          <button
            type="button"
            onClick={() => setAll(true)}
            className="mt-2 inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg px-1 text-[14px] font-semibold text-accent-700 hover:text-accent-800 focus-neon"
          >
            {STATS_COPY.showAll(rows.length)}
            <ChevronDown className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
    </section>
  );
}

/**
 * For a player with no stats yet, at the foot of the Matches tab: one
 * quiet card saying how a match gets counted. Nothing while stats are
 * not available, and nothing for a player who has any.
 */
export function MyStatsHow({ className = "" }: { className?: string }) {
  const { rows } = useMyStats();
  if (!rows || rows.length > 0) return null;
  return (
    <section aria-labelledby="me-stats-how" className={className}>
      <Head id="me-stats-how" />
      <div className="rounded-2xl border border-primary-200 bg-white px-4 py-4">
        <p className="text-[15px] font-semibold text-primary-900">{STATS_COPY.none}</p>
        <p className="mt-1 text-[14px] leading-snug text-primary-600">{STATS_COPY.how}</p>
        <p className="mt-2 text-[14px] leading-snug text-primary-600">
          {STATS_COPY.howTag}{" "}
          <Link href="/tools/cricket-live-scorer" className="font-semibold text-accent-700 underline underline-offset-2">
            Open the Live Cricket Scorer
          </Link>
        </p>
      </div>
    </section>
  );
}

/**
 * The card alone, with a way to the full stats: on the Passport and the
 * signed-in home. Only for a player with a counted match; nothing
 * otherwise. Give it onOpen (the Me section switches its own tab) or
 * href (another page).
 */
export function MyStatsCard({ onOpen, href, className = "", heading = false }: { onOpen?: () => void; href?: string; className?: string; heading?: boolean }) {
  const { rows, career } = useMyStats();
  if (!rows || !career) return null;
  const foot = "inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-full bg-white px-4 text-[14px] font-semibold text-primary-900 focus-neon";
  return (
    <section id={heading ? "stats" : undefined} aria-labelledby={heading ? "pp-stats" : undefined} aria-label={heading ? undefined : STATS_COPY.heading} className={`${heading ? "scroll-mt-24 " : ""}${className}`}>
      {heading && <Head id="pp-stats" />}
      <StatsHero career={career} form={formOf(rows)}>
        {href ? (
          <Link href={href} className={foot}>
            {STATS_COPY.seeAll}
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Link>
        ) : (
          <button type="button" onClick={onOpen} className={foot}>
            {STATS_COPY.seeAll}
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        )}
      </StatsHero>
    </section>
  );
}
