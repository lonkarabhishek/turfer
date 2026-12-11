import type { MetadataRoute } from "next";
import { SPORT_BOARDS } from "@/lib/tools/sportBoards";
import { createReadOnlyClient } from "@/lib/supabase/server";
import { ALL_POSTS } from "@/content/blog";
import { SPORT_PAGES, turfPlaysSport } from "@/lib/sports";
import { cityPageIndexable, getLiveCities, servedAfterFailure } from "@/lib/queries/cities";
import { MIN_TURFS_TO_INDEX } from "@/lib/sportCity";
import { TOOLS } from "@/lib/tools/registry";
import { ARCADE_GAMES } from "@/lib/arcade/games";
import { readSitemapGames, readSitemapTurfs } from "@/lib/build/reads";
import { buildData } from "@/lib/build/data";
import { isGameExpired } from "@/lib/utils/game";
import { turfPath } from "@/lib/utils/turfPath";
import { gamePath } from "@/lib/utils/gamePath";
import { openGamePaths } from "@/lib/queries/games.server";
import { sitemapPhotos } from "@/lib/utils/images";
import { activeTurfRows } from "@/lib/queries/turfs";
import { withListScope } from "@/lib/queries/listScope";
import { INDIA } from "@/lib/cache/listTags";
import { PRIVACY_UPDATED } from "@/lib/policy";
import { SEO_TEMPLATE_DATE } from "@/lib/seo/defaults";

// A day (an hour until 10 Nov): every list post marks it stale
// (turf-data:india, lib/queries/listScope.ts), so a new, renamed or
// switched-off turf reaches it within the list gap, as do its lastmod
// dates. A new game with no list post since reaches it within the day.
export const revalidate = 86400;

const BASE = "https://www.tapturf.in";

/**
 * The newest of the given timestamps and the day the search templates
 * last changed (SEO_TEMPLATE_DATE): a page's title, description and
 * markup changing is a real change, and the date tells Google to fetch
 * it again. Unknown or unparsable dates are skipped.
 */
function latest(dates: (string | null | undefined)[]): Date {
  let best = new Date(SEO_TEMPLATE_DATE).getTime();
  for (const d of dates) {
    const t = d ? new Date(d).getTime() : NaN;
    if (Number.isFinite(t) && t > best) best = t;
  }
  return new Date(best);
}

// A route, not a React render: the all-India scope for its reads comes from withListScope.
export default function sitemap(): Promise<MetadataRoute.Sitemap> {
  return withListScope(INDIA, buildSitemap);
}

