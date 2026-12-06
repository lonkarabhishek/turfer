import { WINDOW_KEYS, WINDOW_LABEL, dayText, whenText, type WindowKey } from "./outcomeTotals";

// Relative imports only, so node --test runs this (lib/admin/auctions.test.ts, npm run test:outreach).

/**
 * The admin's "Auctions" fold (the site owner, 6 Dec 2026: "Can i see how
 * many auctions and all Analytics in admin please";
 * 20261221_admin_auctions.sql, components/admin/AuctionNumbers.tsx). This
 * file reads the one answer (admin_auctions) and has every word the fold
 * shows.
 *
 * What each number is:
 * - An auction is counted on the India day it was started, whatever became
 *   of it; its state (being set up, live, finished, taken down) is its
 *   state now.
 * - An organiser is an account. The site owner's own auctions are counted
 *   and said apart, since they are mostly rehearsals.
 * - Players, bids and hammers are counted on the day they happened. A bid
 *   or a hammer that was taken back is not counted.
 * - Views are page views of /auction and everything under it, from
 *   TapTurf's own count (lib/traffic): never people, and the site owner's
 *   own signed-in views were never counted.
 * Nothing here says who registered or who bid. An organiser is named by
 * the name on their account, as the admin's people list already does.
 */

export { WINDOW_KEYS, WINDOW_LABEL, type WindowKey };
export const DEFAULT_WINDOW: WindowKey = "all";

/** The fold's title, its anchor on /admin and its line while closed. */
export const AUCTIONS_TITLE = "Auctions";
export const AUCTIONS_ID = "auctions";
export const AUCTIONS_LINE = "How many auctions, who runs them, players, bids and page views";
export const AUCTIONS_INTRO = "Counted from what auctions already keep. Nothing new is collected for this, and nothing here says who registered or who bid.";

export const VIEW_KEYS = ["watch", "register", "home", "new", "bid", "screen", "manage", "other"] as const;
export type ViewKey = (typeof VIEW_KEYS)[number];

export type AuctionWindow = {
  key: WindowKey;
  /** The first India day counted (for all time: the day of the first auction), or null with none. */
  since: string | null;
  auctions: number;
  setup: number;
  live: number;
  done: number;
  removed: number;
  organisers: number;
  own: number;
  online: number;
  registration: number;
  forTournament: number;
  teams: number;
  players: number;
  byOrganiser: number;
  imported: number;
  registered: number;
  regWaiting: number;
  regTurnedAway: number;
  tagged: number;
  retained: number;
  lots: number;
  bids: number;
  bidsOwner: number;
  sold: number;
  unsold: number;
  views: number;
  visits: number;
  viewsBy: Record<ViewKey, number>;
};

export const STATUSES = ["setup", "live", "done", "removed"] as const;
export type AuctionStatus = (typeof STATUSES)[number];

export type AuctionItem = {
  code: string;
  name: string;
  status: AuctionStatus;
  paused: boolean;
  /** When it was started and last changed (ms), or null when that could not be read. */
  createdAt: number | null;
  updatedAt: number | null;
  /** Started by one of the site owner's own accounts. */
  own: boolean;
  /** The name on the account that started it, or null. */
  organiser: string | null;
  online: boolean;
  unit: "rupees" | "points";
  registration: boolean;
  /** The TapTurf tournament it is for, or null. */
  tournament: string | null;
  teams: number;
  players: number;
  waiting: number;
  sold: number;
  unsold: number;
  registered: number;
  tagged: number;
  spent: number;
  bids: number;
  bidsOwner: number;
  views: number;
  visits: number;
};

export type Auctions = {
  /** India's date when it was read, or null. */
  today: string | null;
  windows: Record<WindowKey, AuctionWindow>;
  list: AuctionItem[];
  /** Every auction there is; the list is the newest listMax of them. */
  total: number;
  listMax: number;
};

export type AuctionsError = "forbidden" | "not_set_up" | "unavailable";
export type AuctionsAnswer = { ok: true; auctions: Auctions } | { ok: false; error: AuctionsError };

// ---------------------------------------------------------------------------
// Reading the answer

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CODE = /^[a-z0-9]{12}$/;
const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const day = (v: unknown) => (typeof v === "string" && DAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : null);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const time = (v: unknown) => {
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? null : t;
};
/** A typed name as one line of at most `max` characters, or null. */
const line = (v: unknown, max: number) => {
  if (typeof v !== "string") return null;
  const s = v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : null;
};
const num = (n: number) => n.toLocaleString("en-IN");
const things = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

