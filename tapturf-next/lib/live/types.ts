/**
 * Live scorecard links: the contract shared by the scorer (writes), the
 * API routes and the follower page (/live/<code>). No imports, so the
 * unit tests and both sides can use it.
 *
 * Flow. The scorer turns on a live link: their browser asks the server
 * for a code (POST /api/live/new, no database), makes a secret of its
 * own, and from then on sends the whole match after each change
 * (PUT /api/live/<code>). The first send creates the row. A match is a
 * cricket Match (Live Cricket Scorer) or a Board (Live Scoreboard,
 * kind "board"); lib/live/match.ts sanitizeLive reads either. Followers
 * open /live/<code> and poll GET /api/live/<code>, which Vercel's CDN
 * and the Next data cache answer, so the database sees about one read
 * per write however many people follow. The code and every send carry
 * the scorer's sign-in (Authorization: Bearer), which the server checks
 * (lib/live/gate.ts); a stop needs only the secret.
 */

/** 8 random base36 characters, then 4 that tag them with the server key, so made-up codes are refused without a lookup. */
export const LIVE_CODE_RE = /^[a-z0-9]{12}$/;
/** 32 random bytes as hex, made in the scorer's browser. Only its sha256 is stored. */
export const LIVE_SECRET_RE = /^[0-9a-f]{64}$/;

/** Sanitised match JSON larger than this is refused (a 100 over match is about 90 KB; a five set tennis board far less). */
export const LIVE_MAX_MATCH_CHARS = 160_000;
/** Request bodies larger than this are refused before parsing. */
export const LIVE_MAX_BODY_BYTES = 200_000;

/** The scorer sends at most once per this long, except for an innings or match end and flushes. */
export const LIVE_SEND_EVERY_MS = 2_500;
/** A scorer request is given up after this long and retried. */
export const LIVE_SEND_TIMEOUT_MS = 12_000;
/** Backoff for network errors and 5xx. */
export const LIVE_RETRY_MS = [2_000, 4_000, 8_000, 16_000, 30_000] as const;
/** keepalive bodies share a 64 KiB budget per page; bigger ones wait for the next visit. */
export const LIVE_KEEPALIVE_MAX_BYTES = 60_000;

/**
 * Followers poll this often while the match is live and the tab is visible.
 * 10 s, not the 6 s it was (23 Nov 2026): every poll is a billed request
 * whether or not the CDN answers it, a ball takes longer than this to bowl,
 * and a follower is at most one poll plus the CDN copy behind.
 */
export const LIVE_POLL_MS = 10_000;
/** ...and this often once the score has not moved for the follower page's FRESH_MS (a break, rain, a scorer who left), until the link closes. */
export const LIVE_QUIET_POLL_MS = 20_000;
/**
 * The CDN's copy of GET /api/live/<code>: fresh this many seconds, then
 * served this many more while one request refreshes it. Their sum stays
 * under LIVE_POLL_MS (follow.test.ts), so a match with one follower never
 * gets the copy its own last poll made: it is always asked afresh.
 */
export const LIVE_CDN_FRESH_S = 4;
export const LIVE_CDN_STALE_S = 5;
/** ...and this often once it is done (the last ball is often undone), for LIVE_DONE_POLL_FOR_MS. */
export const LIVE_DONE_POLL_MS = 30_000;
export const LIVE_DONE_POLL_FOR_MS = 30 * 60_000;
/** A follower poll is given up after this long. */
export const LIVE_POLL_TIMEOUT_MS = 8_000;

/**
 * A live or finished link whose last accepted update is this old or more
 * is closed: the server takes no more writes (live_match_put answers gone
 * with idle, supabase/migrations/20261029_live_idle_close.sql, which has
 * the same 2 hours), followers keep its last score, and the scorer can
 * turn it off (which clears it) or start a new link. Worked out from
 * updated_at, never stored.
 */
export const LIVE_IDLE_CLOSE_MS = 2 * 60 * 60_000;

export type LiveStatus = "live" | "done" | "stopped" | "expired";

/** Whether a link has closed for want of updates: live or done, last updated LIVE_IDLE_CLOSE_MS or more before now, both by one clock (ms). */
export function liveIdleClosed(status: string, updatedAt: number | null, now: number): boolean {
  return (status === "live" || status === "done") && updatedAt !== null && Number.isFinite(updatedAt) && now - updatedAt >= LIVE_IDLE_CLOSE_MS;
}

/**
 * A link's status as it stands at now, for the admin's list: a live link
 * closed for want of updates is "closed", which the database never stores
 * (it still says live). A finished one stays "done", its result kept.
 */
export function liveStatusAt(status: string, updatedAt: number | null, now: number): string {
  return status === "live" && liveIdleClosed(status, updatedAt, now) ? "closed" : status;
}

