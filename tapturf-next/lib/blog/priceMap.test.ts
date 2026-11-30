// Run with: npm run test:ask
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PRICE_MAP_SLUG, buildPriceMapPost, dayWords, listWords, perHead, priceMapFacts, rupees, timesWords, type PriceMap } from "./priceMap";
import { PRICE_MAP_OCT_2026 as OCT } from "./priceMap.fixture";
import { PRICE_MAP } from "../../content/blog/data/turfPriceMap";
import { ALL_POSTS, type Block } from "../../content/blog";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const textOf = (b: Block): string => JSON.stringify(b);
const all = (d: PriceMap) => buildPriceMapPost(d).blocks.map(textOf).join("\n");

test("the small words: rupees, lists, days, per head, times", () => {
  assert.deepEqual([rupees(600), rupees(1500), rupees(924.6), rupees(104000)], ["₹600", "₹1,500", "₹925", "₹1,04,000"]);
  assert.deepEqual([listWords([]), listWords(["A"]), listWords(["A", "B"]), listWords(["A", "B", "C"])], ["", "A", "A and B", "A, B and C"]);
  assert.deepEqual(dayWords("2026-11-30"), { long: "30 November 2026", short: "30 Nov 2026" });
  assert.deepEqual(dayWords("2027-01-05"), { long: "5 January 2027", short: "5 Jan 2027" });
  assert.deepEqual([perHead(600, 14), perHead(1500, 14), perHead(600, 12), perHead(1500, 12)], [43, 107, 50, 125]);
  assert.deepEqual([timesWords(2.5), timesWords(3), timesWords(4.889), timesWords(2.04)], ["2.5 times", "3 times", "4.9 times", "2 times"]);
});

test("the post as first published: every number is the snapshot's", () => {
  const p = buildPriceMapPost(OCT);
  assert.equal(p.slug, PRICE_MAP_SLUG);
  assert.equal(p.title, "India's Turf Price Map: What an Hour of Turf Costs in Every City");
  assert.equal(p.seoTitle, "India's Turf Price Map: What an Hour Costs in Every City");
  assert.equal(p.description, "Median listed hourly turf price in 14 Indian cities, from ₹600 in Nashik to ₹1,500 in Delhi, plus per-head costs. TapTurf data, 23 October 2026.", "the description it was published with, word for word");
  assert.equal(p.hook, "An hour of turf costs a median ₹600 in Nashik and ₹1,500 in Delhi. Here is where your city sits, and what each player pays.");
  assert.deepEqual([p.publishedAt, p.updatedAt], ["2026-10-23", "2026-10-23"]);
  assert.equal(p.heroImage?.alt, "Bar chart of median listed hourly turf price in 14 Indian cities, from ₹600 in Nashik to ₹1,500 in Delhi");
  const table = p.blocks.find((b) => b.type === "table");
  assert.ok(table && table.type === "table");
  assert.equal(table.rows.length, 14);
  assert.deepEqual(table.rows[0], ["Nashik", 22, "₹600", "₹300", "₹900", "₹43", "₹50"]);
  assert.deepEqual(table.rows[13], ["Delhi", 21, "₹1,500", "₹240", "₹3,000", "₹107", "₹125"]);
  assert.deepEqual(table.rows.map((r) => r[0]), ["Nashik", "Vijayawada", "Hyderabad", "Chennai", "Kochi", "Pune", "Bangalore", "Lucknow", "Ahmedabad", "Noida", "Gurgaon", "Mumbai", "Dehradun", "Delhi"], "cheapest median first, then by name");
  const faq = p.blocks.find((b) => b.type === "faq");
  assert.deepEqual(faq && faq.type === "faq" ? faq.items.map((i) => i.q) : null, ["Which Indian city has the cheapest turf?", "Which city has the most expensive turf?", "How much does each player pay for a turf hour?", "Are these prices accurate?"], "the four questions it was published with");
  const stats = p.blocks.find((b) => b.type === "stat-grid");
  assert.ok(stats && stats.type === "stat-grid");
  assert.deepEqual(stats.items.map((i) => [i.value, i.label, i.hint]), [
    ["₹600", "Cheapest city median: Nashik", "22 priced venues"],
    ["₹1,500", "Costliest city median: Delhi", "21 priced venues"],
    ["₹4,400", "Highest listed hourly rate", "One venue in Hyderabad"],
    ["1,064", "Priced venues in this map", "TapTurf database, 23 Oct 2026"],
  ]);
  const t = all(OCT);
  for (const says of [
    "The same hour of turf costs 2.5 times as much in Delhi as in Nashik.",
    "Nashik is the cheapest at ₹600 an hour. Delhi is the costliest at ₹1,500.",
    "that is about ₹43 a head in Nashik and ₹107 in Delhi.",
    "Hyderabad, with the largest priced sample at 331 venues, has a median of ₹900.",
    "Mumbai, often assumed to be the costliest, comes in at ₹1,250, below Dehradun and Delhi, though only 19 of its 188 listings show a price.",
    "The highest rate listed on TapTurf is ₹4,400 an hour, for evening slots at Meridian Tightend Sports Arena in Madhapur, Hyderabad. Its listed morning rate is ₹3,600. That is 4.9 times Hyderabad's own median",
    "The next highest listed rates are ₹3,500, at venues in Chennai, Hyderabad and Mumbai.",
    "Nashik's median is ₹600 an hour and Pune's is ₹1,000.",
    "Of the 14 cities with at least 10 priced venues on TapTurf, Nashik has the lowest median listed rate at ₹600 an hour (TapTurf database, 23 Oct 2026).",
    "Threshold: only cities with at least 10 active venues showing a listed hourly price are included. 14 cities qualify.",
    "Coverage varies. Mumbai shows a price on 19 of 188 listings and Delhi on 21 of 104, so their medians rest on small samples.",
  ]) assert.ok(t.includes(says), says);
  const ctas = p.blocks.filter((b) => b.type === "cta").map((b) => (b.type === "cta" ? [b.href, b.text] : []));
  assert.deepEqual(ctas.filter(([h]) => ["/nashik", "/delhi", "/hyderabad", "/pune"].includes(h)), [
    ["/nashik", "Cheapest median on the map."],
    ["/pune", "291 listed turfs, 172 with a price, at a ₹1,000 median."],
    ["/hyderabad", "The biggest priced list on TapTurf."],
    ["/delhi", "Costliest median on the map."],
  ]);
});

