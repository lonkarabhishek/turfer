import { MAX_TEAMS } from "./types";
import {
  DATE_WORDS,
  createdWords,
  dayOf,
  dayYearOf,
  timeOf,
  updatedWords,
} from "../cardDates";
import { hostOf, type AuctionHost } from "./host";
import { AT_WORD, atLabel, atState, readAt } from "./when";

/**
 * The Auctions page (/auctions): player auctions anyone can browse (the
 * site owner, 10 Dec 2026: "Can you add an auction page where we have
 * auctions like the live scorers"; then "can we show regardless of if
 * it's open or close etc. Sorted by time created at first. Show created
 * date, last updated datetime etc etc. Also should be filterable"). One
 * list, as public.auction_browse answers it
 * (supabase/migrations/20270104_auctions_all.sql): every public auction
 * kept with an account and not taken down, whatever its status, the one
 * set up last first, 100 at most. A card says the auction's name, where
 * it stands, its counts, its day, when it was set up and last changed,
 * and who organises it when that can be said (lib/auction/host.ts: a
 * public profile only); never a player or an owner. Everything else is
 * on the auction's own page. The page is searched by an auction's or an
 * organiser's name, narrowed to one status and sorted, in the browser,
 * over the list it already has (searchAuctions).
 *
 * Public or Private: an auction is public unless its organiser picks
 * Private on the desk's Share tab, whenever it was set up (the site
 * owner, 10 Dec 2026, of the auctions from before the page: "List, and
 * tell them"; each such organiser was told once in the app,
 * 20270104_auctions_all_notice.sql).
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
/** The migration's own cap for the list. */
export const AUCTION_BROWSE_MAX = 100;
/** Cards the page shows at first, and how many more each "Show more" adds. */
export const AUCTIONS_SHOWN_STEP = 24;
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
  /** When it was set up, server ms; null when the list did not say (the database before 20270104). */
  created: number | null;
  /** Its last change, server ms. */
  updated: number;
  /** Its logo's version; 0 for none. */
  logo: number;
  /** Who organises it, as their public profile shows them; null for nobody to name. */
  host: AuctionHost | null;
};
/** Every listed auction, the one set up last first. */
export type AuctionBrowse = { list: BrowseAuction[] };
/** GET /api/auction/browse. at: the server's clock when the list was read. */
export type AuctionBrowseResponse = AuctionBrowse & { at: number };

export const EMPTY_AUCTIONS: AuctionBrowse = { list: [] };

const obj = (x: unknown): Record<string, unknown> | null =>
  x && typeof x === "object" && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : null;
const oneLine = (x: unknown, max: number) =>
  typeof x === "string"
    ? x
        .replace(/[\u0000-\u001f\u007f]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max)
    : "";
const count = (x: unknown, max: number) =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0
    ? Math.min(x, max)
    : 0;
const CODE_RE = /^[a-z0-9]{12}$/;

/** One card read back without trusting it; null for anything that is not one. */
export function toCard(x: unknown): BrowseAuction | null {
  const o = obj(x);
  if (!o || typeof o.code !== "string" || !CODE_RE.test(o.code)) return null;
  const name = oneLine(o.name, 60);
  if (
    !name ||
    (o.status !== "setup" && o.status !== "live" && o.status !== "done")
  )
    return null;
  if (
    typeof o.updated !== "number" ||
    !Number.isSafeInteger(o.updated) ||
    o.updated < 0
  )
    return null;
  const players = count(o.players, 500);
  return {
    code: o.code,
    name,
    status: o.status,
    paused: o.status === "live" && o.paused === true,
    teams: count(o.teams, MAX_TEAMS),
    players,
    sold: Math.min(count(o.sold, 500), players),
    at: readAt(o.at),
    created:
      typeof o.created === "number" &&
      Number.isSafeInteger(o.created) &&
      o.created >= 0
        ? o.created
        : null,
    updated: o.updated,
    logo: count(o.logo, 1_000_000),
    host: hostOf(o.host),
  };
}

