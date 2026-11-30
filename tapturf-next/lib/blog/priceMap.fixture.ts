import type { PriceMap } from "./priceMap";

/**
 * The price map as first published (TapTurf database, 23 Oct 2026), kept for
 * tests: the live snapshot (content/blog/data/turfPriceMap.ts) is replaced
 * about once a month, and a test of how the post is built, or of how Ask
 * reads an article, must not change with it. The listed counts of Mumbai,
 * Delhi and Pune are the ones the post gave; the other cities' were not
 * published, so theirs here are stand-ins that keep those two the thinnest.
 */
const c = (id: string, name: string, priced: number, listed: number, median: number, low: number, high: number) => ({ id, name, priced, listed, median, low, high });
export const PRICE_MAP_OCT_2026: PriceMap = {
  asOf: "2026-10-23",
  minPriced: 10,
  cities: [
    c("nashik", "Nashik", 22, 60, 600, 300, 900),
    c("vijayawada", "Vijayawada", 28, 32, 800, 378, 1400),
    c("hyderabad", "Hyderabad", 331, 430, 900, 299, 4400),
    c("chennai", "Chennai", 50, 120, 1000, 400, 3500),
    c("kochi", "Kochi", 23, 45, 1000, 500, 1800),
    c("pune", "Pune", 172, 291, 1000, 200, 3000),
    c("bangalore", "Bangalore", 292, 380, 1100, 300, 3200),
    c("lucknow", "Lucknow", 35, 50, 1100, 699, 3000),
    c("ahmedabad", "Ahmedabad", 22, 60, 1200, 700, 3000),
    c("noida", "Noida", 16, 40, 1200, 480, 2500),
    c("gurgaon", "Gurgaon", 12, 40, 1250, 280, 2500),
    c("mumbai", "Mumbai", 19, 188, 1250, 700, 3500),
    c("dehradun", "Dehradun", 21, 36, 1300, 599, 2150),
    c("delhi", "Delhi", 21, 104, 1500, 240, 3000),
  ],
  top: { rate: 4400, when: "evening", name: "Meridian Tightend Sports Arena", area: "Madhapur", city: "Hyderabad", slug: "meridian-tightend-sports-arena-madhapur", morning: 3600 },
  next: { rate: 3500, cities: ["Chennai", "Hyderabad", "Mumbai"] },
};
