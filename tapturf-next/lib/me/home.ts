import { atLabel, atMs, atState, readAt } from "../auction/when";
import { agoWords, instant } from "../games/when";
import { LIVE_CODE_RE } from "../live/types";
import { sidesTitle, sportWord } from "../matches/links";
import { progressWords } from "../tournament/about";

// Relative imports only, so node --test runs this (lib/me/home.test.ts, npm run test:matches).

/**
 * What is on for one signed-in person (the site owner, 6 Dec 2026, of the
 * signed-in home: "show here in a nice way which Turf the person has
 * contacted as well. Plus show whatever is happening for the person next.
 * Say if he is in an auction than that. If a game is there and he is
 * tagged in the scores or tournaments whatever."; and of the Me tab: "show
 * Auctions if the person is tagged in one ... If organiser show him that
 * nicely as well"). One read, public.me_home
 * (supabase/migrations/20261223_me_home.sql) through GET /api/me/home, for
 * the account that asks and nobody else. This file reads the answer, puts
 * what is next in order, and has every word the home and the Me tab say
 * about it. Pure: the clock is passed in.
 *
 * The order of "next for you" (nextItems): what is live now first (a match
 * being scored, an auction on, a tournament with a match on), then what
 * has a time still to come, soonest first (the next game, an auction's
 * day), then what is open with no time (an auction being set up, a
 * tournament running), then a fresh result (a match or an auction that
 * ended in the last 3 days). Nothing is said that the data does not say:
 * no hurry, no made-up number, and never the word "book".
 */

export type AuctionStatus = "setup" | "live" | "done";
export type MyAuctionPlayer = {
  name: string;
  role: "bat" | "bowl" | "all" | "wk" | null;
  status: "upcoming" | "sold" | "unsold";
  price: number | null;
  retained: boolean;
  team: string | null;
  teamShort: string | null;
  teamColor: string | null;
};
/** The team this account is tagged as the owner of (20261222_auction_owner_tags.sql). */
export type MyAuctionOwner = {
  team: string;
  teamShort: string | null;
  teamColor: string | null;
  purse: number;
  /** Money still to spend. */
  left: number;
  squad: number;
};
export type MyAuction = {
  code: string;
  name: string;
  status: AuctionStatus;
  paused: boolean;
  /** The auction day the organiser gave (lib/auction/when.ts), or null. */
  at: string | null;
  unit: "rupees" | "points";
  tournament: string | null;
  createdAt: number | null;
  updatedAt: number | null;
  /** This account started it. */
  organiser: boolean;
  teams: number;
  players: number;
  sold: number;
  /** Registrations waiting for a yes: the organiser's own only. */
  waiting: number;
  /** This account's own entry on the players list, or null. */
  player: MyAuctionPlayer | null;
  /** The team whose owner is tagged with this account's username, or null. */
  owner: MyAuctionOwner | null;
};

export type ContactedTurf = {
  id: string;
  slug: string | null;
  name: string;
  /** "Gangapur Road, Nashik", or the city alone. */
  place: string;
  /** A card-size photo, or null. */
  photo: string | null;
  lastAt: number;
  lastKind: "call" | "whatsapp";
  taps: number;
};

export type LiveItem = {
  code: string;
  tool: "cricket" | "board";
  status: "live" | "done";
  updatedAt: number;
  sport: string | null;
  teamA: string;
  teamB: string;
  title: string;
};

export type MyTournament = { code: string; name: string; format: string; updatedAt: number; fixtures: number; played: number; liveNow: number };

export type MeHome = {
  auctions: MyAuction[];
  contacted: ContactedTurf[];
  /** Live score links this account started that are being scored now. */
  live: LiveItem[];
  /** Scorecards that tag this account: live now, or finished in the last 3 days. */
  tagged: LiveItem[];
  tournaments: MyTournament[];
};

/** GET /api/me/home. home null: it can't be read right now (before 20261223_me_home.sql too). */
export type MeHomeResponse = { home: MeHome | null };

// ---------------------------------------------------------------------------
// Reading the answer

const CODE = /^[a-z0-9]{12}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLOR = /^#[0-9a-f]{6}$/i;
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
/** Typed words as one line of at most `max` characters ("" for none). */
function line(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  let out = "";
  for (const ch of v) out += ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? " " : ch;
  return out.replace(/\s+/g, " ").trim().slice(0, max);
}

