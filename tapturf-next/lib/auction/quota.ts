/**
 * How many auctions one account may start (the site owner, 8 Dec 2026:
 * "Limit auctions to 2 auction per user per month. If they want more,
 * ask them to contact us ... we can set it up with payments").
 *
 * The rule, kept by the database (20261231_auction_monthly.sql): 2 in
 * one month of India's calendar on every account, one taken down still
 * counted. An account that wants more writes to TapTurf, and the site
 * owner gives it its own number from the admin page once that is
 * arranged. Nothing is paid on TapTurf: the arrangement is made by email.
 * The site owner's own accounts are not counted.
 *
 * What more may cost is said, as an example and never as a fixed price
 * (the site owner, 11 Dec 2026: "if people need more than 2 auctions, they
 * can email us and we might ask for a reasonable amount to give them more
 * auctions like 1000 rupees for 5 auctions ... All to prevent misuse and
 * spams"). The example is MORE_EXAMPLE, his own numbers, written once here;
 * the terms page, the privacy page, the create page and Ask TapTurf all
 * read it from this file.
 *
 * Pure, no imports (npm run test:auction). Words people read: never
 * "book", no hurry, and no amount of money but that one example.
 */

/** What every account has in a month. */
export const AUCTIONS_A_MONTH = 2;

/** The site owner's own example of what more may cost: an example, never a price list. */
export const MORE_EXAMPLE = { rupees: 1000, auctions: 5 } as const;
/** "₹1,000 for 5 auctions". */
export const moreExample = (): string => `₹${MORE_EXAMPLE.rupees.toLocaleString("en-IN")} for ${MORE_EXAMPLE.auctions} auctions`;

/** What an account has this month; own: the site owner's, not counted. */
export type Quota = { used: number; limit: number; next: number } | { own: true };

/** public.auction_quota's answer, or null for anything else. */
export function readQuota(x: unknown): Quota | null {
  const o = (x && typeof x === "object" && !Array.isArray(x) ? x : {}) as Record<string, unknown>;
  if (o.own === true) return { own: true };
  const whole = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
  if (!whole(o.used) || !whole(o.limit) || !whole(o.next)) return null;
  return { used: o.used as number, limit: Math.min(o.limit as number, 500), next: o.next as number };
}

/** How many more this account may start this month. Not counted: plenty. */
export const quotaLeft = (q: Quota): number => ("own" in q ? Infinity : Math.max(0, q.limit - q.used));

function things(n: number): string {
  return `${n} ${n === 1 ? "auction" : "auctions"}`;
}

/** "1 January": the day the next month begins, in India. */
export function nextMonthDay(next: number): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long" }).format(new Date(next));
}

export const QUOTA_COPY = {
  /** For anyone, signed in or not: what every account has. */
  rule: `Every account can start ${things(AUCTIONS_A_MONTH)} a month, free.`,
  /** How to get more: said beside the address to write to. An example of what it may cost, never a fixed price (it is arranged by email). */
  more: `Need more? Email us. We may ask a reasonable amount for them, for example ${moreExample()}.`,
  /** Why there is a limit at all: the site owner's own reason. */
  why: "The limit is there to prevent misuse and spam.",
  moreCta: "Email us for more",
  /** The card when none are left. */
  noneTitle: "That's this month's auctions",
  subject: "More auctions on TapTurf",
} as const;

/**
 * One line for the create page, from what the account has:
 * "You have 1 of 2 left this month." With none left: "You've started
 * your 2 auctions for this month. You can start the next from 1
 * January." Nothing for an account that is not counted.
 */
export function quotaLine(q: Quota): string {
  if ("own" in q) return "";
  const left = quotaLeft(q);
  if (left > 0) return `You have ${left} of ${q.limit} left this month.`;
  if (q.limit === 0) return "This account can't start auctions right now. Email us and we'll look into it.";
  return `You've started your ${things(q.limit)} for this month. You can start the next from ${nextMonthDay(q.next)}.`;
}

/** What a refused create says (the database's `month`): the same sentence, from what the answer carries. */
export function monthText(next?: number, limit?: number): string {
  const n = typeof limit === "number" && limit >= 0 ? limit : AUCTIONS_A_MONTH;
  if (n === 0) return "This account can't start auctions right now. Email us and we'll look into it.";
  const base = `You've started your ${things(n)} for this month.`;
  return next ? `${base} You can start the next from ${nextMonthDay(next)}.` : `${base} You can start the next one next month.`;
}

/**
 * The email that asks for more, to TapTurf's own address: a subject, and
 * a first line that names the account by its public username when there
 * is one, so the site owner can find it. Only what the person can see and
 * change before they send it.
 */
export function moreMailto(email: string, username?: string | null): string {
  const who = username && /^[a-z][a-z0-9_]{2,19}$/.test(username) ? `My TapTurf username: @${username}\n` : "";
  const body = `Hi TapTurf,\n\nI'd like to run more than ${things(AUCTIONS_A_MONTH)} a month.\n${who}How many I need a month: \nWhat they are for: \n`;
  return `mailto:${email}?subject=${encodeURIComponent(QUOTA_COPY.subject)}&body=${encodeURIComponent(body)}`;
}
