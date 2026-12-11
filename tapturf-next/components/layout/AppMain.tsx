"use client";

import type { ReactNode } from "react";
import { AppAnnounce } from "@/components/app/AppAnnounce";
import { HomeCredit } from "./HomeCredit";

/**
 * <main> wrapper that reserves space at the bottom for MobileNav
 * (h-14 = 56px plus the iOS home indicator) on every route. Desktop
 * has no bottom nav, so md:pb-0 removes it there.
 *
 * A phone has no footer, so on the home page the site's credit line
 * (lib/credit.ts) is the last thing under the page's content here; the
 * desktop footer has it. No other page has it.
 */
export function AppMain({ children }: { children: ReactNode }) {
  return (
    <main
      className="min-h-screen md:pb-0"
      style={{ paddingBottom: "calc(3.5rem + env(safe-area-inset-bottom))" }}
    >
      {children}
      {/* The app's announcement: one quiet line after the content of the pages that have a place for it (lib/appWaitlist/waitlist.ts placeOf). */}
      <AppAnnounce />
      <HomeCredit tone="light" className="md:hidden px-4 pt-8 pb-10 text-center" />
    </main>
  );
}
