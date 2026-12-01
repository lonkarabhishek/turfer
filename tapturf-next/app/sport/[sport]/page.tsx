import type { Metadata } from "next";
import { scorerForSport } from "@/lib/tools/sportBoards";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, LocateFixed } from "lucide-react";
import { getTurfsBySport } from "@/lib/queries/turfs";
import { getSportBandsForPage } from "@/lib/queries/sportBands";
import { SportTurfList } from "@/components/sport/SportTurfList";
import { ByCityLinks } from "@/components/sport/ByCityLinks";
import { sportCityLinks } from "@/lib/byCity";
import { MIN_TURFS_TO_INDEX } from "@/lib/sportCity";
import { getLiveCities } from "@/lib/queries/cities";
import { SPORT_PAGES, citySportHref, sportBySlug, sportVenues, venueWord, type SportPage } from "@/lib/sports";
import { CITY_IDS, isCity, isCitySlug, labelFor } from "@/lib/city";
import type { Turf } from "@/types/turf";
import { NoteInterest } from "@/components/analytics/VisitTracker";
import { plural } from "@/lib/home/format";
import { pricedCount, sportDescription, sportTitle } from "@/lib/seo/listingMeta";
import { DEFAULT_OG_IMAGE, OG_BASE, ROBOTS_NOINDEX_FOLLOW, TWITTER_CARD } from "@/lib/seo/defaults";
import { courtNearMeLink } from "@/lib/near/courtNearMe";
import { setListScope } from "@/lib/queries/listScope";
import { INDIA } from "@/lib/cache/listTags";

// A day (an hour until 10 Nov): every list post marks it stale
// (turf-data:india, lib/queries/listScope.ts), so its venues and counts
// follow the database within the list gap.
export const revalidate = 86400;

/**
 * Photo cards at the top: the sport's best rated venues across India, the
 * 24 the page always led with (SportTurfList's CARD_LIMIT; a city+sport
 * page leads with its own 24 the same way). The others are linked from
 * their cities' pages ("<Sport> turfs by city" under the cards), not from
 * here: until 3 Nov this page linked every one (/sport/box-cricket was
 * 8.4 MB of HTML with 3,098 turf links).
 */
const TOP_CARDS = 24;

// Pages list turfs from every city. One fetch per request, shared by
// generateMetadata and the page.
const turfsFor = cache((info: SportPage) => getTurfsBySport(info));

/**
 * Cities that have this sport, most venues first (ties by city size).
 * Grouped from the turfs themselves, so a city the database has and
 * lib/city.ts does not still gets its chip.
 */
