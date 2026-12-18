"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { scoredByLine, toScorer, type Scorer } from "@/lib/live/scorer";

/**
 * "Scored by <name>" under a scorecard's score (lib/live/scorer.ts): the scorer's public profile, only when they
 * scored signed in, their profile is public and they left the switch on. Read once per page (a minute on the CDN);
 * nothing is drawn for anyone else, while it loads, or when it could not be read.
 */
export function ScoredBy({ code }: { code: string }) {
  const [scorer, setScorer] = useState<Scorer | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/live/${code}/scorer`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (live) setScorer(toScorer(d));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [code]);
  if (!scorer) return null;
  return (
    <Link href={`/u/${scorer.u}`} prefetch={false} className="inline-flex items-center gap-2 min-h-[44px] text-[13px] font-semibold text-primary-700 hover:underline">
      {scorer.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={scorer.photo} alt="" referrerPolicy="no-referrer" className="w-6 h-6 rounded-full object-cover" />
      ) : (
        <span aria-hidden className="w-6 h-6 rounded-full bg-primary-100 text-primary-700 grid place-items-center text-[11px] font-bold">
          {scorer.name.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span>{scoredByLine(scorer)}</span>
    </Link>
  );
}
