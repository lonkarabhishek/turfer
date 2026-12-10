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

export default function AuctionsPage() {
  return (
    <section className="mx-auto max-w-5xl px-4 py-4 sm:px-6 md:py-8">
      {/* The list first (the site owner, 10 Dec 2026: "put the list up and everything else down ... show the most viewable
          content first then the rest below on every screen"): the title is one line with the way to start one beside it,
          and what the page is and how an auction works come after the list. */}
      <header className="mb-4 flex items-center justify-between gap-3">
        <h1 className="min-w-0 font-display text-[26px] leading-tight tracking-tight text-primary-900 sm:text-4xl">{W.heading}</h1>
        <Link
          href={W.start.href}
          aria-label={W.start.label}
          className="press-tight inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-primary-900 px-4 text-[14px] font-bold text-white hover:bg-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2"
        >
          <Gavel className="h-4 w-4 text-amber-300" aria-hidden />
          <span className="sm:hidden">{W.startShort}</span>
          <span className="hidden sm:inline">{W.start.label}</span>
        </Link>
      </header>

      <AuctionsBrowse />

      <aside aria-labelledby="auctions-about" className="relative mt-10 overflow-hidden rounded-3xl bg-primary-900 px-5 py-7 text-white shadow-elevated sm:px-8 sm:py-9">
        {/* A gavel, large and faint, behind the words: decoration only. */}
        <Gavel className="pointer-events-none absolute -right-6 -top-6 h-44 w-44 rotate-12 text-white/5 sm:h-60 sm:w-60" aria-hidden />
        <div className="relative max-w-2xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[12px] font-bold uppercase tracking-wide text-amber-300">
            <Gavel className="h-3.5 w-3.5" aria-hidden />
            {W.kicker}
          </p>
          <h2 id="auctions-about" className="mt-3 font-display text-2xl leading-tight tracking-tight sm:text-3xl">
            {W.aboutTitle}
          </h2>
          <p className="mt-2 text-[16px] leading-relaxed text-white/80">{W.intro}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href={W.start.href} className="press-tight inline-flex min-h-[48px] items-center gap-2 rounded-full bg-amber-400 px-5 text-[15px] font-bold text-primary-900 hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
              <Gavel className="h-4 w-4" aria-hidden />
              {W.start.label}
            </Link>
            <Link href={W.how.href} className="press-tight inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/25 px-5 text-[15px] font-bold text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
              <Info className="h-4 w-4" aria-hidden />
              {W.how.label}
            </Link>
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-white/65">{W.startLine}</p>
        </div>
      </aside>
    </section>
  );
}
