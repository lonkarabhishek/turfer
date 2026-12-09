import type { Metadata } from "next";
import { Watch } from "@/components/auction/Watch";
import { auctionMetadata, loadAuction } from "@/lib/auction/page";
import { auctionHost } from "@/lib/auction/server";

// One of an auction's pages (lib/auction/types.ts has the flow). Each open is one function call; the data
// comes from the shared copy (lib/auction/server.ts), so a page view is not a database read. User-made:
// never indexed, never in the sitemap, and never generateStaticParams here.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return auctionMetadata((await params).code, "Live auction");
}

export default async function AuctionPage({ params }: Props) {
  const { code } = await params;
  const got = await loadAuction(code);
  if ("instead" in got) return got.instead;
  // Who organises it, when that can be said (lib/auction/host.ts): from the shared copy, so not a read per view. Body only, never the head.
  const host = await auctionHost(code);
  return <Watch key={code} initial={got.auction} serverNow={got.serverNow} host={host.host} />;
}
