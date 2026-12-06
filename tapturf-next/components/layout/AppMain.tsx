"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { creditOnPhone } from "@/lib/credit";
import { SiteCredit } from "./SiteCredit";

/**
 * <main> wrapper that reserves space at the bottom for MobileNav
 * (h-14 = 56px plus the iOS home indicator) on every route. Desktop
 * has no bottom nav, so md:pb-0 removes it there.
 *
 * A phone has no footer, so the site's credit line (lib/credit.ts) is the
 * last thing under each page's content here; the desktop footer has it.
 * Its own room below keeps it clear of a page's fixed bar (a turf page's
 * Call bar is taller than the bottom nav).
 */
export function AppMain({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <main
      className="min-h-screen md:pb-0"
      style={{ paddingBottom: "calc(3.5rem + env(safe-area-inset-bottom))" }}
    >
      {children}
      {creditOnPhone(path) && (
        <div className="md:hidden px-4 pt-8 pb-10 text-center">
          <SiteCredit tone="light" />
        </div>
      )}
    </main>
  );
}
