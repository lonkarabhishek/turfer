import { hostOf, type AuctionHost } from "./host";
import { AT_WORD, atLabel, atState, indiaDay, readAt } from "./when";

/**
 * The Auctions page (/auctions): player auctions anyone can browse (the
 * site owner, 10 Dec 2026: "Can you add an auction page where we have
 * auctions like the live scorers"). Three lists, as public.auction_browse
 * answers them (supabase/migrations/20270103_auctions_page.sql): being
 * run now, coming up with a day given, and finished in the last 14 days.
 * Only an auction that is public (below) and kept with an account. A card
 * says the auction's name, where it stands, its counts, its day and who
 * organises it when that can be said (lib/auction/host.ts: a public
 * profile only); never a player or an owner. Everything else is on the
 * auction's own page. The page can be searched by an auction's or an
 * organiser's name and narrowed to one list, in the browser, over the
 * lists it already has (searchAuctions).
 *
 * Public or Private: an auction set up after the page went up is public
 * unless its organiser picks Private; one set up before is listed only
 * once its organiser picks Public, because its people were told it is
 * listed nowhere. The organiser picks when setting up and any time after
 * on the desk's Share tab.
 *
 * One list for everyone: GET /api/auction/browse, kept half a minute by
 * the data cache and the CDN. Pure, relative imports only
 * (npm run test:auction, browse.test.ts).
 */

export const AUCTIONS_PATH = "/auctions";
export const AUCTION_BROWSE_URL = "/api/auction/browse";
/** How long one read of the list is shared, in seconds, by the data cache and by the CDN. */
export const AUCTION_BROWSE_FRESH_S = 30;
/** ...and how long the CDN may hand that copy out while it asks for the next. */
export const AUCTION_BROWSE_STALE_S = 60;
/** An open page asks again this often, only while it is on screen. */
export const AUCTION_BROWSE_POLL_MS = 60_000;
/** The migration's own cap for each list. */
export const AUCTION_BROWSE_MAX = 24;
/** The data cache's tag for the list: a changed choice purges it. */
export const AUCTION_BROWSE_TAG = "auction-browse";
/** New auctions are public unless their organiser says otherwise. */
export const AUCTION_LISTED_BY_DEFAULT = true;

export type BrowseStatus = "setup" | "live" | "done";
export type BrowseAuction = {
  code: string;
  name: string;
  status: BrowseStatus;
  paused: boolean;
  teams: number;
  players: number;
  sold: number;
  /** The organiser's own day, "2026-12-13" or "2026-12-13T18:30" on India's clock; null for none. */
  at: string | null;
  /** Its last change, server ms. */
  updated: number;
  /** Its logo's version; 0 for none. */
  logo: number;
  /** Who organises it, as their public profile shows them; null for nobody to name. */
  host: AuctionHost | null;
};
export type AuctionBrowse = { live: BrowseAuction[]; soon: BrowseAuction[]; done: BrowseAuction[] };
/** GET /api/auction/browse. at: the server's clock when the list was read. */
export type AuctionBrowseResponse = AuctionBrowse & { at: number };

export const EMPTY_AUCTIONS: AuctionBrowse = { live: [], soon: [], done: [] };

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const oneLine = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const count = (x: unknown, max: number) => (typeof x === "number" && Number.isSafeInteger(x) && x >= 0 ? Math.min(x, max) : 0);
const CODE_RE = /^[a-z0-9]{12}$/;

/** One card read back without trusting it; null for anything that is not one. */
export function toCard(x: unknown): BrowseAuction | null {
  const o = obj(x);
  if (!o || typeof o.code !== "string" || !CODE_RE.test(o.code)) return null;
  const name = oneLine(o.name, 60);
  if (!name || (o.status !== "setup" && o.status !== "live" && o.status !== "done")) return null;
  if (typeof o.updated !== "number" || !Number.isSafeInteger(o.updated) || o.updated < 0) return null;
  const players = count(o.players, 500);
  return {
    code: o.code,
    name,
    status: o.status,
    paused: o.status === "live" && o.paused === true,
    teams: count(o.teams, 16),
    players,
    sold: Math.min(count(o.sold, 500), players),
    at: readAt(o.at),
    updated: o.updated,
    logo: count(o.logo, 1_000_000),
    host: hostOf(o.host),
  };
}

