/**
 * When a card's thing was set up and when it last changed, in India's day
 * and clock time, in one set of words for every list that says it: the
 * Auctions page's cards (lib/auction/browse.ts), the Live page's
 * tournament cards (lib/live/browse.ts) and My tournaments on the Me tab
 * (lib/matches/tournaments.ts). The site owner, 10 Dec 2026, of auction
 * cards: "Show created date, last updated datetime", then of tournaments:
 * "Can we add datetime to tournaments as well please?". Pure, no imports
 * (tests: lib/auction/browse.test.ts, lib/live/browse.test.ts,
 * lib/matches/matches.test.ts).
 */

export const DATE_WORDS = { created: "Created", updated: "Updated" } as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const IST_MS = 330 * 60_000;

/** India's calendar date of a moment: YYYY-MM-DD. */
const indiaDay = (ms: number) => new Date(ms + IST_MS).toISOString().slice(0, 10);

/** India's day of a moment in words: "today", "yesterday", else "Sun 7 Dec". */
export function dayOf(ms: number, now: number): string {
  const day = indiaDay(ms);
  if (day === indiaDay(now)) return "today";
  if (day === indiaDay(now - 86_400_000)) return "yesterday";
  const d = new Date(ms + IST_MS);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** India's clock time of a moment: "1:42 am", "9:10 pm", "12:05 pm". */
export function timeOf(ms: number): string {
  const d = new Date(ms + IST_MS);
  const h = d.getUTCHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h >= 12 ? "pm" : "am"}`;
}

/** dayOf, with the year when it is not this one in India: "Fri 4 Dec", "Wed 4 Dec 2024". */
export function dayYearOf(ms: number, now: number): string {
  const day = dayOf(ms, now);
  const [y, yNow] = [new Date(ms + IST_MS).getUTCFullYear(), new Date(now + IST_MS).getUTCFullYear()];
  return y === yNow ? day : `${day} ${y}`;
}

/** "Created Fri 4 Dec"; null when the list did not say when. */
export function createdWords(created: number | null, now: number): string | null {
  return created === null ? null : `${DATE_WORDS.created} ${dayYearOf(created, now)}`;
}

/** "Updated today, 1:42 am"; null when the list did not say when. */
export function updatedWords(updated: number | null, now: number): string | null {
  return updated === null ? null : `${DATE_WORDS.updated} ${dayYearOf(updated, now)}, ${timeOf(updated)}`;
}

/** Both on one line, "Created Fri 4 Dec · Updated today, 1:42 am"; what is known of it, and null when neither is. */
export function datesLine(created: number | null, updated: number | null, now: number): string | null {
  return [createdWords(created, now), updatedWords(updated, now)].filter(Boolean).join(" · ") || null;
}

/** A time the server sent as text (an ISO timestamp) in milliseconds; null when it is not one. */
export function msOf(iso: unknown): number | null {
  const ms = typeof iso === "string" ? Date.parse(iso) : NaN;
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}
