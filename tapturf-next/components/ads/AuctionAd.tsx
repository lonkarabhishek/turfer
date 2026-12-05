"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AD_COPY, ADS_ATTR, ADSENSE_CLIENT, AUCTION_AD_SLOT, adOn } from "@/lib/ads";
import { startAds } from "@/lib/analytics/ads";
import { useConsent } from "@/lib/consent";

/**
 * The one ad on an auction's public page (lib/ads.ts; the site owner,
 * 5 Dec 2026: "Can we also add our ad to the live auction page. No
 * distractions or accidental clicks at the very bottom"). It is the last
 * thing on the page, after the teams, the players and the results, with
 * the word "Advertisement" over it and room on every side, so nothing
 * anyone taps during an auction is near it. Never sticky, never over the
 * page. It is on /auction/<code> only: the team owners' bidding page, the
 * organiser's desk, the big screen and the registration form have none.
 *
 * With the switch off (NEXT_PUBLIC_ADS does not name "auction") this
 * renders nothing. With it on, the slot exists only for a browser that
 * tapped Accept on the cookie banner; for everyone else there is no slot
 * and no request to Google. Even then nothing of Google loads while the
 * auction is being watched: the ad script is added only when the foot of
 * the page comes near the screen, and the unit is asked to fill once for
 * the page load. The live updates above never touch it. Its place has the
 * unit's own size (app/globals.css .auction-ad), and being last on the
 * page it can move nothing when it arrives.
 */
export function AuctionAd() {
  if (!adOn("auction")) return null;
  return <AuctionAdSlot />;
}

/** How near the screen the foot of the page must come before anything of Google is loaded. */
const NEAR = "600px 0px";

function AuctionAdSlot() {
  const consent = useConsent();
  const pathname = usePathname();
  const slot = useRef<HTMLElement>(null);
  const asked = useRef(false);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    // "unknown" is the hydration pass: the real answer follows at once.
    if (consent === "unknown") return;
    const root = document.documentElement;
    if (consent !== "granted") {
      delete root.dataset[ADS_ATTR];
      // Tells the script, if it is on the page, to ask for nothing more.
      startAds(null);
      return;
    }
    root.dataset[ADS_ATTR] = "1";
    if (asked.current) {
      // Accepted again after a Reject: the script is here already, and is told it may carry on.
      startAds(pathname);
      return;
    }
    const ask = () => {
      if (!startAds(pathname, () => setBlocked(true)) || asked.current) return;
      asked.current = true;
      try {
        const w = window as unknown as { adsbygoogle?: unknown[] };
        (w.adsbygoogle = w.adsbygoogle || []).push({});
      } catch {
        // The slot keeps its place; nothing else to do.
      }
    };
    const el = slot.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      ask();
      return;
    }
    const io = new IntersectionObserver(
      (seen) => {
        if (!seen.some((s) => s.isIntersecting)) return;
        io.disconnect();
        ask();
      },
      { rootMargin: NEAR },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [consent, pathname]);

  return (
    <aside ref={slot} className="auction-ad" aria-label={AD_COPY.label} data-nosnippet>
      <p className="auction-ad-label">{AD_COPY.label}</p>
      <div className="auction-ad-frame">
        <ins className="adsbygoogle auction-ad-unit" style={{ display: "block" }} data-ad-client={ADSENSE_CLIENT} data-ad-slot={AUCTION_AD_SLOT} data-ad-status={blocked ? "unfilled" : undefined} suppressHydrationWarning />
        <p className="auction-ad-house">
          {AD_COPY.houseLead}{" "}
          <Link href={AD_COPY.houseHref} prefetch={false} className="font-semibold text-white underline underline-offset-4">
            {AD_COPY.houseLink}
          </Link>
        </p>
      </div>
    </aside>
  );
}
