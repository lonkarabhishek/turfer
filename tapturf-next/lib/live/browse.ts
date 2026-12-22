import { datesLine } from "../cardDates";
import { readMineLinks, toMineLinks, type MineLink } from "../matches/links";
import { comingUp, eventItem, startedWords, toTournament, type EventItem, type TurfTournament } from "../tournament/turfEvents";

/**
 * The Live page (/live): what anyone can browse (the site owner,
 * 30 Nov 2026: "a page where we show live cricket scores, tournaments
 * etc? For anyone to just browse around", then "Not only Cricket scores,
 * any scores"). Matches of any sport being scored right
 * now, the tournaments that are on, and the last week's results: only
 * what its host made public (lib/live/visibility.ts) and only what is
 * kept with an account, as public.live_browse answers it
 * (supabase/migrations/20261203_live_page.sql), with each scorecard's
 * score line worked out by the server (lib/live/browse.server.ts).
 *
 * One list for everyone: GET /api/live/browse, kept half a minute by the
 * data cache and the CDN, so the page costs the database one small read
 * every half minute at most, however many people have it open. Nothing
 * here says who started anything. Pure, relative imports only
 * (npm run test:live).
 */

export const LIVE_BROWSE_URL = "/api/live/browse";
/** How long one read of the list is shared, in seconds, by the data cache and by the CDN. */
export const LIVE_BROWSE_FRESH_S = 30;
/** ...and how long the CDN may hand that copy out while it asks for the next. */
export const LIVE_BROWSE_STALE_S = 60;
/** An open page asks again this often, only while it is on screen. Past fresh plus stale it would only be handed its own last copy sooner. */
export const LIVE_BROWSE_POLL_MS = 60_000;
/** The migration's own caps. */
export const LIVE_BROWSE_MAX_MATCHES = 24;
export const LIVE_BROWSE_MAX_TOURNAMENTS = 30;
/** Score lines are worked out for this many of each list (the first, which are the latest); the rest say who played. */
export const LIVE_BROWSE_LINES = 12;

/** A scorecard on the page: a MineLink without anything of the account (startedAt is its last update here). */
export type BrowseMatch = MineLink;
export type BrowseVenue = { name: string; area: string | null };
/**
 * created, updated: when it was set up and last changed, in server milliseconds, from public.tournament_times
 * (supabase/migrations/20270105_tournament_times.sql); null before that file, or when that read failed.
 */
export type BrowseTournament = TurfTournament & { venue: BrowseVenue | null; created: number | null; updated: number | null };
export type LiveBrowse = { live: BrowseMatch[]; results: BrowseMatch[]; tournaments: BrowseTournament[] };
/** GET /api/live/browse. at: the server's clock when the list was read, so "Updated 2 min ago" does not depend on the phone's. */
export type LiveBrowseResponse = LiveBrowse & { at: number };

export const EMPTY_BROWSE: LiveBrowse = { live: [], results: [], tournaments: [] };

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const oneLine = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

/** A time in milliseconds as the server sent it; anything else is null. */
const ms = (x: unknown): number | null => (typeof x === "number" && Number.isSafeInteger(x) && x >= 0 ? x : null);

function toVenue(x: unknown): BrowseVenue | null {
  const o = obj(x);
  const name = oneLine(o?.name, 80);
  return o && name ? { name, area: oneLine(o.area, 60) || null } : null;
}

function toTournaments(list: unknown): BrowseTournament[] {
  const out: BrowseTournament[] = [];
  for (const row of Array.isArray(list) ? list : []) {
    const t = toTournament(row);
    if (!t || out.some((y) => y.code === t.code)) continue;
    out.push({ ...t, venue: toVenue(obj(row)?.venue), created: ms(obj(row)?.created), updated: ms(obj(row)?.updated) });
    if (out.length >= LIVE_BROWSE_MAX_TOURNAMENTS) break;
  }
  return out;
}

const matches = (list: unknown) => toMineLinks({ list }).slice(0, LIVE_BROWSE_MAX_MATCHES);

