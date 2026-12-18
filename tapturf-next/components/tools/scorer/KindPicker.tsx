"use client";

import { useEffect, useState } from "react";
import {
  GROUNDS,
  SECOND,
  groundOf,
  kindOf,
  readKind,
  secondOf,
  type Ground,
  type MatchKind,
} from "@/lib/cricket/kind";

const LAST_KEY = "tapturf_match_kind_v1";

/** The kind picked last on this browser, to start from next time (read after the first render, never in it). */
export function useLastKind(
  start: MatchKind | null,
): [MatchKind | null, (k: MatchKind | null) => void] {
  const [kind, setKind] = useState<MatchKind | null>(start);
  useEffect(() => {
    if (start) return;
    let live = true;
    let k: MatchKind | null = null;
    try {
      k = readKind(localStorage.getItem(LAST_KEY));
    } catch {
      /* storage blocked: start empty */
    }
    if (k) void Promise.resolve().then(() => live && setKind(k));
    return () => {
      live = false;
    };
  }, [start]);
  const set = (k: MatchKind | null) => {
    setKind(k);
    try {
      if (k) localStorage.setItem(LAST_KEY, k);
    } catch {
      /* not kept */
    }
  };
  return [kind, set];
}

/**
 * What kind of cricket (lib/cricket/kind.ts): the ground, then the ball (open ground) or the bowling (box and gully).
 * Optional: a tap on the chosen ground again clears it. note: a line under it, e.g. that it came from the tournament.
 */
export function KindPicker({
  value,
  onChange,
  note,
}: {
  value: MatchKind | null;
  onChange: (k: MatchKind | null) => void;
  note?: string;
}) {
  const ground = value ? groundOf(value) : null;
  const second = value ? secondOf(value) : null;
  const chip = (on: boolean) =>
    `min-h-11 rounded-xl border px-3 py-2 text-left text-[14px] font-semibold transition-colors ${on ? "border-primary-900 bg-primary-900 text-white" : "border-primary-200 bg-white text-primary-800 hover:border-accent-400"}`;
  return (
    <div>
      <p className="text-[13px] font-semibold text-primary-800 mb-1.5">
        What are you scoring?
      </p>
      <div
        role="radiogroup"
        aria-label="Kind of cricket"
        className="grid grid-cols-3 gap-2"
      >
        {GROUNDS.map((g) => (
          <button
            key={g.value}
            type="button"
            role="radio"
            aria-checked={ground === g.value}
            onClick={() =>
              onChange(ground === g.value ? null : (g.value as Ground))
            }
            className={chip(ground === g.value)}
          >
            <span className="block leading-tight">{g.label}</span>
          </button>
        ))}
      </div>
      {ground && (
        <div className="mt-2.5">
          <p className="text-[13px] font-semibold text-primary-800 mb-1.5">
            {SECOND[ground].title}
          </p>
          <div
            role="radiogroup"
            aria-label={SECOND[ground].title}
            className={`grid gap-2 ${SECOND[ground].options.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}
          >
            {SECOND[ground].options.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={second === o.value}
                onClick={() =>
                  onChange(kindOf(ground, second === o.value ? null : o.value))
                }
                className={chip(second === o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="mt-1.5 text-[12px] text-primary-500">
        {note ?? "Players' stats are kept apart by type. You can skip it."}
      </p>
    </div>
  );
}