/** GET /api/live/<code> body (200). match is sanitised (a Match or a Board); null once stopped or expired. */
export type LiveGetResponse = {
  /** null: the code is valid but the scorer's first update has not arrived yet. */
  status: LiveStatus | "waiting";
  match: unknown | null;
  rev: number;
  /** ISO time of the last accepted update. null while waiting. */
  updatedAt: string | null;
};

/** POST /api/live/new response: login (401) without a sign-in the server verifies, limit (429), unavailable (503). */
export type LiveNewResponse = { code: string } | { error: LiveError };

/**
 * PUT /api/live/<code> body. match is the scorer's whole Match, or Board with sentAt set at send. listed: the
 * host's Public or Private choice, sent with the first write and after a change until an answer carries it back.
 */
export type LivePutBody = { secret: string; match: unknown; rev: number; listed?: boolean };
/** PATCH /api/live/<code> body: the choice alone, with the link's secret (as a stop: no sign-in, so a closed link can still be made private). */
export type LiveListedBody = { secret: string; listed: boolean };
/** The highest rev a PUT may carry (2^52), so the +1 a stop or an expiry adds stays a safe integer. Date.now() is far below it. */
export const LIVE_MAX_REV = 2 ** 52;
/** DELETE /api/live/<code> body. */
export type LiveStopBody = { secret: string };

/**
 * Write results. HTTP status in brackets; the client's response:
 * ok (200)        sentRev = rev.
 * stale (409)     carries the server's rev; set rev = serverRev + 1 and resend the latest local match.
 * slow (429)      retry after LIVE_SEND_EVERY_MS / 2.
 * forbidden (403) this browser's secret is not the link's: turn the link off locally, offer a new one.
 * gone (410)      the link was turned off or expired: turn it off locally. With idle: true it closed
 *                 after LIVE_IDLE_CLOSE_MS without an update but still shows its last score: stop
 *                 sending, keep it so it can still be turned off, and say so.
 * limit (429)     too many new links from this network (8 an hour, 30 a day), or this link has hit its write cap: stop, say so.
 * busy (503)      too many new links site-wide this hour (not this network's doing): back off and retry, keep the link on.
 * too_big (413)   the match is too long to share live: stop, say so.
 * bad (400)       malformed request: stop, report.
 * login (401)     no sign-in, or one that is not valid now or opens no account; nothing was written: get a fresh
 *                 token and try once more, then keep scoring here, stop sending and ask to log in again.
 * unavailable (503) not configured, a wrong write key, the database is down or sign-ins cannot be checked right now: back off and retry.
 */
export type LiveError = "stale" | "slow" | "forbidden" | "gone" | "limit" | "busy" | "too_big" | "bad" | "login" | "unavailable";

/** listed: the choice the server now holds, only when this write carried one and it was recorded. */
export type LivePutResponse = { ok: true; rev: number; listed?: boolean } | { error: LiveError; rev?: number; idle?: true };

/**
 * The scorer's record of a link, per match id ("m..." cricket, "b..."
 * boards), in localStorage under LIVE_LINKS_KEY. Kept outside the
 * "tapturf_scorer" prefix on purpose: LiveScorer reloads matches on
 * every storage event with that prefix, and link bookkeeping must not
 * wake the other tab.
 */
export const LIVE_LINKS_KEY = "tapturf_live_links_v1";

export type LiveLinkRecord = {
  code: string;
  secret: string;
  /** false once turned off here or refused by the server (gone, forbidden). */
  on: boolean;
  /** Bumped on every local edit: max(Date.now(), rev + 1). Never goes back. */
  rev: number;
  /** The last rev the server accepted. rev > sentRev means there is something to send. */
  sentRev: number;
  /** When the server last said ok to a write, by this browser's clock: the link closes LIVE_IDLE_CLOSE_MS after its last update. */
  okAt?: number;
  /**
   * Why the link stopped, for the share sheet. closed: gone after
   * LIVE_IDLE_CLOSE_MS without an update; on stays true, as the server
   * still shows its last score until the link is turned off.
   */
  stopped?: "off" | "gone" | "closed" | "forbidden" | "limit" | "too_big";
  createdAt: number;
  /**
   * Public or Private (lib/live/visibility.ts): true, on TapTurf's Live
   * page; false, by its link only. Absent: a link from before the Live
   * page, never chosen, which is public too.
   */
  listed?: boolean;
  /** The choice the server last said it holds. listed !== listedSent: the next send carries the choice. */
  listedSent?: boolean;
};

export type LiveLinks = { v: 1; links: Record<string, LiveLinkRecord> };

/** What the scorer's UI shows about a link. */
export type LiveSyncState = "synced" | "sending" | "offline" | "error" | "off";

export function liveUrl(origin: string, code: string): string {
  return `${origin.replace(/\/$/, "")}/live/${code}`;
}
