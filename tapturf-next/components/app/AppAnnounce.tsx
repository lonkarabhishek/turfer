"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Smartphone, X } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { whenOffScreen } from "@/components/turf/whenOffScreen";
import { ANNOUNCE_COPY, announceNow, appHref, placeOf } from "@/lib/appWaitlist/waitlist";
import { checkAccountJoined, saveDevice, sendStep, useAppState, useDevice, useHydrated, useLoadedAt } from "./useAppWaitlist";

/**
 * The quiet line that says the app is coming: "Your favourite cricket
 * companion is going mobile. Join the TapTurf app waitlist", with a close
 * button (lib/appWaitlist/waitlist.ts announceNow has every rule).
 *
 * Never in the way: it is one line of the page's own flow, after the
 * page's content (the root layout draws it under every page that has a
 * place for it: an auction's pages, the toss, the scorecards, a
 * tournament's page, a player's profile), and on the home page a slot of
 * its own part of the way down. No overlay, no fixed bar, nothing that
 * covers a button or moves what someone is using. It is never in the
 * server's HTML: it shows after hydration, only when the admin has it on
 * (GET /api/app-waitlist, the one shared copy), only until the app is out
 * on both platforms, and never on a device that joined or closed it (60
 * days). `slot`: the home page's own place, which appears only while that
 * place is off the screen, so nothing in view ever moves; the layout's
 * copy stays off the home page.
 */
export function AppAnnounce({ slot = false }: { slot?: boolean }) {
  const path = usePathname() ?? "/";
  const hydrated = useHydrated();
  const now = useLoadedAt();
  const device = useDevice();
  const { user, getToken } = useAuth();
  const here = placeOf(path);
  const mine = here !== null && (here === "home") === slot;
  const maybe = hydrated && mine && !device.joined;
  const state = useAppState(maybe);
  const place = maybe ? announceNow({ state, device, path, now }) : null;
  const holder = useRef<HTMLDivElement>(null);
  const [inPlace, setInPlace] = useState(false);
  const userId = user?.id ?? null;

  // Signed in and about to be asked: they may have joined on another phone.
  useEffect(() => {
    if (place && userId) checkAccountJoined(userId, getToken);
  }, [place, userId, getToken]);

  // The home page's slot waits until its place is off the screen.
  useEffect(() => {
    if (!slot || !place || inPlace || !holder.current) return;
    return whenOffScreen(holder.current, () => setInPlace(true));
  }, [slot, place, inPlace]);

  if (!mine) return null;
  const show = place !== null && (!slot || inPlace);
  return (
    <div ref={holder} data-nosnippet data-app-announce={show ? place : undefined} className={slot ? "max-w-6xl mx-auto px-4 sm:px-6" : "max-w-3xl mx-auto px-4 sm:px-6"}>
      {show && (
        <aside aria-label="The TapTurf app" className={`${slot ? "mt-8 md:mt-10" : "mt-10 mb-6"} flex items-center gap-3 rounded-2xl bg-[#0A0F0C] pl-4 pr-1.5 py-1.5 text-white shadow-soft`}>
          <Smartphone className="h-5 w-5 flex-shrink-0 text-accent-400" aria-hidden />
          <Link href={appHref(place)} onClick={() => sendStep("announce_click", { place })} className="min-w-0 flex-1 py-3 text-[14px] leading-snug">
            <span className="text-white/75">{ANNOUNCE_COPY.line}</span>{" "}
            <span className="font-semibold text-accent-300 underline underline-offset-4 decoration-accent-300/40">{ANNOUNCE_COPY.link}</span>
          </Link>
          <button
            type="button"
            aria-label={ANNOUNCE_COPY.close}
            onClick={() => {
              saveDevice({ closedAt: Date.now() });
              sendStep("announce_close", { place });
            }}
            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </aside>
      )}
    </div>
  );
}
