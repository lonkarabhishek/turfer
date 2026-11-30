// Refreshes India's Turf Price Map (/blog/india-turf-price-map-2026) from one
// read of the database: rewrites its snapshot (content/blog/data/turfPriceMap.ts)
// and its two pictures (public/blog/art/india-turf-price-map.png, the chart,
// and -card.png, the square share card). The post's words and table are worked
// out from the snapshot by lib/blog/priceMap.ts, so nothing else changes.
//
//   node scripts/blog-price-map.mjs <input.json>            snapshot and pictures
//   node scripts/blog-price-map.mjs <input.json> --no-art   snapshot only
//
// <input.json> is { asOf, cities, rates }: the rows of the two reads in
// scripts/blog-price-map.sql. This script never talks to a database.
// The pictures are drawn as SVG here and turned into PNG by Playwright's
// Chromium (not a dependency of the app: run it where Playwright is installed).
// After a refresh: npm run check:blog and npm run test:ask, then look at both pictures.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const ROOT = process.cwd();
const [input, ...flags] = process.argv.slice(2);
if (!input) {
  console.error("usage: node scripts/blog-price-map.mjs <input.json> [--no-art]");
  process.exit(1);
}
const raw = JSON.parse(fs.readFileSync(input, "utf8"));
const MIN_PRICED = 10;