/** The cards of a list, each read back whole and once, the newest set up first (one that does not say when keeps its place after those that do). */
function cards(list: unknown): BrowseAuction[] {
  const out: BrowseAuction[] = [];
  for (const row of Array.isArray(list) ? list : []) {
    const c = toCard(row);
    if (!c || out.some((y) => y.code === c.code)) continue;
    out.push(c);
  }
  return sortAuctions(out, "new").slice(0, AUCTION_BROWSE_MAX);
}

/** The answer's rows: its one list, or the three lists the function answered before 20270104 as one. */
const rowsOf = (o: Record<string, unknown>): unknown[] | null =>
  Array.isArray(o.list)
    ? o.list
    : Array.isArray(o.live) && Array.isArray(o.soon) && Array.isArray(o.done)
      ? [...o.live, ...o.soon, ...o.done]
      : null;

/** public.auction_browse's answer; null when it is not an answer at all (a refusal, {r: unavailable}). */
export function toAuctionBrowse(data: unknown): AuctionBrowse | null {
  const o = obj(data);
  const rows = o && o.r === "ok" ? rowsOf(o) : null;
  return rows ? { list: cards(rows) } : null;
}

/** GET /api/auction/browse's body as the browser reads it, each card checked again; null when it is not that. */
export function readAuctionBrowse(body: unknown): AuctionBrowseResponse | null {
  const o = obj(body);
  if (!o || typeof o.at !== "number" || !Number.isFinite(o.at)) return null;
  const rows = rowsOf(o);
  return rows ? { at: o.at, list: cards(rows) } : null;
}

export function auctionsEmpty(b: AuctionBrowse): boolean {
  return !b.list.length;
}

/* ------------------------------------------------------------------ */
/* Every word the page says                                            */
/* ------------------------------------------------------------------ */

export const AUCTIONS_PAGE = {
  path: AUCTIONS_PATH,
  /** The page's name in menus. */
  nav: "Auctions",
  heading: "Player auctions",
  intro:
    "Every public player auction on TapTurf, the newest first: live, not started yet and finished. Tap one to watch the bidding and see the squads.",
  /** The small label over the heading. */
  kicker: "On TapTurf",
  searchLabel: "Search auctions",
  searchHint: "Search by auction or organiser",
  clear: "Clear search",
  filterLabel: "Show",
  filters: { all: "All", live: "Live", setup: "Not started", done: "Finished" },
  sortLabel: "Sort",
  sorts: { new: "Newest", updated: "Last updated" },
  more: "Show more",
  /** Nothing matches what was typed or picked. */
  noMatch: "No auction matches that.",
  showAll: "Show all auctions",
  /** The three numbers on a card. */
  stats: { teams: "Teams", players: "Players", sold: "Sold" },
  setupLabel: "Not started",
  created: DATE_WORDS.created,
  updatedWord: DATE_WORDS.updated,
  /** The whole page, when there is nothing at all to list. */
  emptyTitle: "No auctions to show right now",
  emptyLine:
    "When someone runs a player auction on TapTurf and keeps it public, it shows here.",
  failed: "Couldn't load the auctions. Trying again shortly.",
  loading: "Loading the auctions…",
  startTitle: "Run your own auction",
  startLine: "It's free. Your auction shows here unless you make it private.",
  start: { label: "Start an auction", href: "/auction/new" },
  /** The same link beside the page's title on a phone, where the whole label does not fit. */
  startShort: "Start",
  /** Over the block under the list that says what the page is and how to run one. */
  aboutTitle: "Run your own auction",
  how: { label: "How it works", href: "/auction" },
  liveLabel: "Live",
  pausedLabel: "Paused",
  finished: "Finished",
  watch: "Watch the auction",
  squads: "See the squads",
  open: "Open the auction",
} as const;

