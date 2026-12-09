import type { Metadata } from "next";
import Link from "next/link";
import { Gavel, Info } from "lucide-react";
import { AuctionsBrowse } from "@/components/auction/AuctionsBrowse";
import { AUCTIONS_PAGE as W } from "@/lib/auction/browse";

/**
 * /auctions: player auctions for anyone to browse (the site owner,
 * 10 Dec 2026: "an auction page where we have auctions like the live
 * scorers"). Everything its organiser keeps public
 * (lib/auction/browse.ts). The page itself is static: its lists are read
 * in the browser from GET /api/auction/browse, one copy everyone shares,
 * so a view is not a database read and nothing here is prerendered from
 * the database.
 *
 * Out of search and out of the sitemap until the site owner says
 * otherwise: "noindex, follow", as /live first was. The title and the
 * description are his to change. An auction's own page stays out of
 * search either way.
 */
const TITLE = "Player Auctions";
const DESCRIPTION = "Cricket player auctions run on TapTurf: live now, coming up and just finished.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: W.path },
  robots: { index: false, follow: true },
};

const START = [
  { ...W.start, Icon: Gavel },
  { ...W.how, Icon: Info },
];

export default function AuctionsPage() {
  return (
    <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6 md:py-14">
      <header className="mb-8">
        <h1 className="font-display text-3xl leading-[1.05] tracking-tight text-primary-900 sm:text-4xl md:text-5xl">{W.heading}</h1>
        <p className="mt-3 text-[17px] leading-relaxed text-primary-600">{W.intro}</p>
      </header>

      <AuctionsBrowse />

      <section className="section-divider" aria-labelledby="auctions-start">
        <h2 id="auctions-start" className="font-display text-[22px] font-bold text-primary-900">
          {W.startTitle}
        </h2>
        <p className="mb-4 mt-1 text-[15px] leading-relaxed text-primary-600">{W.startLine}</p>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {START.map(({ label, href, Icon }) => (
            <li key={href}>
              <Link href={href} className="flex min-h-[52px] items-center gap-2 rounded-2xl border border-primary-200 bg-white px-4 py-3 text-[15px] font-semibold text-primary-900 hover:border-primary-300 focus-neon">
                <Icon className="h-5 w-5 shrink-0 text-accent-600" aria-hidden />
                <span className="min-w-0">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
