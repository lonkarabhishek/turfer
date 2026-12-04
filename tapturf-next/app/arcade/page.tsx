import type { Metadata } from "next";
import Link from "next/link";
import { Gamepad2 } from "lucide-react";
import { ARCADE_BASE, ARCADE_DESCRIPTION, ARCADE_GAMES, ARCADE_TITLE } from "@/lib/arcade/games";
import { DEFAULT_OG_IMAGE, OG_BASE, ROBOTS_INDEX, TWITTER_CARD } from "@/lib/seo/defaults";

export const metadata: Metadata = {
  title: { absolute: ARCADE_TITLE },
  description: ARCADE_DESCRIPTION,
  alternates: { canonical: ARCADE_BASE },
  robots: ROBOTS_INDEX,
  openGraph: { ...OG_BASE, title: ARCADE_TITLE, description: ARCADE_DESCRIPTION, url: ARCADE_BASE, images: [DEFAULT_OG_IMAGE] },
  twitter: TWITTER_CARD,
};

export default function ArcadeHub() {
  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 py-8 md:py-14">
      <header className="mb-8">
        <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-accent-600">Free</p>
        <h1 className="font-display tracking-tight text-primary-900 text-3xl sm:text-4xl md:text-5xl leading-[1.05] mt-2">TapTurf Arcade</h1>
        <p className="mt-3 text-[17px] text-primary-600 leading-relaxed">Quick, silly games from the gully. Free, in your browser, nothing to install.</p>
      </header>
      <ul className="grid sm:grid-cols-2 gap-3 sm:gap-4">
        {ARCADE_GAMES.map((g) => (
          <li key={g.slug}>
            <Link href={`/arcade/${g.slug}`} className="press-tight flex items-start gap-3 rounded-2xl border border-primary-200 bg-white p-4 shadow-soft hover:border-accent-400">
              <span className="mt-0.5 inline-flex w-11 h-11 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-700">
                <Gamepad2 className="w-5 h-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-[17px] font-bold text-primary-900 leading-tight">{g.name}</span>
                <span className="block mt-1 text-[14px] text-primary-600 leading-snug">{g.tagline}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