/**
 * public.live_browse's answer, read back without trusting it: null when
 * it is not an answer at all (a refusal, {r: unavailable}); a row that is
 * not a scorecard or a tournament is left out, never thrown. No score
 * lines yet. A finished scorecard is never under live, nor a live one
 * under results, whatever the answer says.
 */
export function toBrowse(data: unknown): LiveBrowse | null {
  const o = obj(data);
  if (!o || o.r !== "ok") return null;
  return {
    live: matches(o.live).filter((m) => m.status === "live"),
    results: matches(o.results).filter((m) => m.status === "done"),
    tournaments: toTournaments(o.tournaments),
  };
}

/** GET /api/live/browse's body as the browser reads it, each row checked again; null when it is not that. */
export function readBrowse(body: unknown): LiveBrowseResponse | null {
  const o = obj(body);
  if (!o || typeof o.at !== "number" || !Number.isFinite(o.at)) return null;
  const live = readMineLinks({ list: o.live });
  const results = readMineLinks({ list: o.results });
  if (!live || !results || !Array.isArray(o.tournaments)) return null;
  return {
    at: o.at,
    live: live.filter((m) => m.status === "live").slice(0, LIVE_BROWSE_MAX_MATCHES),
    results: results.filter((m) => m.status === "done").slice(0, LIVE_BROWSE_MAX_MATCHES),
    tournaments: toTournaments(o.tournaments),
  };
}

/** How many codes one public.tournament_times call reads (the migration's own cap; the list has 30 at most). */
export const TOURNAMENT_TIMES_MAX = 40;
export type TournamentTimes = Record<string, { created: number | null; updated: number | null }>;

/**
 * public.tournament_times' answer, read back without trusting it: null
 * when it is not an answer at all; a code whose times are not two
 * numbers is left out.
 */
export function toTimes(data: unknown): TournamentTimes | null {
  const o = obj(data);
  const times = o && o.r === "ok" ? obj(o.times) : null;
  if (!times) return null;
  const out: TournamentTimes = {};
  for (const [code, row] of Object.entries(times)) {
    const [created, updated] = [ms(obj(row)?.created), ms(obj(row)?.updated)];
    if (created !== null || updated !== null) out[code] = { created, updated };
  }
  return out;
}

/** The list with each tournament's times; one the answer does not name keeps none. */
export function withTimes(list: readonly BrowseTournament[], times: TournamentTimes | null): BrowseTournament[] {
  return list.map((t) => {
    const x = times && Object.hasOwn(times, t.code) ? times[t.code] : null;
    return x ? { ...t, created: x.created, updated: x.updated } : { ...t };
  });
}

/**
 * The two ways the tournaments can be ordered (the site owner, 10 Dec
 * 2026: "with a sort by newest or last updated", as the Auctions page
 * has). "updated" is the list's own order and the one it opens in: a
 * tournament with a match being scored now first, then the one changed
 * last. "new": the one set up last first.
 */
export type TournamentSort = "updated" | "new";
export const TOURNAMENT_SORTS: readonly TournamentSort[] = ["updated", "new"];

/** A sort is offered only when there is something to sort and the list says when each was set up. */
export function canSortTournaments(list: readonly BrowseTournament[]): boolean {
  return list.length > 1 && list.every((t) => t.created !== null && t.updated !== null);
}

/**
 * The tournaments in the order asked for. Without times (before the
 * database says them) the list keeps the order it came in, whatever is
 * asked. Never changes the list it was given.
 */
export function sortTournaments(list: readonly BrowseTournament[], sort: TournamentSort): BrowseTournament[] {
  if (!canSortTournaments(list)) return [...list];
  const byCode = (x: BrowseTournament, y: BrowseTournament) => (x.code < y.code ? -1 : x.code > y.code ? 1 : 0);
  if (sort === "new") return [...list].sort((x, y) => (y.created ?? 0) - (x.created ?? 0) || byCode(x, y));
  return [...list].sort((x, y) => Number(y.live.length > 0) - Number(x.live.length > 0) || (y.updated ?? 0) - (x.updated ?? 0) || byCode(x, y));
}

export function browseEmpty(b: LiveBrowse): boolean {
  return !b.live.length && !b.results.length && !b.tournaments.length;
}

