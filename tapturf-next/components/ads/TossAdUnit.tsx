"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ADS_ATTR, ADSENSE_CLIENT, TOSS_AD_SLOT } from "@/lib/ads";
import { startAds } from "@/lib/analytics/ads";
import { useConsent } from "@/lib/consent";
import { tossPageCount } from "@/lib/tools/tossPage";

/**
 * The unit inside the Cricket Toss page's ad slot (TossAd.tsx). After
 * Accept: the ad script is added to the page (once, lib/analytics/ads.ts)
 * and the unit is asked to fill exactly once for this page load. A flip, a
 * new toss or any other change on the page never asks again: this
 * component is not part of the toss and holds no state of it. Without
 * Accept, or after a Reject, the slot is hidden and nothing is asked.
 * When the script cannot be fetched (an ad blocker) the slot shows its own
 * small line instead of an empty box.
 */
export function TossAdUnit() {
  const consent = useConsent();
  const pathname = usePathname();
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
    if (!startAds(pathname, () => setBlocked(true)) || asked.current) return;
    asked.current = true;
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] };
      (w.adsbygoogle = w.adsbygoogle || []).push({});
      tossPageCount("ad");
    } catch {
      // The slot keeps its place; nothing else to do.
    }
  }, [consent, pathname]);

  return (
    <ins
      className="adsbygoogle toss-ad-unit"
      style={{ display: "block" }}
      data-ad-client={ADSENSE_CLIENT}
      data-ad-slot={TOSS_AD_SLOT}
      data-ad-status={blocked ? "unfilled" : undefined}
      suppressHydrationWarning
    />
  );
}
