import { readMineLinks, toMineLinks, type MineLink } from "../matches/links";
import { eventItem, toTournament, type EventItem, type TurfTournament } from "../tournament/turfEvents";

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
export type BrowseTournament = TurfTournament & { venue: BrowseVenue | null };
export type LiveBrowse = { live: BrowseMatch[]; results: BrowseMatch[]; tournaments: BrowseTournament[] };
/** GET /api/live/browse. at: the server's clock when the list was read, so "Updated 2 min ago" does not depend on the phone's. */
export type LiveBrowseResponse = LiveBrowse & { at: number };

export const EMPTY_BROWSE: LiveBrowse = { live: [], results: [], tournaments: [] };

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const oneLine = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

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
    out.push({ ...t, venue: toVenue(obj(row)?.venue) });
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
  openMatch: "Open the scorecard",
} as const;

/** A tournament's card in the words its turf's page uses, with where it is played. */
export type BrowseTournamentCard = EventItem & { venue: string | null };

export function tournamentCard(t: BrowseTournament, now: number): BrowseTournamentCard {
  return { ...eventItem(t, now), venue: t.venue ? LIVE_PAGE.at(t.venue) : null };
}
