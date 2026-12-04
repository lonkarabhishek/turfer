import type { Metadata } from "next";
import { Watch } from "@/components/auction/Watch";
import { auctionMetadata, loadAuction } from "@/lib/auction/page";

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
  return <Watch key={code} initial={got.auction} serverNow={got.serverNow} />;
}
