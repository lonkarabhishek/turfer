/**
 * Emails (supabase/migrations/20261110_email.sql): the six the site owner
 * approved, sent through Resend from /api/email/dispatch. Types and
 * constants shared by the sender, the templates and the Me tab. Its only
 * imports are the owners' two emails' own words (lib/email/slotReminder.ts,
 * lib/email/bookingEmail.ts).
 *
 *   GET   /api/account/emails                   -> EmailPrefsResponse (the caller's own)
 *   PATCH /api/account/emails  { requests?, changes?, reminders?, slots?, bookings? } -> EmailPrefsResponse
 *   GET   /email/off?t=<token>                   the link in an email: what it turns off, and a button
 *   POST  /email/off?t=<token>                   turns it off (the button, or a mail app's one-click)
 *   POST  /api/email/dispatch                    from the database (x-revalidate-secret)
 *   POST  /api/email/webhook                     from Resend (Svix signature): bounces and complaints
 */

import { BOOKING_SWITCH_DETAIL, BOOKING_SWITCH_LABEL, type BookingWhat } from "./bookingEmail";
import { SLOT_SWITCH_DETAIL, SLOT_SWITCH_LABEL, type SlotTurf } from "./slotReminder";

/**
 * What an email is about: one per outbox kind (private.email_outbox.kind),
 * and slot_reminder (20261129_slot_reminders.sql), which the outbox keeps as
 * a 'reminder' row about slots and the job names by its own kind; and, the
 * same way, booking_owner (20261226_booking_emails.sql): a turf's people
 * told of a booking request.
 */
export type EmailKind = "welcome" | "join_request" | "request_waiting" | "request_accepted" | "game_cancelled" | "game_changed" | "reminder" | "slot_reminder" | "booking_owner";

/** The Me tab's three switches for everyone, the turf owners' two (slots, bookings), and all of them (the Welcome email's link). */
export type EmailGroup = "requests" | "changes" | "reminders";
export type SwitchGroup = EmailGroup | "slots" | "bookings";
export type OffGroup = SwitchGroup | "all";

export const EMAIL_GROUPS: readonly EmailGroup[] = ["requests", "changes", "reminders"];

/** The switch each kind belongs to (private.email_group); Welcome has none, its link turns off all. */
export const GROUP_OF: Record<EmailKind, SwitchGroup | null> = {
  welcome: null,
  join_request: "requests",
  request_waiting: "requests",
  request_accepted: "requests",
  game_cancelled: "changes",
  game_changed: "changes",
  reminder: "reminders",
  slot_reminder: "slots",
  booking_owner: "bookings",
};

/** The switches' names, on the Me tab and on the page a link opens. */
export const GROUP_LABEL: Record<OffGroup, string> = {
  requests: "Join requests and answers",
  changes: "Game changes",
  reminders: "Reminders",
  slots: SLOT_SWITCH_LABEL,
  bookings: BOOKING_SWITCH_LABEL,
  all: "All TapTurf emails",
};

/** What each switch covers, in a line. */
export const GROUP_DETAIL: Record<OffGroup, string> = {
  requests: "When someone asks to join your game, a request still waiting, and when a host lets you in.",
  changes: "When a game you are in or asked to join is cancelled, or its venue, day or time changes.",
  reminders: "The day before a game and about 3 hours before it starts.",
  slots: SLOT_SWITCH_DETAIL,
  bookings: BOOKING_SWITCH_DETAIL,
  all: "Every email from TapTurf about your account and your games.",
};

/** CLAIM_MAX: the most emails one claim leases (private.email_claim_max()). */
export const CLAIM_MAX = 20;

/** Where links in an email go. Emails always link to the live site. */
export const SITE = "https://www.tapturf.in";

/** A game's place, as email_claim sends it: a TapTurf turf's facts, or the venue its host typed. */
export type EmailVenue = {
  name: string | null;
  area: string | null;
  city: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  /** A typed venue's own Google Maps link. */
  maps_url: string | null;
  turf_slug: string | null;
};

export type EmailGame = {
  id: string;
  sport: string | null;
  /** YYYY-MM-DD, India time, as stored. */
  date: string;
  /** HH:MM, India time, as stored. */
  start_time: string | null;
  end_time: string | null;
  price_per_player: number | string | null;
  status: string | null;
  host_first: string | null;
  players: number | null;
  max_players: number | null;
  venue: EmailVenue;
};

/** One email to send, as email_claim leases it. Its address is used for this send only. */
export type EmailJob = {
  id: string;
  kind: EmailKind;
  user_id: string;
  to: string;
  /** The recipient's first name, when the account has one. */
  name: string | null;
  attempt: number;
  /** The page it opens, on TapTurf. */
  path: string;
  /** The recipient hosts the game. */
  you_host?: boolean;
  game?: EmailGame;
  /** reminder: tomorrow (the day before) or soon (about 3 hours before). */
  when?: "tomorrow" | "soon" | null;
  /** join_request, request_waiting: the players still waiting, by name. */
  requests?: { name: string }[];
  /** game_changed: what changed, and what the day and time were. */
  changes?: ("venue" | "time")[];
  from?: { date?: string; start_time?: string };
  /** slot_reminder: the turfs that need an update (5 at most), and how many more there are. */
  turfs?: SlotTurf[];
  more?: number;
  /** slot_reminder: which reminder in a row this is, and whether it is the last until the next update. */
  n?: number;
  last?: boolean;
  /** slot_reminder: when the database wrote the job ("3 days ago" is counted from it). */
  now?: string;
  /** booking_owner: a player sent a request, or cancelled one the turf had confirmed. */
  what?: BookingWhat;
  /** booking_owner: the turf it is at. */
  turf?: { id: string; name: string };
  /** booking_owner: the hours, in the request list's own words ("Sun 8 Nov, 7 PM to 9 PM"), and how many they are. */
  slot?: string;
  hours?: number;
  /** booking_owner: how many other requests wait at that turf. */
  waiting?: number;
};

/** What a template makes. */
export type RenderedEmail = { subject: string; preheader: string; html: string; text: string };

/** The Me tab's Emails block: the caller's own. ready false: the database has no emails yet (the block hides). */
export type EmailPrefsResponse = {
  ready: boolean;
  /** The address we email, only when Google confirmed it; else null (the block says how to add one). */
  email: string | null;
  /** That address bounced or was marked as spam: nothing is sent to it. */
  suppressed: boolean;
  requests: boolean;
  changes: boolean;
  reminders: boolean;
  /**
   * Reminders to update free slots: on or off for an account that runs a
   * claimed turf. Null for anyone else, and before the database has them
   * (20261129_slot_reminders.sql): the switch is not shown.
   */
  slots: boolean | null;
  /**
   * Emails about booking requests at a turf the account runs as its owner or
   * manager: on or off. Null for anyone else, and before the database has
   * them (20261226_booking_emails.sql): the switch is not shown.
   */
  bookings: boolean | null;
};