function toPlayer(raw: unknown): MyAuctionPlayer | null {
  const o = obj(raw);
  const name = o ? line(o.name, 40) : "";
  const status = o && (o.status === "upcoming" || o.status === "sold" || o.status === "unsold") ? o.status : null;
  if (!o || !name || !status) return null;
  const role = o.role === "bat" || o.role === "bowl" || o.role === "all" || o.role === "wk" ? o.role : null;
  const sold = status === "sold";
  return {
    name,
    role,
    status,
    price: sold && typeof o.price === "number" && Number.isFinite(o.price) && o.price >= 0 ? Math.floor(o.price) : null,
    retained: o.retained === true,
    team: sold ? line(o.team, 30) || null : null,
    teamShort: sold ? line(o.team_short, 4) || null : null,
    teamColor: sold && typeof o.team_color === "string" && COLOR.test(o.team_color) ? o.team_color : null,
  };
}

function toOwner(raw: unknown): MyAuctionOwner | null {
  const o = obj(raw);
  const team = o ? line(o.team, 30) : "";
  if (!o || !team) return null;
  const amount = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return {
    team,
    teamShort: line(o.team_short, 4) || null,
    teamColor: typeof o.team_color === "string" && COLOR.test(o.team_color) ? o.team_color : null,
    purse: amount(o.purse),
    left: amount(o.left),
    squad: count(o.squad),
  };
}

function toAuction(raw: unknown): MyAuction | null {
  const o = obj(raw);
  if (!o || typeof o.code !== "string" || !CODE.test(o.code)) return null;
  const status = o.status === "setup" || o.status === "live" || o.status === "done" ? o.status : null;
  if (!status) return null;
  const organiser = o.organiser === true;
  const player = toPlayer(o.player);
  const owner = toOwner(o.owner);
  // Theirs to see only as its organiser, as a player on its list or as a team's tagged owner.
  if (!organiser && !player && !owner) return null;
  return {
    code: o.code,
    name: line(o.name, 60) || "Auction",
    status,
    paused: o.paused === true,
    at: readAt(o.at),
    unit: o.unit === "rupees" ? "rupees" : "points",
    tournament: typeof o.tournament === "string" && CODE.test(o.tournament) ? o.tournament : null,
    createdAt: instant(o.created_at),
    updatedAt: instant(o.updated_at),
    organiser,
    teams: count(o.teams),
    players: count(o.players),
    sold: count(o.sold),
    waiting: organiser ? count(o.waiting) : 0,
    player,
    owner,
  };
}

/** The first photo of a turf at card size, from its cover and its photos (the server passes lib/utils/images' own pick). */
export type PhotoOf = (turf: { cover_image: string | null; images: string[] }) => string | null;
/** A city's name for people ("nashik" -> "Nashik"). */
export type CityLabel = (id: string) => string;

