import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createReadOnlyClient as createServerClient } from "@/lib/supabase/server";
import { createRowStore, type ListMeta, type ListPart, type LogLevel, type RowStore, type RowsRead } from "@/lib/cache/rowStore";
import { Unavailable } from "@/lib/cache/unavailable";
import { createPartReader, dbTag } from "@/lib/cache/partRoute";
import { convertImageUrls, filterReviewedPhotos, firstImageUrl } from "@/lib/utils/images";
import { cleanPriceMentions, cleanVenueName } from "@/lib/utils/bookingApps";
import { compareTopRated } from "@/lib/utils/ranking";
import { forCard } from "@/lib/utils/cardTurf";
import { turfPlaysSport, type SportPage } from "@/lib/sports";
import { guessCityFromAddress, isCity, type CityId } from "@/lib/city";
import type { PriceBand, Turf } from "@/types/turf";
import { CARD_COLUMNS, readCardRows } from "@/lib/build/reads";
import { buildData } from "@/lib/build/data";
import { toGroundSizes } from "@/lib/turfSize/sizes";
import { parseContactInfo } from "@/lib/utils/contact";
import { listScope, scopedRead } from "@/lib/queries/listScope";

/* eslint-disable @typescript-eslint/no-explicit-any */

// Exported for lib/queries/turfPage.ts (turf pages read the row through
// the turf_page RPC).
export function transformTurf(raw: any): Turf {
  // Parse sports - handle both ["Cricket, Football"] and ["Cricket", "Football"]
  let sports: string[] = [];
  if (Array.isArray(raw.sports)) {
    sports = raw.sports.flatMap((s: string) =>
      typeof s === "string" ? s.split(",").map((x) => x.trim()) : [s]
    );
  }

  // Parse amenities
  let amenities: string[] = [];
  if (Array.isArray(raw.amenities)) {
    amenities = raw.amenities.filter(
      (a: unknown) => typeof a === "string" && a.trim() !== ""
    );
  }

  // Parse images
  const rawImages = Array.isArray(raw.images) ? raw.images : [];
  // convertImageUrls splits comma-joined entries, drops placeholders,
  // booking apps' photos (playo.gumlet.io, cdn.district.in…) and
  // duplicates, and normalizes Google / Drive links. firstImageUrl does
  // the same for the cover, so an app's cover is no cover.
  // Photos the cover pass flagged (logos, screenshots, blur) stay in the
  // row but never reach a card or gallery, the cover included (2 turfs
  // on 28 Oct), so a share card never shows one either. Game pages and
  // cards use the same filter (usableTurfPhotos).
  const { images, cover } = filterReviewedPhotos(
    convertImageUrls(rawImages),
    firstImageUrl(raw.cover_image),
    raw.image_review,
    raw.cover_image,
  );

  // Owners' ground sizes (turf pages only: turf_page returns the whole row). Only when there are some,
  // so a turf without them, and every list row, is the object it was.
  const groundSizes = toGroundSizes(raw.ground_sizes);

  // Parse contact_info - can be string or object (lib/utils/contact.ts, which the admin's No phone list reads too)
  const contactInfo = parseContactInfo(raw.contact_info);

  return {
    id: raw.id,
    slug: raw.slug ?? null,
    // Without a booking app's attribution ("FS Turf, Churchgate - by
    // SPORLOC"), so the heading, title, JSON-LD, cards and Ask agree.
    name: cleanVenueName(raw.name),
    address: raw.address,
    description: raw.description || null,
    sports,
    amenities,
    images,
    cover_image: cover,
    signboard_image: firstImageUrl(raw.signboard_image),
    entry_parking_image: firstImageUrl(raw.entry_parking_image),
    contact_info: contactInfo || null,
    owner_name: raw.owner_name || null,
    owner_phone: raw.owner_phone || null,
    preferred_booking_channel: raw.preferred_booking_channel || null,
    morning_price: raw.morning_price || null,
    afternoon_price: raw.afternoon_price || null,
    evening_price: raw.evening_price || null,
    weekend_morning_price: raw.weekend_morning_price || null,
    weekend_afternoon_price: raw.weekend_afternoon_price || null,
    weekend_evening_price: raw.weekend_evening_price || null,
    rating: Number(raw.rating) || 0,
    total_reviews: raw.total_reviews || 0,
    external_review_url: raw.external_review_url || null,
    height_feet: raw.height_feet || null,
    length_feet: raw.length_feet || null,
    width_feet: raw.width_feet || null,
    grass_condition: raw.grass_condition || null,
    net_condition: raw.net_condition || null,
    equipment_provided: raw.equipment_provided ?? null,
    parking_available: raw.parking_available ?? null,
    washroom_available: raw.washroom_available ?? null,
    changing_room_available: raw.changing_room_available ?? null,
    sitting_area_available: raw.sitting_area_available ?? null,
    number_of_grounds: raw.number_of_grounds || null,
    unique_features: raw.unique_features || null,
    start_time: raw.start_time || null,
    end_time: raw.end_time || null,
    // Handle the DB column named "Gmap Embed link" (with space)
    gmap_embed_link: raw["Gmap Embed link"] || raw.gmap_embed_link || null,
    nearby_landmark: raw.nearby_landmark || null,
    lat: raw.lat ?? null,
    lng: raw.lng ?? null,
    // Fall back to guessing from address for rows not yet backfilled.
    city: raw.city ?? guessCityFromAddress(raw.address),
    area: typeof raw.area === "string" && raw.area.trim() ? raw.area.trim() : null,
    // Trust/provenance fields — all nullable, all pass-through.
    surface_type: raw.surface_type ?? null,
    ground_format: raw.ground_format ?? null,
    is_covered: raw.is_covered ?? null,
    has_floodlights: raw.has_floodlights ?? null,
    has_drinking_water: raw.has_drinking_water ?? null,
    has_cafeteria: raw.has_cafeteria ?? null,
    coaching_available: raw.coaching_available ?? null,
    opening_hours: raw.opening_hours ?? null,
    // Without booking apps' names, grids and links (bookingApps.ts), so the
    // card, the page's header and its Pricing section agree on what is reported.
    price_mentions: cleanPriceMentions(raw.price_mentions),
    data_sources: raw.data_sources ?? null,
    field_confidence: raw.field_confidence ?? null,
    data_verified_at: raw.data_verified_at ?? null,
    // 2026-10-06 research columns, pass-through.
    price_unit: raw.price_unit ?? null,
    slot_minutes: raw.slot_minutes ?? null,
    day_night_cutoff: raw.day_night_cutoff ?? null,
    is_24x7: raw.is_24x7 ?? null,
    closed_days: raw.closed_days || null,
    membership_required: raw.membership_required ?? null,
    access_notes: raw.access_notes || null,
    landline_phone: raw.landline_phone || null,
    whatsapp_phone: raw.whatsapp_phone || null,
    website_url: raw.website_url || null,
    instagram_url: raw.instagram_url || null,
    google_place_id: raw.google_place_id || null,
    description_source: raw.description_source || null,
    description_updated_at: raw.description_updated_at ?? null,
    review_summary: toPlayersSay(raw.review_summary),
    pricing_bands: toBands(raw.pricing_bands),
    price_owner_confirmed: raw.price_owner_confirmed ?? null,
    // Turf pages only (turf_page returns the whole row); list rows leave it out.
    price_verified_at: typeof raw.price_verified_at === "string" ? raw.price_verified_at : null,
    formats: Array.isArray(raw.formats) ? raw.formats.filter((f: unknown): f is string => typeof f === "string" && !!f.trim()) : null,
    has_nets: raw.has_nets ?? null,
    good_to_know: typeof raw.good_to_know === "string" && raw.good_to_know.trim() ? raw.good_to_know.trim() : null,
    good_to_know_updated_at: raw.good_to_know_updated_at ?? null,
    is_active: raw.is_active ?? true,
    claimed: raw.claimed === true,
    created_at: raw.created_at,
    updated_at: raw.updated_at,
    ...(groundSizes ? { ground_sizes: groundSizes } : {}),
    // The owner's roof answer (turf pages only: turf_page returns the whole row). Only when said, so every other row is the object it was.
    ...(raw.roof === "covered" || raw.roof === "partly" || raw.roof === "open" ? { roof: raw.roof } : {}),
  };
}

