import type { Metadata } from "next";
import { AuctionHome } from "@/components/auction/AuctionHome";
import { AUCTION_DESCRIPTION, AUCTION_TITLE, auctionJsonLd } from "@/lib/auction/home";
import { DEFAULT_OG_IMAGE, OG_BASE, ROBOTS_INDEX, TWITTER_CARD } from "@/lib/seo/defaults";
import { jsonLdHtml } from "@/lib/seo/jsonLd";

// The player auction's front door: what it is, and where to start one. The title, the description, the questions
// and the structured data are lib/auction/home.ts (the site owner asked for this page's SEO on 7 Dec 2026; the head
// text is his to approve before it goes live). An auction's own pages stay out of search.
export const metadata: Metadata = {
  title: AUCTION_TITLE,
  description: AUCTION_DESCRIPTION,
  alternates: { canonical: "/auction" },
  robots: ROBOTS_INDEX,
  openGraph: { ...OG_BASE, title: `${AUCTION_TITLE} | TapTurf`, description: AUCTION_DESCRIPTION, url: "/auction", images: [DEFAULT_OG_IMAGE] },
  twitter: TWITTER_CARD,
};

export default function AuctionHomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(auctionJsonLd()) }} />
      <AuctionHome />
    </>
  );
}
