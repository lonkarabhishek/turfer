import type { Metadata } from "next";
import { OG_BASE, ROBOTS_INDEX, SITE_URL, TWITTER_CARD } from "@/lib/seo/defaults";
import { readAppState } from "@/lib/appWaitlist/state.server";
import { AppPageView } from "@/components/app/AppPageView";

// /app: the TapTurf app's page and waitlist (the site owner, 11 Dec 2026; lib/appWaitlist/waitlist.ts has every word
// and rule). Static, built again every five minutes for its counts (real ones, from readAppState: never typed in).
// Since 19 Dec 2026 the iPhone app is out: the page gives an iPhone the App Store's link and the waitlist is
// Android's alone (his words that day: "take waitlist for only android not apple / For apple just give them the
// link"). It promises no date for Android; once the admin sets Google Play's link, Android's "Coming soon" becomes
// that link. The screens shown are the ones he supplied (lib/appWaitlist/shots.ts). The waitlist itself is the
// client part (components/app/WaitlistForm.tsx).
// The title, description and share image say the same since his word of 19 Dec 2026 ("Yes to both", of the title
// "The TapTurf App: Now on iPhone, Coming Soon to Android"); a head changes only on his word.

export const revalidate = 300;

const TITLE = "The TapTurf App: Now on iPhone, Coming Soon to Android";
const DESCRIPTION = "The TapTurf app is on the App Store for iPhone and coming soon to Android: turfs near you, games to host and join, live scores, tournaments, player auctions and free match day tools. Get it for iPhone or join the Android waitlist.";
const IMAGE = { url: `${SITE_URL}/api/og/app`, width: 1200, height: 630, alt: "The TapTurf app: your game, your turf, your app. Now on iPhone, coming soon to Android." };

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/app" },
  robots: ROBOTS_INDEX,
  openGraph: { ...OG_BASE, title: TITLE, description: DESCRIPTION, url: `${SITE_URL}/app`, images: [IMAGE] },
  twitter: { ...TWITTER_CARD, title: TITLE, description: DESCRIPTION, images: [IMAGE.url] },
};

export default async function AppPage() {
  return <AppPageView state={await readAppState()} />;
}
