"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus, Trophy } from "lucide-react";
import { ROW_SORTS, ROW_SORT_WORDS as S, canSortRows, sortRows, type RowSort, type TournamentRow } from "@/lib/matches/tournaments";

/**
 * "My tournaments" on the Me tab's Matches: the live tournaments kept
 * with this account, and any this phone runs that are not kept with it yet
 * (the rows are lib/matches/tournaments.ts, read by
 * components/dashboard/useMatches.ts). Each opens its page; on a phone
 * that does not hold a tournament's key it asks to manage it from here
 * (?manage=1). One kept with the account says when it was set up and last
 * changed, and with two or more of those the list can be put in either
 * order (it opens with the one changed last first, which is the order
 * the account's list comes in). Nothing shows when there are none (or
 * before the database has tournaments).
 */
export function MyTournaments({ rows, className = "" }: { rows: readonly TournamentRow[]; className?: string }) {
  const [sort, setSort] = useState<RowSort>("updated");
  const shown = useMemo(() => sortRows(rows, sort), [rows, sort]);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="my-tournaments" className={className}>
      <div className="flex items-center justify-between gap-3 mb-2">
        <h2 id="my-tournaments" className="text-[17px] font-bold text-primary-900">
          My tournaments
        </h2>
        <Link href="/tournament/new" className="inline-flex items-center gap-1 min-h-[44px] text-[14px] font-semibold text-accent-700">
          <Plus className="w-4 h-4" aria-hidden /> New
        </Link>
      </div>
      {canSortRows(rows) && (
        <div className="-mt-1 mb-2 flex flex-wrap items-center gap-1" role="group" aria-label={S.label}>
          <span className="text-[13px] font-semibold text-primary-500" aria-hidden>
            {S.label}
          </span>
          {ROW_SORTS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={sort === k}
              onClick={() => setSort(k)}
              data-my-tournaments-sort={k}
              className={`inline-flex min-h-[44px] items-center rounded-full px-3.5 text-[14px] font-semibold transition-colors focus-neon ${sort === k ? "bg-primary-100 text-primary-900" : "text-primary-600 hover:bg-primary-50"}`}
            >
              {S[k]}
            </button>
          ))}
        </div>
      )}
      <ul className="rounded-2xl border border-primary-200 bg-white divide-y divide-primary-100 overflow-hidden">
        {shown.map((r) => (
          <li key={r.code}>
            <Link href={r.href} className="flex items-center gap-3 px-4 py-3 min-h-[60px] hover:bg-primary-50 focus-neon">
              <span className="grid place-items-center w-10 h-10 shrink-0 rounded-xl bg-accent-50 border border-accent-500/30">
                <Trophy className="w-5 h-5 text-accent-600" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-primary-900 truncate">{r.name}</span>
                <span className="block text-[13px] leading-snug text-primary-500">{r.sub}</span>
                {r.dates && (
                  <span data-my-tournaments-dates="" className="block text-[13px] leading-snug text-primary-500">
                    {r.dates}
                  </span>
                )}
              </span>
              <ChevronRight className="w-5 h-5 text-primary-400 shrink-0" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
