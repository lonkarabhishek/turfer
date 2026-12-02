/**
 * Ads on TapTurf: one experiment (the site owner, 1 Dec 2026: "let's start
 * our first monetization experiment on TapTurf using Google AdSense. For
 * now, only monetize the Cricket Toss page ... one responsive display ad
 * below the main toss functionality ... Reserve space for the ad ... No
 * intrusive ads, sticky ads or fullscreen ads ... Add a feature flag").
 *
 * What there is: one AdSense display unit on /tools/cricket-toss, under
 * the tool (components/ads/TossAd.tsx). Nothing else on the site loads
 * Google's ad script or places a unit.
 *
 * The rule it lives under is the cookie banner's: no third-party script
 * before Accept. So the script is never in the server HTML; the browser
 * adds it once, on that page only, after Accept (lib/analytics/ads.ts
 * startAds). Two things that load nothing say whose site this is: the
 * <meta name="google-adsense-account"> tag in the root layout and
 * public/ads.txt.
 *
 * The switch is NEXT_PUBLIC_ADS, read when the site is built: "toss" turns
 * the Cricket Toss unit on, anything else (or nothing) is off, and off
 * means the page is exactly as it was: no slot, no script, no request.
 * Changing it takes a new deploy. It is set in .env.production (committed,
 * public build settings only, never a secret; on since 2 Dec 2026, the
 * site owner: "Turn the add on"); a variable of the same name in Vercel
 * wins over that file.
 *
 * Pure: no imports (npm run test:consent, lib/ads.test.ts).
 */

/** The owner's AdSense publisher id. */
export const ADSENSE_CLIENT = "ca-pub-4556049898419830";

/** The loader, exactly as AdSense gave it: async, crossorigin anonymous, this src. */
export const ADSENSE_SRC = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;

/** The <meta> that tells AdSense whose site this is. It loads nothing. */
export const ADSENSE_META_NAME = "google-adsense-account";

/** public/ads.txt's one line: Google may sell this site's ad space for this account, directly. */
export const ADS_TXT_LINE = `google.com, ${ADSENSE_CLIENT.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0`;

/** The one ad unit, as the AdSense account names it: "Tapturf - Cricket Toss". */
export const TOSS_AD_SLOT = "5699668678";

/** The one page an ad may show on. */
export const TOSS_AD_PATH = "/tools/cricket-toss";

export type AdsMode = "off" | "toss";

/** What the switch says. Only the exact word "toss" turns anything on. */
export function adsMode(value: string | undefined = process.env.NEXT_PUBLIC_ADS): AdsMode {
  return value === "toss" ? "toss" : "off";
}

/** Whether the ad script may load on this page (a pathname): only the Cricket Toss page, only with the switch on. */
export function adsAllowedOn(path: string | null | undefined, mode: AdsMode = adsMode()): boolean {
  if (mode !== "toss" || typeof path !== "string") return false;
  const p = path.split(/[?#]/)[0].toLowerCase().replace(/\/+$/, "");
  return p === TOSS_AD_PATH;
}

/**
 * The unit's size, fixed per screen width so its place can be kept before
 * it loads and nothing moves when it does (app/globals.css .toss-ad-unit
 * has the same numbers): a 320 by 100 banner, and 728 by 90 from 800 px.
 * AdSense's responsive code allows exactly this: the size set in CSS, and
 * no data-ad-format on the unit.
 */
export const TOSS_AD_SIZES = [
  { from: 0, width: 320, height: 100 },
  { from: 800, width: 728, height: 90 },
] as const;

/**
 * The cookie banner's cookie and the version of Accept that covers ads: lib/consent.ts CONSENT_COOKIE and
 * CONSENT_VERSION, written here again because that file is the browser's (it has a React hook) and the slot is
 * drawn on the server. lib/ads.test.ts fails if the two ever differ.
 */
export const ADS_CONSENT = { cookie: "tt_consent", version: 2 } as const;

/** <html data-tt-ads="1">: Accept is on, so the slot's place is kept from the first paint. */
export const ADS_ATTR = "ttAds";

/**
 * Runs before the slot is painted (an inline script right before it, on
 * the Cricket Toss page only, and only with the switch on): if this
 * browser's cookie says Accept at the version given and Global Privacy
 * Control is not on, the slot's place is kept from the first paint, so
 * the ad never pushes the page down. It reads one cookie and sets one
 * attribute: no request, nothing stored.
 */
export function adsPrepaintJs(cookieName: string = ADS_CONSENT.cookie, version: number = ADS_CONSENT.version): string {
  return `try{if(document.cookie.split(";").some(function(c){return c.trim()==="${cookieName}=accepted.v${version}"})&&!navigator.globalPrivacyControl){document.documentElement.dataset.${ADS_ATTR}="1"}}catch(e){}`;
}

export const AD_COPY = {
  /** The small word over the unit, so nobody takes it for part of the tool. */
  label: "Advertisement",
  /** In the slot when there is no ad to show (none came back, or the ad script was blocked). */
  houseLead: "Scoring the match too?",
  houseLink: "Try the free Live Cricket Scorer",
  houseHref: "/tools/cricket-live-scorer",
} as const;