function cards(list: unknown, status: BrowseStatus): BrowseAuction[] {
  const out: BrowseAuction[] = [];
  for (const row of Array.isArray(list) ? list : []) {
    const c = toCard(row);
    // An auction is on the list its status says, whatever the answer says, and once.
    if (!c || c.status !== status || out.some((y) => y.code === c.code)) continue;
    out.push(c);
    if (out.length >= AUCTION_BROWSE_MAX) break;
  }
  return out;
}

/** public.auction_browse's answer; null when it is not an answer at all (a refusal, {r: unavailable}). */
export function toAuctionBrowse(data: unknown): AuctionBrowse | null {
  const o = obj(data);
  if (!o || o.r !== "ok") return null;
  return { live: cards(o.live, "live"), soon: cards(o.soon, "setup"), done: cards(o.done, "done") };
}

/** GET /api/auction/browse's body as the browser reads it, each card checked again; null when it is not that. */
export function readAuctionBrowse(body: unknown): AuctionBrowseResponse | null {
  const o = obj(body);
  if (!o || typeof o.at !== "number" || !Number.isFinite(o.at)) return null;
  if (!Array.isArray(o.live) || !Array.isArray(o.soon) || !Array.isArray(o.done)) return null;
  return { at: o.at, live: cards(o.live, "live"), soon: cards(o.soon, "setup"), done: cards(o.done, "done") };
}

export function auctionsEmpty(b: AuctionBrowse): boolean {
  return !b.live.length && !b.soon.length && !b.done.length;
}

/* ------------------------------------------------------------------ */
/* Every word the page says                                            */
/* ------------------------------------------------------------------ */

export const AUCTIONS_PAGE = {
  path: AUCTIONS_PATH,
  /** The page's name in menus. */
  nav: "Auctions",
  heading: "Player auctions",
  intro: "Cricket player auctions run on TapTurf: live now, coming up and just finished. Tap one to watch the bidding and see the squads.",
  /** The small label over the heading. */
  kicker: "On TapTurf",
  searchLabel: "Search auctions",
  searchHint: "Search by auction or organiser",
  clear: "Clear search",
  filterLabel: "Show",
  filters: { all: "All", live: "Live", soon: "Coming up", done: "Finished" },
  /** Nothing matches what was typed or picked. */
  noMatch: "No auction matches that.",
  showAll: "Show all auctions",
  /** The three numbers on a card. */
  stats: { teams: "Teams", players: "Players", sold: "Sold" },
  soonLabel: "Coming up",
  live: "Live now",
  /** Under "Live now" when no auction is being run. */
  noneLive: "No auction is being run right now.",
  soon: "Coming up",
  done: "Just finished",
  doneSub: "Finished in the last 14 days.",
  /** The whole page, when there is nothing at all to list. */
  emptyTitle: "No auctions to show right now",
  emptyLine: "When someone runs a player auction on TapTurf and keeps it public, it shows here.",
  failed: "Couldn't load the auctions. Trying again shortly.",
  loading: "Loading the auctions…",
  startTitle: "Run your own auction",
  startLine: "It's free. Your auction shows here unless you make it private.",
  start: { label: "Start an auction", href: "/auction/new" },
  how: { label: "How it works", href: "/auction" },
  liveLabel: "Live",
  pausedLabel: "Paused",
  finished: "Finished",
  watch: "Watch the auction",
  squads: "See the squads",
  open: "Open the auction",
} as const;

