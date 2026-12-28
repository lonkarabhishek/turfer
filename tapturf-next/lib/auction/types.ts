/**
 * Live player auctions (/auction/<code>): the shapes and limits every part
 * shares. The site owner, 4 Dec 2026: "a real-time auction management
 * platform for local cricket tournaments".
 *
 * The flow. An organiser, signed in, sets one up on /auction/new: a name,
 * the teams with a purse each, squad sizes, a base price, bid steps and a
 * clock. Their browser makes a secret (64 hex) that lets it run the
 * auction; the server mints the code (lib/auction/codes.ts) and each
 * team's owner link token. Players are added by hand, from a CSV or Excel
 * sheet, from TapTurf's player search, or by the players themselves on the
 * registration link (they wait for the organiser's yes). On the day the
 * organiser's desk (/auction/<code>/manage) puts a player on the block,
 * takes bids (called in the room, or sent from team owners' phones on
 * /auction/<code>/bid), and brings the hammer down; a projector page
 * (/auction/<code>/screen) and the spectator page (/auction/<code>) follow.
 *
 * The database is the one authority (supabase/migrations/20261216_auctions.sql):
 * every change takes the auction's row lock, so simultaneous bids are
 * decided one after the other, and every answer carries the auction's rev.
 * Pages hold the newest view they have seen: after a change the server
 * sends a small "rev N" note on a Supabase Realtime channel and each page
 * reads the view again (a note can only cause a read, never change what a
 * page shows); a slow poll covers a missed note.
 *
 * Money is whole numbers of the auction's own unit (rupees or points); it
 * is virtual: nothing is paid on TapTurf. Pure, relative imports only
 * (npm run test:auction).
 */

export const AUCTION_CODE_RE = /^[a-z0-9]{12}$/;
export const AUCTION_SECRET_RE = /^[0-9a-f]{64}$/;
export const OWNER_TOKEN_RE = /^[0-9a-f]{32}$/;

