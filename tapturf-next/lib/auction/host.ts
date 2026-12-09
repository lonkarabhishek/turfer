import { HOST_LINKS, HOST_SWITCH_NAME, toHostRead } from "../tournament/host";
import type { TournamentHost } from "../tournament/types";

/**
 * Who organises an auction (the site owner, 10 Dec 2026: "in the auction
 * page show who is the organiser of auction as well"). Named on the
 * Auctions page's card and on the auction's own page, by the rule a
 * tournament names who started it (lib/tournament/host.ts): only an
 * organiser with a public profile right now ("Let others find and tag me"
 * on), asked again on every read; and only for an auction that is public
 * (lib/auction/browse.ts), so a private auction, and one from before the
 * Auctions page whose organiser chose nothing, names nobody
 * (private.auction_host_of, 20270103_auctions_page.sql). What is shown is
 * what /u/<username> already shows: the name, the photo, the tick and the
 * best medal. Never an account id, a number or an email.
 *
 * Pure, relative imports only (npm run test:auction, browse.test.ts).
 */
export type AuctionHost = TournamentHost;

/**
 * The organiser as either side sends it: the database's
 * {u, name, photo, verified, m, n}, or the routes' own shape read again in
 * the browser. Both go through the same checks; anything that is not a
 * public organiser names nobody.
 */
export function hostOf(x: unknown): AuctionHost | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  const asDb = "username" in o ? { u: o.username, name: o.name, photo: o.photo, verified: o.verified, m: o.medal, n: o.medals } : o;
  return toHostRead(asDb).host;
}

export const HOST_COPY = {
  /** Before the organiser's name, on a card and on the auction's page. */
  by: "Organised by",
  /** On the desk's Share tab, under Public or Private. */
  note: `While this auction is public and your TapTurf profile is public, your name and photo show as its organiser, here and on the Auctions page. To hide them, pick Private, or turn off “${HOST_SWITCH_NAME}”.`,
  link: { href: HOST_LINKS.switch, label: "Open that switch" },
} as const;

/** "Organised by Asha Rao", for a screen reader and for search. */
export const hostWords = (h: Pick<AuctionHost, "name">): string => `${HOST_COPY.by} ${h.name}`;