/**
 * "What players say", from the admin pass or the data team's fill file.
 * Accepts complaints/dislikes for gripes and a missing summary line, so
 * either spelling shows; empty means nothing to show.
 */
function toPlayersSay(raw: unknown): Turf["review_summary"] {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim()).slice(0, 6) : []);
  const likes = list(r.likes);
  const gripes = list(r.gripes ?? r.complaints ?? r.dislikes);
  const summary = typeof r.summary === "string" ? r.summary.trim() : "";
  if (!summary && likes.length === 0 && gripes.length === 0) return null;
  return {
    summary,
    likes,
    gripes,
    based_on: typeof r.based_on === "number" ? r.based_on : 0,
    sources: list(r.sources).length ? list(r.sources) : ["Google"],
  };
}

const BANDS = new Set(["morning", "day", "evening", "night"]);
const DAYS = new Set(["weekday", "weekend", "all"]);

/** Keep only well-formed price bands with a real per-hour price (also lib/queries/sportBands.ts). */
export function toBands(raw: unknown): PriceBand[] | null {
  if (!Array.isArray(raw)) return null;
  const out = raw.filter(
    (b): b is PriceBand =>
      !!b && BANDS.has(b.band) && DAYS.has(b.days) && typeof b.price_per_hour === "number" && b.price_per_hour > 0 && b.price_per_hour < 100000,
  );
  return out.length ? out : null;
}

