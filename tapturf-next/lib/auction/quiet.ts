import type { Auction } from "./types";

/**
 * How hard an open page follows its auction (the site owner, 9 Dec 2026:
 * "tighten the auction ... apply safeguards"). A page used to ask for the
 * auction every 12 seconds for as long as it stayed open, whatever state
 * the auction was in: a finished auction on a forgotten tab asked 7,200
 * times a day, and each ask that found the shared copy over 3 seconds old
 * had the server write it again. Nothing was wrong on screen; it was only
 * paid for.
 *
 * Now the pace follows the auction:
 *   live    it is running: live, not paused, and something changed in the
 *           last 10 minutes or a clock is still counting. Exactly as
 *           before: every 12 s with the live channel, every 3 s without.
 *   quiet   nothing on it is against a clock: being set up, paused,
 *           finished, or live with no change for 10 minutes. Every 60 s
 *           with the channel (a change still arrives at once, as a note),
 *           every 10 s without.
 *   asleep  no change for an hour (the database pauses a live one about
 *           then, 20270102_auction_idle.sql). Every 5 minutes with the
 *           channel, every minute without.
 * Whatever the pace, a change wakes the page at once: the note on the
 * channel, the answer to this page's own action, or the tab coming back
 * on screen all read the auction straight away, and a new change makes it
 * live again. A tab off screen asks nothing (as before). After two minutes
 * there it also leaves the live channel, unless the auction is running:
 * a phone in a pocket then holds no connection on a quiet auction, while a
 * running one still reaches a tab in the background exactly as it did.
 * Back on screen the page joins again and reads.
 *
 * Pure, no clock of its own: the caller passes the server's time.
 * Tests: lib/auction/quiet.test.ts (npm run test:auction).
 */

export type Pace = "live" | "quiet" | "asleep";

/** A live auction with no change for this long is no longer followed at the live pace. */
export const QUIET_AFTER_MS = 10 * 60_000;
/** No change for this long: asleep. The same hour after which the database pauses a live auction. */
export const ASLEEP_AFTER_MS = 60 * 60_000;
/** A tab off screen for this long leaves the live channel. */
export const AWAY_AFTER_MS = 2 * 60_000;
/** How often the pace is looked at again as time passes. */
export const PACE_CHECK_MS = 30_000;

/** Milliseconds between asks, with the live channel joined and without it. */
export const POLL_MS: Record<Pace, { joined: number; alone: number }> = {
  live: { joined: 12_000, alone: 3_000 },
  quiet: { joined: 60_000, alone: 10_000 },
  asleep: { joined: 5 * 60_000, alone: 60_000 },
};

type Followed = Pick<Auction, "status" | "paused" | "lot" | "nextAt" | "updated">;

/** A clock that has not run out yet: a lot's, or the gap before the next player. */
function clockRunning(a: Followed, now: number): boolean {
  if (a.status !== "live" || a.paused) return false;
  return (a.lot?.endsAt != null && a.lot.endsAt > now) || (a.nextAt != null && a.nextAt > now);
}

/** The pace for an auction as it stands at `now` (the server's clock, ms). */
export function paceOf(a: Followed, now: number): Pace {
  const idle = Math.max(0, now - a.updated);
  if (clockRunning(a, now)) return "live";
  if (idle >= ASLEEP_AFTER_MS) return "asleep";
  if (a.status === "live" && !a.paused && idle < QUIET_AFTER_MS) return "live";
  return "quiet";
}

/** Milliseconds between asks at that pace. */
export function pollEvery(pace: Pace, joined: boolean): number {
  return joined ? POLL_MS[pace].joined : POLL_MS[pace].alone;
}

/**
 * Was this auction paused after an hour of nothing? The view does not say
 * who paused it, so this is read from what it does say: it is live and
 * paused, and its last change (the pause) came an hour or more after the
 * newest thing on its feed. Then "paused after an hour with no activity"
 * is true whoever pressed it. With nothing on the feed yet it is not said.
 */
export function idlePaused(a: Pick<Auction, "status" | "paused" | "feed" | "updated">): boolean {
  if (a.status !== "live" || !a.paused) return false;
  const newest = a.feed.reduce((m, f) => Math.max(m, f.at), 0);
  return newest > 0 && a.updated - newest >= ASLEEP_AFTER_MS;
}

/** The desk's line for it, in place of "Paused. Bids wait until you resume." One line, as that one is. */
export const IDLE_PAUSED_LINE = "Paused after an hour with no activity. Resume when ready.";