test("it says only what a snapshot says: ties, a city gone, no record venue", () => {
  // A tie for the cheapest: said as a tie, and no sentence names one city as the cheapest.
  const tie: PriceMap = { ...OCT, cities: OCT.cities.map((c) => (c.id === "vijayawada" ? { ...c, median: 600 } : c)) };
  const tied = buildPriceMapPost(tie);
  const tt = all(tie);
  assert.ok(tt.includes("Nashik and Vijayawada are the cheapest at ₹600 an hour."));
  assert.ok(tt.includes("Nashik and Vijayawada have the lowest median listed rate"));
  assert.ok(!tt.includes("Cheapest median on the map."), "no city's link claims it alone");
  assert.match(tied.description, /in 14 Indian cities, from ₹600 to ₹1,500 an hour, plus per-head costs\./);
  assert.ok(!/as much in \w+ as in \w+\./.test(tt));
  // Without Nashik, Pune, Mumbai or a record venue: their sections and sentences are simply not there.
  const few: PriceMap = { ...OCT, cities: OCT.cities.filter((c) => !["nashik", "mumbai"].includes(c.id)), top: null, next: null };
  const ft = all(few);
  assert.ok(!ft.includes("Nashik vs Pune") && !ft.includes("Nashik's") && !ft.includes("/nashik\"") && !ft.includes("Mumbai") && !ft.includes("most expensive hour"));
  assert.ok(ft.includes("Vijayawada is the cheapest at ₹800 an hour."));
  assert.equal(buildPriceMapPost(few).blocks.filter((b) => b.type === "stat-grid").flatMap((b) => (b.type === "stat-grid" ? b.items : [])).length, 3);
  assert.throws(() => buildPriceMapPost({ ...OCT, cities: OCT.cities.slice(0, 1) }), /at least two cities/);
  // Whatever the snapshot, the words keep the house rules.
  for (const d of [OCT, tie, few, PRICE_MAP]) {
    const p = buildPriceMapPost(d);
    const words = [p.title, p.description, p.hook, all(d)].join("\n");
    assert.doesNotMatch(words, /[—–]/, "no dashes");
    assert.doesNotMatch(words, /undefined|NaN|null|₹0\b/);
    assert.ok(p.description.length >= 110 && p.description.length <= 155, `description is ${p.description.length} characters`);
    assert.match(words, /not confirmed by owners/);
  }
});

test("the live post is the builder over the live snapshot, and the snapshot holds together", () => {
  const live = ALL_POSTS.find((p) => p.slug === PRICE_MAP_SLUG);
  assert.deepEqual(live, buildPriceMapPost(PRICE_MAP));
  assert.match(read("content/blog/posts/india-turf-price-map-2026.ts"), /export const post: Post = buildPriceMapPost\(PRICE_MAP\);/);
  assert.doesNotMatch(read("content/blog/posts/india-turf-price-map-2026.ts"), /₹|type: "/, "no number and no block is typed into the post itself");
  const f = priceMapFacts(PRICE_MAP);
  assert.match(PRICE_MAP.asOf, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(PRICE_MAP.asOf >= "2026-11-30");
  assert.ok(f.cities.length >= 10, "a map of at least 10 cities");
  for (const c of f.cities) {
    assert.ok(c.priced >= PRICE_MAP.minPriced && c.listed >= c.priced && c.low <= c.median && c.median <= c.high, c.id);
    assert.match(c.id, /^[a-z][a-z-]+$/);
  }
  assert.equal(new Set(f.cities.map((c) => c.id)).size, f.cities.length);
  assert.equal(live?.updatedAt, PRICE_MAP.asOf);
  assert.equal(live?.publishedAt, "2026-10-23", "first published then; a refresh moves only updatedAt");
  // The refresh script writes exactly this snapshot, reads no database, and draws both pictures the post uses.
  const script = read("scripts/blog-price-map.mjs");
  assert.match(script, /content\/blog\/data\/turfPriceMap\.ts/);
  for (const file of ["india-turf-price-map.png", "india-turf-price-map-card.png"]) assert.ok(script.includes(file) && JSON.stringify(live).includes(file), file);
  assert.doesNotMatch(script, /supabase|createClient|fetch\(/i, "the script never talks to a database or the network");
  assert.doesNotMatch(read("scripts/blog-price-map.sql").replace(/^\s*--.*$/gm, ""), /\b(insert|update|delete|drop|alter|truncate|create)\b/i, "the reads are reads");
});
