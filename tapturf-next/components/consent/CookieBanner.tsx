"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import {
  closeCookieSettings,
  forgetUnconsented,
  setConsent,
  storedChoice,
  useConsent,
  useCookieBanner,
  useCookieSettingsOpen,
} from "@/lib/consent";

/** Both choices look and weigh the same: no nudge either way. */
const CHOICE =
  "h-11 rounded-full bg-primary-900 text-white text-[15px] font-semibold hover:bg-primary-700 active:bg-primary-950 transition-colors focus-neon";

/**
 * The cookie banner (lib/consent.ts). Shown only in the browser, once
 * the page has hydrated and only when no choice is stored, so a visitor
 * who chose never sees it flash. A fixed card above the phone's bottom
 * nav and a turf page's Call/WhatsApp bar (z-50), below sheets and
 * modals (z-60); bottom left on desktop. A bar that sits over the nav (a
 * game's Join bar, the blog's sticky link, create game's Next) lifts it
 * clear with liftCookieBanner, so it never covers that bar's buttons. Not a dialog: nothing is blocked and
 * focus is never trapped. First in the page, so the keyboard reaches it
 * first. Cookie settings (the menu, the footer, the privacy page) opens
 * it again, moves focus to it and says what the choice is now; Esc or ×
 * closes it then. PolicyNotice waits while it is on screen.
 *
 * Its words say everything Accept turns on: analytics, maps and, since
 * Dec 2026, ads from Google AdSense on some pages (lib/ads.ts names them). Change what Accept
 * covers and change these words, the settings line, the privacy page and
 * lib/consent.ts CONSENT_VERSION together (lib/ads.test.ts pins the words).
 */
export function CookieBanner() {
  const shown = useCookieBanner();
  const reopened = useCookieSettingsOpen();
  const consent = useConsent();
  const box = useRef<HTMLElement>(null);

  // Without a valid Accept, delete what a visit before the banner existed (or an
  // Accept that has since lapsed) left on this device.
  useEffect(() => {
    forgetUnconsented();
  }, []);

  useEffect(() => {
    if (!reopened) return;
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    box.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCookieSettings();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [reopened]);

  if (!shown) return null;

  const now = !reopened
    ? null
    : consent === "granted"
      ? "Now: accepted. Google Analytics, Google maps and, on some pages, ads from Google are on."
      : consent === "denied"
        ? storedChoice() === "rejected"
          ? "Now: rejected. They stay off."
          : "Now: off, because your browser sends Global Privacy Control."
        : null;

  return (
    <section
      ref={box}
      tabIndex={-1}
      aria-labelledby="tt-cookie-title"
      aria-describedby="tt-cookie-text"
      data-cookie-banner=""
      className="fixed z-[55] left-3 right-3 bottom-[max(calc(env(safe-area-inset-bottom)+4.75rem),calc(var(--consent-lift,0px)+0.5rem))] md:left-6 md:right-auto md:bottom-[max(1.5rem,calc(var(--consent-lift,0px)+0.5rem))] md:w-[26rem] outline-none print:hidden animate-slide-up"
    >
      <div className="rounded-2xl bg-white border border-primary-200 shadow-elevated p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 id="tt-cookie-title" className="text-[15px] font-semibold text-primary-900">
            {reopened ? "Cookie settings" : "Cookies on TapTurf"}
          </h2>
          {reopened && (
            <button
              type="button"
              onClick={closeCookieSettings}
              aria-label="Close cookie settings"
              className="shrink-0 -mt-1.5 -mr-1.5 w-9 h-9 rounded-full inline-flex items-center justify-center text-primary-500 hover:bg-primary-100 focus-neon"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <p id="tt-cookie-text" className="mt-1 text-[13.5px] leading-snug text-primary-700">
          We&rsquo;d like to use Google Analytics and similar tools to see how TapTurf is used, to show maps from
          Google, and to show ads from Google AdSense on some pages, which uses cookies to show and measure ads and may personalise
          them. They load only if you accept. TapTurf&rsquo;s own anonymous counts run either way and keep nothing on
          your device.{" "}
          <Link href="/privacy#cookies" className="font-semibold text-primary-900 underline underline-offset-2">
            Privacy
          </Link>
        </p>
        {now && <p className="mt-2 text-[13px] font-medium text-primary-600">{now}</p>}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setConsent("accepted")} className={CHOICE}>
            Accept
          </button>
          <button type="button" onClick={() => setConsent("rejected")} className={CHOICE}>
            Reject
          </button>
        </div>
      </div>
    </section>
  );
}
