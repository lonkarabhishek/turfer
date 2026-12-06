"use client";

import Link from "next/link";
import { Target, Trophy, Users } from "lucide-react";
import { UserAvatar } from "@/components/account/UserAvatar";
import { turfersMeaning, turfersWord } from "@/lib/profile/turfers";

/**
 * The top of the signed-in home: a dark pitch-green card with the day, the
 * greeting, the person's photo (a link to the Me tab) and their three
 * numbers, each opening where it comes from. The numbers are the played
 * summary's (null until it is in: a dash, never a zero that is not true).
 * Markup only.
 */
export function HomeHero({
  firstName,
  dayLine,
  name,
  photo,
  played,
}: {
  firstName: string;
  /** "Sunday · 6 Dec · Nashik". */
  dayLine: string;
  name: string | null | undefined;
  photo: string | null | undefined;
  played: { games: number; people: number; sports: number } | null;
}) {
  return (
    <header className="relative isolate mb-4 overflow-hidden rounded-3xl bg-accent-900 text-white shadow-elevated" style={{ background: "linear-gradient(135deg, #052E16 0%, #14532D 55%, #166534 100%)" }}>
      {/* Pitch lines: a centre circle and a halfway line, drawn faint. */}
      <svg aria-hidden className="pointer-events-none absolute -right-16 -top-20 -z-10 h-72 w-72 text-white/[0.07]" viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="100" cy="100" r="60" />
        <circle cx="100" cy="100" r="96" />
        <line x1="100" y1="0" x2="100" y2="200" />
      </svg>
      <div className="px-5 pb-5 pt-5 sm:px-7 sm:pb-7 sm:pt-7">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-white/75">{dayLine}</p>
            <h1 className="mt-1.5 font-display text-[40px] font-bold leading-[0.95] tracking-tight sm:text-6xl">
              Hey <span className="text-accent-300 [overflow-wrap:anywhere]">{firstName}.</span>
            </h1>
          </div>
          <Link href="/dashboard" aria-label="Open Me" className="shrink-0 rounded-full ring-2 ring-white/30 transition-shadow hover:ring-white/60 focus-neon">
            <UserAvatar src={photo ?? undefined} name={name ?? undefined} size={48} />
          </Link>
        </div>

        <dl className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
          <Stat href="/dashboard?tab=passport" icon={<Trophy className="h-4 w-4" aria-hidden />} value={played?.games ?? null} label="Played" sr=", open your passport" />
          <Stat
            href="/dashboard?tab=passport#played-with"
            icon={<Users className="h-4 w-4" aria-hidden />}
            value={played?.people ?? null}
            label={turfersWord(played?.people ?? 0)}
            sr={`: ${turfersMeaning().replace(/^[^:]+: /, "")}, open the list`}
            title={turfersMeaning()}
          />
          <Stat href="/dashboard?tab=passport#stamps" icon={<Target className="h-4 w-4" aria-hidden />} value={played?.sports ?? null} label="Sports" sr=", open your stamps" />
        </dl>
      </div>
    </header>
  );
}

function Stat({ href, icon, value, label, sr, title }: { href: string; icon: React.ReactNode; value: number | null; label: string; sr: string; title?: string }) {
  return (
    <Link href={href} title={title} className="flex min-h-[72px] flex-col justify-center rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-white/15 transition-colors hover:bg-white/[0.16] focus-neon">
      <dd className="order-1 flex items-center gap-1.5 font-display text-[26px] font-bold leading-none tabular sm:text-3xl">
        <span className="text-accent-300">{icon}</span>
        {value ?? "–"}
      </dd>
      <dt className="order-2 mt-1 text-[12px] font-medium text-white/80">
        {label}
        <span className="sr-only">{sr}</span>
      </dt>
    </Link>
  );
}
