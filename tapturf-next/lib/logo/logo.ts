/**
 * A logo for an auction and for a live tournament (the site owner, 7 Dec
 * 2026: "Can we also give an option to add a logo for the auction and
 * tournament as well please?"; supabase/migrations/20261228_event_logos.sql).
 * One small picture each, set by the organiser, shown beside the name on
 * the auction's and the tournament's own pages.
 *
 * The picture is made small in the organiser's browser (components/
 * auction/imageFile.ts smallImage, whole and never cropped: a logo is
 * rarely square), sent as base64, checked on the way in exactly as an
 * auction's team logo is (lib/auction/payload.ts readImage) and again by
 * the database, and served by this app's own route at an address that
 * carries its version, so a changed logo is a new address and one taken
 * off has none. The version rides in the page's own read (an auction's
 * `logo`, a tournament read's `logo`): 0 or absent is no logo.
 *
 * This file is the address, the answers and every word people read.
 * Pure, no imports (npm run test:logo).
 */

export type LogoKind = "auction" | "tournament";
export const LOGO_KINDS: readonly LogoKind[] = ["auction", "tournament"];

/** The picture's side in pixels as the organiser's browser makes it. */
export const LOGO_SIDE = 256;

/** A version as a read gave it: a whole number from 1, else 0 (no logo). */
export function readLogoV(x: unknown): number {
  return typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= 1_000_000 ? x : 0;
}

/** Where a logo is served: /api/tournament/<code>/logo?v=3. Only called with a version over 0. */
export function logoUrl(kind: LogoKind, code: string, v: number): string {
  return `/api/${kind}/${code}/logo?v=${v}`;
}

/** What a logo change can answer. off: before the migration. */
export type LogoError = "bad" | "forbidden" | "gone" | "limit" | "slow" | "off" | "unavailable";
const LOGO_ERRORS: readonly string[] = ["bad", "forbidden", "gone", "limit", "slow", "off", "unavailable"];
export const asLogoError = (r: unknown): LogoError => (typeof r === "string" && LOGO_ERRORS.includes(r) ? (r as LogoError) : "unavailable");
export const LOGO_STATUS: Record<LogoError, number> = { bad: 400, forbidden: 403, gone: 410, limit: 429, slow: 429, off: 503, unavailable: 503 };

const WHAT: Record<LogoKind, string> = { auction: "auction", tournament: "tournament" };

export const LOGO_COPY = {
  row: "Logo",
  rowSub: (has: boolean) => (has ? "Change it or take it off" : "Shown beside the name on its page"),
  title: "Logo",
  subtitle: (kind: LogoKind) => `Shown beside the ${WHAT[kind]}'s name`,
  add: "Add a logo",
  change: "Change logo",
  remove: "Remove logo",
  hint: "Any picture from your phone. It is made small before it is sent, and shown whole.",
  /** Said once under the picker: a logo is public, as the name is. */
  shown: (kind: LogoKind) => `Anyone who opens the ${WHAT[kind]} sees it. Use a picture you have the right to use, and no person's photo without their say.`,
  added: "Logo added.",
  changed: "Logo changed.",
  removed: "Logo removed.",
  sending: "Sending the logo",
  /** The picture's own words for a screen reader: "Sunday Cup logo". */
  alt: (name: string) => `${name} logo`,
} as const;

/** What an error says under the picker. */
export function logoErrorText(e: LogoError | "picture"): string {
  switch (e) {
    case "picture":
      return "That file isn't a picture this phone can read. Try another one.";
    case "bad":
      return "That picture couldn't be used. Try another one.";
    case "forbidden":
      return "Only the organiser can change the logo.";
    case "gone":
      return "This has been taken down, so its logo can't be changed.";
    case "limit":
      return "The logo has been changed too many times. It stays as it is.";
    case "slow":
      return "One moment, then try again.";
    case "off":
      return "Logos aren't available yet.";
    default:
      return "Couldn't reach TapTurf. Check your connection and try again.";
  }
}
