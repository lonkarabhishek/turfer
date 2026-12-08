"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BarChart3, ChevronDown } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { STATS_COPY, careerOf, dayWords, hasCareer, resWord, rowLine, rowTitle, type StatRow } from "@/lib/stats/career";
import type { StatsHideBody, StatsResponse } from "@/lib/stats/routes";
import { CricketStats } from "./CricketStats";

/** Matches listed before "Show all". */
const FIRST = 5;

const keyOf = (r: Pick<StatRow, "code" | "match">) => `${r.code}:${r.match}`;

/**
 * The player's own cricket stats on the Me tab's Passport (#stats): the
 * totals, then every match they were tagged in, each with "Not me" to
 * take it out of their stats (and to count it again). Their own only
 * (GET and POST /api/me/stats). Nothing at all is drawn while stats are
 * not available (before the database has them, or a failed read), so the
 * Passport looks as it did.
 */
export function MyStats({ className = "" }: { className?: string }) {
  const { user, getToken } = useAuth();
  const userId = user?.id ?? null;
  const [data, setData] = useState<{ for: string; rows: StatRow[] | null } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    void (async () => {
      const tok = await getToken();
      if (!alive || !("token" in tok)) return;
      try {
        const res = await fetch("/api/me/stats", { headers: { Authorization: `Bearer ${tok.token}` }, cache: "no-store" });
        const body = (res.ok ? await res.json() : { rows: null }) as StatsResponse;
        if (alive) setData({ for: userId, rows: Array.isArray(body.rows) ? body.rows : null });
      } catch {
        if (alive) setData({ for: userId, rows: null });
      }
    })();
    return () => {
      alive = false;
    };
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = data && data.for === userId ? data.rows : null;
  const career = useMemo(() => (rows ? careerOf(rows) : null), [rows]);

  // A link to this part (a notice's "See your stats") lands on it once it is drawn.
  const drawn = !!rows;
  useEffect(() => {
    if (drawn && window.location.hash === "#stats") document.getElementById("stats")?.scrollIntoView({ block: "start" });
  }, [drawn]);

  if (!rows || !userId) return null;

  async function setHidden(row: StatRow, hide: boolean) {
    const key = keyOf(row);
    setBusy(key);
    setFailed(null);
    let ok = false;
    try {
      const tok = await getToken();
      if ("token" in tok) {
        const body: StatsHideBody = { code: row.code, match: row.match, hide };
        const res = await fetch("/api/me/stats", { method: "POST", headers: { Authorization: `Bearer ${tok.token}`, "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
        ok = res.ok;
      }
    } catch {
      ok = false;
    }
    setBusy(null);
    if (!ok) return setFailed(key);
    setData((d) => (d && d.rows ? { ...d, rows: d.rows.map((r) => (keyOf(r) === key ? { ...r, hidden: hide } : r)) } : d));
  }

  const shown = all ? rows : rows.slice(0, FIRST);

  return (
    <section id="stats" aria-labelledby="pp-stats" className={className}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-0.5">
        <h2 id="pp-stats" className="flex items-center gap-2 whitespace-nowrap font-display text-[20px] font-semibold leading-tight text-primary-900">
          <span className="text-accent-600" aria-hidden>
            <BarChart3 className="h-5 w-5" />
          </span>
          {STATS_COPY.heading}
        </h2>
      </div>

      {hasCareer(career) ? (
        <CricketStats career={career} mine />
      ) : (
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
      )}

      {rows.length > 0 && (
        <div className="mt-5">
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
                    <p className="text-[13px] text-primary-500">
                      {[dayWords(r.on), res, r.pm ? "Player of the match" : ""].filter(Boolean).join(" · ")}
                    </p>
                    <p className="mt-0.5 text-[14px] text-primary-700 tabular-nums">{rowLine(r)}</p>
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
      )}
    </section>
  );
}
