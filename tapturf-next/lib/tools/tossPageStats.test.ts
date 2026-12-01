import { test } from "node:test";
import assert from "node:assert/strict";
import { DAYS_MIN, PAGE_COPY, RATE_MIN, beforeAfter, pageLine, pageRows, rateOf, toTossPage } from "./tossPageStats";
import { PAGE_COUNTS, isPageCount } from "./tossPage";
import { parsePage, parseStep } from "./funnelRoute";
import type { FunnelDay } from "./funnel";

const F = (day: string, o: Partial<FunnelDay> = {}): FunnelDay => ({ day, toss: 0, share: 0, tool: 0, scorer: 0, signup: 0, match: 0, game: 0, ...o });

test("toss page: the three counts, and what the route takes", () => {
  assert.deepEqual([...PAGE_COUNTS], ["view", "first", "ad"], "the migration's three");
  assert.equal(isPageCount("view"), true);
  assert.equal(isPageCount("toss"), false);
  assert.equal(parsePage({ page: "view" }), "view");
  assert.equal(parsePage({ page: "ad" }), "ad");
  for (const bad of [{ page: "toss" }, { page: "view", step: "toss" }, { page: 1 }, {}, null, [], "view"]) assert.equal(parsePage(bad), null, JSON.stringify(bad));
  assert.equal(parseStep({ page: "view" }), null, "a page count is not a funnel step");
  assert.equal(parsePage({ step: "toss" }), null, "and a step is not a page count");
});

test("toss page: what the database answers is read strictly", () => {
  const p = toTossPage({ days: 60, since: "2026-10-03", today: "2026-12-01", daily: [{ day: "2026-11-30", view: 100, first: 40, ad: 0 }, { day: "2026-12-01", view: 50.9, first: -3, ad: "7" }, { day: "soon", view: 1 }, null] });
  assert.deepEqual(p, { days: 60, since: "2026-10-03", today: "2026-12-01", daily: [{ day: "2026-12-01", view: 50, first: 0, ad: 0 }, { day: "2026-11-30", view: 100, first: 40, ad: 0 }] }, "the newest day first; a number that is not one is zero; a row that is no day is left out");
  assert.equal(toTossPage(null), null);
  assert.equal(toTossPage({ since: "x", today: "2026-12-01", daily: [] }), null);
});

test("toss page: the funnel's counts sit beside each day", () => {
  const page = toTossPage({ days: 60, since: "2026-10-03", today: "2026-12-01", daily: [{ day: "2026-12-01", view: 200, first: 90, ad: 30 }, { day: "2026-11-30", view: 100, first: 40, ad: 0 }] })!;
  const rows = pageRows(page, [F("2026-12-01", { tool: 10, scorer: 5, share: 20 })]);
  assert.deepEqual(rows, [
    { day: "2026-12-01", days: 1, view: 200, first: 90, ad: 30, tools: 15, share: 20 },
    { day: "2026-11-30", days: 1, view: 100, first: 40, ad: 0, tools: 0, share: 0 },
  ], "another tool or the scorer are one number; a day the funnel has no row for is zeros");
  assert.deepEqual(pageRows(page, null).map((r) => [r.tools, r.share]), [[0, 0], [0, 0]], "the funnel unreadable: its side is zeros, the page's counts stand");
});

test("toss page: before and after the first day an ad was asked for", () => {
  const day = (d: number, view: number, first: number, ad: number, tools = 0) => ({ day: `2026-12-${String(d).padStart(2, "0")}`, days: 1, view, first, ad, tools, share: 0 });
  const none = beforeAfter([day(3, 100, 40, 0), day(2, 100, 50, 0), day(1, 100, 30, 0)]);
  assert.deepEqual([none.adsFrom, none.before, none.after.days, none.comparable], [null, { days: 3, view: 300, first: 120, ad: 0, tools: 0, share: 0 }, 0, false], "no ad yet: every day is the baseline");
  const rows = [day(6, 100, 44, 30, 9), day(5, 100, 46, 28, 8), day(4, 100, 45, 25, 10), day(3, 100, 40, 0, 10), day(2, 100, 50, 0, 12), day(1, 100, 30, 0, 8)];
  const s = beforeAfter(rows);
  assert.equal(s.adsFrom, "2026-12-04", "the first day with an ad, whatever order the rows come in");
  assert.deepEqual(s.before, { days: 3, view: 300, first: 120, ad: 0, tools: 30, share: 0 });
  assert.deepEqual(s.after, { days: 3, view: 300, first: 135, ad: 83, tools: 27, share: 0 });
  assert.equal(s.comparable, true);
  assert.equal(beforeAfter(rows.slice(1)).comparable, false, `fewer than ${DAYS_MIN} days on one side is not a comparison yet`);
  assert.equal(beforeAfter([day(4, 10, 4, 3), day(3, 10, 4, 0), day(2, 10, 5, 0), day(1, 10, 3, 0), day(5, 10, 4, 3), day(6, 10, 4, 2)]).comparable, false, `nor fewer than ${RATE_MIN} visits`);
});

test("toss page: a share is said only with enough visits, and the words", () => {
  assert.equal(RATE_MIN, 50);
  assert.equal(rateOf(40, 100), "40%");
  assert.equal(rateOf(3, 100), "3%");
  assert.equal(rateOf(7, 200), "3.5%");
  assert.equal(rateOf(0, 100), "0%");
  assert.equal(rateOf(10, 49), null, "under 50 visits a percentage is noise");
  assert.deepEqual(pageLine("Before ads (3 days)", { days: 3, view: 300, first: 120, ad: 0, tools: 30, share: 15 }), { label: "Before ads (3 days)", view: "300", first: "120 (40%)", tools: "30 (10%)", share: "15 (5%)", ad: "0 (0%)" });
  assert.deepEqual(pageLine("x", { days: 1, view: 20, first: 9, ad: 0, tools: 1, share: 0 }), { label: "x", view: "20", first: "9", tools: "1", share: "0", ad: "0" }, "too few visits: counts only");
  assert.equal(PAGE_COPY.before({ days: 1, view: 0, first: 0, ad: 0, tools: 0, share: 0 }), "Before ads (1 day)");
  assert.equal(PAGE_COPY.after({ days: 4, view: 0, first: 0, ad: 0, tools: 0, share: 0 }), "Since ads (4 days)");
  assert.equal(PAGE_COPY.adsFrom("2026-12-04"), "Ads first ran on 4 Dec.");
  assert.match(PAGE_COPY.limits, /so a small difference is not the ad's doing\.$/, "it says what the comparison cannot show");
});