const VIEW_FIELD: Record<ViewKey, string> = { watch: "views_watch", register: "views_register", home: "views_home", new: "views_new", bid: "views_bid", screen: "views_screen", manage: "views_manage", other: "views_other" };

function toWindow(key: WindowKey, raw: unknown): AuctionWindow {
  const o = obj(raw) ?? {};
  // A part can never be more than its whole, whatever was sent.
  const setup = count(o.setup);
  const live = count(o.live);
  const done = count(o.done);
  const removed = count(o.removed);
  const auctions = Math.max(count(o.auctions), setup + live + done + removed);
  const byOrganiser = count(o.by_organiser);
  const imported = count(o.imported);
  const registered = count(o.registered);
  const players = Math.max(count(o.players), byOrganiser + imported + registered);
  const bids = count(o.bids);
  const viewsBy = {} as Record<ViewKey, number>;
  let parts = 0;
  for (const k of VIEW_KEYS) {
    viewsBy[k] = count(o[VIEW_FIELD[k]]);
    parts += viewsBy[k];
  }
  const views = Math.max(count(o.views), parts);
  return {
    key,
    since: day(o.since),
    auctions,
    setup,
    live,
    done,
    removed,
    organisers: Math.min(count(o.organisers), auctions),
    own: Math.min(count(o.own), auctions),
    online: Math.min(count(o.online), auctions),
    registration: Math.min(count(o.registration), auctions),
    forTournament: Math.min(count(o.for_tournament), auctions),
    teams: count(o.teams),
    players,
    byOrganiser,
    imported,
    registered,
    regWaiting: Math.min(count(o.reg_waiting), registered),
    regTurnedAway: Math.min(count(o.reg_turned_away), registered),
    tagged: Math.min(count(o.tagged), players),
    retained: Math.min(count(o.retained), players),
    lots: count(o.lots),
    bids,
    bidsOwner: Math.min(count(o.bids_owner), bids),
    sold: count(o.sold),
    unsold: count(o.unsold),
    views,
    visits: Math.min(count(o.visits), views),
    viewsBy,
  };
}

function toItem(raw: unknown): AuctionItem | null {
  const o = obj(raw);
  if (!o || typeof o.code !== "string" || !CODE.test(o.code)) return null;
  const status = STATUSES.find((s) => s === o.status);
  if (!status) return null;
  const bids = count(o.bids);
  const views = count(o.views);
  return {
    code: o.code,
    name: line(o.name, 60) ?? "Auction",
    status,
    paused: o.paused === true,
    createdAt: time(o.created_at),
    updatedAt: time(o.updated_at),
    own: o.own === true,
    organiser: line(o.organiser, 60),
    online: o.mode === "online",
    unit: o.unit === "rupees" ? "rupees" : "points",
    registration: o.registration === true,
    tournament: typeof o.tournament === "string" && CODE.test(o.tournament) ? o.tournament : null,
    teams: count(o.teams),
    players: count(o.players),
    waiting: count(o.waiting),
    sold: count(o.sold),
    unsold: count(o.unsold),
    registered: count(o.registered),
    tagged: count(o.tagged),
    spent: count(o.spent),
    bids,
    bidsOwner: Math.min(count(o.bids_owner), bids),
    views,
    visits: Math.min(count(o.visits), views),
  };
}

/** admin_auctions' answer as the fold reads it; null for anything that isn't one. */
export function toAuctions(raw: unknown): Auctions | null {
  const o = obj(raw);
  const w = o && obj(o.windows);
  if (!o || !w || o.error !== undefined) return null;
  const windows = {} as Record<WindowKey, AuctionWindow>;
  for (const k of WINDOW_KEYS) windows[k] = toWindow(k, w[k]);
  const list: AuctionItem[] = [];
  for (const x of Array.isArray(o.list) ? o.list : []) {
    const item = toItem(x);
    if (item && !list.some((y) => y.code === item.code)) list.push(item);
  }
  // The function's order, kept here too: newest first.
  list.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  return { today: day(o.today), windows, list, total: Math.max(count(o.total), list.length), listMax: count(o.list_max) || 50 };
}

// ---------------------------------------------------------------------------
// The words

const yearOf = (d: string | null) => (d ? Number(d.slice(0, 4)) : undefined);

/** Under the switch: "7 Nov to 6 Dec, India days"; for all time "Since 4 Dec, the first auction". */
export function windowLine(w: AuctionWindow, today: string | null): string {
  const year = yearOf(today);
  if (w.key === "all") return w.since ? `Since ${dayText(w.since, { year })}, the first auction` : "All time";
  if (!w.since) return `Last ${WINDOW_LABEL[w.key]}`;
  return today ? `${dayText(w.since, { year })} to ${dayText(today)}, India days` : `From ${dayText(w.since)}`;
}

