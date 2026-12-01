import type { FunnelDay } from "./funnel";

// Relative imports only, so the tools' tests run this (lib/tools/tossPageStats.test.ts).

/**
 * The admin's "The toss page, before and after ads" (app/admin/tools/page.tsx;
 * 20261213_toss_page.sql, 20261209_toss_funnel.sql): the site owner, 1 Dec
 * 2026, starting one ad on the Cricket Toss page: "Track toss completion
 * rates and engagement with other tools before and after introducing ads".
 *
 * Per India day: how many times the page was opened, on how many of those
 * a toss was finished, how many ads were asked for, and (from the funnel)
 * how many tosses were followed by a share or by opening another tool or
 * the scorer. The days are then split at the first day an ad was asked
 * for: before it and since. This file is the parse of what the database
 * answers, the sums and every word the tables say. Counts only; nothing in
 * them is a person.
 */

export type PageDay = { day: string; view: number; first: number; ad: number };
export type TossPage = { days: number; since: string; today: string; daily: PageDay[] };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** What admin_toss_page answers, or null for anything else. */
export function toTossPage(v: unknown): TossPage | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.since !== "string" || !DAY.test(o.since) || typeof o.today !== "string" || !DAY.test(o.today) || !Array.isArray(o.daily)) return null;
  return {
    days: count(o.days),
    since: o.since,
    today: o.today,
    daily: o.daily
      .filter((d): d is Record<string, unknown> => !!d && typeof d === "object" && typeof (d as { day?: unknown }).day === "string" && DAY.test((d as { day: string }).day))
      .map((d) => ({ day: d.day as string, view: count(d.view), first: count(d.first), ad: count(d.ad) }))
      .sort((a, b) => (a.day < b.day ? 1 : -1)),
  };
}

/** One day, or a run of days added up. tools: tosses followed by another tool or the scorer; share: by a share. */
export type PageSum = { days: number; view: number; first: number; ad: number; tools: number; share: number };
export type PageRow = PageSum & { day: string };

/** The page's days with the funnel's counts for the same days beside them, the newest first. */
export function pageRows(page: TossPage, funnel: readonly FunnelDay[] | null): PageRow[] {
  const by = new Map((funnel ?? []).map((f) => [f.day, f]));
  return page.daily.map((d) => {
    const f = by.get(d.day);
    return { day: d.day, days: 1, view: d.view, first: d.first, ad: d.ad, tools: f ? f.tool + f.scorer : 0, share: f ? f.share : 0 };
  });
}

const sum = (rows: readonly PageRow[]): PageSum =>
  rows.reduce<PageSum>((a, r) => ({ days: a.days + 1, view: a.view + r.view, first: a.first + r.first, ad: a.ad + r.ad, tools: a.tools + r.tools, share: a.share + r.share }), { days: 0, view: 0, first: 0, ad: 0, tools: 0, share: 0 });

/** A share is said only from this many visits: under it a percentage is noise. */
export const RATE_MIN = 50;
/** A comparison is called one only when each side has this many days. */
export const DAYS_MIN = 3;

/** "42%", one decimal under ten per cent; null with too few visits. */
export function rateOf(n: number, of: number): string | null {
  if (of < RATE_MIN) return null;
  const p = (n / of) * 100;
  return `${p >= 10 || p === 0 ? Math.round(p) : Math.round(p * 10) / 10}%`;
}

export type BeforeAfter = {
  /** The first day an ad was asked for; null when none has been yet. */
  adsFrom: string | null;
  before: PageSum;
  after: PageSum;
  /** Both sides have enough days and visits to be set side by side. */
  comparable: boolean;
};

/** The days split at the first day an ad was asked for. */
export function beforeAfter(rows: readonly PageRow[]): BeforeAfter {
  const withAd = rows.filter((r) => r.ad > 0).map((r) => r.day).sort();
  const adsFrom = withAd[0] ?? null;
  const before = sum(adsFrom ? rows.filter((r) => r.day < adsFrom) : rows);
  const after = sum(adsFrom ? rows.filter((r) => r.day >= adsFrom) : []);
  const enough = (s: PageSum) => s.days >= DAYS_MIN && s.view >= RATE_MIN;
  return { adsFrom, before, after, comparable: !!adsFrom && enough(before) && enough(after) };
}

const dayWords = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00Z`));

export const PAGE_COPY = {
  heading: "The toss page, before and after ads",
  sub: "The Cricket Toss page by India day: how often it was opened, how often a toss was finished, and what followed. Counted for everyone, with or without cookies; nothing here is a person.",
  none: "The toss page has not been counted yet.",
  cols: { what: "", view: "Visits", first: "Finished a toss", tools: "Then opened another tool", share: "Then shared the result", ad: "Ad asked for" },
  noAds: "No ad has been asked for yet. These days are the baseline to compare against once ads are on.",
  adsFrom: (day: string) => `Ads first ran on ${dayWords(day)}.`,
  before: (s: PageSum) => `Before ads (${s.days} day${s.days === 1 ? "" : "s"})`,
  after: (s: PageSum) => `Since ads (${s.days} day${s.days === 1 ? "" : "s"})`,
  thin: `A comparison needs at least ${DAYS_MIN} days and ${RATE_MIN} visits on each side. Until then, read the two rows as counts only.`,
  limits:
    'A visit is one page load. Finished a toss is the first toss of a page load, so its share of visits is the completion rate. The two "then" columns come from the toss funnel: tosses followed, in the same tab within the hour, by opening another tool or the scorer, or by a share; someone who tosses twice can count twice there. An ad is asked for only after Accept on the cookie banner, so most visits have none. Other things change between two periods too (the day of the week, a match day), so a small difference is not the ad\'s doing.',
  daily: "Day by day",
  dayLabel: dayWords,
} as const;

export type PageLine = { label: string; view: string; first: string; tools: string; share: string; ad: string };

const n = (v: number) => v.toLocaleString("en-IN");
const withRate = (v: number, of: number) => {
  const r = rateOf(v, of);
  return r ? `${n(v)} (${r})` : n(v);
};

/** One row of either table: counts, each with its share of visits when there are enough. */
export function pageLine(label: string, s: PageSum): PageLine {
  return { label, view: n(s.view), first: withRate(s.first, s.view), tools: withRate(s.tools, s.view), share: withRate(s.share, s.view), ad: withRate(s.ad, s.view) };
}
