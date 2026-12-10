import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Tally5, Trophy } from "lucide-react";
import { LiveBrowse } from "@/components/live/LiveBrowse";
import { LIVE_PAGE as W } from "@/lib/live/browse";
import { DEFAULT_OG_IMAGE, OG_BASE, ROBOTS_INDEX, SITE_URL, TWITTER_CARD } from "@/lib/seo/defaults";

/**
 * /live: live scores, tournaments and results for anyone to browse (the
 * site owner, 30 Nov 2026). Everything its host did not make private
 * (lib/live/visibility.ts) and TapTurf did not take off
 * (/admin/live, /admin/tournaments). The page itself is static: its lists are read
 * in the browser from GET /api/live/browse, one copy everyone shares, so
 * a view is not a database read and nothing here is prerendered from the
 * database.
 *
 * In search and in the sitemap: asked "Should Google index /live?", the
 * site owner answered yes (30 Nov 2026). The title and the description
 * are his to change. A score's own page (/live/<code>) and a
 * tournament's stay out of search, as the privacy page says.
 */
const TITLE = "Live Scores and Tournaments";
const DESCRIPTION = "Live scores for cricket, football, badminton and more, with tournaments and the latest results from matches scored on TapTurf.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: W.path },
  robots: ROBOTS_INDEX,
  twitter: TWITTER_CARD,
  openGraph: {
    ...OG_BASE,
    images: [DEFAULT_OG_IMAGE],
    title: `${TITLE} | TapTurf`,
    description: DESCRIPTION,
    url: `${SITE_URL}${W.path}`,
  },
};

const START = [
  { ...W.startMatch, Icon: Activity },
  { ...W.startBoard, Icon: Tally5 },
  { ...W.startTournament, Icon: Trophy },
];

export default function LivePage() {
  return (
    <section className="mx-auto max-w-3xl px-4 py-4 sm:px-6 md:py-10">
      {/* The scores first (the site owner, 10 Dec 2026: "show the most viewable content first then the rest below on every
          screen"): the title is one line, and what the page is comes after the list, with how to score your own. */}
      <header className="mb-4">
        <h1 className="font-display text-[26px] leading-tight tracking-tight text-primary-900 sm:text-4xl">{W.heading}</h1>
      </header>

      <LiveBrowse />

      <p className="mt-8 text-[15px] leading-relaxed text-primary-600">{W.intro}</p>

      <p className="mt-3 text-[15px] leading-relaxed text-primary-600">
        Looking for a player auction?{" "}
        <Link href="/auctions" prefetch={false} className="font-semibold text-accent-700 hover:underline">
          See auctions on TapTurf
        </Link>
      </p>

      <section className="section-divider" aria-labelledby="live-start">
        <h2 id="live-start" className="font-display text-[22px] font-bold text-primary-900">
          {W.startTitle}
        </h2>
        <p className="mb-4 mt-1 text-[15px] leading-relaxed text-primary-600">{W.startLine}</p>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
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
