"use client";

import { ArrowDown, Smartphone } from "lucide-react";
import { gaEvent } from "@/lib/analytics/ga";
import { APP_COPY } from "@/lib/appWaitlist/waitlist";
import { sendStep, useDevice, useHydrated } from "./useAppWaitlist";

/**
 * The hero's buttons (the site owner, 19 Dec 2026: "take waitlist for only
 * android not apple / For apple just give them the link"). First the App
 * Store's own link for an iPhone; then, while Android has no store link,
 * "On Android? Join the waitlist", which goes to the waitlist on the same
 * page (and is one step of the funnel's count). Once Android has a link it
 * is that store's link too. Under them a plain link to the story. All are
 * plain links, so they work before the page's script does. Someone already
 * on Android's list is told so instead of being asked again.
 */
const STORE = "flex min-h-[56px] items-center justify-center gap-2.5 whitespace-nowrap rounded-full bg-white px-6 text-[16px] font-bold text-[#111113] shadow-[0_14px_50px_-12px_rgba(255,255,255,0.45)] transition-colors hover:bg-white/90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400";

export function HeroCtas({ ios, android }: { ios: string; android: string | null }) {
  const device = useDevice();
  const joined = useHydrated() && device.joined && device.platform !== "ios";
  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <a href={ios} rel="noopener" onClick={() => gaEvent("app_store_open", { platform: "ios", place: "hero" })} data-app-store="ios" className={STORE}>
          <Smartphone className="h-5 w-5" aria-hidden />
          {APP_COPY.iosGet}
        </a>
        {android ? (
          <a href={android} rel="noopener" onClick={() => gaEvent("app_store_open", { platform: "android", place: "hero" })} data-app-store="android" className={STORE}>
            <Smartphone className="h-5 w-5" aria-hidden />
            {APP_COPY.androidGet}
          </a>
        ) : (
          <a
            href="#join"
            onClick={() => sendStep("cta")}
            data-app-cta
            className="flex min-h-[56px] items-center justify-center whitespace-nowrap rounded-full bg-accent-500 px-6 text-[16px] font-bold text-white shadow-[0_14px_50px_-12px_rgba(34,197,94,0.75)] transition-colors hover:bg-accent-400 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {joined ? APP_COPY.primaryJoined : APP_COPY.primary}
          </a>
        )}
      </div>
      <a href="#story" className="mt-2 inline-flex min-h-[44px] items-center gap-2 text-[15px] font-semibold text-white/75 underline decoration-white/25 underline-offset-4 transition-colors hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400">
        {APP_COPY.secondary}
        <ArrowDown className="h-4 w-4" aria-hidden />
      </a>
    </div>
  );
}
