import type { Metadata } from "next";
import { OG_BASE, ROBOTS_INDEX, SITE_URL, TWITTER_CARD } from "@/lib/seo/defaults";
import { readAppState } from "@/lib/appWaitlist/state.server";
import { AppPageView } from "@/components/app/AppPageView";

// /app: the TapTurf app's coming-soon page and waitlist (the site owner, 11 Dec 2026; lib/appWaitlist/waitlist.ts has
// every word and rule). Static, built again every five minutes for its counts (real ones, from readAppState: never
// typed in). It promises no date and never says the app can be had today; once the admin sets a store's link, that
// platform's "Coming soon" becomes the store's own link. No screenshot of the app is shown: the pictures are
// drawings (components/app/AppArt.tsx). The waitlist itself is the client part (components/app/WaitlistForm.tsx).

export const revalidate = 300;

const TITLE = "The TapTurf App: Coming Soon to iPhone and Android";
const DESCRIPTION = "The TapTurf app is coming to iPhone and Android: turfs near you, games to host and join, live scores, tournaments, player auctions and free match day tools. Join the waitlist.";
const IMAGE = { url: `${SITE_URL}/api/og/app`, width: 1200, height: 630, alt: "The TapTurf app: your game, your turf, your app. Coming soon." };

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
