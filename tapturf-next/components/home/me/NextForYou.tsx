"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, ChevronDown, ChevronRight, Gavel, Inbox, Radio, Trophy } from "lucide-react";
import { NEXT_FIRST, NEXT_TITLE, nextMore, type NextItem, type NextKind } from "@/lib/me/home";

/**
 * "Next for you" on the signed-in home: what is on for this person, in the
 * order lib/me/home.ts nextItems puts it (live first, then who waits on
 * them, then what has a time to come, then what is open; never anything
 * that is over). Something live right now is drawn large at the top; the
 * rest are rows of one card, the first NEXT_FIRST of them with "Show N
 * more" for the others. A live one carries a dot that pulses (still under
 * prefers-reduced-motion) and says "Live now" in words, so colour is
 * never the only sign.
 */

const ICON: Record<NextKind, React.ComponentType<{ className?: string; strokeWidth?: number }>> = { live: Radio, auction: Gavel, tournament: Trophy, game: CalendarClock, request: Inbox };

function LiveDot() {
  return (
    <span className="relative inline-flex h-2 w-2 shrink-0" aria-hidden>
      <span className="absolute inline-flex h-full w-full rounded-full bg-hot-500 opacity-70 motion-safe:animate-ping" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-hot-500" />
    </span>
  );
}

function Lead({ item }: { item: NextItem }) {
  const Icon = ICON[item.kind];
  return (
    <Link href={item.href} className="group block rounded-3xl focus-neon" data-next={item.kind}>
      <div className={`relative overflow-hidden rounded-3xl border p-5 transition-shadow hover:shadow-card-hover ${item.live ? "border-hot-500/40 bg-white" : "border-accent-500/40 bg-accent-50"}`}>
        <div className="flex items-center justify-between gap-3">
          <p className={`flex min-w-0 items-center gap-2 text-[12px] font-bold ${item.live ? "text-hot-600" : "text-accent-700"}`}>
            {item.live && <LiveDot />}
            <span className="truncate">{item.eyebrow}</span>
          </p>
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${item.live ? "bg-hot-500/10 text-hot-600" : "bg-accent-500 text-white"}`} aria-hidden>
            <Icon className="h-[18px] w-[18px]" strokeWidth={2.25} />
          </span>
        </div>
        <p className="mt-2 font-display text-[22px] font-bold leading-tight text-primary-900 [overflow-wrap:anywhere] sm:text-2xl">{item.title}</p>
        {item.line && <p className="mt-1 text-[14px] leading-snug text-primary-600">{item.line}</p>}
        <p className={`mt-3 inline-flex items-center gap-1 text-[13px] font-semibold ${item.live ? "text-hot-600" : "text-accent-700"}`}>
          Open
          <ChevronRight className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden />
        </p>
      </div>
    </Link>
  );
}

function Row({ item }: { item: NextItem }) {
  const Icon = ICON[item.kind];
  return (
    <li>
      <Link href={item.href} className="group flex min-h-[64px] items-center gap-3 px-4 py-3 transition-colors hover:bg-primary-50 focus-neon" data-next={item.kind}>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${item.live ? "bg-hot-500/10 text-hot-600" : "bg-accent-50 text-accent-700"}`} aria-hidden>
          <Icon className="h-5 w-5" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`flex items-center gap-1.5 text-[12px] font-semibold ${item.live ? "text-hot-600" : "text-primary-500"}`}>
            {item.live && <LiveDot />}
            <span className="truncate">{item.eyebrow}</span>
          </span>
          <span className="block truncate text-[15px] font-semibold leading-snug text-primary-900">{item.title}</span>
          {item.line && <span className="block truncate text-[13px] leading-snug text-primary-600">{item.line}</span>}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-primary-400 transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden />
      </Link>
    </li>
  );
}

export function NextForYou({ items, more }: { items: NextItem[]; more?: { href: string; label: string } | null }) {
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  // Only something on right now is drawn large.
  const lead = items[0].live ? items[0] : null;
  const rest = lead ? items.slice(1) : items;
  const room = Math.max(0, NEXT_FIRST - (lead ? 1 : 0));
  const shown = all ? rest : rest.slice(0, room);
  const hidden = rest.length - shown.length;
  return (
    <section className="mb-6" aria-label={NEXT_TITLE} data-next-for-you>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold leading-none text-primary-900">{NEXT_TITLE}</h2>
        {more && (
          <Link href={more.href} className="inline-flex min-h-11 items-center text-[13px] font-semibold text-accent-700 hover:underline">
            {more.label}
          </Link>
        )}
      </div>
      {lead && <Lead item={lead} />}
      {shown.length > 0 && (
        <ul className={`${lead ? "mt-3 " : ""}divide-y divide-primary-100 overflow-hidden rounded-2xl border border-primary-200 bg-white`}>
          {shown.map((item) => (
            <Row key={item.key} item={item} />
          ))}
        </ul>
      )}
      {hidden > 0 && (
        <button type="button" data-next-more onClick={() => setAll(true)} className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-1 text-[13px] font-semibold text-accent-700 hover:text-accent-800 focus-neon">
          {nextMore(hidden)}
          <ChevronDown className="h-4 w-4" aria-hidden />
        </button>
      )}
    </section>
  );
}
