"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { bottomBarOf } from "@/lib/nav/bottomBar";
import { HomeCredit } from "./HomeCredit";

/**
 * <main> wrapper that reserves space at the bottom for MobileNav
 * (h-14 = 56px plus the iOS home indicator) on every route. Desktop
 * has no bottom nav, so md:pb-0 removes it there.
 *
 * A phone has no footer, so on the home page the site's credit line
 * (lib/credit.ts) is the last thing under the page's content here; the
 * desktop footer has it. No other page has it.
 *
 * The room follows the bar (lib/nav/bottomBar.ts): none where the page
 * has no bottom bar, and on the auction's dark pages the room is the
 * arena's colour, so no white strip shows through the dark bar.
 */
export function AppMain({ children }: { children: ReactNode }) {
  const bar = bottomBarOf(usePathname() ?? "/");
  return (
    <main
      className={`min-h-screen md:pb-0 ${bar === "dark" ? "main-dark-foot" : ""}`}
      style={bar === "none" ? undefined : { paddingBottom: "calc(3.5rem + env(safe-area-inset-bottom))" }}
    >
      {children}
      <HomeCredit tone="light" className="md:hidden px-4 pt-8 pb-10 text-center" />
    </main>
  );
}
