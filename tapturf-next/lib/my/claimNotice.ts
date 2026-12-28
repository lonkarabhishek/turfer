import { bookingLine } from "../turfPage/noContact";
import { gamePath } from "../utils/gamePath";

// Relative imports only, so node --test runs this (lib/my/claimNotice.test.ts, npm run test:my).

/**
 * What a claimant is told when TapTurf decides their claim: one in-app
 * notification (public.notifications, made by admin_answer_owner_claim in
 * 20261106_owner_claims_clarity.sql, shown in the Me tab's Alerts and, where
 * they turned it on, as a push to their phone). Never an email or an SMS.
 * The admin route builds the words here; the database adds the type and
 * the turf's id and slug, which the Alerts list links to.
 */

export const CLAIM_APPROVED = "owner_claim_approved";
export const CLAIM_REJECTED = "owner_claim_rejected";

/** The admin's own kind line on a rejection: one line of plain text, this long at most. */
export const KIND_LINE_MAX = 200;

/** The admin's line as it goes out: whitespace folded to single spaces, cut to KIND_LINE_MAX; null when empty. */
export function kindLine(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.replace(/\s+/g, " ").trim();
  if (!s) return null;
  return s.length > KIND_LINE_MAX ? `${s.slice(0, KIND_LINE_MAX - 1).trimEnd()}…` : s;
}

// The database keeps a title to 120 characters and a message to 400 (as private.game_notify does).
const TITLE_MAX = 120;
const MESSAGE_MAX = 400;
const NAME_MAX = 60;

/** A turf's name for a notification: trimmed, never empty, cut so the message fits. */
function nameOf(turfName: string | null | undefined): string {
  const s = (turfName ?? "").replace(/\s+/g, " ").trim() || "this turf";
  return s.length > NAME_MAX ? `${s.slice(0, NAME_MAX - 1).trimEnd()}…` : s;
}

/**
 * The notification for a decision: approved (active), or rejected with the
 * admin's optional kind line. Null for any other status (revoking or
 * restoring tells nobody anything). A rejection ends with "Want to play
 * there?" and the site owner's line only where the turf's page shows it
 * (a number to contact, not a members' club: bookingLine); `page` unknown
 * keeps it.
 */
export function claimDecisionNotice(
  status: string,
  turfName: string | null | undefined,
  extra?: unknown,
  page: { hasNumber: boolean; membersOnly: boolean } = { hasNumber: true, membersOnly: false },
): { type: string; title: string; message: string } | null {
  const name = nameOf(turfName);
  if (status === "active") {
    return {
      type: CLAIM_APPROVED,
      title: "Your turf is on myTapturf now",
      message: `TapTurf confirmed that you run ${name}. Open myTapturf to keep its prices, hours and numbers right, and see who finds it.`.slice(0, MESSAGE_MAX),
    };
  }
  if (status === "rejected") {
    const line = kindLine(extra);
    const play = bookingLine(page.membersOnly, page.hasNumber);
    const message = [`TapTurf could not confirm that you run ${name}.`, line, play && `Want to play there? ${play}`].filter(Boolean).join(" ");
    return { type: CLAIM_REJECTED, title: "We couldn't confirm your claim".slice(0, TITLE_MAX), message: message.slice(0, MESSAGE_MAX) };
  }
  return null;
}

/**
 * Booking requests' notifications (20261106_booking_requests.sql): to the
 * turf's owners and managers a new request and a player's cancel, to the
 * player a confirm, a decline and the turf's cancel.
 */
export const BOOKING_TO_OWNER = ["booking_request", "booking_cancelled_by_player"] as const;
export const BOOKING_TO_PLAYER = ["booking_confirmed", "booking_declined", "booking_cancelled"] as const;

/** A tagged player is asked, once a game is over, whether they played (lib/games/played.ts). */
export const TAG_PLAYED_ASK = "game_tag_played_ask";

/**
 * An organiser is told once that their name now shows on the tournaments they started
 * (20261123_tournament_host.sql: only organisers with a public profile, from before that file).
 */
export const TOURNAMENT_HOST_SHOWN = "tournament_host_shown";

/**
 * An organiser is told once that their tournament now shows on the page of the turf they picked as its venue
 * (20261128_turf_events_notice.sql; metadata {code}: the tournament, whose Manage has the venue).
 */
export const TOURNAMENT_ON_TURF_PAGE = "tournament_on_turf_page";

/**
 * An organiser is told once that their auction, set up before TapTurf's Auctions page, now shows on it
 * (20270104_auctions_all_notice.sql; metadata {code}: the auction whose desk has Public or Private on its Share tab).
 */
export const AUCTION_NOW_LISTED = "auction_now_listed";

