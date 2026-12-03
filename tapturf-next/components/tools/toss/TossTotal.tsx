"use client";

import { useEffect, useState } from "react";
import { COUNT_UP, SEEN_KEY, TOSS_TOTAL_URL, countUpAt, parseTotal, totalLine, totalNumber, withSeen, type TossTotal as Total } from "@/lib/tools/tossTotal";

/**
 * The quiet counter above the Cricket Toss (lib/tools/tossTotal.ts): how
 * many tosses have been finished on TapTurf. Asked for once when the page
 * opens; its line's height is kept from the first paint, so nothing moves
 * when the number comes, and nothing is shown if it does not. `mine` is
 * the tosses finished in this page load: each adds one to what is shown.
 * The highest number shown is kept for this tab (SEEN_KEY), so a reload
 * right after a toss never shows less than the page just did.
 */

/** This tab's kept number; null where the browser gives a page no storage. */
function seenNow(): string | null {
  try {
    return window.sessionStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}
export function TossTotal({ mine }: { mine: number }) {
  const [total, setTotal] = useState<Total | null>(null);
  /** The number on its way up, on arrival only. */
  const [rising, setRising] = useState<number | null>(null);

  useEffect(() => {
    let gone = false;
    let frame = 0;
    const ask = async () => {
      try {
        const res = await fetch(TOSS_TOTAL_URL, { cache: "no-store" });
        if (!res.ok) return;
        const answer = parseTotal(await res.json());
        const got = answer ? withSeen(answer, seenNow()) : null;
        if (gone || !got || !totalLine(got)) return;
        setTotal(got);
        let still = false;
        try {
          still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        } catch {
          still = false;
        }
        if (still) return;
        const began = performance.now();
        const step = (now: number) => {
          if (gone) return;
          const elapsed = now - began;
          setRising(elapsed >= COUNT_UP.ms ? null : countUpAt(got.n, elapsed));
          if (elapsed < COUNT_UP.ms) frame = requestAnimationFrame(step);
        };
        setRising(countUpAt(got.n, 0));
        frame = requestAnimationFrame(step);
      } catch {
        // No network or no answer: the line stays empty.
      }
    };
    const t = setTimeout(() => void ask(), 0);
    return () => {
      gone = true;
      clearTimeout(t);
      cancelAnimationFrame(frame);
    };
  }, []);

  const line = totalLine(total, mine);
  // What is on the screen now is the least this tab shows from here on.
  const shown = total && line ? total.n + mine : null;
  useEffect(() => {
    if (shown === null) return;
    try {
      window.sessionStorage.setItem(SEEN_KEY, String(shown));
    } catch {
      // No storage for this page: a reload shows the shared copy.
    }
  }, [shown]);
  return (
    // On a phone the line is pulled up into the space the page already leaves above the card; the 8px it still
    // adds are given back inside the card (components/tools/CricketToss.tsx), so the Flip button does not move.
    <p className="-mt-3 mb-0 flex h-5 items-center justify-center text-center text-[13px] leading-5 text-primary-500 sm:-mt-3 sm:mb-2" data-toss-total={line ? "on" : "off"}>
      {line && (
        <span className="toss-total-in">
          <span className="font-semibold tabular-nums text-primary-800" data-toss-total-n>
            {rising !== null && mine === 0 ? totalNumber(rising) : line.n}
          </span>
          {line.words}
          <span className="text-primary-400">{line.since}</span>
        </span>
      )}
    </p>
  );
}
