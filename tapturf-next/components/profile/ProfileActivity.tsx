"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Gavel, Radio, Trophy } from "lucide-react";
import { ACTIVITY_COPY as W, activityEmpty, toActivity, type ProfileActivity as Activity } from "@/lib/profile/activity";

/**
 * "Runs on TapTurf" on a public profile (lib/profile/activity.ts has the rule and every word): the matches this player is
 * scoring right now, the tournaments they organise and the auctions they run, read in the browser from
 * GET /api/profile/<username>/activity after the page has loaded, so the profile's own render and cache are untouched.
 * Nothing at all while it reads, when it fails, or when there is nothing to show.
 */
export function ProfileActivity({ username }: { username: string }) {
  const [a, setA] = useState<Activity | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/profile/${encodeURIComponent(username)}/activity`, { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => alive && j && setA(toActivity(j)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [username]);
  if (!a || activityEmpty(a)) return null;
  const row = "flex min-h-[44px] items-center gap-3 rounded-2xl border bg-white px-4 py-3 shadow-soft transition-colors hover:border-primary-300 focus-neon";
  return (
    <section aria-labelledby="u-activity" data-nosnippet="" data-profile-activity="" className="mt-8">
      <h2 id="u-activity" className="mb-3 font-display text-[20px] font-semibold text-primary-900">
        {W.heading}
      </h2>
      <div className="space-y-5">
        {a.scoring.length > 0 && (
          <div>
            <h3 className="mb-2 flex items-center gap-2 text-[14px] font-bold text-red-700">
              <span className="h-2 w-2 rounded-full bg-red-600 motion-safe:animate-pulse" aria-hidden />
              {W.scoring}
            </h3>
            <ul className="space-y-2">
              {a.scoring.map((s) => (
                <li key={s.code}>
                  <Link href={`/live/${s.code}`} prefetch={false} className={`${row} border-red-600/25`}>
                    <Radio className="h-5 w-5 shrink-0 text-red-700" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-bold leading-snug text-primary-900 [overflow-wrap:anywhere]">{s.sides}</span>
                      <span className="block text-[13px] text-primary-500 [overflow-wrap:anywhere]">{W.scoringLine(s)}</span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-red-700" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {a.tournaments.length > 0 && (
          <div>
            <h3 className="mb-2 text-[14px] font-bold text-primary-700">{W.tournaments}</h3>
            <ul className="space-y-2">
              {a.tournaments.map((t) => (
                <li key={t.code}>
                  <Link href={`/tournament/${t.code}`} prefetch={false} className={`${row} border-primary-200`}>
                    <Trophy className="h-5 w-5 shrink-0 text-accent-600" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-bold leading-snug text-primary-900 [overflow-wrap:anywhere]">{t.name}</span>
                      <span className="block text-[13px] text-primary-500">{W.tournamentLine(t)}</span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-primary-400" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {a.auctions.length > 0 && (
          <div>
            <h3 className="mb-2 text-[14px] font-bold text-primary-700">{W.auctions}</h3>
            <ul className="space-y-2">
              {a.auctions.map((x) => (
                <li key={x.code}>
                  <Link href={`/auction/${x.code}`} prefetch={false} className={`${row} border-primary-200`}>
                    <Gavel className="h-5 w-5 shrink-0 text-accent-600" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-bold leading-snug text-primary-900 [overflow-wrap:anywhere]">{x.name}</span>
                      <span className="block text-[13px] text-primary-500">{W.auctionLine(x)}</span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-primary-400" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