const things = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** "6 teams · 42 players", and how many are sold once any are (or it is over). */
export function cardFacts(
  c: Pick<BrowseAuction, "status" | "teams" | "players" | "sold">,
): string {
  const facts = [
    things(c.teams, "team", "teams"),
    things(c.players, "player", "players"),
  ];
  if (c.status !== "setup" && (c.sold > 0 || c.status === "done"))
    facts.push(`${c.sold} sold`);
  return facts.join(" · ");
}

/** India's day and clock time in words: lib/cardDates.ts, the same on every card that says when. */
export { dayOf, dayYearOf, timeOf };

/**
 * The line under a card's name saying where it stands: "Auction day: Sun
 * 13 Dec, 6:30 pm" for one coming up (its day is today or later, or the
 * list would not have it), "Finished yesterday" for one that is over;
 * nothing for one being run, whose pill says it.
 */
export function cardWhen(
  c: Pick<BrowseAuction, "status" | "at" | "updated">,
  now: number,
): string | null {
  if (c.status === "setup")
    return c.at && atState(c.at, now) !== "past"
      ? `${AT_WORD}: ${atLabel(c.at, now)}`
      : null;
  if (c.status === "done")
    return `${AUCTIONS_PAGE.finished} ${dayOf(c.updated, now)}`;
  return null;
}

/**
 * When a card's auction was set up and when it last changed, in India's
 * day and time: "Created Fri 4 Dec" (nothing when the list did not say)
 * and "Updated today, 1:42 am".
 */
export function cardDates(
  c: Pick<BrowseAuction, "created" | "updated">,
  now: number,
): { created: string | null; updated: string } {
  return {
    created: createdWords(c.created, now),
    updated: updatedWords(c.updated, now) ?? "",
  };
}

/** What the card's link does, for a screen reader and the arrow's title. */
export function cardAction(c: Pick<BrowseAuction, "status">): string {
  return c.status === "live"
    ? AUCTIONS_PAGE.watch
    : c.status === "done"
      ? AUCTIONS_PAGE.squads
      : AUCTIONS_PAGE.open;
}

/** How far the selling has got, 0 to 100, for the card's bar; null where a bar says nothing (not started, or nobody to sell). */
export function soldShare(
  c: Pick<BrowseAuction, "status" | "players" | "sold">,
): number | null {
  if (c.status === "setup" || c.players <= 0) return null;
  return Math.round((Math.min(c.sold, c.players) / c.players) * 100);
}

/* ------------------------------------------------------------------ */
/* Search and filter                                                   */
/* ------------------------------------------------------------------ */

export type BrowseFilter = "all" | "live" | "setup" | "done";
export const BROWSE_FILTERS: readonly BrowseFilter[] = [
  "all",
  "live",
  "setup",
  "done",
];
export type BrowseSort = "new" | "updated";
export const BROWSE_SORTS: readonly BrowseSort[] = ["new", "updated"];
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
export function matchesSearch(
  c: Pick<BrowseAuction, "name" | "host">,
  query: string,
): boolean {
  const words = searchKey(query.slice(0, SEARCH_MAX))
    .split(" ")
    .filter(Boolean);
  if (!words.length) return true;
  const hay = searchKey(
    `${c.name} ${c.host ? `${c.host.name} ${c.host.username}` : ""}`,
  );
  return words.every((w) => hay.includes(w));
}

/**
 * The list in an order: "new", the one set up last first (one that does
 * not say when after those that do, by its last change); "updated", the
 * one changed last first. Ties by code, so the order never flickers.
 */
export function sortAuctions(
  list: readonly BrowseAuction[],
  sort: BrowseSort,
): BrowseAuction[] {
  const byUpdated = (x: BrowseAuction, y: BrowseAuction) =>
    y.updated - x.updated || (x.code < y.code ? -1 : 1);
  if (sort === "updated") return [...list].sort(byUpdated);
  return [...list].sort((x, y) =>
    x.created === null || y.created === null
      ? Number(x.created === null) - Number(y.created === null) ||
        byUpdated(x, y)
      : y.created - x.created || (x.code < y.code ? -1 : 1),
  );
}

