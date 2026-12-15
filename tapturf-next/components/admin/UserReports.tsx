"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin/adminFetch";
import { REPORTS_COPY as C, STATUS_WORDS, ageWords, reportLine, reportsErrorWords, reportsFoldLine, type ReportRow, type ReportsAnswer, type ReportsError } from "@/lib/admin/userReports";
import { useFoldReport } from "./Fold";

/**
 * "Reported players" for the admin (the site owner, 15 Dec 2026; lib/admin/userReports.ts has every word): the
 * players reported from the app, newest first, with why, where from, how often, how long ago (red once past the
 * 24 hours the terms promise) and their profile. Read once when the admin page loads, so the fold says how many
 * are new without being opened. Read only: acting is done where the thing is (the profile, a review, a live score).
 */
export function UserReports() {
  const report = useFoldReport();
  const [rows, setRows] = useState<ReportRow[] | null>(null);
  const [error, setError] = useState<ReportsError | null>(null);
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await adminFetch("/api/admin/user-reports", { cache: "no-store" });
      const j = (await res.json().catch(() => null)) as ReportsAnswer | null;
      setNow(Date.now());
      if (j?.ok) {
        setRows(j.rows);
        setError(null);
      } else setError(j?.error ?? "unavailable");
    } catch {
      setError("unavailable");
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (rows) report?.(reportsFoldLine(rows, now));
  }, [rows, now, report]);

  if (!rows) {
    return (
      <p className="text-[13px] text-primary-500" role="status">
        {error ? reportsErrorWords(error) : "Loading…"}{" "}
        {error && error !== "not_set_up" && (
          <button type="button" onClick={() => void load()} className="font-semibold text-accent-700 underline underline-offset-2 cursor-pointer">
            Try again
          </button>
        )}
      </p>
    );
  }
  if (!rows.length) return <p className="text-[13px] text-primary-500">{C.empty}</p>;

  return (
    <div>
      <p className="text-[13px] text-primary-600 mb-3">{C.act}</p>
      <ul className="space-y-2.5">
        {rows.map((r) => {
          const age = ageWords(r.at, now);
          return (
            <li key={r.id} className={`rounded-2xl border bg-white p-3.5 ${r.status === "new" ? "border-primary-200" : "border-primary-100 opacity-75"}`}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-primary-900 break-words">
                    {r.name}
                    {r.username ? <span className="font-normal text-primary-600"> @{r.username}</span> : null}
                  </p>
                  <p className="text-[13px] text-primary-700 break-words">{reportLine(r)}</p>
                  {r.note ? <p className="mt-1 text-[13px] text-primary-800 break-words">“{r.note}”</p> : null}
                  <p className={`mt-1 text-[12px] ${r.status === "new" && age.late ? "font-semibold text-red-700" : "text-primary-500"}`}>
                    {age.words}
                    {r.status === "new" && age.late ? " · past 24 hours" : ""}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-primary-100 px-2.5 py-1 text-[12px] font-bold text-primary-700">{STATUS_WORDS[r.status]}</span>
              </div>
              {r.username ? (
                <a href={`/u/${r.username}`} target="_blank" rel="noreferrer" className="press-tight mt-2.5 inline-flex items-center min-h-11 px-3.5 rounded-full text-[13px] font-semibold bg-primary-900 text-white">
                  Open profile
                </a>
              ) : (
                <p className="mt-2 text-[12px] text-primary-500">No public profile. Account id: {r.reported}</p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
