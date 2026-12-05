import { adsAllowedOn, ADSENSE_SRC } from "../ads";
import { analyticsAllowed } from "../consent";

/**
 * Google AdSense's loader, only after the visitor taps Accept on the
 * cookie banner (lib/consent.ts), as Google Analytics is (ga.ts), and only
 * on the pages lib/ads.ts allows (the Cricket Toss page and an auction's
 * public page, each with its switch on). Before that no request goes to Google's ad servers: the script is
 * not in the server HTML, and startAds() adds it to the page once, exactly
 * as AdSense gave it (async, crossorigin anonymous, lib/ads.ts
 * ADSENSE_SRC). Production only.
 *
 * A script cannot be taken off a page once it has run. So after a Reject
 * (lib/consent.ts forgetTracking) what can be stopped is: the script is
 * told to ask for no more ads (AdSense's own pauseAdRequests) and none
 * personalised, its cookies are deleted, and no later page load brings it
 * back. An ad already drawn stays until the next page load; the slot's
 * component hides it (components/ads/TossAd.tsx, AuctionAd.tsx). A new Accept lifts the
 * pause without a second script.
 *
 * This file never places a unit and never calls adsbygoogle.push: each
 * page's one unit and its one push are that slot's own.
 */

type AdsFlags = { pauseAdRequests?: number; requestNonPersonalizedAds?: number };
type AdsWindow = Window & { adsbygoogle?: AdsFlags };

let loaded = false;
let failed = false;

/** Tell the script on this page to stop asking for ads, or to carry on. AdSense reads both flags off window.adsbygoogle. */
function hold(on: boolean): void {
  const w = window as unknown as AdsWindow;
  // The array the script itself starts from when it has not run yet: only flags are set, nothing is pushed.
  const ads = (w.adsbygoogle = w.adsbygoogle || ([] as unknown as AdsFlags));
  ads.pauseAdRequests = on ? 1 : 0;
  ads.requestNonPersonalizedAds = on ? 1 : 0;
}

/**
 * Load the ad script (once) on this page; false when there is no consent,
 * this is not production, or `path` is not a page ads load on. A false
 * after it has loaded also pauses it. onFail: the script could not be
 * fetched (an ad blocker, no network), now or earlier on this page.
 */
export function startAds(path: string | null | undefined, onFail?: () => void): boolean {
  if (typeof window === "undefined" || process.env.NODE_ENV !== "production") return false;
  try {
    if (!adsAllowedOn(path) || !analyticsAllowed()) {
      if (loaded) hold(true);
      return false;
    }
    if (failed) {
      onFail?.();
      return false;
    }
    if (loaded) {
      // Accepted again after a Reject: the script is here already.
      hold(false);
      return true;
    }
    loaded = true;
    const s = document.createElement("script");
    s.async = true;
    s.src = ADSENSE_SRC;
    s.crossOrigin = "anonymous";
    s.onerror = () => {
      failed = true;
      onFail?.();
    };
    document.head.appendChild(s);
    return true;
  } catch {
    return false;
  }
}
