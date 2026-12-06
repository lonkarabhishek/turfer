"use client";

import Link from "next/link";
import { ChevronRight, Plus, Trash2, Trophy } from "lucide-react";
import type { LocalTournament } from "@/lib/tournament/planned";
import { SHELF_COPY, shelfLine, shelfName } from "@/lib/tournament/shelf";

/**
 * "Your tournaments on this phone" on the Cricket Tournament Manager
 * (lib/tournament/shelf.ts has the rules and every word): the one that is
 * open, the ones put aside, and "New tournament", which puts the open one
 * aside instead of clearing it. A tournament put aside opens again on a
 * tap; Delete takes one off the phone for good, after asking. One quiet
 * line points to the tournaments run live, which are kept with the account
 * and listed on the Me tab.
 */
export function TournamentShelf({ open, saved, note, onNew, onOpen, onRemove }: { open: LocalTournament | null; saved: readonly LocalTournament[]; note: string | null; onNew: () => void; onOpen: (startedAt: number) => void; onRemove: (t: LocalTournament) => void }) {
  return (
    <section data-tournament-shelf="" aria-labelledby="shelf-title" className="mb-4 rounded-3xl border border-primary-200 bg-white p-4 sm:p-5 shadow-soft">
      <div className="flex items-center justify-between gap-3">
        <h2 id="shelf-title" className="min-w-0 text-[16px] font-bold leading-snug text-primary-900">
          {SHELF_COPY.title}
        </h2>
        {open && (
          <button type="button" onClick={onNew} className="press-tight inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-accent-600 px-4 text-[14px] font-semibold text-white hover:bg-accent-700">
            <Plus className="h-4 w-4" aria-hidden /> {SHELF_COPY.fresh}
          </button>
        )}
      </div>
      {note && (
        <p role="status" className="mt-2 rounded-xl bg-accent-50 px-3 py-2 text-[13px] leading-snug text-accent-800">
          {note}
        </p>
      )}
      <ul className="mt-3 divide-y divide-primary-100 overflow-hidden rounded-2xl border border-primary-200">
        {open && (
          <li className="flex items-center gap-3 bg-accent-50/60 px-3 py-2.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent-500/30 bg-white">
              <Trophy className="h-5 w-5 text-accent-600" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-primary-900">{shelfName(open)}</span>
              <span className="block text-[12px] leading-snug text-primary-500">{shelfLine(open)}</span>
            </span>
            <span className="shrink-0 rounded-full bg-accent-600 px-2 py-0.5 text-[11px] font-bold text-white">{SHELF_COPY.now}</span>
          </li>
        )}
        {saved.map((t) => (
          <li key={t.startedAt} className="flex items-stretch">
            <button type="button" onClick={() => onOpen(t.startedAt)} className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left hover:bg-primary-50 focus-neon">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-primary-200 bg-primary-50">
                <Trophy className="h-5 w-5 text-primary-500" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-primary-900">{shelfName(t)}</span>
                <span className="block text-[12px] leading-snug text-primary-500">{shelfLine(t)}</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-0.5 text-[13px] font-semibold text-accent-700">
                {SHELF_COPY.open} <ChevronRight className="h-4 w-4" aria-hidden />
              </span>
            </button>
            <button type="button" onClick={() => onRemove(t)} aria-label={`${SHELF_COPY.remove} ${shelfName(t)}`} className="grid w-12 shrink-0 place-items-center border-l border-primary-100 text-primary-400 hover:bg-red-50 hover:text-red-600">
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 text-[12px] leading-snug text-primary-500">
        {SHELF_COPY.note} {SHELF_COPY.liveLead}{" "}
        <Link href="/dashboard?tab=matches" prefetch={false} className="font-semibold text-accent-700 underline underline-offset-2">
          {SHELF_COPY.liveLink}
        </Link>
      </p>
    </section>
  );
}
