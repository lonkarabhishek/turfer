"use client";

import { usePathname } from "next/navigation";
import { creditOnPage } from "@/lib/credit";
import { SiteCredit } from "./SiteCredit";

/**
 * The site's credit line, on the home page only (lib/credit.ts): in the
 * footer on a wide screen, under the page on a phone. Draws nothing on any
 * other page.
 */
export function HomeCredit({ tone, className = "" }: { tone: "dark" | "light"; className?: string }) {
  if (!creditOnPage(usePathname())) return null;
  return (
    <div className={className}>
      <SiteCredit tone={tone} />
    </div>
  );
}
