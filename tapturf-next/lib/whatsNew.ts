// Relative imports only (none): node --test runs this (lib/whatsNew.test.ts, npm run test:consent).

/**
 * "What's new on TapTurf", shown once to someone who has been here before
 * (the site owner, 6 Dec 2026: "show a whats new guide for anyone
 * returning for one time"). This file has the note itself, every word of
 * it, and the one rule for showing it; components/whatsnew/WhatsNew.tsx
 * draws it.
 *
 * The rule (whatsNewTurn):
 * - Each note has an id. A device that has seen the note with this id (or
 *   was new when it came out) is never shown it again: one first-party
 *   mark in localStorage, WHATS_NEW_KEY, holding the id and nothing else.
 *   No identifier, never sent anywhere, kept with or without cookie
 *   consent (it is what stops the note from coming back).
 * - "Been here before" is someone signed in, or a browser that has
 *   answered the cookie question. Anyone else is new: nothing is new to
 *   them, so the device is marked without showing anything.
 * - It opens only on the browsing pages in WHATS_NEW_PAGES, never over
 *   another dialog, never in the same visit as one of the sign-in asks,
 *   and never on the scoring tools, an auction, the sign-in or the admin.
 * To announce something later: change WHATS_NEW.id and its items.
 *
 * Words: plain, no hurry, no made-up numbers, never the word "book".
 */

export const WHATS_NEW_KEY = "tapturf_whats_new_v1";

export type WhatsNewItem = { key: "auction" | "home" | "live" | "tools"; title: string; line: string; href: string };

export const WHATS_NEW = {
  id: "2026-12-a",
  title: "What's new on TapTurf",
  lead: "A few things we added since you were last here.",
  done: "Got it",
  items: [
    { key: "auction", title: "Player auctions", line: "Run a live auction for your tournament: teams with a purse each, bids, and final squads to share.", href: "/auction" },
    { key: "home", title: "A home that shows what's next", line: "Signed in, your home lists what is on for you: your next game, auctions, live matches and the turfs you contacted.", href: "/" },
    { key: "live", title: "Live scores and tournaments", line: "Follow matches ball by ball on the Live page, or score your own and share the link.", href: "/live" },
    { key: "tools", title: "Free tools for the ground", line: "A toss, an umpire counter, a team splitter and a scorer, on your phone.", href: "/tools" },
  ] as WhatsNewItem[],
} as const;

/** The pages it may open on: the home, the Me tab and the two lists. */
export const WHATS_NEW_PAGES = ["/", "/dashboard", "/games", "/turfs"] as const;
export const whatsNewPage = (path: string) => (WHATS_NEW_PAGES as readonly string[]).includes(path);

/**
 * What to do on this page load. "show": open the note (and mark it seen).
 * "mark": new here, so mark the device and show nothing. "wait": been here
 * before, but this is not a page for it. "no": already seen.
 */
export function whatsNewTurn(o: { seen: string | null; returning: boolean; path: string }, id: string = WHATS_NEW.id): "show" | "mark" | "wait" | "no" {
  if (o.seen === id) return "no";
  if (!o.returning) return "mark";
  return whatsNewPage(o.path) ? "show" : "wait";
}

/** The mark as stored (the id), or null for anything else that is there. */
export function readSeen(raw: string | null): string | null {
  return typeof raw === "string" && /^[a-z0-9-]{1,24}$/.test(raw) ? raw : null;
}