/* ------------------------------------------------------------------ */
/* Every word the page says                                            */
/* ------------------------------------------------------------------ */

export const LIVE_PAGE = {
  path: "/live",
  /** The page's name in menus. */
  nav: "Live scores",
  heading: "Live scores",
  /** Any sport, not only cricket (the site owner, 30 Nov 2026: "Not only Cricket scores, any scores"): every match scored with the Live Cricket Scorer or the Live Scoreboard. */
  intro: "Cricket, football, badminton, pickleball, any sport: matches being scored on TapTurf right now, tournaments that are on, and the latest results. Tap one to follow it.",
  live: "Live now",
  /** Under "Live now" when nothing is being scored. */
  noneLive: "No match is being scored right now.",
  tournaments: "Tournaments",
  results: "Latest results",
  resultsSub: "Finished in the last 7 days.",
  /** The whole page, when there is nothing at all to list. */
  emptyTitle: "Nothing is live right now",
  emptyLine: "When someone scores a match or runs a tournament on TapTurf and keeps it public, it shows here.",
  /** A read that failed: the page keeps what it had, or says this. */
  failed: "Couldn't load the scores. Trying again shortly.",
  loading: "Loading the scores…",
  /** What the page is made of, for whoever wants to be on it. */
  startTitle: "Score your own match",
  startLine: "It's free. Your match or tournament shows here unless you make it private.",
  startMatch: { label: "Score a cricket match", href: "/tools/cricket-live-scorer" },
  startBoard: { label: "Score football, badminton and more", href: "/tools/live-scoreboard" },
  startTournament: { label: "Run a tournament", href: "/tournament/new" },
  /** On a tournament's card: where it is played. */
  at: (v: BrowseVenue) => (v.area ? `${v.name}, ${v.area}` : v.name),
  /** A scorecard that is a tournament's match. */
  partOf: (name: string) => `Part of ${name}`,
  /** Over the tournaments, when the list says when each was set up: the two orders. */
  sortLabel: "Sort",
  sorts: { updated: "Last updated", new: "Newest" },
  openMatch: "Open the scorecard",
  /** The fold at the bottom for tournaments nobody changed lately (tournamentArchived). */
  archived: "Archived",
  archivedSub: "Tournaments with no update in the last 3 days",
} as const;

/**
 * Archived (the site owner, 22 Dec 2026, of the app's Live tab: "Maybe add an Archived section for live", "Which havent
 * had any updates in the last 3 days", then of the website: "Deploy with Archived"): a tournament with no match on and
 * no change for this long, finished or not, sits in a fold at the bottom of the page. Only where the page lists it:
 * nothing about the tournament changes, and its own page and link work as before. The app has the same rule
 * (src/app/live/index.tsx in the phone app). One with no times (a database without public.tournament_times) is never
 * archived.
 */
export const ARCHIVE_AFTER_MS = 3 * 24 * 60 * 60 * 1000;
export function tournamentArchived(t: Pick<BrowseTournament, "live" | "created" | "updated">, now: number): boolean {
  const last = t.updated ?? t.created;
  return now > 0 && t.live.length === 0 && last != null && now - last > ARCHIVE_AFTER_MS;
}

/**
 * A tournament's card in the words its turf's page uses, with where it
 * is played and, when the list says them, when it was set up and last
 * changed ("Created Fri 4 Dec · Updated today, 7:29 am", the Auctions
 * page's own words). The card then leaves "Started 4 Dec" out of its
 * facts: it is the same day said twice. One still to start keeps "Starts
 * Sat 12 Dec", which is another day.
 */
export type BrowseTournamentCard = EventItem & { venue: string | null; dates: string | null };

export function tournamentCard(t: BrowseTournament, now: number): BrowseTournamentCard {
  const item = eventItem(t, now);
  const dates = datesLine(t.created, t.updated, now);
  const said = t.created !== null && !(t.starts && comingUp(t, now)) ? startedWords(t, now) : null;
  return { ...item, facts: said ? item.facts.filter((f) => f !== said) : item.facts, venue: t.venue ? LIVE_PAGE.at(t.venue) : null, dates };
}
