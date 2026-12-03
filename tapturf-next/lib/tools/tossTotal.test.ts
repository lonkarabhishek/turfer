// Run with: npm run test:toss
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { bannedCopy } from "../seo/defaults";
import { COUNT_UP, SEEN_AHEAD_MAX, SEEN_KEY, TOSS_TOTAL_URL, TOTAL_SHOW_FROM, countUpAt, parseTotal, sinceWords, totalLine, totalNumber, withSeen } from "./tossTotal";

const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8");

test("the toss total: only a real number is one", () => {
  assert.deepEqual(parseTotal({ r: "ok", n: 575, since: "2026-10-26" }), { n: 575, since: "2026-10-26" });
  assert.deepEqual(parseTotal({ n: 0, since: null }), { n: 0, since: null });
  assert.deepEqual(parseTotal({ n: 12, since: "26 Oct" }), { n: 12, since: null }, "a day that is no day is left out");
  for (const bad of [null, undefined, "575", 575, [], {}, { n: "575" }, { n: -1 }, { n: 1.5 }, { n: Number.NaN }, { n: 2 ** 60 }]) assert.equal(parseTotal(bad), null, JSON.stringify(bad));
});

test("the toss total: the number as India writes it, and since when", () => {
  for (const [n, s] of [[0, "0"], [575, "575"], [999, "999"], [1000, "1,000"], [12345, "12,345"], [123456, "1,23,456"], [1234567, "12,34,567"], [12345678, "1,23,45,678"]] as const) assert.equal(totalNumber(n), s);
  assert.equal(sinceWords("2026-10-26"), "Oct 2026");
  assert.equal(sinceWords("2027-01-01"), "Jan 2027");
  assert.equal(sinceWords(null), null);
  assert.equal(sinceWords("2026-13-01"), null);
});

test("the toss total: the line, a toss here adds one, and a small number shows nothing", () => {
  assert.deepEqual(totalLine({ n: 575, since: "2026-10-26" }), { n: "575", words: " tosses flipped on TapTurf", since: " since Oct 2026" });
  assert.deepEqual(totalLine({ n: 999, since: "2026-10-26" }, 1), { n: "1,000", words: " tosses flipped on TapTurf", since: " since Oct 2026" });
  assert.deepEqual(totalLine({ n: 575, since: null }), { n: "575", words: " tosses flipped on TapTurf", since: "" }, "no day known: no since");
  assert.equal(totalLine(null), null);
  assert.equal(totalLine({ n: TOTAL_SHOW_FROM - 1, since: "2026-10-26" }), null);
  assert.equal(totalLine({ n: TOTAL_SHOW_FROM - 1, since: "2026-10-26" }, 5), null, "this page's own tosses do not bring the line out");
  assert.ok(totalLine({ n: TOTAL_SHOW_FROM, since: "2026-10-26" }));
  const line = totalLine({ n: 575, since: "2026-10-26" })!;
  assert.equal(bannedCopy(`${line.n}${line.words}${line.since}`), null);
});

test("the toss total: the count-up ends on the number and never passes it", () => {
  assert.equal(countUpAt(575, 0), 575 - COUNT_UP.from);
  assert.equal(countUpAt(575, COUNT_UP.ms), 575);
  assert.equal(countUpAt(575, COUNT_UP.ms * 9), 575);
  assert.equal(countUpAt(10, 0), 0, "never below zero");
  let last = 0;
  for (let ms = 0; ms <= COUNT_UP.ms; ms += 50) {
    const v = countUpAt(575, ms);
    assert.ok(v >= last && v <= 575 && Number.isInteger(v));
    last = v;
  }
});

test("the toss total: one read-only route, the page's own fetch, and nothing about who", () => {
  assert.equal(TOSS_TOTAL_URL, "/api/tools/toss-total");
  const route = read("app/api/tools/toss-total/route.ts");
  assert.match(route, /export async function GET\(\)/);
  assert.doesNotMatch(route, /export async function (POST|PUT|PATCH)/);
  assert.match(route, /"X-Robots-Tag": "noindex"/);
  const server = read("lib/tools/tossTotal.server.ts");
  assert.match(server, /accountRpcIfThere\("toss_total", \{\}\)/, "the one database read, with the server key");
  assert.match(server, /export const TOSS_TOTAL_FRESH_S = 10;/, "a toss shows for everyone within about half a minute");
  assert.match(route, /`public, max-age=0, s-maxage=[$][{]TOSS_TOTAL_FRESH_S[}], stale-while-revalidate=[$][{]TOSS_TOTAL_FRESH_S[}]`/, "the CDN keeps it a few seconds, a browser never");
  const sql = read("supabase/migrations/20261214_toss_total.sql");
  assert.match(sql, /where t\.tool = 'toss' and t\.event = 'finished'/);
  const ui = read("components/tools/toss/TossTotal.tsx");
  assert.match(ui, /fetch\(TOSS_TOTAL_URL, \{ cache: "no-store" \}\)/);
  assert.doesNotMatch(ui, /localStorage|document\.cookie/, "nothing outlasts the tab");
  assert.match(ui, /sessionStorage\.setItem\(SEEN_KEY, String\(shown\)\)/, "only the number shown, for this tab");
});

test("the toss total: it never goes back for the person looking, and a kept number must be believable", () => {
  const shared = { n: 599, since: "2026-10-26" };
  assert.equal(SEEN_KEY, "tt_toss_total_seen");
  assert.deepEqual(withSeen(shared, "601"), { n: 601, since: "2026-10-26" }, "flipped twice, reloaded before the shared copy caught up");
  assert.deepEqual(withSeen(shared, "599"), shared);
  assert.deepEqual(withSeen(shared, "580"), shared, "the shared copy has moved on: it wins");
  assert.deepEqual(withSeen(shared, null), shared);
  for (const junk of ["", "abc", "-5", "6e9", "601.5", " 601", "9".repeat(13)]) assert.deepEqual(withSeen(shared, junk), shared, JSON.stringify(junk));
  assert.deepEqual(withSeen(shared, String(599 + SEEN_AHEAD_MAX)), { n: 599 + SEEN_AHEAD_MAX, since: "2026-10-26" });
  assert.deepEqual(withSeen(shared, String(599 + SEEN_AHEAD_MAX + 1)), shared, "a number typed into the tab's storage is not shown");
  // What this tab showed counts its own tosses too: one more of its own adds one more.
  assert.equal(totalLine(withSeen(shared, "601"), 1)?.n, "602");
});