/** The list as searched, narrowed to one status and sorted. */
export function searchAuctions(
  b: AuctionBrowse,
  query: string,
  filter: BrowseFilter,
  sort: BrowseSort = "new",
): BrowseAuction[] {
  return sortAuctions(
    b.list.filter(
      (c) =>
        (filter === "all" || c.status === filter) && matchesSearch(c, query),
    ),
    sort,
  );
}

/** How many each filter would show for what is typed: the number on its chip. */
export function filterCounts(
  b: AuctionBrowse,
  query: string,
): Record<BrowseFilter, number> {
  const all = b.list.filter((c) => matchesSearch(c, query));
  const n = (s: BrowseStatus) => all.filter((c) => c.status === s).length;
  return {
    all: all.length,
    live: n("live"),
    setup: n("setup"),
    done: n("done"),
  };
}

/* ------------------------------------------------------------------ */
/* Public or Private                                                   */
/* ------------------------------------------------------------------ */

/** What the organiser's desk is told (GET-like POST /api/auction/<code>/listed). chosen: the organiser ever picked. */
export type AuctionListed = { listed: boolean; chosen: boolean };

export function readAuctionListed(x: unknown): AuctionListed | null {
  const o = obj(x);
  return o && typeof o.listed === "boolean"
    ? { listed: o.listed, chosen: o.chosen === true }
    : null;
}

export const LISTED_COPY = {
  label: "Who can find it",
  publicLine:
    "Anyone can find this auction on TapTurf's Auctions page and watch it. The page lists its name, when it was set up and last changed, its day, how many teams and players it has, and you as its organiser if your profile is public.",
  privateLine:
    "Only people you send the link to can see this auction. It is on no list.",
  saved: {
    public: "Now public. It shows on the Auctions page within a minute.",
    private: "Now private. It leaves the Auctions page within a minute.",
  },
  failed: "Couldn't save that. Check your connection and try again.",
  /** Under the create form's button: what a new auction is, and where to change it. */
  createNote:
    "Your auction will be public on TapTurf's Auctions page, with your name as its organiser if your profile is public. To keep it to people with the link, pick Private on its Share tab.",
  /** On the player registration form: said of every auction, since a private one can be made public later. */
  registerLine:
    "If the organiser keeps this auction public, anyone can find it on TapTurf's Auctions page and see its players.",
} as const;

/** The line under the choice for what is picked now. */
export function listedLine(v: AuctionListed | null): string {
  return !v || v.listed ? LISTED_COPY.publicLine : LISTED_COPY.privateLine;
}

/**
 * The list is one shared copy, kept up to half a minute and handed out a minute more while it is fetched again, so an
 * auction resumed a moment ago can still read as paused for up to about 90 seconds (the site owner, 15 Dec 2026:
 * "paused auction is live but didnt move to live ... I have to refresh twice or thrice"). The page reads the auctions
 * it shows as paused again from their own state (kept one second), the ones changed last first, 8 at most
 * (`pausedToCheck`), and `withFresh` puts what they say over the list: status, pause and last change; one that is gone
 * or taken down leaves the list.
 */
export const FRESH_CHECK_MAX = 8;
export function pausedToCheck(list: readonly BrowseAuction[]): string[] {
  return list
    .filter((c) => c.status === "live" && c.paused)
    .sort((a, b) => b.updated - a.updated)
    .slice(0, FRESH_CHECK_MAX)
    .map((c) => c.code);
}
export type FreshState =
  | { status: BrowseStatus; paused: boolean; updated: number }
  | "gone";
export function withFresh(
  list: readonly BrowseAuction[],
  fresh: ReadonlyMap<string, FreshState>,
): BrowseAuction[] {
  return list.flatMap((c) => {
    const f = fresh.get(c.code);
    if (!f) return [c];
    return f === "gone"
      ? []
      : [
          {
            ...c,
            status: f.status,
            paused: f.paused,
            updated: Math.max(c.updated, f.updated),
          },
        ];
  });
}
