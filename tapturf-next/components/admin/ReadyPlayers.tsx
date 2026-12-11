"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { adminFetch } from "@/lib/admin/adminFetch";
import { READY_ADMIN_COPY as C, citiesLine, cityName, errorWords, foldLine, pickedLine, stateWords, type ReadyAnswer, type ReadyError, type ReadyList } from "@/lib/admin/readyPlayers";
import { whenWords } from "@/lib/appWaitlist/admin";
import { indiaDay } from "@/lib/ready/ready";
import { useFoldReport } from "./Fold";

/**
 * "Ready to play" for the admin (the site owner, 11 Dec 2026;
 * 20270109_admin_ready_players.sql; lib/admin/readyPlayers.ts has every
 * word and the parse): the players who said they are ready to play, the
 * ready ones first, each with their city and what they picked in the words
 * a host reads. A name links to the player's public profile when they have
 * one. Read only: nothing here invites anyone or changes anything, and the
 * list carries no phone number or email address. Read once when the admin
 * page loads (one small read), so the fold says how many are ready without
 * being opened.
 */

const noop = () => () => {};
const LOADED_AT = typeof window === "undefined" ? 0 : Date.now();

export function ReadyPlayers() {
  const report = useFoldReport();
  const [list, setList] = useState<ReadyList | null>(null);
  const [error, setError] = useState<ReadyError | null>(null);
  const [past, setPast] = useState(false);
  const [busy, setBusy] = useState(false);
  // India's day when this page opened: what "Today" and "Tomorrow" in a row's days go by.
  const today = useSyncExternalStore(noop, () => indiaDay(LOADED_AT), () => "");

  const load = useCallback(async (withPast: boolean) => {
    setBusy(true);
    try {
      const res = await adminFetch(`/api/admin/ready-players${withPast ? "?past=1" : ""}`, { cache: "no-store" });
      const j = (await res.json().catch(() => null)) as ReadyAnswer | null;
      if (j?.ok) {
        setList(j.list);
        setError(null);
      } else setError(j?.error ?? "unavailable");
    } catch {
      setError("unavailable");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(false), 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (list) report?.({ line: foldLine(list), waiting: 0 });
  }, [list, report]);

  if (!list) {
    return (
      <p className="text-[13px] text-primary-500" role="status">
        {error ? errorWords(error) : "Loading…"}{" "}
        {error && error !== "not_set_up" && (
          <button type="button" onClick={() => void load(past)} className="min-h-11 font-semibold text-accent-700 underline underline-offset-2 cursor-pointer">
            Try again
          </button>
        )}
      </p>
    );
  }

  return (
    <div data-ready-admin>
      <p className="text-[14px] font-semibold text-primary-900">
        {foldLine(list)}
        <span className="font-normal text-primary-500"> · {list.all} set it at some time</span>
      </p>
      {list.cities.length > 0 && <p className="mt-1 text-[13px] text-primary-600">{citiesLine(list)}</p>}
      <button
        type="button"
        aria-pressed={past}
        disabled={busy}
        onClick={() => {
          const next = !past;
          setPast(next);
          void load(next);
        }}
        className="press-tight mt-3 inline-flex min-h-11 items-center rounded-full bg-primary-100 px-4 text-[13px] font-semibold text-primary-800 hover:bg-primary-200 cursor-pointer disabled:opacity-50"
      >
        {past ? C.pastOn : C.past}
      </button>
      {list.rows.length === 0 ? (
        <p className="mt-3 text-[13px] text-primary-500">{C.empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-primary-100 rounded-2xl border border-primary-200 bg-white">
          {list.rows.map((r, i) => (
            <li key={`${r.at}-${i}`} className={`px-3.5 py-3 text-[13px] ${r.on ? "" : "opacity-70"}`}>
              <div className="flex items-start gap-2">
                <p className="min-w-0 flex-1 break-words text-[15px] font-semibold text-primary-900">
                  {r.name}
                  {r.username &&
                    (r.public ? (
                      <Link href={`/u/${r.username}`} prefetch={false} className="ml-1.5 font-normal text-accent-700 underline underline-offset-2">
                        @{r.username}
                      </Link>
                    ) : (
                      <span className="ml-1.5 font-normal text-primary-500">@{r.username} (profile not public)</span>
                    ))}
                </p>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold ${r.on ? "bg-accent-100 text-accent-800" : "bg-primary-100 text-primary-600"}`}>{stateWords(r)}</span>
              </div>
              <p className="mt-1 text-primary-800">
                {cityName(r.city)} · {today ? pickedLine(r, today) : ""}
              </p>
              <p className="mt-0.5 text-primary-500">Set {whenWords(r.at)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