async function buildSitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = createReadOnlyClient();

  // While building: both reads as the build-data step made them (lib/build/data.ts).
  const built = buildData("sitemap");
  const [turfs, { data: games }] = built
    ? [built.turfs, { data: built.games }]
    : await Promise.all([readSitemapTurfs(supabase), readSitemapGames(supabase)]);

  // Every city with active turfs, from the database.
  const liveCities = await getLiveCities();
  // Which city pages are indexed (cityPageIndexable): by the view's count,
  // or, when its read failed and the list is one kept from before (its
  // counts can be a day old), by the active turfs read just above.
  const kept = servedAfterFailure(liveCities);
  const indexable = (c: (typeof liveCities)[number]) =>
    cityPageIndexable(kept ? { n: (turfs ?? []).filter((t) => t.city === c.id).length } : c);

  // A lastmod only where a date says when the page last changed: the
  // time of this regeneration (new Date()) told Google every hour that
  // they all had. / and /games change as games expire and picks move,
  // which nothing dates, so they carry none (lastmod is optional).
  const newestTurf = latest((turfs ?? []).map((t) => t.updated_at));
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: BASE,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${BASE}/turfs`,
      lastModified: newestTurf,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${BASE}/turf-near-me`,
      lastModified: newestTurf,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${BASE}/games`,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    // Live scores, tournaments and results (the site owner said yes to Google listing it, 30 Nov 2026).
    {
      url: `${BASE}/live`,
      changeFrequency: "hourly",
      priority: 0.8,
    },
    // City landing pages, one per live city with enough turfs to be
    // indexed (biggest first; a thinner one is noindex, cityPageIndexable).
    // Key for local SEO. As new as their newest turf, not the time of the fetch.
    ...liveCities.filter(indexable).map((c) => ({
      url: `${BASE}/${c.id}`,
      lastModified: latest((turfs ?? []).filter((t) => t.city === c.id).map((t) => t.updated_at)),
      changeFrequency: "daily" as const,
      priority: 0.9,
    })),
    {
      url: `${BASE}/privacy`,
      lastModified: new Date(PRIVACY_UPDATED),
      changeFrequency: "yearly",
      priority: 0.2,
    },
    {
      url: `${BASE}/terms`,
      lastModified: new Date("2026-10-21"),
      changeFrequency: "yearly",
      priority: 0.2,
    },
    {
      url: `${BASE}/blog`,
      // As new as its newest post.
      lastModified: latest(ALL_POSTS.map((p) => p.updatedAt || p.publishedAt)),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    // Free sports tools: the hub (as new as its newest tool) and one page per tool.
    {
      url: `${BASE}/tools`,
      lastModified: new Date(TOOLS.map((t) => t.updated).sort().at(-1) ?? "2026-10-11"),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    ...TOOLS.map((t) => ({
      url: `${BASE}/tools/${t.slug}`,
      lastModified: new Date(t.updated),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    // A turf for a corporate match: the request page (lib/corporate/request.ts).
    {
      url: `${BASE}/corporate-turf-booking`,
      lastModified: new Date("2026-12-08"),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    },
    // The TapTurf app's coming-soon page and waitlist (lib/appWaitlist/waitlist.ts).
    {
      url: `${BASE}/app`,
      lastModified: new Date("2026-12-11"),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    },
    // Live player auctions: the front door only (an auction's own pages are user-made and never listed).
    {
      url: `${BASE}/auction`,
      lastModified: new Date("2026-12-07"),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    },
    // TapTurf Arcade: the hub and a page per game (lib/arcade/games.ts).
    {
      url: `${BASE}/arcade`,
      lastModified: new Date(ARCADE_GAMES.map((g) => g.updated).sort().at(-1) ?? "2026-12-04"),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    },
    ...ARCADE_GAMES.map((g) => ({
      url: `${BASE}/arcade/${g.slug}`,
      lastModified: new Date(g.updated),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    // The Live Scoreboard opened on one sport, a page each (lib/tools/sportBoards.ts).
    ...SPORT_BOARDS.map((b) => ({
      url: `${BASE}/tools/${b.slug}`,
      lastModified: new Date(b.updated),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];

  // Blog posts - static content, high SEO value for topical authority.
  const blogPages: MetadataRoute.Sitemap = ALL_POSTS.map((p) => ({
    url: `${BASE}/blog/${p.slug}`,
    lastModified: latest([p.updatedAt || p.publishedAt]),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  const splitSports = (raw: unknown): string[] =>
    (Array.isArray(raw) ? raw : [])
      .flatMap((x) => (typeof x === "string" ? x.split(",") : []))
      .map((x) => x.trim())
      .filter(Boolean);

  // Sport pages with at least one venue: one with none is an empty page.
  const sportPages: MetadataRoute.Sitemap = SPORT_PAGES.filter((sp) =>
    (turfs ?? []).some((t) => turfPlaysSport(splitSports(t.sports), sp)),
  ).map((sp) => ({
    url: `${BASE}/sport/${sp.slug}`,
    lastModified: latest((turfs ?? []).filter((t) => turfPlaysSport(splitSports(t.sports), sp)).map((t) => t.updated_at)),
    changeFrequency: "daily",
    priority: 0.8,
  }));

  // "<sport> turfs in <city>" pages, only where there are enough turfs
  // to be indexable (same threshold the page uses for noindex).
  const citySportPages: MetadataRoute.Sitemap = liveCities.flatMap((c) =>
    SPORT_PAGES.flatMap((sp) => {
      const here = (turfs ?? []).filter((t) => t.city === c.id && turfPlaysSport(splitSports(t.sports), sp));
      return here.length >= MIN_TURFS_TO_INDEX ? [{ sp, here }] : [];
    }).map(({ sp, here }) => ({
      url: `${BASE}/${c.id}/${sp.slug}`,
      lastModified: latest(here.map((t) => t.updated_at)),
      changeFrequency: "daily" as const,
      priority: sp.slug === "football" || sp.slug === "box-cricket" ? 0.9 : 0.8,
    })),
  );

  // The photos each turf's owners added, as tapturf.in serves them (up to
  // 5, the cover first; no mirrored copy, none on another host), for
  // Google Images. From the list rows the list pages already hold
  // (lib/queries/turfs.ts), not another read of the table; a turf missing
  // from them just lists no photo.
  const photosOf = new Map((await activeTurfRows()).map((r) => [String(r.id), sitemapPhotos(r)]));
  const turfPages: MetadataRoute.Sitemap = (turfs ?? []).map((turf) => {
    const images = photosOf.get(turf.id);
    return {
      url: `${BASE}${turfPath(turf)}`,
      // The row's last edit, or the day the turf templates changed if later.
      lastModified: latest([turf.updated_at]),
      changeFrequency: "weekly",
      priority: 0.7,
      ...(images?.length ? { images } : {}),
    };
  });

  // Only games still to come (India time); past ones are noindex. Each at
  // its readable URL (lib/utils/gamePath.ts), the page's canonical.
  const upcoming = (games ?? []).filter((g) => !!g.date && !!g.start_time && !isGameExpired({ date: g.date, start_time: g.start_time }));
  const gamePaths = upcoming.length > 0 ? await openGamePaths() : new Map<string, string>();
  const gamePages: MetadataRoute.Sitemap = upcoming
    .map((g) => ({
      url: `${BASE}${gamePaths.get(g.id) ?? gamePath({ id: g.id })}`,
      lastModified: g.updated_at ? new Date(g.updated_at) : new Date(),
      changeFrequency: "hourly",
      priority: 0.6,
    }));

  return [
    ...staticPages,
    ...blogPages,
    ...sportPages,
    ...citySportPages,
    ...turfPages,
    ...gamePages,
  ];
}
