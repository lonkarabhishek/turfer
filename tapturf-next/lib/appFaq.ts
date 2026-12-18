/**
 * What the website says about the TapTurf app where turfs are claimed and
 * where questions about turfs are answered (the site owner, 19 Dec 2026,
 * the day the iPhone app went on the App Store: "for claiming turfs in the
 * web, add that Claim turfs now, so that it will be available on the app /
 * Also everywhere in faqs mention that").
 *
 * Both are true of the app's own code, read on 19 Dec 2026 (the tapturf-app
 * repository): its Turfs tab, search and turf screen show claimed turfs
 * only (his rule there of 16 Dec 2026: "in the turfs section on the app,
 * only show which are claimed"), and a turf is claimed on tapturf.in/my.
 * Change these words when the Android app is out, and if the app ever
 * lists every turf.
 *
 * Pure, no imports (it is read by tests of several folders).
 */

/** One line for every place a turf's owner is asked to claim its page. */
export const CLAIM_APP_LINE = "Claim your turf now so it shows in the TapTurf app. The app lists only claimed turfs.";

/** One question for the FAQs about finding a turf. Its page's FAQPage JSON-LD carries the same words. */
export const APP_FAQ: { q: string; a: string } = {
  q: "Is there a TapTurf app?",
  a: "Yes. The TapTurf app is on the App Store for iPhone, and Android is on the way: tapturf.in/app has the link and the Android waitlist. The app lists only turfs their owners have claimed. If you run a turf, claim its page now on myTapturf (tapturf.in/my), free, so it shows in the app.",
};
