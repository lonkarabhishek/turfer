"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Smartphone, X } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ANNOUNCE_COPY, appHref, barHidden, deviceQuiet, placeOf, stateOn } from "@/lib/appWaitlist/waitlist";
import { checkAccountJoined, saveDevice, sendStep, useAppState, useDevice, useHydrated, useLoadedAt } from "./useAppWaitlist";

/**
 * The bar across the top of the site that says the app is coming: "Your
 * favourite cricket companion is going mobile. Join the TapTurf app
 * waitlist", with a close button (the site owner, 11 Dec 2026: "make the
 * waitlist thing at the top like a cross heading for everyone who hasnt
 * yet joined the waitlist or crossed it"; lib/appWaitlist/waitlist.ts has
 * every rule and word).
 *
 * It is in the page's own flow, over the header, on every page but the
 * app's own, the admin, myTapturf, the sign-in page and the full-screen
 * auction board (barHidden). Not fixed, no overlay: it scrolls away with
 * the page and covers nothing.
 *
 * Nothing moves when it is there or not: the bar is in every page's HTML,
 * and a device that joined the waitlist, closed the bar in the last 60
 * days, or was told the admin has it off is marked on <html> before the
 * first paint (APP_PREPAINT_JS in the root layout), which hides it in CSS.
 * Once the page's script runs, the same rule decides in React. The admin's
 * switch is read once per tab after the page has settled (GET
 * /api/app-waitlist, the one shared copy) and remembered on the device.
 */
export function AppAnnounce() {
  const path = usePathname() ?? "/";
  const hydrated = useHydrated();
  const now = useLoadedAt();
  const device = useDevice();
  const { user, getToken } = useAuth();
  const hidden = barHidden(path);
  const quiet = hydrated && deviceQuiet(device, now);
  const state = useAppState(!hidden && hydrated && !quiet);
  const off = stateOn(state) === false;
  const show = !hidden && !quiet && !off;
  const userId = user?.id ?? null;

  // Signed in and being asked: they may have joined on another phone.
  useEffect(() => {
    if (show && userId) checkAccountJoined(userId, getToken);
  }, [show, userId, getToken]);

  if (!show) return null;
  const place = placeOf(path);
  return (
    <aside data-app-topbar="" data-nosnippet aria-label="The TapTurf app" className="relative z-40 bg-[#0A0F0C] text-white">
      <div className="mx-auto flex max-w-7xl items-center gap-2.5 pl-3 pr-1 sm:pl-6 sm:pr-3">
        <Smartphone className="h-[18px] w-[18px] flex-shrink-0 text-accent-400" aria-hidden />
        <Link href={appHref(place)} prefetch={false} onClick={() => sendStep("announce_click", { place })} className="min-w-0 flex-1 py-3 text-[13px] leading-snug sm:text-center sm:text-[14px]">
          <span className="text-white/75">{ANNOUNCE_COPY.line}</span>{" "}
          <span className="whitespace-nowrap font-semibold text-accent-300 underline decoration-accent-300/40 underline-offset-4">{ANNOUNCE_COPY.link}</span>
        </Link>
        <button
          type="button"
          aria-label={ANNOUNCE_COPY.close}
          onClick={() => {
            saveDevice({ closedAt: Date.now() });
            sendStep("announce_close", { place });
          }}
          className="flex h-11 w-11 flex-shrink-0 cursor-pointer items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </aside>
  );
}
