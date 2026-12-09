import { nextMonthDay, quotaLeft, type Quota } from "./quota";

/**
 * "Start the auction" asks first (the site owner, 9 Dec 2026: "make the
 * start auction button more in a way which takes confirmation ... tell
 * them once they click that you have 1 or 2 auctions left, and do you
 * really want to start the auction now. Dont leave it unattended ... when
 * someone is really sure only then he should start the auction").
 *
 * Both Start buttons on the desk (the setup card and the Live tab) open
 * one sheet (components/auction/desk/StartConfirm.tsx) with these words:
 * what starting does, that it should not be left alone (one with no
 * activity for an hour pauses by itself, 20270102_auction_idle.sql), how
 * to take a break or end it, and what the account has left this month
 * when that can be read (lib/auction/quota.ts: this auction was counted
 * when it was set up). Only "Yes, start the auction" starts it.
 *
 * Pure, relative imports only (npm run test:auction). Words people read:
 * never "book", no hurry, no amount of money.
 */

export const START_COPY = {
  title: "Start the auction now?",
  lead: "Starting opens the room on every screen: team owners, players and the hall all see it go live.",
  points: [
    "Start only when you are ready to run it. Until then you can keep changing teams, players and settings.",
    "Stay with it once it is live. An auction with no activity for an hour pauses by itself, and you can resume it.",
    "Taking a break? Use Pause. Done for the night? Use Finish.",
  ],
  confirm: "Yes, start the auction",
  starting: "Starting",
  cancel: "Not yet",
} as const;

const things = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "6 teams and 42 players are on the list." */
export function startReady(teams: number, players: number): string {
  return `${things(teams, "team", "teams")} and ${things(players, "player", "players")} are on the list.`;
}

/**
 * What the account has left this month, said at the start. This auction
 * is already one of the month's (an auction is counted when it is set
 * up), so "left" is how many more can still be set up. Null: nothing to
 * say (not signed in, not read, or an account that is not counted).
 */
export function startQuotaLine(q: Quota | null): string | null {
  if (!q || "own" in q || q.limit <= 0) return null;
  const left = quotaLeft(q);
  if (left > 0) return `This is one of your ${things(q.limit, "auction", "auctions")} this month. You can set up ${left} more.`;
  return `This is the last of your ${things(q.limit, "auction", "auctions")} this month. You can set up the next from ${nextMonthDay(q.next)}.`;
}
