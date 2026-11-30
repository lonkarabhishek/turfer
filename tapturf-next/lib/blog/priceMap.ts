/**
 * India's Turf Price Map (/blog/india-turf-price-map-2026), built from one
 * snapshot of the database (content/blog/data/turfPriceMap.ts) so the post
 * can be kept current: the site owner, 30 Nov 2026, "can we also keep
 * updating this blog". Every number, table row and sentence that states a
 * number is worked out here from the snapshot; nothing is typed in twice.
 * A refresh replaces the snapshot and the two pictures
 * (scripts/blog-price-map.mjs) and changes nothing in this file.
 *
 * What the words may say: only what the snapshot says. Prices are "as
 * listed", never confirmed; nothing here says "book" as a thing TapTurf
 * does, and no sentence compares regions or guesses a cause. A tie for the
 * cheapest or the costliest city is said as a tie.
 *
 * What a refresh changes in the page's head, and nothing else there: the
 * description's city count, two prices and date, the hero's alt text, the
 * modified date, and the FAQ answers' numbers (the questions stay the four
 * the post was published with). The title, the search title, the slug, the
 * keywords and the two pictures' addresses never change.
 *
 * Pure; relative imports only (npm run test:ask).
 */
import type { Block, Post } from "../../content/blog/types";

export type PriceMapCity = {
  /** The city's id, which is its page: /<id>. */
  id: string;
  name: string;
  /** Active venues with at least one listed hourly rate. */
  priced: number;
  /** Active venues listed in the city. */
  listed: number;
  /** Across all listed rates in the city (a venue lists up to six). */
  median: number;
  low: number;
  high: number;
};

export type PriceMap = {
  /** The India day the database was read, YYYY-MM-DD. */
  asOf: string;
  /** A city is on the map from this many priced venues. */
  minPriced: number;
  /** Cheapest median first, then by name. */
  cities: PriceMapCity[];
  /** The highest hourly rate listed on any active venue, and the venue it is at. */
  top: { rate: number; when: string; name: string; area: string | null; city: string; slug: string; morning: number | null } | null;
  /** The next highest listed rate under it, and the cities with a venue at that rate. */
  next: { rate: number; cities: string[] } | null;
};

export const PRICE_MAP_SLUG = "india-turf-price-map-2026";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
/** "A", "A and B", "A, B and C". */
export const listWords = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
/** "30 November 2026" and "30 Nov 2026" from YYYY-MM-DD. */
export function dayWords(asOf: string): { long: string; short: string } {
  const [y, m, d] = asOf.split("-").map(Number);
  const month = MONTHS[(m || 1) - 1] ?? MONTHS[0];
  return { long: `${d} ${month} ${y}`, short: `${d} ${month.slice(0, 3)} ${y}` };
}
/** Per head: the median over 14 players (7-a-side) or 12 (box cricket), to the nearest rupee. */
export const perHead = (median: number, players: number) => Math.round(median / players);
/** "2.5 times", "3 times". */
export const timesWords = (ratio: number) => `${(Math.round(ratio * 10) / 10).toFixed(1).replace(/\.0$/, "")} times`;

export type PriceMapFacts = {
  cities: PriceMapCity[];
  low: number;
  high: number;
  cheapest: PriceMapCity[];
  costliest: PriceMapCity[];
  biggest: PriceMapCity;
  pricedTotal: number;
  /** The share of a city's listings that show a price, lowest first. */
  thinnest: PriceMapCity[];
};

export function priceMapFacts(d: PriceMap): PriceMapFacts {
  const cities = [...d.cities].sort((a, b) => a.median - b.median || a.name.localeCompare(b.name));
  if (cities.length < 2) throw new Error("the price map needs at least two cities");
  const low = cities[0].median;
  const high = cities[cities.length - 1].median;
  return {
    cities,
    low,
    high,
    cheapest: cities.filter((c) => c.median === low),
    costliest: cities.filter((c) => c.median === high),
    biggest: [...cities].sort((a, b) => b.priced - a.priced || a.name.localeCompare(b.name))[0],
    pricedTotal: cities.reduce((n, c) => n + c.priced, 0),
    thinnest: [...cities].filter((c) => c.listed > 0).sort((a, b) => a.priced / a.listed - b.priced / b.listed || a.name.localeCompare(b.name)),
  };
}

const venues = (n: number) => `${n.toLocaleString("en-IN")} priced venue${n === 1 ? "" : "s"}`;
const isAre = (xs: unknown[]) => (xs.length === 1 ? "is" : "are");
const hasHave = (xs: unknown[]) => (xs.length === 1 ? "has" : "have");