/** The headline: "3 auctions started · 3 organisers", or that there were none. */
export function headline(w: AuctionWindow): string {
  if (w.auctions === 0) return w.key === "all" ? "No auction has been started yet" : "No auction was started in these days";
  return `${things(w.auctions, "auction")} started · ${things(w.organisers, "organiser")}`;
}

/** "1 of them is yours." when the site owner's own accounts started some. */
export function ownLine(w: AuctionWindow): string | null {
  if (w.own === 0) return null;
  if (w.own === w.auctions) return w.auctions === 1 ? "It is your own." : "All of them are your own.";
  return w.own === 1 ? "1 of them is your own." : `${num(w.own)} of them are your own.`;
}

export const STATUS_LABEL: Record<AuctionStatus, string> = { setup: "Being set up", live: "Live", done: "Finished", removed: "Taken down" };
export const STATUS_TITLE = "Where they stand now";
export type CountRow = { key: string; label: string; n: number; note?: string };

export function statusRows(w: AuctionWindow): CountRow[] {
  return [
    { key: "setup", label: STATUS_LABEL.setup, n: w.setup, note: "Made, not started yet." },
    { key: "live", label: STATUS_LABEL.live, n: w.live, note: "Started and not finished: on the day, or left open." },
    { key: "done", label: STATUS_LABEL.done, n: w.done },
    { key: "removed", label: STATUS_LABEL.removed, n: w.removed, note: "Taken down by the organiser. Still counted as started." },
  ];
}

export const SETUP_TITLE = "How they are set up";
export function setupRows(w: AuctionWindow): CountRow[] {
  return [
    { key: "online", label: "Team owners bid from their phones", n: w.online, note: "The others are run from the room: bids are called out and the desk records them." },
    { key: "registration", label: "Registration link open now", n: w.registration },
    { key: "tournament", label: "Linked to a TapTurf tournament", n: w.forTournament },
    { key: "teams", label: "Teams in all", n: w.teams },
  ];
}

export const PLAYERS_TITLE = "Players";
export const playersHeadline = (w: AuctionWindow) => (w.players === 0 ? "No player was added" : `${things(w.players, "player")} added`);
export function playerRows(w: AuctionWindow): CountRow[] {
  return [
    { key: "registered", label: "Registered themselves", n: w.registered, note: registeredNote(w) },
    { key: "organiser", label: "Typed in by the organiser", n: w.byOrganiser },
    { key: "imported", label: "Imported from a sheet", n: w.imported },
    { key: "tagged", label: "Tagged with a TapTurf username", n: w.tagged, note: "A tagged player with a public profile wears their medals on the player card." },
    { key: "retained", label: "Pre-selected by a team", n: w.retained },
  ];
}
function registeredNote(w: AuctionWindow): string | undefined {
  const parts = [w.regWaiting > 0 ? `${num(w.regWaiting)} still waiting for the organiser` : null, w.regTurnedAway > 0 ? `${num(w.regTurnedAway)} turned away` : null].filter(Boolean);
  return parts.length ? `${parts.join(", ")}.` : undefined;
}

export const DAY_TITLE = "On the day";
export function dayRows(w: AuctionWindow): CountRow[] {
  return [
    { key: "lots", label: "Players put up", n: w.lots },
    { key: "bids", label: "Bids", n: w.bids, note: w.bids > 0 ? `${num(w.bidsOwner)} from team owners' phones, ${num(w.bids - w.bidsOwner)} recorded at the desk.` : undefined },
    { key: "sold", label: "Sold", n: w.sold },
    { key: "unsold", label: "Unsold", n: w.unsold },
  ];
}
export const DAY_NOTE = "A bid or a hammer that was taken back is not counted.";

export const VIEWS_TITLE = "Page views";
export const viewsHeadline = (w: AuctionWindow) => (w.views === 0 ? "No auction page was opened" : `${things(w.views, "view")} · ${things(w.visits, "arrival")} from outside`);
export const VIEW_LABEL: Record<ViewKey, string> = {
  watch: "An auction's public page",
  register: "Player registration form",
  home: "Auctions front door (/auction)",
  new: "Create form",
  bid: "Team owner's page",
  screen: "Big screen",
  manage: "Organiser's desk",
  other: "Anything else",
};
export function viewRows(w: AuctionWindow): CountRow[] {
  return VIEW_KEYS.filter((k) => k !== "other" || w.viewsBy.other > 0).map((k) => ({ key: k, label: VIEW_LABEL[k], n: w.viewsBy[k] }));
}
export const VIEWS_NOTE = "Views are pages opened, never people: the same person opening a page twice is two views. Your own signed-in views are not counted.";