/**
 * A note from TapTurf to a tournament's organiser about their tournament, sent by hand (the site owner, 4 Dec 2026,
 * of an organiser who had asked Ask for a 7 over final: "send a notification on tapturf to intellinum for this";
 * metadata {code}: the tournament it opens). No job sends these.
 */
export const TOURNAMENT_NOTE = "tournament_note";

/**
 * Someone is told that a tournament's organiser added them as a manager or a scorer
 * (20261225_tournament_helpers.sql, public.tournament_helper_add; metadata {code, role}): it opens the tournament
 * and asks for this phone's access (?manage=1, as the Me tab's own link does).
 */
export const TOURNAMENT_HELPER_ADDED = "tournament_helper_added";

/**
 * A host is told once that their match or tournament, started before the Live page, now shows on it
 * (20261207_live_public_notice.sql; metadata {kind, code} and, for a match, the tool that scored it: the choice of
 * Private is under Manage, Settings on a tournament's page, and where a match is shared in its scorer).
 */
export const LIVE_NOW_PUBLIC = "live_now_public";

/**
 * The site owner's own accounts are told when someone sends a turf's details from Ask TapTurf
 * (20261208_listing_requests.sql, public.listing_request_add; lib/admin/listingRequests.ts): it opens the admin's list.
 */
export const LISTING_REQUEST_NEW = "listing_request_new";

/**
 * Someone on the app's waitlist is told the app is out for their phone (20270108_app_waitlist.sql,
 * public.admin_app_waitlist_send_claim, only when the site owner presses Send): it opens the app's page, which by
 * then carries the store's own link.
 */
export const APP_LAUNCH = "app_launch";

/**
 * The morning app reminder to mark the day's free hours (20270201_slot_push.sql, private.slot_push_run): it opens that
 * turf's Slots tab on myTapturf (metadata.turf_id, the first turf it names); a labelled test sample, myTapturf.
 */
export const SLOT_PUSH = "slot_push";

/**
 * The site owner's own accounts are told when an office asks for a turf for a corporate match
 * (20270101_corporate_requests.sql, public.corporate_request_add; lib/admin/corporateRequests.ts): it opens the admin's list.
 */
export const CORPORATE_REQUEST_NEW = "corporate_request_new";

/**
 * An account that had no username was given one and told once (20261128_usernames_assigned.sql;
 * lib/account/assigned.ts ASSIGNED_NOTICE has the words, and its test holds this type to it).
 */
export const USERNAME_ASSIGNED = "username_assigned";

/**
 * An account whose given username was private is told once when it becomes public
 * (20261220_usernames_public_existing.sql; lib/account/assigned.ts PUBLIC_NOTICE has the words, and its test holds
 * this type to it).
 */
export const USERNAME_PUBLIC = "username_public";
/** A turf owner asked to confirm the photos they added before the photo terms (20270122_owner_photo_rights.sql); metadata.turfId. */
export const OWNER_PHOTO_RIGHTS = "owner_photo_rights";
/** A finished cricket match that tagged them was added to their stats (20261229_player_stats.sql, lib/stats/career.ts). */
export const STATS_ADDED = "stats_added";

/** Invitations to a game (20261211_game_invites.sql, 20261212_game_squads.sql): to the player, with two answers; to the host, the ones that point at filling a spot. */
export const INVITE_TO_PLAYER = ["game_invite", "game_squad_invite", "game_squad_reminder"] as const;
export const INVITE_TO_HOST_FILL = ["game_invite_no", "game_fill_nudge"] as const;

/** Where tapping a notification goes, and what its small link says: a game (by its id: the page 308s to its readable URL, lib/utils/gamePath.ts), a claim decision's turf, or a booking request. Null: nowhere (it marks read). */
/** The auction notifications (20270106_auction_alerts.sql); metadata.auction is the auction's code. */
export const AUCTION_ALERTS = ["auction_outbid", "auction_won", "auction_sale", "auction_paused", "auction_resumed", "auction_finished"] as const;

