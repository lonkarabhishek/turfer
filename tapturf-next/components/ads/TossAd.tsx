import Link from "next/link";
import { AD_COPY, adsMode, adsPrepaintJs } from "@/lib/ads";
import { TossAdUnit } from "./TossAdUnit";

/**
 * The Cricket Toss page's one ad (lib/ads.ts): under the tool, well clear
 * of its buttons, with the word "Advertisement" over it. With the switch
 * off (NEXT_PUBLIC_ADS is not "toss") this renders nothing and the page is
 * exactly as it was.
 *
 * Its place is kept so nothing moves: the slot has the unit's own size in
 * CSS (app/globals.css .toss-ad), and is shown from the first paint only
 * to a browser that already tapped Accept on the cookie banner (the small
 * inline script before it reads that one cookie and sets an attribute on
 * <html>). Everyone else has no slot at all, and no request to Google is
 * made for them. It sits outside the toss itself, so a flip never touches
 * it: the ad is asked for once a page load (TossAdUnit).
 *
 * Never sticky, never over the page, never between the coin and its
 * buttons. data-nosnippet: its words are not the page's.
 */
export function TossAd() {
  if (adsMode() !== "toss") return null;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: adsPrepaintJs() }} />
      <aside className="toss-ad" aria-label={AD_COPY.label} data-nosnippet>
        <p className="toss-ad-label">{AD_COPY.label}</p>
        <div className="toss-ad-frame">
          <TossAdUnit />
          <p className="toss-ad-house">
            {AD_COPY.houseLead}{" "}
            <Link href={AD_COPY.houseHref} className="font-semibold text-accent-700 hover:underline">
              {AD_COPY.houseLink}
            </Link>
          </p>
        </div>
      </aside>
    </>
  );
}
