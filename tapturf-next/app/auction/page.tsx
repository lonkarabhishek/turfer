import type { Metadata } from "next";
import { AuctionHome } from "@/components/auction/AuctionHome";

// The player auction's front door: what it is, and where to start one. The title and description are
// the site owner's to approve before this page goes live (new page, so new head text).
const TITLE = "Cricket Player Auction: Run a Live Auction Free";
const DESCRIPTION = "Run a live player auction for your cricket tournament: teams with a purse each, bids from the room or from owners' phones, a big screen for the hall, and final squads to share. Free on TapTurf.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/auction" },
  openGraph: { title: `${TITLE} | TapTurf`, description: DESCRIPTION, url: "/auction", siteName: "TapTurf", locale: "en_IN", type: "website", images: [{ url: "/og-logo.png", width: 1200, height: 630, alt: "TapTurf" }] },
};

export default function AuctionHomePage() {
  return <AuctionHome />;
}
