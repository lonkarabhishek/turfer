import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Tally5, Trophy } from "lucide-react";
import { LiveBrowse } from "@/components/live/LiveBrowse";
import { LIVE_PAGE as W } from "@/lib/live/browse";

/**
 * /live: live scores, tournaments and results for anyone to browse (the
 * site owner, 30 Nov 2026). Only what its host made public
 * (lib/live/visibility.ts). The page itself is static: its lists are read
 * in the browser from GET /api/live/browse, one copy everyone shares, so
 * a view is not a database read and nothing here is prerendered from the
 * database.
 *
 * Not in search for now (noindex, follow) and not in the sitemap: the
 * title, the description and whether Google lists the page are the site
 * owner's to approve.
 */
const TITLE = "Live Scores and Tournaments";
const DESCRIPTION = "Live scores for cricket, football, badminton and more, with tournaments and the latest results from matches scored on TapTurf.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: W.path },
  robots: { index: false, follow: true },
};

const START = [
  { ...W.startMatch, Icon: Activity },
  { ...W.startBoard, Icon: Tally5 },
  { ...W.startTournament, Icon: Trophy },
];

export default function LivePage() {
  return (
    <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6 md:py-14">
      <header className="mb-8">
        <h1 className="font-display text-3xl leading-[1.05] tracking-tight text-primary-900 sm:text-4xl md:text-5xl">{W.heading}</h1>
        <p className="mt-3 text-[17px] leading-relaxed text-primary-600">{W.intro}</p>
      </header>

      <LiveBrowse />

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
