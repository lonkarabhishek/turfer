/**
 * Three counts of the Cricket Toss page itself (the site owner, 1 Dec 2026:
 * "Track toss completion rates and engagement with other tools before and
 * after introducing ads"; supabase/migrations/20261213_toss_page.sql):
 *   view   the page was opened (once a page load)
 *   first  a toss was finished on it (the first of that page load)
 *   ad     an ad was asked for in its slot (once a page load; only ever
 *          after Accept on the cookie banner, with the switch on)
 * So a day's completion rate is first of view, and the days with ads are
 * the days with an "ad" count. Each is sent as its name and nothing else
 * to POST /api/tools/funnel { page }, which adds one to that count for the
 * India day: no account, no device tag, no cookie, nothing kept on the
 * device, so it is counted with or without the cookie banner's Accept, as
 * page views are. Pure but for the one fetch.
 */

export const PAGE_COUNTS = ["view", "first", "ad"] as const;
export type PageCount = (typeof PAGE_COUNTS)[number];

export const isPageCount = (v: unknown): v is PageCount => (PAGE_COUNTS as readonly unknown[]).includes(v);

/** Counts one. Never throws and never waits. */
export function tossPageCount(what: PageCount): void {
  if (typeof window === "undefined") return;
  try {
    void fetch("/api/tools/funnel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ page: what }), keepalive: true }).catch(() => {});
  } catch {
    // Best effort.
  }
}