/** Rating high to low (no rating first, as Postgres sorts DESC), then id: the order the query returns. */
function byRatingThenId(a: Record<string, unknown>, b: Record<string, unknown>): number {
  const ra = a.rating == null ? Infinity : Number(a.rating);
  const rb = b.rating == null ? Infinity : Number(b.rating);
  if (ra !== rb) return rb - ra;
  return String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0;
}

type Row = Record<string, unknown>;

/**
 * One retry while `next build` prerenders (a failed read there fails the
 * whole deploy), none while serving: on 20 Oct retries turned one slow
 * statement into four against a database that was already overloaded.
 * Same rule as fetchAllRows (lib/supabase/paged.ts).
 */
async function buildRetry<T extends { error: unknown }>(call: () => PromiseLike<T>): Promise<T> {
  let res = await call();
  if (res.error && process.env.NEXT_PHASE === "phase-production-build") {
    await new Promise((r) => setTimeout(r, 1500));
    res = await call();
  }
  return res;
}

/**
 * unstable_cache keys an entry on cb.toString() as well as its key parts,
 * and the minifier names things differently in the page bundle, the
 * route-handler bundle and each build: the same list meta was stored under
 * two keys, so a cold route handler read the database even with the entry
 * cached. A fixed toString leaves the key parts to name the entry, in every
 * bundle and across deploys. Bump a key part when the cached shape changes.
 * Also lib/queries/sportBands.ts.
 */
export function cacheKeyed<A extends unknown[], R>(name: string, fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  const cb = (...args: A) => fn(...args);
  cb.toString = () => name;
  return cb;
}

/** The list snapshot's version, or null before the first build. A failed read throws. */
async function readListMeta(): Promise<ListMeta | null> {
  // While building: the version the build-data step read (lib/build/data.ts).
  const built = buildData("list");
  if (built) return built.meta;
  const { data, error } = await buildRetry(() => createServerClient().rpc("turf_list_version"));
  if (error) {
    console.error("turf_list_version failed:", error);
    throw new Error("Turf list version read failed");
  }
  return (data ?? null) as ListMeta | null;
}