/** The cities the post links by name, in this order, when they are on the map. */
const FEATURED = ["nashik", "pune", "hyderabad", "bangalore", "mumbai", "delhi", "chennai"];

export function buildPriceMapPost(d: PriceMap): Post {
  const f = priceMapFacts(d);
  const day = dayWords(d.asOf);
  const SRC = `TapTurf database, ${day.short}`;
  const n = f.cities.length;
  const cheap = f.cheapest[0];
  const dear = f.costliest[0];
  const cheapNames = listWords(f.cheapest.map((c) => c.name));
  const dearNames = listWords(f.costliest.map((c) => c.name));
  const one = f.cheapest.length === 1 && f.costliest.length === 1;
  const by = (id: string) => f.cities.find((c) => c.id === id);
  const range = `from ${rupees(f.low)} in ${cheapNames} to ${rupees(f.high)} in ${dearNames}`;

  const atOrBelow = f.cities.filter((c) => c.median <= 1000);
  const atOrAbove = f.cities.filter((c) => c.median >= 1200);
  const thin = f.thinnest[0];
  const mumbai = by("mumbai");
  const aboveMumbai = mumbai ? f.cities.filter((c) => c.median > mumbai.median) : [];
  const standOut: string[] = [];
  if (atOrBelow.length && atOrAbove.length) {
    standOut.push(
      `${listWords(atOrBelow.map((c) => c.name))} ${atOrBelow.length === 1 ? "sits" : "all sit"} at or below ₹1,000, while ${listWords(atOrAbove.map((c) => c.name))} ${isAre(atOrAbove)} at ₹1,200 or more.`,
    );
  }
  standOut.push(`${f.biggest.name}, with the largest priced sample at ${f.biggest.priced.toLocaleString("en-IN")} venues, has a median of ${rupees(f.biggest.median)}.`);
  if (mumbai && aboveMumbai.length) {
    standOut.push(
      `Mumbai, often assumed to be the costliest, comes in at ${rupees(mumbai.median)}, below ${aboveMumbai.length <= 3 ? listWords(aboveMumbai.map((c) => c.name)) : `${aboveMumbai.length} other cities`}, though only ${mumbai.priced} of its ${mumbai.listed} listings show a price.`,
    );
  } else if (thin) {
    standOut.push(`${thin.name} shows a price on only ${thin.priced} of its ${thin.listed} listings, so its median rests on a small sample.`);
  }

  const blocks: Block[] = [
    {
      type: "p",
      text:
        (one ? `The same hour of turf costs ${timesWords(f.high / f.low)} as much in ${dear.name} as in ${cheap.name}. ` : `The same hour of turf costs ${timesWords(f.high / f.low)} as much in the costliest city on this map as in the cheapest. `) +
        `We took every active venue on TapTurf with a listed hourly price and worked out the median for each city. ${cheapNames} ${isAre(f.cheapest)} the cheapest at ${rupees(f.low)} an hour. ${dearNames} ${isAre(f.costliest)} the costliest at ${rupees(f.high)}. ` +
        (one
          ? `Split across a 7-a-side game, that is about ${rupees(perHead(f.low, 14))} a head in ${cheap.name} and ${rupees(perHead(f.high, 14))} in ${dear.name}.`
          : `Split across a 7-a-side game, that is about ${rupees(perHead(f.low, 14))} a head at the cheapest median and ${rupees(perHead(f.high, 14))} at the costliest.`),
    },
    {
      type: "callout",
      title: "Read this first",
      text: `These are prices as listed on TapTurf on ${day.long}, not confirmed by owners. Listings come mainly from Google Maps and similar public sources. Only cities with at least ${d.minPriced} venues showing a price are included. We refresh this page from the database about once a month. Always confirm the rate with the venue before you book.`,
    },
    {
      type: "stat-grid",
      items: [
        { value: rupees(f.low), label: `Cheapest city median: ${cheapNames}`, hint: f.cheapest.length === 1 ? venues(cheap.priced) : `${f.cheapest.length} cities` },
        { value: rupees(f.high), label: `Costliest city median: ${dearNames}`, hint: f.costliest.length === 1 ? venues(dear.priced) : `${f.costliest.length} cities` },
        ...(d.top ? [{ value: rupees(d.top.rate), label: "Highest listed hourly rate", hint: `One venue in ${d.top.city}` }] : []),
        { value: f.pricedTotal.toLocaleString("en-IN"), label: "Priced venues in this map", hint: SRC },
      ],
    },
    {
      type: "image",
      src: "/blog/art/india-turf-price-map-card.png",
      alt: `Square share card: India's Turf Price Map, median listed hourly turf price by city, ${SRC}`,
      caption: `Save this card and send it to your group. Source: ${SRC}. Prices as listed, not confirmed.`,
    },

    { type: "h2", text: "The leaderboard: median hourly turf price by city" },
    {
      type: "p",
      text: "Cities are sorted from cheapest to costliest median. Per-head figures are simple arithmetic: the city median divided by 14 players for 7-a-side football and by 12 players for box cricket, rounded to the nearest rupee. Real games often run longer than an hour or have fewer players.",
    },
    {
      type: "table",
      caption: `Listed hourly turf prices by city (${SRC})`,
      columns: ["City", "Priced venues", "Median", "Lowest", "Highest", "7-a-side per head (14)", "Box cricket per head (12)"],
      rows: f.cities.map((c) => [c.name, c.priced, rupees(c.median), rupees(c.low), rupees(c.high), rupees(perHead(c.median, 14)), rupees(perHead(c.median, 12))]),
    },
    { type: "p", text: `A few things stand out. ${standOut.join(" ")}` },
  ];

  if (d.top) {
    const topCity = f.cities.find((c) => c.name === d.top!.city);
    blocks.push(
      { type: "h2", text: "The single most expensive hour on TapTurf" },
      {
        type: "p",
        text:
          `The highest rate listed on TapTurf is ${rupees(d.top.rate)} an hour, for ${d.top.when} slots at ${d.top.name}${d.top.area ? ` in ${d.top.area}, ${d.top.city}` : ` in ${d.top.city}`}.` +
          (d.top.morning && d.top.morning !== d.top.rate ? ` Its listed morning rate is ${rupees(d.top.morning)}.` : "") +
          (topCity ? ` That is ${timesWords(d.top.rate / topCity.median)} ${topCity.name}'s own median, which shows how wide prices run inside one city.` : "") +
          (d.next ? ` The next highest listed ${d.next.cities.length === 1 ? "rate is" : "rates are"} ${rupees(d.next.rate)}, at ${d.next.cities.length === 1 ? "a venue" : "venues"} in ${listWords(d.next.cities)}.` : ""),
      },
      { type: "cta", text: "See the listing, with photos and listed rates.", href: `/turf/${d.top.slug}`, label: d.top.name },
    );
  }

  const nashik = by("nashik");
  const pune = by("pune");
  if (nashik && pune) {
    blocks.push(
      { type: "h2", text: "Nashik vs Pune" },
      {
        type: "p",
        text:
          `Nashik's median is ${rupees(nashik.median)} an hour and Pune's is ${rupees(pune.median)}. For a 7-a-side game that works out to roughly ${rupees(perHead(nashik.median, 14))} a head in Nashik against ${rupees(perHead(pune.median, 14))} in Pune. ` +
          `Pune's listed rates run from ${rupees(pune.low)} to ${rupees(pune.high)}, and Nashik's from ${rupees(nashik.low)} to ${rupees(nashik.high)}. Nashik's figure comes from ${venues(nashik.priced)}, so treat it as a guide. Our full comparison has sports, areas and more caveats.`,
      },
      { type: "cta", text: "Nashik and Pune compared in detail.", href: "/blog/nashik-vs-pune-turfs-listed-prices-2026", label: "Read: Nashik vs Pune turfs" },
    );
  }

  const featured = FEATURED.map(by).filter((c): c is PriceMapCity => !!c);
  const ctaLine = (c: PriceMapCity) =>
    f.cheapest.length === 1 && c.id === cheap.id
      ? "Cheapest median on the map."
      : f.costliest.length === 1 && c.id === dear.id
        ? "Costliest median on the map."
        : c.id === f.biggest.id
          ? "The biggest priced list on TapTurf."
          : `${c.listed.toLocaleString("en-IN")} listed turfs, ${c.priced.toLocaleString("en-IN")} with a price, at a ${rupees(c.median)} median.`;
  blocks.push(
    { type: "h2", text: "Find a turf in your city" },
    { type: "ul", items: featured.map((c) => `${c.name}: tapturf.in/${c.id}`) },
    ...featured.map((c): Block => ({ type: "cta", text: ctaLine(c), href: `/${c.id}`, label: `Turfs in ${c.name}` })),

    { type: "h2", text: "Thinking of opening a turf?" },
    {
      type: "p",
      text: "If these numbers have you wondering about the other side of the booking, our owner's guide covers land lease, set-up costs and what to check before you sign, with Nashik and Pune examples.",
    },
    { type: "cta", text: "Turf business on leased land, step by step.", href: "/blog/how-to-start-a-turf-business-nashik-pune-lease-guide", label: "Read: how to start a turf business" },

    {
      type: "callout",
      title: "Share this with your squad",
      text: "Send the price card above to your group chat and settle where the next game is cheaper. Then split the bill on TapTurf.",
    },
    { type: "cta", text: "Splitting the hour? Here is how to do it without chasing anyone.", href: "/blog/split-turf-costs-with-squad", label: "Read: split turf costs with your squad" },

    {
      type: "faq",
      items: [
        {
          q: "Which Indian city has the cheapest turf?",
          a: `Of the ${n} cities with at least ${d.minPriced} priced venues on TapTurf, ${cheapNames} ${hasHave(f.cheapest)} the lowest median listed rate at ${rupees(f.low)} an hour (${SRC}).`,
        },
        {
          q: "Which city has the most expensive turf?",
          a: `${dearNames} ${hasHave(f.costliest)} the highest median listed rate at ${rupees(f.high)} an hour.` + (d.top ? ` The single highest listed rate is ${rupees(d.top.rate)} an hour at a venue in ${d.top.area ? `${d.top.area}, ` : ""}${d.top.city}.` : ""),
        },
        {
          q: "How much does each player pay for a turf hour?",
          a: `At the city median, a 7-a-side game with 14 players works out to between about ${rupees(perHead(f.low, 14))} a head (${cheapNames}) and ${rupees(perHead(f.high, 14))} a head (${dearNames}). This is simple arithmetic on listed prices.`,
        },
        {
          q: "Are these prices accurate?",
          a: "They are prices as listed on TapTurf and have not been confirmed by owners. Rates change, and peak evenings and weekends usually cost more. Confirm with the venue before you book.",
        },
      ],
    },

    { type: "h2", text: "About this data" },
    {
      type: "ul",
      items: [
        `Source: TapTurf database, ${day.long}, queried read-only the same day. First published 23 October 2026 and refreshed about once a month.`,
        `Threshold: only cities with at least ${d.minPriced} active venues showing a listed hourly price are included. ${n} cities qualify.`,
        "Each venue can list up to six hourly rates (morning, afternoon and evening, weekday and weekend). Medians, lowest and highest are across all listed rates in a city, not one rate per venue.",
        "Prices are as listed on TapTurf, not confirmed by owners. Listings are compiled mainly from Google Maps and similar public sources.",
        f.thinnest.length >= 2
          ? `Coverage varies. ${f.thinnest[0].name} shows a price on ${f.thinnest[0].priced} of ${f.thinnest[0].listed} listings and ${f.thinnest[1].name} on ${f.thinnest[1].priced} of ${f.thinnest[1].listed}, so their medians rest on small samples.`
          : "Coverage varies from city to city, so a median can rest on a small sample.",
        "Per-head figures are the city median divided by 14 (7-a-side) or 12 (box cricket), rounded. They are illustrations, not quotes.",
      ],
    },
  );

  return {
    slug: PRICE_MAP_SLUG,
    title: "India's Turf Price Map: What an Hour of Turf Costs in Every City",
    description: one
      ? `Median listed hourly turf price in ${n} Indian cities, ${range}, plus per-head costs. TapTurf data, ${day.long}.`
      : `Median listed hourly turf price in ${n} Indian cities, from ${rupees(f.low)} to ${rupees(f.high)} an hour, plus per-head costs. TapTurf data, ${day.long}.`,
    seoTitle: "India's Turf Price Map: What an Hour Costs in Every City",
    hook: one
      ? `An hour of turf costs a median ${rupees(f.low)} in ${cheap.name} and ${rupees(f.high)} in ${dear.name}. Here is where your city sits, and what each player pays.`
      : `An hour of turf costs a median ${rupees(f.low)} in the cheapest city and ${rupees(f.high)} in the costliest. Here is where your city sits, and what each player pays.`,
    category: "Guides",
    city: null,
    readMinutes: 5,
    publishedAt: "2026-10-23",
    updatedAt: d.asOf,
    coverEmoji: "📊",
    heroImage: {
      url: "/blog/art/india-turf-price-map.png",
      og: "https://www.tapturf.in/blog/art/india-turf-price-map-card.png",
      alt: `Bar chart of median listed hourly turf price in ${n} Indian cities, ${range}`,
    },
    keywords: [
      "turf price per hour india",
      "turf booking price",
      "turf price delhi",
      "turf price hyderabad",
      "turf price bangalore",
      "turf price mumbai",
      "turf price pune",
      "turf price nashik",
      "box cricket price per person",
      "cheapest turf city india",
    ],
    cta: { href: "/turfs", label: "Compare turfs on TapTurf" },
    blocks,
  };
}
