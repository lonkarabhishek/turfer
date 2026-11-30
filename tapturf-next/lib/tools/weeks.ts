/**
 * Weekly returning tool users, for the admin's Tools page (the site
 * owner, 30 Nov 2026: "Track weekly returning tool users."): what
 * public.admin_tool_weeks answers
 * (supabase/migrations/20261204_tool_weeks.sql), read back row by row,
 * and every word the table says. Nothing new is collected: the weeks are
 * counted from the tool use log TapTurf has kept since 27 Oct 2026.
 * A week is India's, Monday to Sunday. Pure, no imports
 * (npm run test:toss).
 */

/** One week as the database answers it. */
export type ToolWeekRow = {
  week_start: string;
  signed: number;
  guests: number;
  signed_back: number;
  guests_back: number;
  signed_before: number;
  guests_before: number;
  uses: number;
  untagged: number;
};

export type ToolWeek = {
  /** The Monday, YYYY-MM-DD. */
  start: string;
  /** "23 Nov to 29 Nov" */
  label: string;
  /** The week still running: its numbers are so far. */
  current: boolean;
  /** Different people who used a tool: accounts and device tags. */
  people: number;
  signed: number;
  guests: number;
  /** Of them, also used a tool the week before: the weekly returning users. */
  back: number;
  signedBack: number;
  guestsBack: number;
  /** Of them, never seen in an earlier week. */
  fresh: number;
  /** Uses started, and those by nobody who can be told apart (no account, no device tag). */
  uses: number;
  untagged: number;
  /** The week before's people, when that week is in the list: what "came back" is a share of. null: not known. */
  lastWeek: number | null;
};

export const WEEKS_SHOWN = 12;
/** A share is said only from this many people the week before, as the admin's other rates are. */
export const RATE_MIN = 10;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const count = (x: unknown): number => (typeof x === "number" && Number.isInteger(x) && x >= 0 ? x : 0);

/** "23 Nov": a calendar date as written, no clock or time zone involved. */
function dayWords(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** The date `days` after a YYYY-MM-DD date. */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** "23 Nov to 29 Nov": Monday to Sunday. */
export function weekLabel(start: string): string {
  return `${dayWords(start)} to ${dayWords(addDays(start, 6))}`;
}

/**
 * admin_tool_weeks' rows, newest week first, each checked field by field;
 * a row that is not a week is left out. The first row is the week still
 * running. A count can never say more came back than were there.
 */
export function toToolWeeks(rows: readonly unknown[] | null | undefined): ToolWeek[] {
  const out: ToolWeek[] = [];
  for (const r of rows ?? []) {
    const x = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    if (typeof x.week_start !== "string" || !DAY.test(x.week_start) || out.some((w) => w.start === x.week_start)) continue;
    const signed = count(x.signed);
    const guests = count(x.guests);
    const signedBack = Math.min(count(x.signed_back), signed);
    const guestsBack = Math.min(count(x.guests_back), guests);
    const before = Math.min(count(x.signed_before), signed) + Math.min(count(x.guests_before), guests);
    const uses = count(x.uses);
    out.push({ start: x.week_start, label: weekLabel(x.week_start), current: false, people: signed + guests, signed, guests, back: signedBack + guestsBack, signedBack, guestsBack, fresh: signed + guests - before, uses, untagged: Math.min(count(x.untagged), uses), lastWeek: null });
  }
  out.sort((a, b) => (a.start < b.start ? 1 : -1));
  return out.map((w, i) => ({ ...w, current: i === 0, lastWeek: out[i + 1]?.start === addDays(w.start, -7) ? out[i + 1].people : null }));
}

/** "4 of last week's 12 came back (33%)"; without a share under RATE_MIN people; "" when the week before is not known or had nobody. */
export function backWords(w: Pick<ToolWeek, "back" | "lastWeek">): string {
  if (!w.lastWeek) return "";
  const share = w.lastWeek >= RATE_MIN ? ` (${Math.round((w.back / w.lastWeek) * 100)}%)` : "";
  return `${w.back} of last week's ${w.lastWeek} came back${share}`;
}

export const WEEKS_COPY = {
  heading: "Week by week",
  sub: "People who used a free tool each week, and how many of them had also used one the week before. Weeks are Monday to Sunday, India time.",
  cols: { week: "Week", people: "People", back: "Came back", fresh: "New", uses: "Uses" },
  soFar: "so far",
  people: (w: Pick<ToolWeek, "signed" | "guests">) => `${w.signed} signed in · ${w.guests} guest${w.guests === 1 ? "" : "s"}`,
  none: "No one used a tool in these weeks.",
  /** What the count cannot see, said once under the table. */
  limits:
    "A guest is counted only when their browser keeps a tag for this, which it does only after Accept on the cookie banner, so guests are undercounted. The tag starts over when someone signs in or out, so a guest who signs in counts as new that week. Counted since 27 Oct 2026.",
  untagged: (n: number) => `${n} more use${n === 1 ? " was" : "s were"} by guests with no tag, who can't be counted as people.`,
} as const;
