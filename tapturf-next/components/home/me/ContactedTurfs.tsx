"use client";

import Link from "next/link";
import { MapPin, MessageCircle, Phone } from "lucide-react";
import { HideOnErrorImg } from "@/components/ui/HideOnErrorImg";
import { CONTACTED_NOTE, CONTACTED_TITLE, contactedLine, type ContactedTurf } from "@/lib/me/home";
import { turfPath } from "@/lib/utils/turfPath";

/**
 * "Turfs you contacted" on the signed-in home: the listed turfs this
 * person tapped Call or WhatsApp on while signed in, the one tapped last
 * first, as a strip of photo cards that scrolls sideways. Each card opens
 * the turf's page; it says which button was tapped last and when, never
 * that anyone spoke or that a slot was taken. Shown to that person alone.
 */
export function ContactedTurfs({ turfs, now }: { turfs: ContactedTurf[]; now: number }) {
  if (turfs.length === 0) return null;
  return (
    <section className="mb-7" aria-label={CONTACTED_TITLE} data-contacted>
      <h2 className="font-display text-lg font-bold leading-none text-primary-900">{CONTACTED_TITLE}</h2>
      <p className="mt-1 text-[12px] leading-snug text-primary-500">{CONTACTED_NOTE}</p>
      {/* The strip runs to the screen's edge on a phone, so the next card peeks in. */}
      <ul className="-mx-4 mt-3 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:scroll-px-0 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {turfs.map((t) => (
          <li key={t.id} className="w-[172px] shrink-0 snap-start sm:w-[200px]">
            <Link href={turfPath(t)} className="group block rounded-2xl focus-neon">
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-primary-100">
                <MapPin className="absolute inset-0 m-auto h-7 w-7 text-primary-300" aria-hidden />
                {t.photo && (
                  <HideOnErrorImg src={t.photo} alt="" width={480} height={360} loading="lazy" decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.03]" />
                )}
                <span className="absolute bottom-2 left-2 inline-flex max-w-[calc(100%-1rem)] items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-[11px] font-semibold text-primary-800 shadow-soft">
                  {t.lastKind === "call" ? <Phone className="h-3 w-3 shrink-0 text-accent-600" aria-hidden /> : <MessageCircle className="h-3 w-3 shrink-0 text-accent-600" aria-hidden />}
                  <span className="truncate">{contactedLine(t, now)}</span>
                </span>
              </div>
              <p className="mt-2 truncate text-[14px] font-semibold text-primary-900 group-hover:text-accent-700">{t.name}</p>
              {t.place && <p className="truncate text-[12px] text-primary-500">{t.place}</p>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
