import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AuctionCreate } from "@/components/auction/AuctionCreate";

// Setting up a player auction. Kept out of search: /auction is the page people find, and it links here.
export const metadata: Metadata = {
  title: "Start a player auction",
  description: "Set up a live cricket player auction in a few minutes: teams with a purse each, your players, bid steps and a clock. Free on TapTurf.",
  robots: { index: false, follow: true },
};

export default function NewAuctionPage() {
  return (
    <article className="mx-auto max-w-2xl px-4 py-5 sm:px-6 md:py-10">
      <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1 text-[13px] text-primary-500">
        <Link href="/auction" className="hover:text-primary-900">
          Player auction
        </Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        <span className="truncate text-primary-700">New</span>
      </nav>
      <header className="mb-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent-600">Player auction</p>
        <h1 className="mt-1 font-display text-3xl leading-[1.05] tracking-tight text-primary-900 sm:text-4xl">Start a player auction</h1>
        <p className="mt-2 text-[16px] leading-relaxed text-primary-600">Teams, purses and your player list, then one link for the hall&apos;s big screen and one for every team owner&apos;s phone. Free, and nobody needs an app.</p>
      </header>
      <AuctionCreate />
    </article>
  );
}
