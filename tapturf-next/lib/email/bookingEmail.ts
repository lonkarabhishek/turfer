/**
 * Emails to a turf's people about booking requests (the site owner, 7 Dec
 * 2026: "Can we add bookings email to turf owners once they have any";
 * supabase/migrations/20261226_booking_emails.sql). A turf that takes
 * booking requests on TapTurf tells its owners and managers in the app when
 * a player sends one, and when a player cancels one the turf had confirmed;
 * the same two moments now send an email. The email names the turf and the
 * hours and nothing of the player: who asked, their number and their note
 * stay on myTapturf, as the notification never had them. The rules'
 * constants and every word a person reads are here; the template
 * (lib/email/templates.ts) only lays them out. Pure, no imports
 * (npm run test:email).
 *
 * The constants are the migration's own (private.booking_email_*);
 * scripts/sql-tests/booking_emails.check.mjs compares them.
 */

/** A new request's email waits this many minutes, so one answered at once from the app sends nothing. */
export const NEW_DELAY_MIN = 2;
/** An email queued longer ago than this is never sent. */
export const LATE_HOURS = 12;

/** What happened: a player sent a request, or cancelled one the turf had confirmed. */
export type BookingWhat = "new" | "cancelled";
export const isBookingWhat = (x: unknown): x is BookingWhat => x === "new" || x === "cancelled";

/** "New booking request: Sun 8 Nov, 7 PM to 9 PM at Kings Turf Arena". */
export function bookingSubject(what: BookingWhat, slot: string, turf: string): string {
  return `${what === "new" ? "New booking request" : "Booking cancelled"}: ${slot} at ${turf}`;
}

/**
 * Every word of the two emails. The titles and the first sentence of each are the app's own notices
 * (20261106_booking_requests.sql). Never the player's name or number, no hurry, no exclamation mark.
 */
export const BOOKING_EMAIL_COPY = {
  new: {
    preheader: "Confirm or decline it on myTapturf.",
    title: "New booking request",
    asked: (slot: string, turf: string) => `A player asked for ${slot} at ${turf}.`,
    act: "Confirm or decline it on myTapturf. You'll see who asked and their number there.",
    ends: "A request nobody answers ends at its start time.",
    waiting: (n: number) => (n === 1 ? "1 more request is waiting at this turf." : `${n} more requests are waiting at this turf.`),
    button: "Open the request",
  },
  cancelled: {
    preheader: "Those hours are free again.",
    title: "Booking cancelled",
    said: (slot: string, turf: string) => `A player cancelled ${slot} at ${turf}.`,
    free: "Those hours are free again on your slots.",
    button: "Open your slots",
  },
  why: "You run this turf's page on TapTurf and take booking requests there.",
  offLabel: "Turn off these emails",
} as const;

/** The switch, on the Me tab and on the page the email's link opens. */
export const BOOKING_SWITCH_LABEL = "Booking requests at your turf";
export const BOOKING_SWITCH_DETAIL = "For turf owners and managers: an email when a player sends a booking request, or cancels one you confirmed.";