// One line per failed load comes from the row store (with this message in
// it), not one per part: a burst of failed part reads wrote 5 to 7 error
// lines per failed render on 27 Oct.
async function readListPart(i: number): Promise<ListPart<Row> | null> {
  const parts = buildData("list")?.parts;
  if (parts) return parts[i] ?? null;
  const { data, error } = await buildRetry(() => createServerClient().rpc("turf_list_part", { p_part: i }));
  if (error) {
    const e = error as { message?: unknown; code?: unknown };
    throw new Error(`Turf list part ${i} read failed: ${String(e.message ?? error)}${e.code ? ` (${String(e.code)})` : ""}`);
  }
  return (data ?? null) as ListPart<Row> | null;
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
/** The Supabase database in the part route's URL (lib/cache/partRoute.ts). */
export const TURF_LIST_DB = dbTag(SUPABASE_URL);
// Every reader of the parts' data cache entries uses this name and these
// key parts, so all of them read and fill the same entries.
const PART_ENTRY = "turf-list-part";
const PART_KEY = ["turf-list-part-v1", SUPABASE_URL];

/**
 * Where a regeneration asks for parts other processes already cached: the
 * production site (its own route), never while `next build` runs (the
 * route is not deployed yet) and never on a preview (deployment URLs sit
 * behind Vercel's login). TURF_LIST_ORIGIN overrides it (a URL, or "off").
 */
function partOrigin(): string | null {
  if (process.env.NEXT_PHASE === "phase-production-build") return null;
  const set = process.env.TURF_LIST_ORIGIN?.trim();
  if (set) return set === "off" ? null : set.replace(/\/+$/, "");
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return process.env.VERCEL_ENV === "production" && host ? `https://${host}` : null;
}
const readPartViaRoute = createPartReader<Row>({ origin: partOrigin(), db: TURF_LIST_DB });

/** Where the last part came from, for the load's log line (reads are one at a time per process). */
let partSrc = "cache";

/** Part i from the database, only if it is of version v (else it throws with the other build's part, storing nothing). */
async function dbPartOf(v: number, i: number): Promise<ListPart<Row>> {
  partSrc = "db";
  const part = await readListPart(i);
  if (part && part.v === v) return part;
  throw Object.assign(new Error(`turf list part ${i}: not from v${v}`), { otherBuild: part });
}

/**
 * Part i of version v, shared through Next's data cache. A version's parts
 * never change once built, so an entry is keyed by the version (and the
 * database) and kept with no tag and no timer: revalidate false never
 * lowers a page's revalidate, and it adds no tag. This is the copy that a
 * process without the rows in memory starts from (route handlers, a
 * page's first render, a new instance), and it still answers while the
 * database is failing, as the 32 row pieces did before 26 Oct.
 *
 * A regeneration skips the read and runs the callback. That asks the part
 * route first (GET /api/turf-list/<db>/<v>/<i>: Vercel's CDN, or the data
 * cache read by a route handler, which is no regeneration), and only on a
 * miss the database, once per process per version. Either way the part is
 * stored here again. On 27 Oct, 7 to 30 processes read all 9 parts from
 * the database at once after a purge; the list post now reads the new
 * version into this cache before it marks the pages stale (warmTurfList;
 * Next sends the writes with the purge, in part order), so those reads are
 * cache hits.
 *
 * Only a part of version v is stored. When the database answers with
 * another build (it built again since the meta was read) or no part, the
 * callback throws, which stores nothing, and the answer is handed back to
 * the store, which checks it. The fetches inside never land in Next's
 * fetch cache (Next treats fetches inside unstable_cache as no-store), so
 * a build cannot pick up parts another build stored. Each part stays under
 * 1.5 MB (private.turf_list_state.part_bytes), below the data cache's 2 MB
 * per entry.
 */
const listPartCached = unstable_cache(
  cacheKeyed(PART_ENTRY, async (v: number, i: number): Promise<ListPart<Row>> => {
    const shared = await readPartViaRoute(v, i);
    if (shared) {
      partSrc = "route";
      return shared;
    }
    return dbPartOf(v, i);
  }),
  PART_KEY,
  { revalidate: false },
);

/** The same entries, filled from the database without the route: the warm-up after a list post. */
const listPartFromDb = unstable_cache(cacheKeyed(PART_ENTRY, dbPartOf), PART_KEY, { revalidate: false });

const NOT_CACHED = "turf list part: not in the data cache";
/** The same entries, read only: a miss throws and stores nothing, and never reaches the database. */
const listPartCacheOnly = unstable_cache(
  cacheKeyed(PART_ENTRY, async (v: number, i: number): Promise<ListPart<Row>> => {
    throw new Error(`${NOT_CACHED} (v${v}, part ${i})`);
  }),
  PART_KEY,
  { revalidate: false },
);

/**
 * Part i of version v when Next's data cache holds it, else null; never
 * the database. In a regeneration (which skips data cache reads) always
 * null. Only for the part route: it must never ask itself.
 */
export async function cachedListPart(v: number, i: number): Promise<ListPart<Row> | null> {
  try {
    const part = await listPartCacheOnly(v, i);
    return part && part.v === v && Array.isArray(part.rows) ? part : null;
  } catch {
    return null;
  }
}

/**
 * The same entries, read only, through the part route when this render
 * cannot read them itself (a regeneration): never the database. A miss
 * throws and stores nothing. The route is asked inside unstable_cache on
 * purpose: there Next treats the fetch as no-store, where in the page
 * itself a no-store fetch would make the page dynamic (revalidate 0).
 */
const listPartShared = unstable_cache(
  cacheKeyed(PART_ENTRY, async (v: number, i: number): Promise<ListPart<Row>> => {
    const shared = await readPartViaRoute(v, i);
    if (shared) return shared;
    throw new Error(`${NOT_CACHED} (v${v}, part ${i})`);
  }),
  PART_KEY,
  { revalidate: false },
);

/**
 * For a process with no copy whose load failed: part i of version v if a
 * cache already holds it, else null. The store then serves the wanted or a
 * recent version that is cached whole, instead of failing the render.
 */
async function sharedListPart(v: number, i: number): Promise<ListPart<Row> | null> {
  try {
    const part = await listPartShared(v, i);
    return part && part.v === v && Array.isArray(part.rows) ? part : null;
  } catch {
    return null;
  }
}

async function readSnapshotPart(i: number, v: number): Promise<ListPart<Row> | null> {
  partSrc = "cache";
  try {
    const part = await listPartCached(v, i);
    return part && { ...part, src: partSrc };
  } catch (e) {
    if (e && typeof e === "object" && "otherBuild" in e) {
      const other = (e as { otherBuild: ListPart<Row> | null }).otherBuild;
      return other && { ...other, src: "db" };
    }
    throw e;
  }
}

/**
 * Right after a list post built a new version, before its purge marks the
 * pages stale (app/api/revalidate): every part of the current version into
 * Next's data cache, read from the database once, here, instead of by each
 * process that regenerates a page. The writes go out with the purge, after
 * the response (see the route). Parts already cached cost no database
 * read. Stops starting new reads at `deadline` (epoch ms), so the post is
 * answered within pg_net's 15 s. Throws when a read fails; the pages then
 * read the parts themselves, as before.
 */
export async function warmTurfList(deadline: number): Promise<{ v: number | null; parts: number; warmed: number; ms: number }> {
  const t0 = Date.now();
  const meta = await readListMeta(); // fresh: the build that was just posted
  const parts = meta && meta.v > 0 && Number.isInteger(meta.parts) && meta.parts > 0 && meta.parts <= 200 ? meta.parts : 0;
  let warmed = 0;
  for (let i = 0; i < parts && Date.now() < deadline; i++) {
    await listPartFromDb(meta!.v, i);
    warmed++;
  }
  return { v: meta?.v ?? null, parts, warmed, ms: Date.now() - t0 };
}

/**
 * A page rendered with an older copy of the rows than the current version
 * (its read failed) must not be kept for its usual 10 minutes or hour: an
 * unstable_cache entry with revalidate 60 lowers the page's revalidate to
 * a minute, so it is rendered again, with the new rows, soon after the
 * database recovers. Untagged, tiny, and harmless outside a page render.
 */
const staleRenderMark = unstable_cache(cacheKeyed("turf-list-stale", async () => true), ["turf-list-stale-v1"], { revalidate: 60 });

export async function markStaleRender(): Promise<void> {
  try {
    await staleRenderMark();
  } catch {
    // Only shortens the page's life; never fails it.
  }
}

/**
 * The same for a render that got none of a read's data (it failed with no
 * copy to fall back on), so the thinner page is kept a minute, not its
 * usual 10 minutes to a day. Only for what is in neither the head nor a
 * price (the trending spotlight): turf facts and sport bands throw
 * Unavailable instead (needForPage), so the last good page keeps serving.
 * Not while `next build` prerenders: pages built without a read the
 * build-data step could not make keep their usual life, as that step
 * intends.
 */
export async function markThinRender(): Promise<void> {
  if (isBuilding()) return;
  await markStaleRender();
}

const isBuilding = () => process.env.NEXT_PHASE === "phase-production-build";

/**
 * A page's read that gave nothing (failed, no copy at all: turf facts,
 * sport bands): the head or the prices would come out thinner than the
 * page that is cached, so the render throws Unavailable instead (a
 * regeneration keeps the last good page, a first render answers 503 with
 * Retry-After, pages/_error.tsx). While `next build` prerenders, the
 * value as it is: the build-data step decided to build without it.
 */
export function needForPage<T>(value: T | null, what: string): T | null {
  if (value === null && !isBuilding()) throw new Unavailable(what);
  return value;
}

const INSTANCE = Math.random().toString(36).slice(2, 8);
let liveReadNo = 0;

/**
 * Every active turf straight from the table: only while no snapshot is
 * usable. While `next build` prerenders, a page's own fetches go into
 * Next's fetch cache, keyed by URL and headers, kept between builds and
 * judged fresh by each reader's revalidate: pages of rows from an earlier
 * build or an earlier read could come back, mixed with fresh ones. A header
 * unique to each build-time read keeps it its own. Serving, those fetches
 * are never cached. A build from the build-data step's files gets the
 * rows the step read with this same query instead.
 */
async function readLiveRows(): Promise<Row[]> {
  const built = buildData("list")?.rows;
  if (built) return built.slice();
  const tag = process.env.NEXT_PHASE === "phase-production-build" ? `${INSTANCE}.${++liveReadNo}` : null;
  return readCardRows(createServerClient(), tag);
}

/**
 * The version, as one tiny entry in Next's data cache, for readers that
 * name no list scope (route handlers, a page that sets none): each gets its
 * "turf-data" tag (so any list purge marks it stale) and its 3600 s
 * ceiling, exactly as the 32 row pieces gave them. A regeneration that
 * skips the data cache reads the version fresh, which is the point: it is
 * the one read such a regeneration makes. A missing RPC fails the build,
 * so the migration goes first.
 *
 * A scoped list page (a city's pages, the all-India ones; see
 * lib/queries/listScope.ts) reads the version fresh instead, once per
 * render (listMetaFresh), and takes its scope's tag: through this entry it
 * would carry the old tag and the hour's ceiling, and every city's purge
 * would mark it stale. On Vercel a regeneration reads it fresh either way.
 */
const listMeta = unstable_cache(cacheKeyed("turf-list-meta", readListMeta), ["turf-list-meta-v1", process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""], {
  revalidate: 3600,
  tags: ["turf-data"],
});
const listMetaFresh = cache(readListMeta);

/**
 * When the turf list was last built (turf_list_version's `built`, epoch
 * ms; every list post builds first, and the lists are built at least
 * hourly), as this render read it: the same read the rows make (React
 * cache, once per render), so a list page pays nothing more for it. Null
 * when there is no snapshot yet, the answer has no such time, or the read
 * failed. For the live city list (lib/queries/cities.ts), which uses this
 * process's copy while no list build has happened since it was read
 * (lib/cache/cityHold.ts).
 */
export async function renderListBuild(): Promise<number | null> {
  try {
    const meta = await listMetaFresh();
    return meta && meta.v > 0 && typeof meta.built === "number" && meta.built > 0 ? meta.built : null;
  } catch {
    return null;
  }
}

/**
 * Every active turf row, from one copy per server process, keyed by the
 * list snapshot's version (lib/cache/rowStore.ts has the rules).
 *
 * Until 26 Oct the rows sat in Next's data cache as 32 unstable_cache
 * pieces (turf-rows-v2) and this comment promised one full read an hour or
 * per purge. A page that Vercel regenerates skips every unstable_cache read
 * (next's unstable-cache.js: isOnDemandRevalidate), so the pieces never
 * served a regeneration: each one read every turf again (7 sorted
 * statements, about 8.6 MB for 3,183 rows). On the 26 Oct import day that
 * was 11 to 100 full reads per purge batch, 8 to 16 s each when they piled
 * up, and 5 s timeouts. The in-flight sharing helped only reads that
 * overlapped in one process; a crawler walking pages one at a time, the
 * page and its RSC request landing on two instances, and the 600 s timers
 * each paid a full read.
 *
 * Now the database builds the list once per list purge
 * (private.build_turf_list, which the cache queue's flush runs just
 * before it posts the purge), a regeneration reads only the version, and a
 * process fetches the prebuilt parts once per version (from the data cache
 * or the part route when it can, see listPartCached), one part at a time.
 * A regeneration with an unchanged version makes no other read; the first
 * one after a purge waits for the new rows.
 *
 * When the new version cannot be read (27 Oct: part reads past the 5 s
 * guard right after a purge), the page renders with the copy this process
 * has, while this process knew it current within the last hour
 * (MAX_COPY_AGE_MS: its prices and hours show as current), or with the
 * wanted version itself from the data cache, and is kept for a minute
 * only (markStaleRender), instead of failing. The store then waits 20 to
 * 30 s before it reads again and resumes at the part that failed. With
 * neither it throws Unavailable: a regeneration keeps the last good page,
 * a first render answers 503 with Retry-After (pages/_error.tsx). On globalThis,
 * so the page runtime and the route-handler runtime (which bundles its own
 * copy of this module) share one copy and one load.
 */
const makeRowStore = () =>
  createRowStore<Row>({
    cols: CARD_COLUMNS,
    readPart: readSnapshotPart,
    // Only what is cached already, never the database (sharedListPart). The
    // store asks (part, version); the cache readers take (version, part).
    readCachedPart: (i, v) => sharedListPart(v, i),
    readLive: readLiveRows,
    order: byRatingThenId,
    // A failed read during `next build` is retried with the page (staticGenerationRetryCount): no wait there.
    retryAfterMs: process.env.NEXT_PHASE === "phase-production-build" ? 0 : undefined,
    // inst tells instances apart in the logs (the region field there is the edge PoP, not where this ran).
    log: (msg, extra, level: LogLevel = "info") => console[level](msg, { ...extra, inst: INSTANCE, region: process.env.VERCEL_REGION ?? null }),
  });
const shared = globalThis as typeof globalThis & { __tapturfTurfRowsV2?: RowStore<Row> };
// next dev evaluates this module again after every edit, while globalThis
// stays: a kept store would keep the old columns, readers and sort. So dev
// makes a new store per evaluation (no sharing with route handlers there).
const rowStore = process.env.NODE_ENV === "development" ? makeRowStore() : (shared.__tapturfTurfRowsV2 ??= makeRowStore());

/**
 * The rows, once per render: React cache() shares them between
 * generateMetadata, the page and every getAllActiveTurfs(city) call in it
 * (/turf-near-me asks once per city). The array is frozen and sorted
 * (rating, then id); callers copy before they sort. Outside a render
 * (route handlers) this is a plain call.
 *
 * The version read is always made, even when it fails: that call is what
 * gives the page its tag (its scope's, or "turf-data"), so the next purge
 * still reaches a page rendered from an older copy. Such a page is kept a
 * minute only. Once per render and scope: a scoped page sets its scope
 * before its first read (lib/queries/listScope.ts).
 */
const activeReadIn = cache(async (scope: string | null): Promise<RowsRead<Row>> => {
  void scope; // the React cache key; scopedRead reads the scope itself
  let meta: ListMeta | null;
  try {
    meta = await scopedRead(listMetaFresh, listMeta);
  } catch (e) {
    // The version read failed (a regeneration reads it from the database): this process's copy, or the error.
    const kept = rowStore.orKept(e);
    await markStaleRender();
    return kept;
  }
  const got = await rowStore.read(meta);
  if (got.stale) await markStaleRender();
  return got;
});
const activeRead = () => activeReadIn(listScope());
const activeRows = async (): Promise<readonly Row[]> => (await activeRead()).rows;

/**
 * True when this render's rows are an older copy than the current version
 * (the new one could not be read). Such rows can lack turfs added since,
 * so a page must not conclude "nothing here" (a 404) from them: it throws
 * instead, and the last good page keeps serving.
 */
export async function turfRowsStale(): Promise<boolean> {
  return (await activeRead()).stale;
}

/** The raw active rows (card columns), for lib/queries/cities.ts. Read-only. */
export const activeTurfRows = activeRows;

export async function getAllActiveTurfs(cityFilter?: CityId | null): Promise<Turf[]> {
  const city = cityFilter && isCity(cityFilter) ? cityFilter : null;
  const rows = await activeRows();
  return toTurfs(city ? rows.filter((r) => r.city === city) : rows);
}

// Default order is "top rated" with the minimum-review rule, so a
// 5.0 from a handful of reviews doesn't lead city / listing pages.
const toTurfs = (rows: readonly Row[]): Turf[] => rows.map((r) => transformTurf(r as never)).sort(compareTopRated);

/**
 * Every active turf, as getAllActiveTurfs(), with when this process last
 * knew its copy of the rows to be the current version (epoch ms; an older
 * copy served after a failed read is at most MAX_COPY_AGE_MS old). For
 * lib/queries/turfCache.ts, whose own last list must not outlive that.
 */
export async function getAllActiveTurfsAsOf(): Promise<{ turfs: Turf[]; asOf: number }> {
  const got = await activeRead();
  return { turfs: toTurfs(got.rows), asOf: got.asOf };
}

export type CardTurfs = {
  /** The list snapshot's version of these rows (0: read from the table). */
  v: number;
  /** An older copy than the current version (its read failed); see turfRowsStale. */
  stale: boolean;
  /** forCard() of every active turf in scope, top rated first: exactly getAllActiveTurfs(city), cut down. Frozen. */
  turfs: readonly Turf[];
  /** The raw rows (card columns, all of India) these came from: what the list route's filter facts are made of (lib/queries/listFacts.ts). Never sent to a page. */
  rows: readonly Row[];
};

// One projection per copy of the rows (the store hands out the same frozen
// array until the version moves) and scope ("" for all of India), per
// bundle: the page and the list route each keep their own. At most one
// list per live city plus all of India, about two copies of the card rows.
let cardMemo: { rows: readonly Row[]; byScope: Map<string, readonly Turf[]> } | null = null;

/**
 * The turfs in scope (a city, or null for all of India) as card rows
 * (forCard), in getAllActiveTurfs(city) order and picked the same way (by
 * the row's own city), with the version they came from: what the /turfs
 * listing ranks, on the page (its first cards) and in GET /api/turfs/list
 * (every later batch), so the two agree. Built once per version and scope
 * per process, not per request.
 */
export async function getCardTurfs(city: CityId | null): Promise<CardTurfs> {
  const got = await activeRead();
  if (cardMemo?.rows !== got.rows) cardMemo = { rows: got.rows, byScope: new Map() };
  const key = city && isCity(city) ? city : "";
  let turfs = cardMemo.byScope.get(key);
  if (!turfs) {
    const rows = key ? got.rows.filter((r) => r.city === key) : got.rows;
    turfs = Object.freeze(rows.map((r) => forCard(transformTurf(r as never))).sort(compareTopRated));
    // A city with no turfs (any slug can be asked for) is not kept: the map stays one entry per real city.
    if (turfs.length) cardMemo.byScope.set(key, turfs);
  }
  return { v: got.v, stale: got.stale, turfs, rows: got.rows };
}

/**
 * One active turf by id, or null when there is none. A failed read
 * throws: .single() reported a missing row as an error too, so this
 * once read an outage as "no such turf" (the 20 Oct turf page 404s came
 * from the same pattern). `storedName` keeps the name as stored, for
 * the admin listing check, which flags a booking app in it.
 */
export async function getTurfById(id: string, { storedName = false }: { storedName?: boolean } = {}): Promise<Turf | null> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("turfs")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Turf read failed for ${id}: ${error.message}`);
  if (!data) return null;
  const turf = transformTurf(data);
  return storedName ? { ...turf, name: data.name } : turf;
}

export async function getTurfsBySport(sport: SportPage): Promise<Turf[]> {
  // Fetch all active turfs and filter here because the sports field
  // stores comma-separated values inside array elements.
  const data = await activeRows();

  // Exact label match: "Cricket" must not pull in "Box Cricket".
  return data
    .map((r) => transformTurf(r as never))
    .filter((t) => turfPlaysSport(t.sports, sport))
    .sort(compareTopRated);
}

/** URL keys for the active turf pages built at deploy: the slug, or the id for a turf without one. */
/**
 * URL keys of the turf pages built at deploy: the most reviewed active
 * turfs (the ones people and Google open most). Every other turf page
 * renders on its first visit and is cached from then on, so a deploy no
 * longer renders some 2,500 pages against the database.
 */
export async function getTopTurfKeys(limit: number): Promise<string[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("turfs")
    .select("id, slug")
    .eq("is_active", true)
    .order("total_reviews", { ascending: false, nullsFirst: false })
    .order("id")
    .limit(limit);
  if (error) throw new Error(`Top turf keys failed: ${JSON.stringify(error)}`);
  return (data ?? []).map((t) => t.slug || t.id);
}

/**
 * The cached paths of one turf's page, for revalidatePath: /turf/<slug>
 * and /turf/<id> (which redirects to it). Pass the slug when the caller
 * has it; otherwise it is looked up.
 */
export async function turfPagePaths(id: string, slug?: string | null): Promise<string[]> {
  let s = slug;
  if (s === undefined) {
    const { data } = await createServerClient().from("turfs").select("slug").eq("id", id).maybeSingle();
    s = (data?.slug as string | undefined) ?? null;
  }
  return s ? [`/turf/${s}`, `/turf/${id}`] : [`/turf/${id}`];
}
