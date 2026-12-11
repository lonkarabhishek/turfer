/**
 * How the phone's bottom bar (Home, Turfs, Games, Host, Me) is drawn on a
 * page (the site owner, 11 Dec 2026: "the waitlist page, can you remove
 * the navbar from Below? Home, turfs etc? Also on Live Auction match the
 * color since its dark pls"). Pure, by the page's path alone, so the
 * server's HTML and the browser agree.
 *
 * none: the app's coming-soon page (/app), which is one long dark page
 *   with its own way out at the top (the header and its menu).
 * dark: the auction pages that are a dark arena to their very foot: the
 *   front page (/auction), an auction's own page and a team owner's
 *   bidding room. The bar takes the arena's colour, and so does the room
 *   the page keeps for it.
 * light: every other page, as always.
 */
export type BottomBar = "none" | "dark" | "light";

export function bottomBarOf(path: string): BottomBar {
  const p = path.replace(/\/+$/, "") || "/";
  if (p === "/app") return "none";
  if (p === "/auction" || /^\/auction\/[a-z0-9]{12}(\/bid)?$/.test(p)) return "dark";
  return "light";
}
