"use client";

import Link from "next/link";
import { BadgeCheck, ChevronRight } from "lucide-react";
import { GLANCE_COPY, PLAY_LABELS, cricketTiles, glanceEmpty, playTiles, rowLabel, type GlanceTile } from "@/lib/profile/glance";
import { usePlayed } from "./usePlayed";
import { useMyStats } from "./useMyStats";

/**
 * A player's numbers at a glance, the same card on the signed-in home and
 * at the top of the Me tab (the site owner, 10 Dec 2026: "Make it ultra
 * simple to see stats"): one row of what they did on TapTurf (games,
 * Turfers, medals, a live streak), and under it, only with a counted
 * match, their cricket (matches, runs, wickets, their best) with its
 * source. Each row is one tap: to the Passport, and to the full cricket
 * stats. Which numbers and every word are lib/profile/glance.ts; they are
 * the played summary's and the stats read's own, shared with every other
 * screen. Dashes until the summary is in, never zeros. Shown to its
 * person only (both reads are the signed-in player's own).
 *
 * Give each row a handler (the Me tab switches its own section) or an
 * href (another page). bare: no frame of its own, for inside a card.
 * current: the row whose section is open below, marked so.
 */

type Go = { onOpen?: () => void; href?: string };

function Tiles({ tiles, labels }: { tiles: readonly GlanceTile[] | null; labels: readonly string[] }) {
  const cells: readonly GlanceTile[] = tiles ?? labels.map((label) => ({ label, value: "–" }));
  return (
    <span className={`mt-2 grid ${cells.length >= 4 ? "grid-cols-4" : "grid-cols-3"} gap-1`} aria-hidden>
      {cells.map((t) => (
        <span key={t.label} title={t.meaning} className="min-w-0">
          <span className="block truncate font-display text-[24px] font-semibold leading-none text-primary-900 tabular-nums min-[360px]:text-[26px]">{t.value}</span>
          <span className="mt-1 block truncate text-[12px] font-medium text-primary-500">{t.label}</span>
        </span>
      ))}
    </span>
  );
}

function Row({ label, source, open, tiles, labels, go, current, first }: { label: string; source?: string; open: string; tiles: readonly GlanceTile[] | null; labels: readonly string[]; go: Go; current: boolean; first: boolean }) {
  const className = `group block w-full cursor-pointer px-4 py-3.5 text-left transition-colors hover:bg-primary-50 focus-neon ${first ? "" : "border-t border-primary-100"} ${current ? "bg-accent-50/60" : ""}`;
  const said = `${tiles ? rowLabel(label, tiles, open) : `${label}. Open ${open}`}${source ? `. ${source}` : ""}`;
  const inner = (
    <>
      <span className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-[12px] font-semibold text-primary-700">{label}</span>
        <span className="inline-flex shrink-0 items-center gap-0.5 text-[13px] font-semibold text-accent-700">
          {open}
          <ChevronRight className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden />
        </span>
      </span>
      <Tiles tiles={tiles} labels={labels} />
      {/* Where these numbers are from, on the row itself. */}
      {source && (
        <span className="mt-2 flex items-center gap-1 text-[12px] font-medium text-primary-500">
          <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-accent-600" aria-hidden />
          {source}
        </span>
      )}
    </>
  );
  return go.href ? (
    <Link href={go.href} aria-label={said} aria-current={current ? "true" : undefined} className={className}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={go.onOpen} aria-label={said} aria-current={current ? "true" : undefined} className={className}>
      {inner}
    </button>
  );
}

export function StatsGlance({ play, cricket, bare = false, current = null, className = "" }: { play: Go; cricket: Go; bare?: boolean; current?: "play" | "cricket" | null; className?: string }) {
  const played = usePlayed();
  const { career } = useMyStats();
  const mine = played ? { games: played.games, people: played.people, medals: played.medals.length, streakWeeks: played.streak.current } : null;
  const cricketRow = cricketTiles(career);
  const frame = bare ? "" : "overflow-hidden rounded-2xl border border-primary-200 bg-white";

  if (glanceEmpty(mine, career)) {
    return (
      <section aria-label={GLANCE_COPY.title} data-stats-glance="empty" className={`${frame} ${className}`}>
        <div className={`px-4 py-3.5 ${bare ? "border-t border-primary-100" : ""}`}>
          <p className="text-[14px] leading-snug text-primary-700">{GLANCE_COPY.none}</p>
          <p className="mt-1 text-[13px] leading-snug text-primary-500">{GLANCE_COPY.noneCricket}</p>
        </div>
      </section>
    );
  }

  return (
    <section aria-label={GLANCE_COPY.title} data-stats-glance className={`${frame} ${className}`}>
      <Row label={GLANCE_COPY.playLabel} open={GLANCE_COPY.playOpen} tiles={playTiles(mine)} labels={PLAY_LABELS} go={play} current={current === "play"} first={!bare} />
      {cricketRow && <Row label={GLANCE_COPY.cricketLabel} source={GLANCE_COPY.cricketSource} open={GLANCE_COPY.cricketOpen} tiles={cricketRow} labels={[]} go={cricket} current={current === "cricket"} first={false} />}
    </section>
  );
}
