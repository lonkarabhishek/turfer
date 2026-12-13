import type { AccountError } from "./types";

/**
 * Deleting an account, from the website and from the app (the site owner,
 * 13 Dec 2026: "Can you also enable Account Deletion on the website? Which
 * we can use in our app as well?", and his two choices: "Erase after 7
 * days" and, for the database's one function that really removes rows,
 * "Yes, for this only").
 *
 * The rule, in one place:
 *   - Asking (POST /api/account/deletion) hides the profile, calls off the
 *     games the account hosts that have not started (their players are
 *     told) and logs this device out. Nothing else changes yet.
 *   - For CLOSE_DAYS days, logging in again shows one screen: Keep my
 *     account (DELETE /api/account/deletion) or Log out.
 *   - After that the account is erased by the database's hourly job
 *     (supabase/migrations/20270111_account_close.sql has what goes, what
 *     is cut loose and what stays).
 *   - TapTurf's own accounts cannot be deleted this way (team).
 *
 * This file is the API's shapes and every word a person reads about it.
 * Pure, relative imports only (npm run test:account).
 *
 * The API, the same for the website and the app (Authorization: Bearer
 * <the sign-in's token>, as every /api/account route):
 *   GET    /api/account/deletion              -> DeletionResponse (what it would do, or that it waits)
 *   POST   /api/account/deletion  { via? }    -> DeletionResponse (asked: waiting, with the date)
 *   DELETE /api/account/deletion              -> DeletionResponse (kept: none)
 * GET and POST /api/account/me also say `closing: { due }` while an
 * account waits, so a sign-in knows to show the Keep screen.
 */

/** How long an account waits before it is erased. The database's own number (interval '7 days'). */
export const CLOSE_DAYS = 7;

/** Where people write when they cannot do it here. */
export const CLOSE_EMAIL = "info@tapturf.in";

/** The page that explains it and does it; also the address to give an app store. */
export const CLOSE_PATH = "/delete-account";

/** What asking would do, in numbers. */
export type CloseEffects = {
  /** Games it hosts that have not started: called off. */
  games: number;
  /** People in those games, or waiting to join them: told. */
  told: number;
  /** Repeat games it runs: stopped. */
  repeats: number;
  /** Games of other hosts it is in, still to come. */
  joined: number;
  /** Turfs it runs on myTapturf. */
  turfs: number;
  tournaments: number;
  auctions: number;
};

export type Closing = { due: string };

export type DeletionError = AccountError | "team" | "off";

export type DeletionResponse =
  | { state: "none"; can: true; effects: CloseEffects }
  | { state: "none"; can: false; why: "team" }
  /** After Keep. */
  | { state: "none"; kept: boolean }
  | { state: "waiting"; due: string; calledOff?: number }
  | { error: DeletionError };

const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), 100_000) : 0);

export function toEffects(v: unknown): CloseEffects {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { games: count(o.games), told: count(o.told), repeats: count(o.repeats), joined: count(o.joined), turfs: count(o.turfs), tournaments: count(o.tournaments), auctions: count(o.auctions) };
}

/** A date the database sent, or null when it is none. */
export function toDue(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 40) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

export function toClosing(v: unknown): Closing | null {
  const due = toDue((v as { due?: unknown } | null)?.due);
  return due ? { due } : null;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Sun 20 Dec", India's calendar; the year only when it is not this one. */
export function dueDay(dueIso: string, now: Date = new Date()): string {
  const india = (d: Date) => new Date(d.getTime() + 330 * 60_000);
  const d = india(new Date(dueIso));
  if (Number.isNaN(d.getTime())) return "";
  const year = d.getUTCFullYear() === india(now).getUTCFullYear() ? "" : ` ${d.getUTCFullYear()}`;
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year}`;
}

const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

export const CLOSE_COPY = {
  title: "Delete your account",
  lead: `This deletes your TapTurf account. You get ${CLOSE_DAYS} days to change your mind; after that it can't be undone.`,
  nowHead: "Right away",
  now: "You are logged out. Your profile and username are hidden, and nobody can find or tag you.",
  waitHead: `For ${CLOSE_DAYS} days`,
  wait: "Nothing more happens. Log in again and tap Keep my account to stop it.",
  thenHead: `After ${CLOSE_DAYS} days`,
  then: "Your account is erased: your profile, username and photos, your requests and alerts, your medals, stats and match history, your reviews, and the records of what you used on TapTurf.",
  stays: "Games other people played in stay for them, without your name, number or photo.",
  events: "A tournament or auction you started stays up, with no organiser named. Take it down first if you want it gone.",
  agree: `I understand my account will be erased after ${CLOSE_DAYS} days.`,
  ask: "Delete my account",
  asking: "Deleting",
  back: "Keep my account",
  failed: "That didn't go through. Please try again.",
  slow: "Too many tries. Wait a minute and try again.",
  team: `This account can't be deleted here. Email ${CLOSE_EMAIL} and we'll help.`,
  off: `Deleting your account here isn't available yet. Email ${CLOSE_EMAIL} from the address or number on your account and we'll do it within ${CLOSE_DAYS} days.`,
  doneTitle: "Your account is set to be deleted",
  doneOut: "You are logged out on this device.",
  doneKeep: "Changed your mind? Log in before then and tap Keep my account.",
  outLead: "Log in to the account you want to delete. You'll see what it does before anything changes.",
  outLogin: "Log in to continue",
  gateTitle: "Your account is set to be deleted",
  gateOut: "Log out",
  keeping: "Keeping",
  kept: "Your account is staying. Welcome back.",
  link: "Delete my account",
  linkNote: "Removes your account and what is kept with it.",
} as const;

export function doneLine(dueIso: string, now?: Date): string {
  return `It will be erased on ${dueDay(dueIso, now)}.`;
}

export function gateLine(dueIso: string, now?: Date): string {
  return `It will be erased on ${dueDay(dueIso, now)}. Until then your profile is hidden.`;
}

/** What asking would do to this account, said before it is asked: only the lines that are true of it. */
export function effectLines(e: CloseEffects): string[] {
  const out: string[] = [];
  if (e.games > 0) {
    out.push(e.told > 0 ? `${n(e.games, "game", "games")} you host will be called off now, and ${n(e.told, "player", "players")} will be told.` : `${n(e.games, "game", "games")} you host will be called off now.`);
  }
  if (e.repeats > 0) out.push(e.repeats === 1 ? "Your repeat game stops now." : `Your ${e.repeats} repeat games stop now.`);
  if (e.joined > 0) out.push(`You stay in the ${n(e.joined, "game", "games")} you joined until your account is erased. Tell the host if you won't play.`);
  if (e.turfs > 0) out.push(`Your access to the ${n(e.turfs, "turf", "turfs")} you run on myTapturf ends when your account is erased. The listing stays.`);
  if (e.tournaments > 0 || e.auctions > 0) out.push(CLOSE_COPY.events);
  return out;
}

/** The words for a failed ask or keep. */
export function errorLine(e: DeletionError | null): string {
  if (e === "team") return CLOSE_COPY.team;
  if (e === "off") return CLOSE_COPY.off;
  if (e === "slow") return CLOSE_COPY.slow;
  return CLOSE_COPY.failed;
}
