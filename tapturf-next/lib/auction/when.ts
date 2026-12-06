import type { AuctionStatus } from "./types";

/**
 * When an auction is held (the site owner, 6 Dec 2026: "Can we have a time
 * and date for auctions please?"): the day the organiser gave, and
 * optionally a time, in India's own clock. Kept in the auction's settings
 * as `at`: "2026-12-13" (the day alone) or "2026-12-13T18:30" (24 hour),
 * null when the organiser has not said. India has one time, UTC+5:30, and
 * no summer time, so the sums here are plain. The words are the
 * tournament page's own ("Sun 13 Dec", "6:30 pm", "12 noon":
 * lib/tournament/format.ts dayLabel and timeLabel, which the tests hold
 * these to), written here so an auction's pages do not carry the
 * tournament's code.
 *
 * Pure, relative imports only, and no clock of its own: `now` is always
 * handed in (npm run test:auction, when.test.ts).
 */

const IST_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** A day, or a day and a time: YYYY-MM-DD or YYYY-MM-DDTHH:MM. The shape only; readAt says whether it is real. */
export const AT_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/;
/** A time as a time field gives it: HH:MM, 24 hour. */
export const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
export const AT_MIN_YEAR = 2020;
export const AT_MAX_YEAR = 2100;
/** The first and last day a date field offers. */
export const AT_MIN_DAY = `${AT_MIN_YEAR}-01-01`;
export const AT_MAX_DAY = `${AT_MAX_YEAR}-12-31`;

/** The value if it is a real day (and time) within 2020 to 2100, else null: 31 Feb, 24:00, anything not text. */
export function readAt(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = AT_RE.exec(v);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < AT_MIN_YEAR || y > AT_MAX_YEAR) return null;
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  if (m[4] !== undefined && (Number(m[4]) > 23 || Number(m[5]) > 59)) return null;
  return v;
}

/** The day and the time of a valid value, as the form's two fields hold them. */
export function atParts(at: string): { day: string; time: string | null } {
  return { day: at.slice(0, 10), time: at.length > 10 ? at.slice(11, 16) : null };
}

/** What the form's two fields come to: a day, a day and a time, or null (a time with no day is nothing). Not checked: readAt and settingsWhy do that. */
export function atOf(day: string, time: string): string | null {
  if (!day) return null;
  return time ? `${day}T${time}` : day;
}

/** That moment on India's clock as epoch ms; the day alone is its first moment, 00:00 in India. NaN for what is no value. */
export function atMs(at: string): number {
  const m = AT_RE.exec(at);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), m[4] === undefined ? 0 : Number(m[4]), m[5] === undefined ? 0 : Number(m[5])) - IST_MS;
}

/** India's calendar date at `now`: YYYY-MM-DD. */
export function indiaDay(now: number): string {
  return new Date(now + IST_MS).toISOString().slice(0, 10);
}

/** "Sun 13 Dec" (lib/tournament/format.ts dayLabel). */
function dayWords(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "6:30 pm", "6 pm", "12 noon" (lib/tournament/format.ts timeLabel). */
function timeWords(time: string): string {
  const [h, m] = time.split(":").map(Number);
  if (h === 12 && m === 0) return "12 noon";
  const ap = h >= 12 ? "pm" : "am";
  const hh = ((h + 11) % 12) + 1;
  return m ? `${hh}:${String(m).padStart(2, "0")} ${ap}` : `${hh} ${ap}`;
}

/**
 * The day in words: "Today, 6:30 pm", "Tomorrow, 6:30 pm", else
 * "Sun 13 Dec, 6:30 pm"; the day alone is "Today", "Tomorrow" or
 * "Sun 13 Dec". The year is said ("Sun 12 Dec 2027") when it is not
 * India's year at `now`. Today and tomorrow are India's.
 */
export function atLabel(at: string, now: number): string {
  const { day, time } = atParts(at);
  const today = indiaDay(now);
  let words: string;
  if (day === today) words = "Today";
  else if (day === indiaDay(now + DAY_MS)) words = "Tomorrow";
  else words = day.slice(0, 4) === today.slice(0, 4) ? dayWords(day) : `${dayWords(day)} ${day.slice(0, 4)}`;
  return time ? `${words}, ${timeWords(time)}` : words;
}

/** Where its day stands against India's today: on it, before it, or still to come. The time is not looked at. */
export function atState(at: string, now: number): "past" | "today" | "soon" {
  const day = atParts(at).day;
  const today = indiaDay(now);
  return day === today ? "today" : day < today ? "past" : "soon";
}

/** The words every page leads the day with. */
export const AT_WORD = "Auction day";

/**
 * The line a page shows, "Auction day: Sun 13 Dec, 6:30 pm", or null for
 * none. Only for an auction still to start: once it is live, finished or
 * taken down its own state says more than a day does. A day that has
 * passed is no longer told to followers; the organiser's desk still shows
 * it (`keepPast`), to be put right.
 */
export function atLine(at: string | null | undefined, status: AuctionStatus, now: number, keepPast = false): string | null {
  const value = readAt(at);
  if (value === null || status !== "setup") return null;
  if (!keepPast && atState(value, now) === "past") return null;
  return `${AT_WORD}: ${atLabel(value, now)}`;
}