function toContacted(raw: unknown, photoOf: PhotoOf, cityLabel: CityLabel): ContactedTurf | null {
  const o = obj(raw);
  const lastAt = o ? instant(o.last_at) : null;
  const name = o ? line(o.name, 80) : "";
  if (!o || typeof o.id !== "string" || !UUID.test(o.id) || lastAt === null || !name) return null;
  const area = line(o.area, 60);
  const city = typeof o.city === "string" && /^[a-z][a-z0-9-]{1,40}$/.test(o.city) ? cityLabel(o.city) : "";
  const images = list(o.images).filter((x): x is string => typeof x === "string" && /^https?:\/\//.test(x));
  return {
    id: o.id,
    slug: typeof o.slug === "string" && /^[a-z0-9-]{1,120}$/.test(o.slug) ? o.slug : null,
    name,
    place: [area, city].filter(Boolean).join(", "),
    photo: photoOf({ cover_image: typeof o.cover_image === "string" && /^https?:\/\//.test(o.cover_image) ? o.cover_image : null, images }),
    lastAt,
    lastKind: o.last_kind === "call" ? "call" : "whatsapp",
    taps: Math.max(1, count(o.taps)),
  };
}

function toLive(raw: unknown): LiveItem | null {
  const o = obj(raw);
  const updatedAt = o ? instant(o.updated_at) : null;
  if (!o || typeof o.code !== "string" || !LIVE_CODE_RE.test(o.code) || updatedAt === null) return null;
  const sport = line(o.sport, 24) || null;
  return {
    code: o.code,
    // A tagged scorecard carries no tool: a board says its sport, anything else is cricket.
    tool: o.tool === "board" || (o.tool !== "cricket" && sport !== null) ? "board" : "cricket",
    status: o.status === "done" ? "done" : "live",
    updatedAt,
    sport,
    teamA: line(o.team_a, 40),
    teamB: line(o.team_b, 40),
    title: line(o.title, 60),
  };
}

function toTournament(raw: unknown): MyTournament | null {
  const o = obj(raw);
  const updatedAt = o ? instant(o.updated_at) : null;
  if (!o || typeof o.code !== "string" || !CODE.test(o.code) || updatedAt === null) return null;
  const fixtures = count(o.fixtures);
  return { code: o.code, name: line(o.name, 60) || "Tournament", format: line(o.format, 20), updatedAt, fixtures, played: Math.min(count(o.played), fixtures), liveNow: Math.min(count(o.live_now), fixtures) };
}

const rows = <T,>(v: unknown, read: (x: unknown) => T | null, max: number, key: (x: T) => string): T[] => {
  const out: T[] = [];
  for (const x of list(v)) {
    const item = read(x);
    if (item && !out.some((y) => key(y) === key(item)) && out.length < max) out.push(item);
  }
  return out;
};

/** me_home's answer as the app reads it; null for anything that isn't one. Rows that aren't what they should be are left out, never thrown. */
export function toMeHome(raw: unknown, photoOf: PhotoOf, cityLabel: CityLabel): MeHome | null {
  const o = obj(raw);
  if (!o || o.r !== "ok") return null;
  const live = rows(o.live, toLive, 3, (x) => x.code);
  return {
    auctions: rows(o.auctions, toAuction, 20, (x) => x.code),
    contacted: rows(o.contacted, (x) => toContacted(x, photoOf, cityLabel), 12, (x) => x.id),
    live,
    // A match they both score and are tagged in is said once, as theirs.
    tagged: rows(o.tagged, toLive, 6, (x) => x.code).filter((t) => !live.some((l) => l.code === t.code)),
    tournaments: rows(o.tournaments, toTournament, 3, (x) => x.code),
  };
}

// ---------------------------------------------------------------------------
// Words

const num = (n: number) => n.toLocaleString("en-IN");
const things = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
/** An auction's own money: rupees with the sign, points as a word. */
export const moneyText = (n: number, unit: MyAuction["unit"]) => (unit === "rupees" ? `₹${num(n)}` : `${num(n)} ${n === 1 ? "point" : "points"}`);
const ROLE_WORD: Record<NonNullable<MyAuctionPlayer["role"]>, string> = { bat: "Batter", bowl: "Bowler", all: "All-rounder", wk: "Wicketkeeper" };

/** A fresh result is one from the last 3 days. */
export const FRESH_MS = 3 * 86_400_000;

// Turfs you contacted

export const CONTACTED_TITLE = "Turfs you contacted";
export const CONTACTED_NOTE = "From your Call and WhatsApp taps while signed in. Only you see this.";
/** "WhatsApp · yesterday", "Call · 2 h ago": the button tapped last and when (a tap, never a claim that they spoke). */
export const contactedLine = (t: ContactedTurf, now: number) => `${t.lastKind === "call" ? "Call" : "WhatsApp"} · ${agoWords(t.lastAt, now)}`;

// One auction, on the Me tab and on the home

export const AUCTIONS_TITLE = "Auctions";
export const STATUS_WORD: Record<AuctionStatus, string> = { setup: "Not started", live: "Live", done: "Finished" };
export const statusWord = (a: MyAuction) => (a.status === "live" && a.paused ? "Live, paused" : STATUS_WORD[a.status]);
/** The chips that say what it is to them: "You run this", "You own a team", "You're a player". Each that is true. */
export function roleChips(a: MyAuction): string[] {
  return [a.organiser ? "You run this" : null, a.owner ? "You own a team" : null, a.player ? "You're a player" : null].filter((x): x is string => x !== null);
}
/** A team owner's line: "You own Royals · ₹1,000 left · 5 players" once it is on, "You own Royals · Purse ₹10,000" before. */
export function ownerLine(a: MyAuction): string | null {
  const o = a.owner;
  if (!o) return null;
  if (a.status === "setup") return `You own ${o.team} · Purse ${moneyText(o.purse, a.unit)}`;
  return `You own ${o.team} · ${moneyText(o.left, a.unit)} left · ${things(o.squad, "player")}`;
}
/** Said under an owner's line: the tag is not the right to bid. */
export const OWNER_BID_NOTE = "To bid, open the bidding link the organiser sent you.";
/** "Sun 13 Dec, 6:30 pm" for one still to start with a day that has not passed; null otherwise. */
export function auctionDay(a: MyAuction, now: number): string | null {
  return a.status === "setup" && a.at && atState(a.at, now) !== "past" ? atLabel(a.at, now) : null;
}
/** What became of them in it: "Sold to Royals for ₹3,000", "Pre-selected by Royals", "Unsold", "On the players list", "Still to come up". */
export function playerLine(a: MyAuction): string | null {
  const p = a.player;
  if (!p) return null;
  if (p.status === "sold") {
    const team = p.team ?? "a team";
    if (p.retained) return `Pre-selected by ${team}`;
    return p.price === null ? `Sold to ${team}` : `Sold to ${team} for ${moneyText(p.price, a.unit)}`;
  }
  if (p.status === "unsold") return a.status === "done" ? "Unsold" : "Unsold so far";
  if (a.status === "live") return "Still to come up";
  if (a.status === "done") return "Was not put up";
  return "You're on the players list";
}
/** "as Asha R · All-rounder": the name and role they are listed under. */
export function playerAs(a: MyAuction): string | null {
  const p = a.player;
  return p ? `As ${p.name}${p.role ? ` · ${ROLE_WORD[p.role]}` : ""}` : null;
}
/** "3 teams · 17 players · 2 sold": what it holds. */
export function auctionHolds(a: MyAuction): string {
  return [things(a.teams, "team"), things(a.players, "player"), a.sold > 0 ? `${num(a.sold)} sold` : null].filter(Boolean).join(" · ");
}
/** "2 registrations waiting for your yes", for its organiser, or null. */
export const waitingLine = (a: MyAuction) => (a.organiser && a.waiting > 0 && a.status !== "done" ? `${things(a.waiting, "registration")} waiting for your yes` : null);
/** Where a tap takes them: the desk for its organiser while it is not finished, its page for anyone else. */
export function auctionHref(a: MyAuction): string {
  return a.organiser && a.status !== "done" ? `/auction/${a.code}/manage` : `/auction/${a.code}`;
}
export const auctionPageHref = (a: MyAuction) => `/auction/${a.code}`;
/** The link's words. */
export function auctionAction(a: MyAuction): string {
  if (a.status === "done") return "See the squads";
  if (a.organiser) return a.status === "live" ? "Open the desk" : "Set it up";
  return a.status === "live" ? "Watch it live" : "Open the auction";
}
/** The Me tab's order: live first, then still to start (a day soonest first, then the one changed last), then finished, newest first. */
export function orderAuctions(auctions: readonly MyAuction[], now: number): MyAuction[] {
  const group = (a: MyAuction) => (a.status === "live" ? 0 : a.status === "setup" ? 1 : 2);
  const day = (a: MyAuction) => (a.status === "setup" && a.at && atState(a.at, now) !== "past" ? atMs(a.at) : Number.MAX_SAFE_INTEGER);
  return [...auctions].sort((x, y) => group(x) - group(y) || day(x) - day(y) || (y.updatedAt ?? 0) - (x.updatedAt ?? 0) || x.code.localeCompare(y.code));
}

// Next for you

export type NextKind = "live" | "auction" | "tournament" | "game" | "result";
export type NextItem = {
  key: string;
  kind: NextKind;
  /** Being scored or run right now: drawn with the live dot. */
  live: boolean;
  /** The small line over the title: "Live now · You're scoring", "Auction · Sun 13 Dec, 6:30 pm". */
  eyebrow: string;
  title: string;
  line: string | null;
  href: string;
  /** 0 live, 1 has a time to come, 2 open with no time, 3 a fresh result. */
  rank: 0 | 1 | 2 | 3;
  /** What it is sorted by inside its rank (ms): the time to come, soonest first; otherwise when it last changed, newest first. */
  at: number;
};

/** The next game, as the home already knows it (lib/queries/stats.ts nextGame), in the words this list needs. */
export type NextGame = { href: string; title: string; line: string; kickoff: number };

export const NEXT_TITLE = "Next for you";
export const NEXT_MAX = 6;

const liveTitle = (l: LiveItem) => l.title || sidesTitle(l.teamA, l.teamB, sportWord(l));
const liveSub = (l: LiveItem, now: number) => [l.title ? sidesTitle(l.teamA, l.teamB, "") : "", sportWord(l), `Updated ${agoWords(l.updatedAt, now)}`].filter(Boolean).join(" · ");

function auctionItem(a: MyAuction, now: number): NextItem | null {
  const base = { key: `auction:${a.code}`, title: a.name, href: auctionHref(a) };
  const mine = a.organiser ? "Your auction" : "Auction";
  if (a.status === "live") {
    return { ...base, kind: "auction", live: true, eyebrow: `Live now · ${mine}`, line: (a.organiser ? waitingLine(a) : null) ?? ownerLine(a) ?? playerLine(a) ?? auctionHolds(a), rank: 0, at: a.updatedAt ?? 0 };
  }
  if (a.status === "done") {
    if (a.updatedAt === null || now - a.updatedAt > FRESH_MS) return null;
    return { ...base, kind: "result", live: false, eyebrow: "Auction result", line: ownerLine(a) ?? playerLine(a) ?? auctionHolds(a), rank: 3, at: a.updatedAt };
  }
  const day = auctionDay(a, now);
  const line = waitingLine(a) ?? (a.organiser ? auctionHolds(a) : (ownerLine(a) ?? playerLine(a) ?? auctionHolds(a)));
  if (day && a.at) return { ...base, kind: "auction", live: false, eyebrow: `${mine} · ${day}`, line, rank: 1, at: atMs(a.at) };
  return { ...base, kind: "auction", live: false, eyebrow: a.organiser ? "Your auction · Not started" : "Auction · Not started", line, rank: 2, at: a.updatedAt ?? 0 };
}

/** What is next for this person, in order, NEXT_MAX at most. */
export function nextItems(home: MeHome | null, game: NextGame | null, now: number): NextItem[] {
  const out: NextItem[] = [];
  if (home) {
    for (const l of home.live) out.push({ key: `live:${l.code}`, kind: "live", live: true, eyebrow: "Live now · You're scoring", title: liveTitle(l), line: liveSub(l, now), href: `/live/${l.code}`, rank: 0, at: l.updatedAt });
    for (const l of home.tagged) {
      if (l.status === "live") out.push({ key: `live:${l.code}`, kind: "live", live: true, eyebrow: "Live now · You're in this match", title: liveTitle(l), line: liveSub(l, now), href: `/live/${l.code}`, rank: 0, at: l.updatedAt });
      else if (now - l.updatedAt <= FRESH_MS) out.push({ key: `live:${l.code}`, kind: "result", live: false, eyebrow: "Scorecard · You played", title: liveTitle(l), line: [sportWord(l), `Finished ${agoWords(l.updatedAt, now)}`].join(" · "), href: `/live/${l.code}`, rank: 3, at: l.updatedAt });
    }
    for (const a of home.auctions) {
      const item = auctionItem(a, now);
      if (item) out.push(item);
    }
    for (const t of home.tournaments) {
      const on = t.liveNow > 0;
      out.push({
        key: `tournament:${t.code}`,
        kind: "tournament",
        live: on,
        eyebrow: on ? "Live now · Your tournament" : "Your tournament",
        title: t.name,
        line: [on ? `${things(t.liveNow, "match", "matches")} on now` : null, t.fixtures > 0 ? progressWords(t.played, t.fixtures) : null].filter(Boolean).join(" · ") || null,
        href: `/tournament/${t.code}`,
        rank: on ? 0 : 2,
        at: t.updatedAt,
      });
    }
  }
  if (game) {
    const started = game.kickoff <= now;
    out.push({ key: "game", kind: "game", live: started, eyebrow: started ? "On now · Your game" : `Next game · ${countdown(game.kickoff, now)}`, title: game.title, line: game.line, href: game.href, rank: started ? 0 : 1, at: game.kickoff });
  }
  // Soonest first where there is a time to come; newest first everywhere else.
  out.sort((x, y) => x.rank - y.rank || (x.rank === 1 ? x.at - y.at : y.at - x.at) || x.key.localeCompare(y.key));
  return out.slice(0, NEXT_MAX);
}

/** "in 40 min", "in 3 h", "in 1 day", "in 4 days": how far off a kickoff is. */
export function countdown(at: number, now: number): string {
  const mins = Math.max(0, Math.floor((at - now) / 60_000));
  if (mins < 60) return `in ${Math.max(1, mins)} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `in ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "in 1 day" : `in ${days} days`;
}

/** The home's small counts under the greeting: how many of each are theirs right now ("2 auctions", "1 live"). */
export function homeCounts(home: MeHome | null): { auctions: number; live: number; tournaments: number } {
  if (!home) return { auctions: 0, live: 0, tournaments: 0 };
  return {
    auctions: home.auctions.filter((a) => a.status !== "done").length,
    live: home.live.length + home.tagged.filter((t) => t.status === "live").length,
    tournaments: home.tournaments.length,
  };
}