// The list

export const LIST_TITLE = "Every auction";
export const LIST_NONE = "No auction yet.";
/** Under the list's heading: "3 auctions, newest first", or that only the newest are shown. */
export function listLine(a: Auctions): string {
  if (a.total > a.list.length) return `The newest ${num(a.list.length)} of ${num(a.total)}, newest first`;
  return `${things(a.list.length, "auction")}, newest first`;
}
export const statusText = (i: AuctionItem) => (i.status === "live" && i.paused ? "Live, paused" : STATUS_LABEL[i.status]);
/** "Started 5 Dec, 9:14 am by Asha Rao": by nobody when the account is gone, "by you" for the site owner's own. */
export function startedLine(i: AuctionItem, now: number): string {
  const who = i.own ? " by you" : i.organiser ? ` by ${i.organiser}` : "";
  return `Started${i.createdAt === null ? "" : ` ${whenText(i.createdAt, now)}`}${who}`;
}
/** "Last change 5 Dec, 8:02 pm", only when it changed after it was made. */
export function changedLine(i: AuctionItem, now: number): string | null {
  if (i.updatedAt === null || i.createdAt === null || i.updatedAt - i.createdAt < 60_000) return null;
  return `Last change ${whenText(i.updatedAt, now)}`;
}
/** "5 teams · 16 players · 2 waiting": what the auction holds. */
export function holdsLine(i: AuctionItem): string {
  return [things(i.teams, "team"), things(i.players, "player"), i.waiting > 0 ? `${num(i.waiting)} waiting for a yes` : null, i.registered > 0 ? `${num(i.registered)} registered themselves` : null, i.tagged > 0 ? `${num(i.tagged)} tagged` : null]
    .filter(Boolean)
    .join(" · ");
}
/** "48 bids · 3 sold for 4,500 points · 1 unsold", or null before anything happened. */
export function dayLine(i: AuctionItem): string | null {
  if (i.bids === 0 && i.sold === 0 && i.unsold === 0) return null;
  const bids = i.bids > 0 ? `${things(i.bids, "bid")}${i.bidsOwner > 0 ? ` (${num(i.bidsOwner)} from phones)` : ""}` : null;
  const sold = i.sold > 0 ? `${num(i.sold)} sold for ${moneyText(i.spent, i.unit)}` : null;
  const unsold = i.unsold > 0 ? `${num(i.unsold)} unsold` : null;
  return [bids, sold, unsold].filter(Boolean).join(" · ");
}
/** An auction's own money: rupees with the sign, points as a word. */
export const moneyText = (n: number, unit: AuctionItem["unit"]) => (unit === "rupees" ? `₹${num(n)}` : `${num(n)} ${n === 1 ? "point" : "points"}`);
/** "59 views · 23 arrivals", or that nobody opened it. */
export const itemViewsLine = (i: AuctionItem) => (i.views === 0 ? "No views yet" : `${things(i.views, "view")} · ${things(i.visits, "arrival")} from outside`);
/** The small chips on a row: how it is run. */
export function itemChips(i: AuctionItem): string[] {
  return [i.online ? "Bids from phones" : "Run from the room", i.registration ? "Registration open" : null, i.tournament ? "For a tournament" : null].filter((x): x is string => x !== null);
}
export const auctionHref = (i: AuctionItem) => `/auction/${i.code}`;
export const tournamentHref = (i: AuctionItem) => (i.tournament ? `/tournament/${i.tournament}` : null);

/** The fold's one line once read: "3 auctions so far: 1 finished, 2 being set up · 25 players · 48 bids · 179 views". */
export function auctionsFoldLine(a: Auctions): string {
  const w = a.windows.all;
  if (w.auctions === 0) return "No auction has been started yet";
  const states = STATUSES.filter((s) => w[s] > 0)
    .map((s) => `${num(w[s])} ${STATUS_LABEL[s].toLowerCase()}`)
    .join(", ");
  return `${things(w.auctions, "auction")} so far: ${states} · ${things(w.players, "player")} · ${things(w.bids, "bid")} · ${things(w.views, "view")}`;
}

/** What the fold says when its numbers can't be shown. Before the migration is applied it is one quiet line, not an error. */
export const NOT_SET_UP_TEXT = "These numbers aren't available yet.";
export function errorText(e: AuctionsError): string {
  return e === "not_set_up" ? NOT_SET_UP_TEXT : e === "forbidden" ? "Only the site owner can see this." : "Couldn't load the numbers.";
}
