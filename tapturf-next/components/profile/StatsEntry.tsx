"use client";

import { BarChart3, ChevronRight } from "lucide-react";
import { STATS_COPY, entryLine } from "@/lib/stats/career";
import { useMyStats } from "./useMyStats";

/**
 * The cricket stats' way in on the Me card, under the passport's: "12
 * matches · 245 runs · 9 wickets", opening the Matches tab at the stats.
 * Only for a player with a counted match; everyone else's card is as it
 * was (no row, no empty state).
 */
export function StatsEntry({ onOpen }: { onOpen: () => void }) {
  const { career } = useMyStats();
  if (!career) return null;
  return (
    <button
      type="button"
      data-stats-entry
      onClick={onOpen}
      className="mt-2 flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-primary-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-accent-500 focus-neon"
    >
      <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full bg-primary-900" aria-hidden>
        <BarChart3 className="h-5 w-5 text-accent-300" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-tight text-primary-900">{STATS_COPY.entryTitle}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-primary-500 tabular-nums">{entryLine(career)}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-primary-400" aria-hidden />
    </button>
  );
}
