/**
 * "More auctions for an account" in the admin's Auctions fold (the site
 * owner, 8 Dec 2026: every account has 2 auctions a month; "For anyone
 * who wants to use more auctions ask them to email us, and we can set it
 * up with payments"). Once that is arranged by email, the site owner
 * gives the account its own number here: looked up by one of its
 * auctions' codes or by its username, a number a month, a last day (or
 * none) and a note of what was agreed (20261231_auction_monthly.sql,
 * admin_auction_allowance and admin_auction_allowance_set, which check
 * the site owner again). Nothing is paid on TapTurf and no price is kept.
 *
 * Pure, no imports (npm run test:outreach): the parse, the checks the
 * route and the form share, and every word.
 */

/** As the database has it. */
export const ALLOWANCE_MAX = 500;
export const ALLOWANCE_NOTE_MAX = 200;
/** What every account has (lib/auction/quota.ts AUCTIONS_A_MONTH; pinned equal by the tests). */
export const ALLOWANCE_USUAL = 2;

export type Allowance = {
  /** The name on the account, or "" when it has none. */
  name: string;
  username: string | null;
  /** Auctions it started this India month (one taken down still counts). */
  used: number;
  /** The number that holds for it now. */
  limit: number;
  /** One of the site owner's own accounts: not counted. */
  own: boolean;
  /** Its own number, last day and note, when it was given them. */
  monthly: number | null;
  until: string | null;
  note: string | null;
};

export type AllowanceError = "forbidden" | "not_set_up" | "unavailable" | "none" | "bad";
export type AllowanceAnswer = { ok: true; allowance: Allowance } | { ok: false; error: AllowanceError };

