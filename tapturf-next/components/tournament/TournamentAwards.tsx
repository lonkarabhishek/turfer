"use client";

import { useEffect, useRef, useState } from "react";
import { Award, Medal } from "lucide-react";
import { AWARDS_COPY, NO_LEADERS, awardRows, readLeaders, type AwardLeaders, type Awards } from "@/lib/tournament/awards";
import type { Fixture, Format } from "@/lib/tournament/types";

/**
 * Who leads a tournament's awards, from GET /api/tournament/<code>/awards
 * (one shared copy a minute). Asked only for a tournament that gives
 * awards and has a match scored live (a fixture with a live scorecard, or
 * the result one left): a tournament of typed results has no scorecard to
 * read, so it costs no request. Asked again when the number of matches
 * played changes, never on a timer. A failed read is no leaders.
 */
export function useAwardLeaders(code: string, awards: Awards | undefined, fixtures: Pick<Fixture, "live" | "liveResult">[], played: number): AwardLeaders {
  const [leaders, setLeaders] = useState<AwardLeaders>(NO_LEADERS);
  const wanted = !!awards?.has.length && fixtures.some((f) => f.live || f.liveResult);
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted) return;
    const key = `${code}|${played}`;
    if (asked.current === key) return;
    asked.current = key;
    // Asked once for this count of matches played; the answer is kept whenever it comes (an effect run again must not throw it away).
    fetch(`/api/tournament/${code}/awards`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setLeaders(readLeaders(j)))
      .catch(() => {
        /* no leaders: the awards still list, to be named */
      });
  }, [code, wanted, played]);
  return wanted ? leaders : NO_LEADERS;
}

/**
 * The tournament's awards, as details of it: each one it gives, with the
 * winner the organiser named, or who leads on the scorecards, or that it
 * is still to be named (lib/tournament/awards.ts awardRows). Nothing for
 * a tournament that gives none. onManage: the organiser's way to name the
 * winners.
 */
export function TournamentAwards({ awards, format, leaders, over, teamName, onManage }: { awards: Awards | undefined; format: Format; leaders: AwardLeaders; over: boolean; teamName: (id: number | null) => string | null; onManage?: () => void }) {
  const rows = awardRows(awards, format, leaders, { over, teamName });
  if (!rows.length) return null;
  const worked = rows.some((r) => r.label);
  return (
    <div className="rounded-2xl border border-primary-200 bg-white overflow-hidden" data-nosnippet>
      <ul className="divide-y divide-primary-100">
        {rows.map((r) => (
          <li key={r.key} className="flex items-start gap-3 px-3.5 py-3">
            <span className={`mt-0.5 inline-flex w-8 h-8 shrink-0 items-center justify-center rounded-full ${r.name && !r.label ? "bg-amber-300 text-amber-950" : "bg-primary-100 text-primary-500"}`} aria-hidden>
              {r.key === "match" ? <Medal className="w-4 h-4" /> : <Award className="w-4 h-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] font-bold uppercase tracking-wide text-primary-500">{r.title}</span>
              {r.name ? (
                <span className="block text-[15px] text-primary-900">
                  {r.label && <span className="text-[13px] text-primary-500">{r.label}: </span>}
                  <span className="font-semibold">{r.name}</span>
                  {r.team && <span className="text-primary-500"> · {r.team}</span>}
                </span>
              ) : (
                <span className="block text-[14px] text-primary-400">{r.empty}</span>
              )}
              {r.text && <span className="block text-[13px] text-primary-500">{r.text}</span>}
            </span>
          </li>
        ))}
      </ul>
      {(worked || onManage) && (
        <div className="px-3.5 py-2.5 border-t border-primary-100 space-y-2">
          {worked && (
            <p className="text-[12px] leading-snug text-primary-500">
              {AWARDS_COPY.how}
              {awards?.once ? ` ${AWARDS_COPY.howOnce}` : ""}
            </p>
          )}
          {onManage && (
            <button type="button" onClick={onManage} className="press-tight inline-flex items-center h-10 px-4 rounded-full border border-primary-200 text-[13px] font-bold text-primary-800 hover:border-accent-500">
              Name the winners
            </button>
          )}
        </div>
      )}
    </div>
  );
}
