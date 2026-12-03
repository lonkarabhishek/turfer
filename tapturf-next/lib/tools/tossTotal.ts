// No imports, so the tools' tests run this (lib/tools/tossTotal.test.ts).

/**
 * The Cricket Toss page's quiet counter (the site owner, 3 Dec 2026: "Can
 * we add a subtle toss counter? Of all the tosses that has happened till
 * now on tapturf and show it on the page maybe showing the counter nicely
 * above").
 *
 * The number is real and it is the only thing shown: the sum of the daily
 * totals of finished tosses the tools already keep (public.toss_total,
 * 20261214_toss_total.sql; counting began on 26 Oct 2026, so the line says
 * since when). The page asks GET /api/tools/toss-total once when it opens;
 * the server reads the database at most once a minute. Nothing is shown
 * until the number has come, or when it has not: the line's place is kept
 * either way, so nothing moves. A toss finished on this page adds one to
 * what is shown, as it does to the count. Pure: no clock, no network here.
 */

export const TOSS_TOTAL_URL = "/api/tools/toss-total";
/** Below this the line stays away: a small number is no line worth showing. */
export const TOTAL_SHOW_FROM = 100;
/** How far below the number the count-up starts, and how long it runs. */
export const COUNT_UP = { from: 24, ms: 700 } as const;

export type TossTotal = { n: number; since: string | null };

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** What the database or the route answered, as a total; null for anything that is not one. */
export function parseTotal(v: unknown): TossTotal | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.n !== "number" || !Number.isSafeInteger(o.n) || o.n < 0) return null;
  return { n: o.n, since: typeof o.since === "string" && DAY.test(o.since) ? o.since : null };
}

/** "1,23,456": the number as India writes it. */
export function totalNumber(n: number): string {
  const s = String(Math.max(0, Math.trunc(n)));
  if (s.length <= 3) return s;
  const head = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${head},${s.slice(-3)}`;
}

/** "Oct 2026" from the first day a toss was counted. */
export function sinceWords(since: string | null): string | null {
  if (!since || !DAY.test(since)) return null;
  return `${MONTHS[Number(since.slice(5, 7)) - 1]} ${since.slice(0, 4)}`;
}

/** The line in three parts, so the number can be set apart: "575" + " tosses flipped on TapTurf" + " since Oct 2026". Null when there is no line to show. */
export function totalLine(total: TossTotal | null, mine = 0): { n: string; words: string; since: string } | null {
  if (!total || total.n < TOTAL_SHOW_FROM) return null;
  const n = total.n + Math.max(0, Math.trunc(mine));
  const when = sinceWords(total.since);
  return { n: totalNumber(n), words: " tosses flipped on TapTurf", since: when ? ` since ${when}` : "" };
}

/** The number at a moment of the count-up: eased, whole, never past the end. */
export function countUpAt(to: number, elapsedMs: number): number {
  const from = Math.max(0, to - COUNT_UP.from);
  const t = Math.min(1, Math.max(0, elapsedMs / COUNT_UP.ms));
  const eased = 1 - (1 - t) * (1 - t);
  return Math.min(to, Math.round(from + (to - from) * eased));
}
