"use client";

import { ArrowDown } from "lucide-react";
import { APP_COPY } from "@/lib/appWaitlist/waitlist";
import { sendStep, useDevice, useHydrated } from "./useAppWaitlist";

/**
 * The hero's two buttons. "Get early access" goes to the waitlist on the
 * same page (and is one step of the funnel's count); "Explore what's
 * coming" goes to the story. Plain links, so they work before the page's
 * script does. Someone already on the list is told so instead of being
 * asked again.
 */
export function HeroCtas() {
  const device = useDevice();
  const joined = useHydrated() && device.joined;
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <a
        href="#join"
        onClick={() => sendStep("cta")}
        data-app-cta
        className="flex min-h-[56px] items-center justify-center rounded-full bg-accent-500 px-8 text-[17px] font-bold text-white shadow-[0_14px_50px_-12px_rgba(34,197,94,0.75)] transition-colors hover:bg-accent-400 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        {joined ? "You're on the list" : APP_COPY.primary}
      </a>
      <a
        href="#story"
        className="flex min-h-[56px] items-center justify-center gap-2 rounded-full border border-white/20 px-7 text-[16px] font-semibold text-white/90 transition-colors hover:bg-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400"
      >
        {APP_COPY.secondary}
        <ArrowDown className="h-4 w-4" aria-hidden />
      </a>
    </div>
  );
}