export const MIN_TEAMS = 2;
/** Teams in one auction (the site owner, 19 Dec 2026: "Allow 30 teams to be in an auction"; 16 before). */
export const MAX_TEAMS = 30;
/** Players on the list (waiting registrations among them). */
export const MAX_PLAYERS = 500;
/** In one sheet: a whole list at once (the site owner, 19 Dec 2026: "Atleast 500 players should be able to add"; 400 before). */
export const MAX_IMPORT = 500;
export const NAME_MAX = 60;
export const TEAM_MAX = 30;
export const SHORT_MAX = 4;
export const OWNER_MAX = 40;
export const PLAYER_MAX = 40;
export const SET_MAX = 24;
export const NOTE_MAX = 80;
export const STAT_MAX = 99_999;
/** The largest purse or price: 1000 crore. */
export const MAX_AMOUNT = 10_000_000_000;
export const MAX_SQUAD = 40;
export const MIN_TIMER = 5;
export const MAX_TIMER = 300;
export const MAX_STEPS = 6;
/** A picture as stored: its bytes, after the browser made it small. */
export const IMAGE_MAX_BYTES = 60_000;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** With "next player by itself" on, the gap between a hammer and the next player (the migration's own 8 seconds). */
export const NEXT_GAP_MS = 8_000;

export const ROLES = ["bat", "bowl", "all", "wk"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = { bat: "Batter", bowl: "Bowler", all: "All-rounder", wk: "Wicketkeeper" };
export const ROLE_SHORT: Record<Role, string> = { bat: "BAT", bowl: "BOWL", all: "AR", wk: "WK" };

/** One bid step: under `upTo` a bid goes up by `by`; the last step has no upTo. */
export type Step = { upTo: number | null; by: number };

export type Mode = "room" | "online";
export type AutoNext = "off" | "order" | "random";
export type Unit = "rupees" | "points";

export type Settings = {
  /** Each team's starting purse (a team can be given its own). */
  purse: number;
  minSquad: number;
  maxSquad: number;
  /** A player's base price unless given their own; also what a team must keep back per place still to fill. */
  basePrice: number;
  steps: Step[];
  /** Seconds on the clock when a player comes up, and after each bid. */
  timer: number;
  bidTimer: number;
  /** room: bids are called out and the desk records them. online: team owners also bid from their phones. */
  mode: Mode;
  /** The clock closes the lot by itself: sold to the highest bid, or unsold with none. */
  autoSell: boolean;
  /** After a hammer the next player comes up by itself: in list order, or drawn at random. */
  autoNext: AutoNext;
  unit: Unit;
  /** Whether the registration link takes new players. */
  registration: boolean;
  /** The TapTurf tournament this auction is for, or none. */
  tournament: string | null;
  /**
   * When the auction is held, on India's clock: "2026-12-13" (the day alone) or "2026-12-13T18:30" (24 hour); null
   * when the organiser has not said (lib/auction/when.ts). The database keeps it as it is given: the app is its one check.
   */
  at: string | null;
};

export type Team = {
  id: number;
  name: string;
  short: string | null;
  /** #rrggbb */
  color: string;
  owner: string | null;
  purse: number;
  /** The logo's version; 0 for none. */
  logo: number;
};

export type Stats = { matches?: number; runs?: number; wickets?: number; note?: string };

export type PlayerStatus = "upcoming" | "sold" | "unsold";

export type Player = {
  id: number;
  name: string;
  role: Role | null;
  set: string | null;
  base: number;
  status: PlayerStatus;
  team: number | null;
  price: number | null;
  /** Kept by a team before the auction (off its purse), not bought in it. */
  retained: boolean;
  stats: Stats;
  /** The photo's version; 0 for none. */
  photo: number;
  /** When they were sold or went unsold (server ms). */
  at: number | null;
};

export type Lot = {
  no: number;
  player: number;
  bid: number | null;
  team: number | null;
  /** Server ms when the clock runs out; null while paused. */
  endsAt: number | null;
  /** While paused: what the clock had left. */
  leftMs: number | null;
  openedAt: number;
  bids: number;
};

export type FeedKind = "open" | "bid" | "sold" | "unsold" | "retain";
export type Who = "auctioneer" | "owner" | "timer";
export type FeedItem = { id: number; at: number; k: FeedKind; lot: number | null; player: number | null; team: number | null; amount: number | null; who: Who };

export type Last = { id: number; k: "sold" | "unsold"; player: number; team: number | null; amount: number | null; at: number };

export type AuctionStatus = "setup" | "live" | "done" | "removed";

/** An auction as everyone sees it (public.auction_get). */
export type Auction = {
  code: string;
  name: string;
  status: AuctionStatus;
  paused: boolean;
  rev: number;
  /** The server's clock when this was read (ms): pages count down against it, not their own. */
  now: number;
  settings: Settings;
  lot: Lot | null;
  nextAt: number | null;
  last: Last | null;
  teams: Team[];
  players: Player[];
  /** Newest first, 40 at most. */
  feed: FeedItem[];
  created: number;
  updated: number;
  /** Added by the server: the tournament it is for, when that can be read. */
  tournament?: { code: string; name: string } | null;
  /** The auction's own logo: its version (lib/logo/logo.ts), put beside the database's answer by the server. 0 or absent: none. */
  logo?: number;
};

/** A registration waiting for the organiser (or turned away). */
export type Waiting = { id: number; name: string; role: Role | null; set: string | null; base: number; stats: Stats; photo: number; status: "pending" | "rejected"; at: number };

/** What only the organiser reads (public.auction_manage_get). */
/**
 * usernames: the TapTurf username the organiser linked to a player, by player id. owners: the one a team's owner is
 * tagged with, by team id, as stored (20261222_auction_owner_tags.sql; added by the server to what the database
 * answered). Only the organiser reads either; followers are served the public tags (lib/auction/tags.ts).
 */
export type Manage = {
  view: Auction;
  tokens: Record<string, string>;
  usernames: Record<string, string>;
  owners: Record<string, string>;
  /** The ids of the teams whose owner also plays (20261224_auction_owner_plays.sql; added by the server, as owners is). */
  ownerPlays: number[];
  pending: Waiting[];
  writes: number;
  /** Public or Private as it stands (20270103_auctions_page.sql; added by the server, as owners is). null: not read, or the Auctions page is not set up yet. */
  listed: { listed: boolean; chosen: boolean } | null;
};

export type HistoryKind = "start" | "open" | "bid" | "sold" | "unsold" | "pause" | "resume" | "extend" | "undo" | "retain" | "release" | "back" | "finish" | "again";
export type HistoryItem = { id: number; at: number; k: HistoryKind; lot: number | null; player: number | null; team: number | null; amount: number | null; who: Who; undone: boolean; what: string | null };

/** Every answer the database gives a change. */
export type ActAnswer =
  | "ok"
  | "forbidden"
  | "gone"
  | "taken"
  | "limit"
  | "busy"
  | "closed"
  | "paused"
  | "low"
  | "leader"
  | "purse"
  | "squad"
  | "none"
  | "moved"
  /** This account started 2 auctions in the last 7 days (20261217_auction_guardrails.sql; only until 20261231 is applied). */
  | "week"
  /** This account has started its auctions for this month of India's calendar (20261231_auction_monthly.sql). */
  | "month"
  /** This account has put in 5 names for this auction already. */
  | "mine"
  | "room"
  | "other"
  | "bad"
  | "unavailable";
export type AuctionError = Exclude<ActAnswer, "ok"> | "login" | "slow";

/** What a new player is given (an organiser's add, a sheet's row). */
export type PlayerInput = { name: string; role: Role | null; set: string | null; base: number | null; stats: Stats; username: string | null };
export type TeamInput = { name: string; short: string | null; color: string; owner: string | null; purse: number | null };

/** One change from the organiser's desk (public.auction_act). */
export type Op =
  | { op: "settings"; name: string; settings: Settings; purseAll?: boolean }
  | { op: "link"; tournament: string | null }
  | ({ op: "team_add" } & TeamInput)
  | ({ op: "team_edit"; id: number } & TeamInput & { purse: number })
  | { op: "team_remove"; id: number }
  | { op: "team_token"; id: number }
  /** A team's owner tagged with a public TapTurf profile, or the tag cleared (public.auction_team_tag, not auction_act). */
  | { op: "team_tag"; id: number; username: string | null }
  /** Whether a team's owner also plays (public.auction_team_owner_plays, not auction_act). */
  | { op: "team_owner_plays"; id: number; plays: boolean }
  | ({ op: "player_add" } & PlayerInput)
  | { op: "players_add"; players: PlayerInput[] }
  | ({ op: "player_edit"; id: number } & PlayerInput)
  | { op: "player_remove"; id: number }
  | { op: "approve"; ids: number[] }
  | { op: "reject"; ids: number[] }
  | { op: "retain"; id: number; team: number; price: number }
  | { op: "release"; id: number }
  | { op: "photo"; kind: "p" | "t"; id: number; mime: string; data: string }
  | { op: "photo_clear"; kind: "p" | "t"; id: number }
  | { op: "start" | "finish" | "again" | "remove" | "pause" | "resume" | "back" }
  /** expect: the event the desk's button named (a bid, a lot's opening, a sale). When something else is last by then, nothing is reversed and the answer is "moved". */
  | { op: "undo"; expect?: number }
  | { op: "open"; player: number }
  | { op: "draw"; set?: string | null }
  | { op: "bid"; player: number; team: number; amount: number }
  | { op: "sold" | "unsold"; player: number }
  | { op: "extend"; seconds: number };

export type OpName = Op["op"];

export type CreateBody = { secret: string; name: string; settings: Settings; teams: TeamInput[] };
/** next: with "week" or "month", when this account may start its next auction (server ms). limit: with "month", how many it has a month. */
export type CreateResponse = { code: string; rev: number } | { error: AuctionError; field?: string; next?: number; limit?: number };
export type GetResponse = Auction | { error: "not_found" | "unavailable" };
export type ActResponse = { ok: true; rev: number; view: Auction | null; manage?: Manage | null } | { error: AuctionError; field?: string; rev?: number; view?: Auction | null };
export type BidResponse = { ok: true; rev: number; view: Auction | null } | { error: AuctionError; rev?: number; view?: Auction | null };
export type MineItem = { code: string; name: string; status: AuctionStatus; created: number; updated: number; teams: number; players: number; sold: number; waiting: number };

/** The topic the server's "rev N" notes go out on. */
export const auctionTopic = (code: string) => `auction:${code}`;
export const AUCTION_EVENT = "rev";

/** How long the CDN may keep the plain read (no ?rev): followers without the live channel poll it. */
export const AUCTION_CDN_FRESH_S = 1;
export const AUCTION_CDN_STALE_S = 4;
/**
 * How long the server keeps its shared copy of an auction (lib/auction/server.ts getAuction). Every change followers
 * can see clears the copy at once (lib/auction/quiet.test.ts pins which), so this only caps two things: a copy that a
 * read begun just before a change stored just after it, and a change the database made by itself (the pause after an
 * idle hour, the finish after a day paused). It was 3: every open page then had the database read again every 3
 * seconds, and those reads were the ones timing out.
 */
export const AUCTION_KEPT_S = 15;

/** Team colours offered on the setup screen (any #rrggbb is stored). */
export const TEAM_COLORS = ["#e11d48", "#f59e0b", "#16a34a", "#0ea5e9", "#7c3aed", "#db2777", "#ea580c", "#0d9488", "#2563eb", "#65a30d", "#c026d3", "#475569", "#b91c1c", "#ca8a04", "#059669", "#4f46e5", "#be123c", "#d97706", "#15803d", "#0284c7", "#6d28d9", "#be185d", "#c2410c", "#0f766e", "#1d4ed8", "#4d7c0f", "#a21caf", "#334155", "#9f1239", "#a16207"] as const;

export function defaultSettings(): Settings {
  return {
    purse: 100_000,
    minSquad: 8,
    maxSquad: 12,
    basePrice: 2_000,
    steps: [
      { upTo: 10_000, by: 500 },
      { upTo: 30_000, by: 1_000 },
      { upTo: null, by: 2_000 },
    ],
    timer: 30,
    bidTimer: 15,
    mode: "room",
    autoSell: false,
    autoNext: "off",
    unit: "points",
    registration: true,
    tournament: null,
    at: null,
  };
}