const whole = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day, "2027-01-31". */
export function isDay(s: unknown): s is string {
  if (typeof s !== "string" || !DAY_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** admin_auction_allowance's answer, or null for anything else. */
export function toAllowance(raw: unknown): Allowance | null {
  const o = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  if (o.r !== "ok" || !whole(o.used) || !whole(o.limit)) return null;
  return {
    name: typeof o.name === "string" ? o.name.slice(0, 60) : "",
    username: typeof o.username === "string" && o.username ? o.username : null,
    used: o.used,
    limit: o.limit,
    own: o.own === true,
    monthly: whole(o.monthly) ? o.monthly : null,
    until: isDay(o.until) ? o.until : null,
    note: typeof o.note === "string" && o.note ? o.note.slice(0, ALLOWANCE_NOTE_MAX) : null,
  };
}

/**
 * Who is meant, as typed or pasted: an auction's code, a username with or
 * without its @, or a link to either (tapturf.in/auction/<code>,
 * tapturf.in/u/<name>). Lower case, 3 to 40 of a to z, 0 to 9 and _; null
 * for anything else.
 */
export function readWho(x: unknown): string | null {
  if (typeof x !== "string") return null;
  let s = x.trim().toLowerCase();
  const link = /\/(?:auction|u)\/([a-z0-9_]+)/.exec(s);
  if (link) s = link[1];
  s = s.replace(/^@/, "");
  return /^[a-z0-9_]{3,40}$/.test(s) ? s : null;
}

export type AllowanceSet = { who: string; monthly: number | null; until: string | null; note: string | null };

/** POST's body: who, their number a month (null: the usual), a last day (only with a number), a note. */
export function parseSetBody(x: unknown): AllowanceSet | null {
  const o = (x && typeof x === "object" && !Array.isArray(x) ? x : null) as Record<string, unknown> | null;
  if (!o) return null;
  const who = readWho(o.who);
  if (!who) return null;
  const monthly = o.monthly === null || o.monthly === undefined ? null : o.monthly;
  if (monthly !== null && (!whole(monthly) || monthly > ALLOWANCE_MAX)) return null;
  const until = o.until === null || o.until === undefined || o.until === "" ? null : o.until;
  if (until !== null && !isDay(until)) return null;
  if (o.note !== null && o.note !== undefined && typeof o.note !== "string") return null;
  const note = typeof o.note === "string" ? o.note.replace(/\s+/g, " ").trim() : "";
  if (note.length > ALLOWANCE_NOTE_MAX) return null;
  return { who, monthly, until: monthly === null ? null : until, note: note || null };
}

/** The form's number box: blank is the usual, else a whole number 0 to 500; "bad" for anything else. */
export function readMonthly(typed: string): number | null | "bad" {
  const s = typed.trim();
  if (!s) return null;
  if (!/^\d{1,3}$/.test(s)) return "bad";
  const n = Number(s);
  return n <= ALLOWANCE_MAX ? n : "bad";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "31 Jan 2027" from "2027-01-31". */
export function dayWords(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export const ALLOWANCE_COPY = {
  title: "More auctions for an account",
  intro: `Every account can start ${ALLOWANCE_USUAL} auctions a month. When someone emails for more and it is arranged, give their account its own number here. Nothing is charged on TapTurf: this only sets the number.`,
  whoLabel: "Auction code or username",
  whoHint: "Paste the code or link of one of their auctions, or their @username.",
  find: "Look up",
  monthlyLabel: "Auctions a month",
  monthlyHint: `Leave blank for the usual ${ALLOWANCE_USUAL}. 0 stops this account starting any.`,
  untilLabel: "Until (optional)",
  untilHint: "The last day it holds. After it the account is back to the usual. Blank: until you change it.",
  noteLabel: "Note (optional)",
  noteHint: "What was agreed, for you. Nobody else sees it.",
  save: "Save",
  usual: `Back to the usual ${ALLOWANCE_USUAL}`,
  saved: "Saved.",
} as const;

export function allowanceErrorText(e: AllowanceError | "network" | "who" | "monthly"): string {
  switch (e) {
    case "who":
      return "Type an auction's code or a username.";
    case "monthly":
      return `Auctions a month is a whole number from 0 to ${ALLOWANCE_MAX}, or blank.`;
    case "none":
      return "No account found for that. An auction's code finds its organiser; a username finds its account.";
    case "bad":
      return "That couldn't be saved. Check the number, the day and the note.";
    case "forbidden":
      return "Only the site owner can do this.";
    case "not_set_up":
      return "This isn't available yet: the monthly limit's database file has not been applied.";
    case "network":
      return "Couldn't reach TapTurf. Check your connection.";
    default:
      return "That didn't work. Try again in a moment.";
  }
}

/** "Asha Rao (@asha_rao)", "@asha_rao", "Asha Rao", or "An account with no name". */
export function whoLine(a: Allowance): string {
  const at = a.username ? `@${a.username}` : "";
  if (a.name && at) return `${a.name} (${at})`;
  return a.name || at || "An account with no name";
}

/** "Started 1 of 2 this month." For one of the site owner's own: that it is not counted. */
export function usedLine(a: Allowance): string {
  if (a.own) return `One of your own accounts: not counted. It started ${a.used} this month.`;
  return `Started ${a.used} of ${a.limit} this month.`;
}

/**
 * What holds for it: "The usual 2 a month.", "Its own number: 6 a month
 * until 31 Jan 2027.", "... until you change it.", and, for a number whose
 * last day has gone by (today: India's day, "2027-02-01"), that it ended
 * and the usual holds again.
 */
export function holdsLine(a: Allowance, today: string | null): string {
  if (a.monthly === null) return `The usual ${ALLOWANCE_USUAL} a month.`;
  if (a.until && today && a.until < today) return `Its own number, ${a.monthly} a month, ended on ${dayWords(a.until)}. The usual ${ALLOWANCE_USUAL} a month holds again.`;
  return `Its own number: ${a.monthly} a month ${a.until ? `until ${dayWords(a.until)}` : "until you change it"}.`;
}