const things = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "6 teams · 42 players", and how many are sold once any are (or it is over). */
export function cardFacts(c: Pick<BrowseAuction, "status" | "teams" | "players" | "sold">): string {
  const facts = [things(c.teams, "team", "teams"), things(c.players, "player", "players")];
  if (c.status !== "setup" && (c.sold > 0 || c.status === "done")) facts.push(`${c.sold} sold`);
  return facts.join(" · ");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const IST_MS = 330 * 60_000;

/** India's day of a moment in words: "today", "yesterday", else "Sun 7 Dec". */
export function dayOf(ms: number, now: number): string {
  const day = indiaDay(ms);
  if (day === indiaDay(now)) return "today";
  if (day === indiaDay(now - 86_400_000)) return "yesterday";
  const d = new Date(ms + IST_MS);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/**
 * The line under a card's name saying where it stands: "Auction day: Sun
 * 13 Dec, 6:30 pm" for one coming up (its day is today or later, or the
 * list would not have it), "Finished yesterday" for one that is over;
 * nothing for one being run, whose pill says it.
 */
export function cardWhen(c: Pick<BrowseAuction, "status" | "at" | "updated">, now: number): string | null {
  if (c.status === "setup") return c.at && atState(c.at, now) !== "past" ? `${AT_WORD}: ${atLabel(c.at, now)}` : null;
  if (c.status === "done") return `${AUCTIONS_PAGE.finished} ${dayOf(c.updated, now)}`;
  return null;
}

/** What the card's link does, for a screen reader and the arrow's title. */
export function cardAction(c: Pick<BrowseAuction, "status">): string {
  return c.status === "live" ? AUCTIONS_PAGE.watch : c.status === "done" ? AUCTIONS_PAGE.squads : AUCTIONS_PAGE.open;
}

/** How far the selling has got, 0 to 100, for the card's bar; null where a bar says nothing (not started, or nobody to sell). */
export function soldShare(c: Pick<BrowseAuction, "status" | "players" | "sold">): number | null {
  if (c.status === "setup" || c.players <= 0) return null;
  return Math.round((Math.min(c.sold, c.players) / c.players) * 100);
}

/* ------------------------------------------------------------------ */
/* Search and filter                                                   */
/* ------------------------------------------------------------------ */

export type BrowseFilter = "all" | "live" | "soon" | "done";
export const BROWSE_FILTERS: readonly BrowseFilter[] = ["all", "live", "soon", "done"];
/** What a search box takes. */
export const SEARCH_MAX = 60;

/** Lower case, accents folded, anything that is not a letter or a digit a space: "Société  CUP!" is "societe cup". */
export function searchKey(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Every word typed is somewhere in the auction's name, its organiser's name or their username. */
export function matchesSearch(c: Pick<BrowseAuction, "name" | "host">, query: string): boolean {
  const words = searchKey(query.slice(0, SEARCH_MAX)).split(" ").filter(Boolean);
  if (!words.length) return true;
  const hay = searchKey(`${c.name} ${c.host ? `${c.host.name} ${c.host.username}` : ""}`);
  return words.every((w) => hay.includes(w));
}

/** The lists as searched and narrowed: a list the filter leaves out is empty, the order of each is kept. */
export function searchAuctions(b: AuctionBrowse, query: string, filter: BrowseFilter): AuctionBrowse {
  const pick = (list: BrowseAuction[], mine: BrowseFilter) => (filter === "all" || filter === mine ? list.filter((c) => matchesSearch(c, query)) : []);
  return { live: pick(b.live, "live"), soon: pick(b.soon, "soon"), done: pick(b.done, "done") };
}

/** How many each filter would show for what is typed: the number on its chip. */
export function filterCounts(b: AuctionBrowse, query: string): Record<BrowseFilter, number> {
  const all = searchAuctions(b, query, "all");
  return { all: all.live.length + all.soon.length + all.done.length, live: all.live.length, soon: all.soon.length, done: all.done.length };
}

/* ------------------------------------------------------------------ */
/* Public or Private                                                   */
/* ------------------------------------------------------------------ */

/** What the organiser's desk is told (GET-like POST /api/auction/<code>/listed). chosen: the organiser ever picked. */
export type AuctionListed = { listed: boolean; chosen: boolean };

export function readAuctionListed(x: unknown): AuctionListed | null {
  const o = obj(x);
  return o && typeof o.listed === "boolean" ? { listed: o.listed, chosen: o.chosen === true } : null;
}

export const LISTED_COPY = {
  label: "Who can find it",
  publicLine: "Anyone can find this auction on TapTurf's Auctions page and watch it. The page lists its name, its day, how many teams and players it has, and you as its organiser if your profile is public.",
  privateLine: "Only people you send the link to can see this auction. It is on no list.",
  /** Under the choice on an auction from before the page, never chosen. */
  oldLine: "This auction was set up before TapTurf's Auctions page, so it is on no list. Pick Public to list it.",
  saved: { public: "Now public. It shows on the Auctions page within a minute.", private: "Now private. It leaves the Auctions page within a minute." },
  failed: "Couldn't save that. Check your connection and try again.",
  /** Under the create form's button: what a new auction is, and where to change it. */
  createNote: "Your auction will be public on TapTurf's Auctions page, with your name as its organiser if your profile is public. To keep it to people with the link, pick Private on its Share tab.",
  /** On the player registration form: said of every auction, since a private one can be made public later. */
  registerLine: "If the organiser keeps this auction public, anyone can find it on TapTurf's Auctions page and see its players.",
} as const;

/** The line under the choice for what is picked now. */
export function listedLine(v: AuctionListed | null): string {
  if (!v) return LISTED_COPY.publicLine;
  if (v.listed) return LISTED_COPY.publicLine;
  return v.chosen ? LISTED_COPY.privateLine : LISTED_COPY.oldLine;
}