export function notificationLink(type: string, metadata: unknown): { href: string; label: string | null } | null {
  const m = metadata && typeof metadata === "object" && !Array.isArray(metadata) ? (metadata as Record<string, unknown>) : {};
  const id = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v.toLowerCase() : null);
  const slug = typeof m.slug === "string" && /^[a-z0-9-]{1,120}$/.test(m.slug) ? m.slug : null;
  const turf = id(m.turfId);
  if (type === CLAIM_APPROVED && turf) return { href: `/my/turf/${turf}`, label: "Open myTapturf" };
  if (type === CLAIM_REJECTED && (slug || turf)) return { href: `/turf/${slug ?? turf}`, label: "Open the turf's page" };
  if ((BOOKING_TO_OWNER as readonly string[]).includes(type) && turf) return { href: `/my/turf/${turf}#requests`, label: "Open myTapturf" };
  if ((BOOKING_TO_PLAYER as readonly string[]).includes(type)) return { href: "/dashboard?tab=requests", label: "Your requests" };
  // "Were you at Football on Sat? Confirm it for your Passport" (20261118_game_tags_shown.sql): the card is on the Passport tab.
  if (type === TAG_PLAYED_ASK) return { href: "/dashboard?tab=passport", label: "Open your Passport" };
  // The card with Keep it and Change is at the top of the Profile section.
  if (type === USERNAME_ASSIGNED) return { href: "/dashboard?tab=profile#username", label: "Open Profile" };
  // The way to hide the profile again is the profile's own switch.
  if (type === USERNAME_PUBLIC) return { href: "/dashboard?tab=profile#find-and-tag", label: "Open Profile" };
  if (type === OWNER_PHOTO_RIGHTS) return typeof m.turfId === "string" && /^[0-9a-f-]{36}$/.test(m.turfId) ? { href: `/my/turf/${m.turfId}?tab=page#photo-rights`, label: "Confirm your photos" } : { href: "/my", label: "Open myTapturf" };
  // Their stats, and each match with "Not me", are on the Me tab's Matches.
  if (type === STATS_ADDED) return { href: "/dashboard?tab=matches#stats", label: "See your stats" };
  // The way to hide the name is the profile's own switch.
  if (type === TOURNAMENT_HOST_SHOWN) return { href: "/dashboard?tab=profile#find-and-tag", label: "Open that switch" };
  // The way to take it off the turf's page is the tournament's own venue, under Manage on its page.
  if (type === TOURNAMENT_ON_TURF_PAGE) return typeof m.code === "string" && /^[a-z0-9]{12}$/.test(m.code) ? { href: `/tournament/${m.code}`, label: "Open the tournament" } : null;
  // The way to take it off the Auctions page is Private on its desk's Share tab.
  if (type === AUCTION_NOW_LISTED) return typeof m.code === "string" && /^[a-z0-9]{12}$/.test(m.code) ? { href: `/auction/${m.code}/manage`, label: "Open the auction's desk" } : null;
  if (type === TOURNAMENT_NOTE) return typeof m.code === "string" && /^[a-z0-9]{12}$/.test(m.code) ? { href: `/tournament/${m.code}`, label: "Open the tournament" } : null;
  // The tournament's page, asked for this phone's access as it opens.
  if (type === TOURNAMENT_HELPER_ADDED) return typeof m.code === "string" && /^[a-z0-9]{12}$/.test(m.code) ? { href: `/tournament/${m.code}?manage=1`, label: "Open the tournament" } : null;
  // An auction's alerts (20270106_auction_alerts.sql): outbid, won a player, a sale, paused, back on, finished.
  if ((AUCTION_ALERTS as readonly string[]).includes(type)) return typeof m.auction === "string" && /^[a-z0-9]{12}$/.test(m.auction) ? { href: `/auction/${m.auction}`, label: "Open the auction" } : null;
  if (type === LISTING_REQUEST_NEW) return { href: "/admin#turfs-sent-in", label: "Open Turfs sent in" };
  if (type === APP_LAUNCH) return { href: "/app?from=notice", label: "Get the app" };
  if (type === SLOT_PUSH) return id(m.turf_id) ? { href: `/my/turf/${id(m.turf_id)}`, label: "Mark free hours" } : { href: "/my", label: "Open myTapturf" };
  if (type === CORPORATE_REQUEST_NEW) return { href: "/admin#corporate-requests", label: "Open Corporate requests" };
  // The way to make it private is the tournament's own settings, or the scorer that scored the match.
  if (type === LIVE_NOW_PUBLIC) {
    if (typeof m.code !== "string" || !/^[a-z0-9]{12}$/.test(m.code)) return null;
    if (m.kind === "tournament") return { href: `/tournament/${m.code}`, label: "Open the tournament" };
    if (m.kind === "match") return { href: m.tool === "board" ? "/tools/live-scoreboard" : "/tools/cricket-live-scorer", label: "Open the scorer" };
    return null;
  }
  // Older rows stored either { gameId } or { game_id }.
  const game = typeof m.gameId === "string" ? m.gameId : typeof m.game_id === "string" ? m.game_id : null;
  // An invitation opens the game at its card (the page reads the caller's invitation only at #invited); a host told
  // "can't make it", or that players are ready, lands on "Fill your open spots" (lib/ready/invites.ts).
  if (game && (INVITE_TO_PLAYER as readonly string[]).includes(type)) return { href: `${gamePath({ id: game })}#invited`, label: null };
  if (game && (INVITE_TO_HOST_FILL as readonly string[]).includes(type)) return { href: `${gamePath({ id: game })}#fill`, label: null };
  return game ? { href: gamePath({ id: game }), label: null } : null;
}
