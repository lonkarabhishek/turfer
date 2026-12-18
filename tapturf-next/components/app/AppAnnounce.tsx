"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Smartphone, X } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { gaEvent } from "@/lib/analytics/ga";
import { ANNOUNCE_COPY, ANNOUNCE_IOS_COPY, appHref, barHidden, deviceQuiet, iosLink, placeOf, stateOn } from "@/lib/appWaitlist/waitlist";
import { checkAccountJoined, saveDevice, sendStep, useAppState, useAppleVisitor, useDevice, useHydrated, useLoadedAt } from "./useAppWaitlist";

/**
 * The bar across the top of the site about the app, with a close button
 * (the site owner, 11 Dec 2026: "make the waitlist thing at the top like a
 * cross heading for everyone who hasnt yet joined the waitlist or crossed
 * it"; lib/appWaitlist/waitlist.ts has every rule and word).
 *
 * It has two sets of words (the site owner, 19 Dec 2026: "if someone is
 * opening from safari or iphone, show the app store link at the top"):
 * - on an iPhone, an iPad, or Safari: "The TapTurf app is on the App
 *   Store. Get it for iPhone", a link to the App Store;
 * - everywhere else: "Your favourite cricket companion is going mobile.
 *   Join the TapTurf app waitlist", a link to the app's page.
 * Both are in the HTML and the page's CSS shows one (html[data-app-ios],
 * set before the first paint), so the words never change in front of
 * anyone. The App Store's has a close of its own: having joined the
 * waitlist or closed the waitlist's bar earlier does not hide it.
 *
 * It is in the page's own flow, over the header, on every page but the
 * app's own, the admin, myTapturf, the sign-in page and the full-screen
 * auction board (barHidden). Not fixed, no overlay: it scrolls away with
 * the page and covers nothing.
 *
 * Nothing moves when it is there or not: the bar is in every page's HTML,
 * and a device that keeps it away (deviceQuiet) is marked on <html> before
 * the first paint (APP_PREPAINT_JS in the root layout), which hides it in
 * CSS. Once the page's script runs, the same rule decides in React. The
 * admin's switch is read once per tab after the page has settled (GET
 * /api/app-waitlist, the one shared copy) and remembered on the device.
 */
export function AppAnnounce() {
  const path = usePathname() ?? "/";
  const hydrated = useHydrated();
  const now = useLoadedAt();
  const device = useDevice();
  const apple = useAppleVisitor();
  const { user, getToken } = useAuth();
  const hidden = barHidden(path);
  const quiet = hydrated && deviceQuiet(device, now, apple);
  const state = useAppState(!hidden && hydrated && !quiet);
  const off = stateOn(state) === false;
  const show = !hidden && !quiet && !off;
  const userId = user?.id ?? null;

  // Signed in and being asked to join: they may have joined on another phone.
  useEffect(() => {
    if (show && userId && !apple) checkAccountJoined(userId, getToken);
  }, [show, userId, apple, getToken]);

  if (!show) return null;
  const place = placeOf(path);
  const words = "min-w-0 flex-1 py-3 text-[13px] leading-snug sm:text-center sm:text-[14px]";
  const linkWords = "whitespace-nowrap font-semibold text-accent-300 underline decoration-accent-300/40 underline-offset-4";
  return (
    <aside data-app-topbar="" data-nosnippet aria-label="The TapTurf app" className="relative z-40 bg-[#0A0F0C] text-white">
      <div className="mx-auto flex max-w-7xl items-center gap-2.5 pl-3 pr-1 sm:pl-6 sm:pr-3">
        <Smartphone className="h-[18px] w-[18px] flex-shrink-0 text-accent-400" aria-hidden />
        <Link href={appHref(place)} prefetch={false} data-app-bar="waitlist" onClick={() => sendStep("announce_click", { place })} className={words}>
          <span className="text-white/75">{ANNOUNCE_COPY.line}</span> <span className={linkWords}>{ANNOUNCE_COPY.link}</span>
        </Link>
        <a href={iosLink(state)} rel="noopener" data-app-bar="ios" onClick={() => gaEvent("app_store_open", { platform: "ios", place: `bar_${place}` })} className={words}>
          <span className="text-white/75">{ANNOUNCE_IOS_COPY.line}</span> <span className={linkWords}>{ANNOUNCE_IOS_COPY.link}</span>
        </a>
        <button
          type="button"
          aria-label={apple ? ANNOUNCE_IOS_COPY.close : ANNOUNCE_COPY.close}
          onClick={() => {
            if (apple) {
              saveDevice({ iosClosedAt: Date.now() });
              gaEvent("app_store_bar_close", { place });
            } else {
              saveDevice({ closedAt: Date.now() });
              sendStep("announce_close", { place });
            }
          }}
          className="flex h-11 w-11 flex-shrink-0 cursor-pointer items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </aside>
  );
}