function citiesFor(turfs: Turf[], sport: SportPage): { id: string; label: string; count: number; href: string }[] {
  const rank = new Map(CITY_IDS.map((id, i) => [id, i]));
  const counts = new Map<string, number>();
  for (const t of turfs) if (isCity(t.city)) counts.set(t.city, (counts.get(t.city) ?? 0) + 1);
  return [...counts.entries()]
    .flatMap(([id, count]) => {
      const href = citySportHref(id, sport.slug, count);
      return href ? [{ id, label: labelFor(id), count, href }] : [];
    })
    .sort((a, b) => b.count - a.count || (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
}

/**
 * Where the sport is played, for the title ("across N Cities"), the H1
 * ("in N cities across India") and the list heading ("in N cities"),
 * N counted live from the turfs themselves.
 * Three cities or fewer are named instead of counted, so a sport in two
 * cities never claims a number it does not have.
 */
function placeFor(cities: { label: string }[]) {
  const n = cities.length;
  if (n > 3) {
    return { title: `across ${n} Cities`, prose: `in ${n} cities across India`, short: `${n} cities` };
  }
  const names = cities.map((c) => c.label);
  const and = names.length <= 1 ? names[0] ?? "India" : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  const amp = names.length <= 1 ? names[0] ?? "India" : `${names.slice(0, -1).join(", ")} & ${names.at(-1)}`;
  return { title: `in ${amp}`, prose: `in ${and}`, short: and };
}

// Production builds render every sport page; previews and local builds
// render them on first visit instead of against the production database.
export async function generateStaticParams() {
  if (process.env.VERCEL_ENV !== "production") return [];
  return SPORT_PAGES.map((s) => ({ sport: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ sport: string }>;
}): Promise<Metadata> {
  setListScope(INDIA);
  const { sport } = await params;
  const info = sportBySlug(sport);
  if (!info) return { title: "Sport not found", robots: ROBOTS_NOINDEX_FOLLOW };

  const lower = info.name.toLowerCase();
  const word = venueWord(info, 1);
  const turfs = await turfsFor(info);
  const cities = citiesFor(turfs, info);
  // Counted from the rows: venues, cities (most first) and how many list prices.
  const facts = { sport: info, count: turfs.length, priced: pricedCount(turfs), cities: cities.map((c) => ({ label: c.label, count: c.count })) };
  const title = sportTitle(facts);
  const description = sportDescription(facts);
  return {
    title: { absolute: title },
    description,
    keywords: [`${lower} ${word}`, `${lower} ${word} near me`, `book ${lower} ${word}`, ...cities.flatMap((c) => [
      `${lower} ${word} ${c.label.toLowerCase()}`,
      `${lower} ${c.label.toLowerCase()}`,
      `book ${lower} ${c.label.toLowerCase()}`,
    ])].join(", "),
    openGraph: {
      ...OG_BASE,
      images: [DEFAULT_OG_IMAGE],
      title,
      description,
      url: `https://www.tapturf.in/sport/${info.slug}`,
    },
    twitter: TWITTER_CARD,
    alternates: { canonical: `https://www.tapturf.in/sport/${info.slug}` },
  };
}

export default async function SportPage({
  params,
}: {
  params: Promise<{ sport: string }>;
}) {
  setListScope(INDIA);
  const { sport } = await params;
  const info = sportBySlug(sport);
  if (!info) notFound();
  // This sport's own free scorer, linked once under the turfs.
  const scorer = scorerForSport(info.slug);

  const [turfs, bands, live] = await Promise.all([turfsFor(info), getSportBandsForPage(), getLiveCities()]);
  const perCity = citiesFor(turfs, info);
  // Each city's page for the sport where it is indexable, else the city's
  // own page where that is, else counted at the end: the venues the cards
  // leave out are each listed on a page linked from here (lib/byCity.ts).
  const byCity = sportCityLinks(perCity, info.slug, new Map(live.map((c) => [c.id, c.n])), MIN_TURFS_TO_INDEX);
  // Each of those cities' own page, /<city>, in the same order. A reserved
  // slug (a turfs.city of "blog") is never a city page: getLiveCities
  // leaves it out the same way.
  const cityPages = perCity.filter((c) => isCitySlug(c.id));
  const place = placeFor(perCity);
  // Badminton, pickleball and tennis: their near-me page, while they have venues.
  const nearMe = courtNearMeLink(info.slug, turfs.length);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <NoteInterest sports={[info.name]} />
      {/* Breadcrumb */}
      <nav className="flex items-center gap-1.5 text-sm text-primary-400 mb-8">
        <Link href="/" className="hover:text-primary-600 transition-colors">
          Home
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-cream-400" />
        <Link href="/turfs" className="hover:text-primary-600 transition-colors">
          Turfs
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-cream-400" />
        <span className="text-primary-700 font-medium">{info.name}</span>
      </nav>

      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-4 mb-3">
          <span className="text-5xl">{info.icon}</span>
          <div>
            <h1 className="text-[28px] md:text-[36px] text-primary-900 leading-tight font-display">
              {sportVenues(info)} {place.prose}
            </h1>
            <p className="text-[15px] text-primary-500 mt-1">
              {turfs.length} {info.name.toLowerCase()} {venueWord(info, turfs.length)}
              {perCity.length > 0 && (
                <> · {perCity.slice(0, 8).map((c) => `${c.count} in ${c.label}`).join(", ")}{perCity.length > 8 ? ` and ${plural(perCity.length - 8, "more city", "more cities")}` : ""}</>
              )}
            </p>
          </div>
        </div>
        <p className="text-[16px] text-primary-600 mt-4 max-w-2xl leading-relaxed">{info.blurb}</p>
        {nearMe && (
          <Link href={nearMe.href} className="mt-3 inline-flex items-center gap-1.5 text-[15px] font-semibold text-accent-600 hover:text-accent-700">
            <LocateFixed className="w-4 h-4" strokeWidth={2.25} />
            {nearMe.text}
          </Link>
        )}

        {/* By city: the "<sport> turfs/courts in <city>" pages. */}
        {perCity.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2">
            {perCity.map((c) => (
              <Link
                key={c.id}
                href={c.href}
                className="h-10 px-4 inline-flex items-center gap-1.5 rounded-full bg-accent-50 hover:bg-accent-100 text-[14px] font-medium text-accent-700"
              >
                {sportVenues(info)} in {c.label}
                <span className="text-accent-600/70 tabular-nums">{c.count}</span>
              </Link>
            ))}
          </div>
        )}

        {/* Other sports: crawlable links between the sport pages. */}
        <div className="mt-5 flex gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4 sm:mx-0 sm:px-0">
          {SPORT_PAGES.map((s) => (
            <Link
              key={s.slug}
              href={`/sport/${s.slug}`}
              aria-current={s.slug === info.slug ? "page" : undefined}
              className={`shrink-0 h-9 px-4 inline-flex items-center rounded-full text-[14px] font-medium transition-colors ${
                s.slug === info.slug
                  ? "bg-primary-900 text-white"
                  : "bg-primary-100 text-primary-900 hover:bg-primary-200"
              }`}
            >
              {s.name}
            </Link>
          ))}
        </div>
      </div>

      {/* The top 24 as cards, then every city with its count */}
      {turfs.length > 0 ? (
        <>
          <SportTurfList turfs={turfs.slice(0, TOP_CARDS)} venues={sportVenues(info).toLowerCase()} placeLabel={place.short} showCity sport={{ labels: info.labels }} bands={bands} />
          <ByCityLinks
            title={`${sportVenues(info)} by city`}
            sub={`Biggest first. Each city's page lists every ${info.name.toLowerCase()} ${venueWord(info, 1)} there.`}
            byCity={byCity}
            unit={[`${info.name.toLowerCase()} ${venueWord(info, 1)}`, `${info.name.toLowerCase()} ${venueWord(info, 2)}`]}
          />
        </>
      ) : (
        <div className="text-center py-20">
          <p className="text-5xl mb-4">{info.icon}</p>
          <p className="text-lg font-semibold text-primary-900">
            No {sportVenues(info).toLowerCase()} listed yet
          </p>
          <Link href="/turfs" className="mt-4 inline-flex text-[15px] text-accent-600 hover:text-accent-700">
            Browse all turfs
          </Link>
        </div>
      )}

      {/* Keeping score of this sport: its own free scorer (lib/tools/sportBoards.ts). One plain link, under the turfs. */}
      {scorer && (
        <p className="mt-10 rounded-2xl border border-primary-200 bg-white px-4 py-3.5 text-[15px] text-primary-700">
          Playing {info.name.toLowerCase()}? Keep score on your phone with the free{" "}
          <Link href={scorer.href} className="font-semibold text-accent-700 hover:underline">
            {scorer.label}
          </Link>
          .
        </p>
      )}

      {/* By city, every sport: the city pages themselves, which the pills
          up top (/<city>/<sport>) left two hops away. The bottom padding
          keeps the last row clear of the phone's Ask button at the end. */}
      {cityPages.length > 0 && (
        <section className="mt-12 pb-16">
          <h2 className="text-[20px] font-display text-primary-900">Turfs by city</h2>
          <p className="text-[14px] text-primary-500 mt-1">All sports, not just {info.name.toLowerCase()}</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {cityPages.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/${c.id}`}
                  className="min-h-10 py-2 px-4 inline-flex items-center rounded-full bg-accent-50 hover:bg-accent-100 text-[14px] font-medium text-accent-700"
                >
                  Turfs in {c.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
