import type { Metadata } from "next";
import { Watch } from "@/components/auction/Watch";
import { auctionMetadata, loadAuction } from "@/lib/auction/page";
import { auctionHost } from "@/lib/auction/server";

// An auction's page with its highlights video sheet open (the phone app's "Make a highlights video", the site owner,
// 24 Dec 2026: "When i opened the link it opened the link in the app back", "make sure that the button of highlight
// reel is clicked when going to the web"). /video/ is under no rule of the app's links (apple-app-site-association,
// the app's Android intent filters), so a phone keeps it in its browser, where the video is made; never redirect it to
// /auction/<code>, which the app claims. Otherwise the auction's own page (app/auction/[code]/page.tsx). User-made:
// never indexed, never in the sitemap, and never generateStaticParams here.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return auctionMetadata((await params).code, "Highlights video");
}

export default async function AuctionVideoPage({ params }: Props) {
  const { code } = await params;
  const got = await loadAuction(code);
  if ("instead" in got) return got.instead;
  const host = await auctionHost(code);
  return <Watch key={code} initial={got.auction} serverNow={got.serverNow} host={host.host} openVideo />;
}