const fail = (msg) => {
  console.error(`blog-price-map: ${msg}`);
  process.exit(1);
};
const num = (v, what) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) fail(`${what} is not a number above zero: ${JSON.stringify(v)}`);
  return n;
};
const title = (id) => String(id).split(/[\s-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
const rupees = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;

if (typeof raw.asOf !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw.asOf) || Number.isNaN(Date.parse(raw.asOf))) fail("asOf must be a real YYYY-MM-DD date");
if (!Array.isArray(raw.cities) || raw.cities.length < 5) fail("cities: expected the rows of the first read (at least 5 cities)");
if (!Array.isArray(raw.rates) || raw.rates.length < 2) fail("rates: expected the rows of the second read");

const cities = raw.cities
  .map((r) => {
    const id = String(r.city ?? "").trim().toLowerCase().replace(/\s+/g, "-");
    if (!/^[a-z][a-z-]{1,40}$/.test(id)) fail(`a city that is not one: ${JSON.stringify(r.city)}`);
    const c = { id, name: title(id), priced: Math.round(num(r.venues, `${id} venues`)), listed: Math.round(num(r.listed, `${id} listed`)), median: Math.round(num(r.median, `${id} median`)), low: Math.round(num(r.lo, `${id} lowest`)), high: Math.round(num(r.hi, `${id} highest`)) };
    if (c.priced < MIN_PRICED) fail(`${id} has ${c.priced} priced venues, under the map's ${MIN_PRICED}`);
    if (c.listed < c.priced || c.low > c.median || c.median > c.high) fail(`${id}: numbers that cannot all be true: ${JSON.stringify(c)}`);
    return c;
  })
  .sort((a, b) => a.median - b.median || a.name.localeCompare(b.name));
if (new Set(cities.map((c) => c.id)).size !== cities.length) fail("a city is listed twice");

const rates = raw.rates.map((r) => ({ name: String(r.name ?? "").trim(), slug: String(r.slug ?? ""), area: r.area ? String(r.area).trim() : null, city: title(String(r.city ?? "")), rate: Math.round(num(r.top, "a top rate")), when: String(r.at ?? "").trim(), morning: r.m == null ? null : Math.round(num(r.m, "a morning rate")) })).sort((a, b) => b.rate - a.rate);
const first = rates[0];
if (!/^[a-z0-9-]{3,120}$/.test(first.slug) || !first.name || !first.when) fail(`the top venue is missing a name, slug or slot: ${JSON.stringify(first)}`);
if (rates[1].rate === first.rate) fail(`two venues share the highest rate (${rupees(first.rate)}): the post names one, so its words need a look first`);
// The venue's name without its area on the end ("... Arena Madhapur" in Madhapur).
const plain = first.area && first.name.toLowerCase().endsWith(` ${first.area.toLowerCase()}`) ? first.name.slice(0, -first.area.length).trim() : first.name;
const nextRate = rates[1].rate;
if (rates[rates.length - 1].rate === nextRate) fail(`every row after the first is at ${rupees(nextRate)}: read more rows so every venue at that rate is in`);
const next = { rate: nextRate, cities: [...new Set(rates.filter((r) => r.rate === nextRate).map((r) => r.city))].sort() };

const snapshot = { asOf: raw.asOf, minPriced: MIN_PRICED, cities, top: { rate: first.rate, when: first.when, name: plain, area: first.area, city: first.city, slug: first.slug, morning: first.morning }, next };

const day = (() => {
  const [y, m, d] = raw.asOf.split("-").map(Number);
  return `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${y}`;
})();

const ts = `import type { PriceMap } from "../../../lib/blog/priceMap";

// Written by scripts/blog-price-map.mjs from the reads in scripts/blog-price-map.sql
// (TapTurf database, ${day}, read only). Do not edit by hand: run the script again.
export const PRICE_MAP: PriceMap = ${JSON.stringify(snapshot, null, 2).replace(/"([a-zA-Z]+)":/g, "$1:")};
`;
fs.mkdirSync(path.join(ROOT, "content/blog/data"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "content/blog/data/turfPriceMap.ts"), ts);
console.log(`snapshot: ${cities.length} cities, ${cities.reduce((n, c) => n + c.priced, 0)} priced venues, ${rupees(cities[0].median)} (${cities[0].name}) to ${rupees(cities.at(-1).median)} (${cities.at(-1).name}), top ${rupees(first.rate)} at ${plain}`);

// ── The pictures: one horizontal bar a city, cheapest first, each bar labelled with its median. ──
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const INK = "#0f172a", MUTED = "#475569", FAINT = "#64748b", BAR = "#94a3b8", LOW = "#16a34a", HIGH = "#dc2626", BRAND = "#16a34a";
const FONT = "'DejaVu Sans', Verdana, Arial, sans-serif";

function chart({ w, h, top, bottom, labelX, right, titleSize, subSize, nameSize, valueSize, pad }) {
  const lo = cities[0].median, hi = cities.at(-1).median;
  const plotH = h - top - bottom;
  const row = plotH / cities.length;
  const barH = Math.min(row * 0.72, 40);
  const barX = labelX + 10;
  // Room for the costliest bar's own label after it.
  const maxW = w - right - barX - valueSize * 5.2;
  const bars = cities
    .map((c, i) => {
      const y = top + i * row + (row - barH) / 2;
      const bw = Math.max(4, (c.median / hi) * maxW);
      const fill = c.median === lo ? LOW : c.median === hi ? HIGH : BAR;
      const mid = y + barH / 2;
      return `<text x="${labelX}" y="${mid}" text-anchor="end" dominant-baseline="central" font-size="${nameSize}" fill="${INK}">${esc(c.name)}</text>
<rect x="${barX}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${barH.toFixed(1)}" fill="${fill}"/>
<text x="${(barX + bw + 8).toFixed(1)}" y="${mid}" dominant-baseline="central" font-size="${valueSize}" font-weight="700" fill="${INK}">${esc(rupees(c.median))}</text>`;
    })
    .join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${FONT}">
<rect width="${w}" height="${h}" fill="#ffffff"/>
<text x="${pad}" y="${pad + titleSize * 0.55}" font-size="${titleSize}" font-weight="700" fill="${INK}">India's Turf Price Map</text>
<text x="${w - pad}" y="${pad + titleSize * 0.55}" text-anchor="end" font-size="${titleSize * 0.88}" font-weight="700" fill="${BRAND}">TapTurf</text>
<text x="${pad}" y="${pad + titleSize * 0.55 + subSize * 1.9}" font-size="${subSize}" fill="${MUTED}">Median listed price for one hour of turf, by city</text>
${bars}
<text x="${pad}" y="${h - pad * 0.6}" font-size="${Math.round(subSize * 0.7)}" fill="${FAINT}">Source: TapTurf database, ${esc(day)}. Prices as listed, not confirmed. Cities with ${MIN_PRICED}+ priced venues.</text>
</svg>`;
}

const ART = [
  { file: "india-turf-price-map.png", w: 1200, h: 900, svg: chart({ w: 1200, h: 900, top: 150, bottom: 90, labelX: 230, right: 48, titleSize: 34, subSize: 21, nameSize: 20, valueSize: 20, pad: 48 }) },
  { file: "india-turf-price-map-card.png", w: 1080, h: 1080, svg: chart({ w: 1080, h: 1080, top: 185, bottom: 110, labelX: 226, right: 44, titleSize: 40, subSize: 23, nameSize: 23, valueSize: 23, pad: 44 }) },
];

if (flags.includes("--no-art")) {
  console.log("pictures: left as they are (--no-art)");
} else {
  let chromium;
  try {
    ({ chromium } = createRequire(import.meta.url)("playwright"));
  } catch {
    fail("the snapshot is written, but Playwright is not installed here, so the two pictures were not drawn. Run this where Playwright is, or the post will show old pictures.");
  }
  const browser = await chromium.launch();
  try {
    for (const a of ART) {
      const page = await browser.newPage({ viewport: { width: a.w, height: a.h }, deviceScaleFactor: 1 });
      await page.setContent(`<!doctype html><html><body style="margin:0;background:#fff">${a.svg}</body></html>`);
      await page.screenshot({ path: path.join(ROOT, "public/blog/art", a.file), clip: { x: 0, y: 0, width: a.w, height: a.h } });
      await page.close();
      console.log(`picture: public/blog/art/${a.file} (${a.w}x${a.h})`);
    }
  } finally {
    await browser.close();
  }
}
