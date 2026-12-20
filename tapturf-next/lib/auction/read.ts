import { readAuctionListed } from "./browse";
import { settingsWhy } from "./rules";
import { toPlays } from "./tags";
import { readAt } from "./when";
import { AUCTION_CODE_RE, OWNER_TOKEN_RE, ROLES, defaultSettings, type Auction, type FeedItem, type HistoryItem, type Last, type Lot, type Manage, type MineItem, type Player, type Role, type Settings, type Stats, type Step, type Team, type Waiting, MAX_TEAMS } from "./types";

/**
 * What the database answered, read into the shapes the pages use. Anything
 * that does not read whole is null (the page then keeps what it had); a
 * part that is off is left out rather than guessed. Pure, relative imports
 * only (npm run test:auction).
 */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const int = (v: unknown, lo = 0, hi = Number.MAX_SAFE_INTEGER): number | null => (typeof v === "number" && Number.isSafeInteger(v) && v >= lo && v <= hi ? v : null);
const intOrNull = (v: unknown): number | null => int(v, 0);
const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.length >= 1 && v.length <= max ? v : null);

export function toSettings(v: unknown): Settings | null {
  if (!isObj(v) || !Array.isArray(v.steps)) return null;
  const steps: Step[] = [];
  for (const s of v.steps) {
    if (!isObj(s)) return null;
    const by = int(s.by, 1);
    const upTo = s.upTo === null ? null : int(s.upTo, 1);
    if (by === null || (s.upTo !== null && upTo === null)) return null;
    steps.push({ upTo, by });
  }
  const s = {
    purse: v.purse,
    minSquad: v.minSquad,
    maxSquad: v.maxSquad,
    basePrice: v.basePrice,
    steps,
    timer: v.timer,
    bidTimer: v.bidTimer,
    mode: v.mode,
    autoSell: v.autoSell,
    autoNext: v.autoNext,
    unit: v.unit,
    registration: v.registration,
    tournament: v.tournament ?? null,
    // The auction day: an auction from before it has none, and one that is no day is read as not said, never a reason to show nothing.
    at: readAt(v.at),
  } as Settings;
  const why = settingsWhy(s);
  // A purse too small for its squad is the organiser's to fix, not a reason to show nothing.
  return why === null || why === "purse_small" ? s : null;
}

export function toStats(v: unknown): Stats {
  if (!isObj(v)) return {};
  const out: Stats = {};
  const m = int(v.matches, 0, 99_999);
  const r = int(v.runs, 0, 99_999);
  const w = int(v.wickets, 0, 99_999);
  const note = str(v.note, 80);
  if (m !== null) out.matches = m;
  if (r !== null) out.runs = r;
  if (w !== null) out.wickets = w;
  if (note !== null) out.note = note;
  return out;
}

const role = (v: unknown): Role | null => (typeof v === "string" && (ROLES as readonly string[]).includes(v) ? (v as Role) : null);

function toTeam(v: unknown): Team | null {
  if (!isObj(v)) return null;
  const id = int(v.id, 1, MAX_TEAMS);
  const name = str(v.name, 30);
  const purse = int(v.purse, 0);
  if (id === null || name === null || purse === null) return null;
  return { id, name, short: str(v.short, 4), color: typeof v.color === "string" && /^#[0-9a-f]{6}$/.test(v.color) ? v.color : "#00a699", owner: str(v.owner, 40), purse, logo: int(v.logo, 0) ?? 0 };
}

function toPlayer(v: unknown): Player | null {
  if (!isObj(v)) return null;
  const id = int(v.id, 1, 5000);
  const name = str(v.name, 40);
  const base = int(v.base, 1);
  const status = v.status === "upcoming" || v.status === "sold" || v.status === "unsold" ? v.status : null;
  if (id === null || name === null || base === null || status === null) return null;
  const team = int(v.team, 1, MAX_TEAMS);
  const price = intOrNull(v.price);
  if (status === "sold" && (team === null || price === null)) return null;
  return {
    id,
    name,
    role: role(v.role),
    set: str(v.set, 24),
    base,
    status,
    team: status === "sold" ? team : null,
    price: status === "sold" ? price : null,
    retained: v.retained === true,
    stats: toStats(v.stats),
    photo: int(v.photo, 0) ?? 0,
    at: intOrNull(v.at),
  };
}

function toLot(v: unknown): Lot | null {
  if (!isObj(v)) return null;
  const no = int(v.no, 1);
  const player = int(v.player, 1, 5000);
  const openedAt = int(v.openedAt, 0);
  if (no === null || player === null || openedAt === null) return null;
  const bid = intOrNull(v.bid);
  const team = int(v.team, 1, MAX_TEAMS);
  if ((bid === null) !== (team === null)) return null;
  return { no, player, bid, team, endsAt: intOrNull(v.endsAt), leftMs: intOrNull(v.leftMs), openedAt, bids: int(v.bids, 0) ?? 0 };
}

function toFeed(v: unknown): FeedItem[] {
  if (!Array.isArray(v)) return [];
  const out: FeedItem[] = [];
  for (const e of v) {
    if (!isObj(e)) continue;
    const id = int(e.id, 1);
    const at = int(e.at, 0);
    const k = e.k === "open" || e.k === "bid" || e.k === "sold" || e.k === "unsold" || e.k === "retain" ? e.k : null;
    if (id === null || at === null || k === null) continue;
    out.push({ id, at, k, lot: intOrNull(e.lot), player: int(e.player, 1, 5000), team: int(e.team, 1, MAX_TEAMS), amount: intOrNull(e.amount), who: e.who === "owner" || e.who === "timer" ? e.who : "auctioneer" });
  }
  return out;
}

function toLast(v: unknown): Last | null {
  if (!isObj(v)) return null;
  const id = int(v.id, 1);
  const player = int(v.player, 1, 5000);
  const at = int(v.at, 0);
  if (id === null || player === null || at === null || (v.k !== "sold" && v.k !== "unsold")) return null;
  return { id, k: v.k, player, team: int(v.team, 1, MAX_TEAMS), amount: intOrNull(v.amount), at };
}

/** null: not an auction's answer. An auction taken down reads with nothing but its name and status. */
export function toAuction(v: unknown): Auction | null {
  if (!isObj(v)) return null;
  const code = typeof v.code === "string" && AUCTION_CODE_RE.test(v.code) ? v.code : null;
  const name = str(v.name, 60);
  const rev = int(v.rev, 1);
  if (code === null || name === null || rev === null) return null;
  if (v.status === "removed") {
    // Nothing of a taken-down auction is served; the settings are the defaults only so no screen reads a hole.
    return { code, name, status: "removed", paused: false, rev, now: 0, settings: defaultSettings(), lot: null, nextAt: null, last: null, teams: [], players: [], feed: [], created: 0, updated: 0 };
  }
  const status = v.status === "setup" || v.status === "live" || v.status === "done" ? v.status : null;
  const settings = toSettings(v.settings);
  const now = int(v.now, 1);
  if (status === null || settings === null || now === null || !Array.isArray(v.teams) || !Array.isArray(v.players)) return null;
  const teams = v.teams.map(toTeam).filter((t): t is Team => t !== null);
  const players = v.players.map(toPlayer).filter((p): p is Player => p !== null);
  if (teams.length !== v.teams.length || players.length !== v.players.length) return null;
  const lot = v.lot === null || v.lot === undefined ? null : toLot(v.lot);
  if (v.lot && lot === null) return null;
  return {
    code,
    name,
    status,
    paused: v.paused === true,
    rev,
    now,
    settings,
    lot,
    nextAt: intOrNull(v.nextAt),
    last: toLast(v.last),
    teams,
    players,
    feed: toFeed(v.feed),
    created: int(v.created, 0) ?? 0,
    updated: int(v.updated, 0) ?? 0,
    // Added by the server to what the database answered: the tournament it is for, by name.
    ...(isObj(v.tournament) && typeof v.tournament.code === "string" && AUCTION_CODE_RE.test(v.tournament.code) && str(v.tournament.name, 60) ? { tournament: { code: v.tournament.code, name: v.tournament.name as string } } : {}),
    // And its own logo's version (lib/logo/logo.ts): 0 for none; left out when the server could not ask.
    ...(typeof v.logo === "number" && Number.isInteger(v.logo) && v.logo >= 0 && v.logo <= 1_000_000 ? { logo: v.logo } : {}),
  };
}

function toWaiting(v: unknown): Waiting | null {
  if (!isObj(v)) return null;
  const id = int(v.id, 1, 5000);
  const name = str(v.name, 40);
  const base = int(v.base, 1);
  if (id === null || name === null || base === null || (v.status !== "pending" && v.status !== "rejected")) return null;
  return { id, name, role: role(v.role), set: str(v.set, 24), base, stats: toStats(v.stats), photo: int(v.photo, 0) ?? 0, status: v.status, at: int(v.at, 0) ?? 0 };
}

/** Team owners' tags as stored ({ "<team id>": username }); anything else is left out. */
export function toOwners(v: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (isObj(v)) for (const [id, u] of Object.entries(v)) if (/^[1-9][0-9]?$/.test(id) && Number(id) <= MAX_TEAMS && typeof u === "string" && /^[a-z0-9_]{3,20}$/.test(u)) out[id] = u;
  return out;
}

/** The organiser's own read; null when it is not one. */
export function toManage(v: unknown): Manage | null {
  if (!isObj(v) || v.r !== "ok") return null;
  const view = toAuction(v.view);
  if (!view || !isObj(v.tokens)) return null;
  const tokens: Record<string, string> = {};
  for (const [id, t] of Object.entries(v.tokens)) if (typeof t === "string" && OWNER_TOKEN_RE.test(t)) tokens[id] = t;
  const usernames: Record<string, string> = {};
  if (isObj(v.usernames)) for (const [id, u] of Object.entries(v.usernames)) if (/^[0-9]{1,4}$/.test(id) && typeof u === "string" && /^[a-z0-9_]{3,20}$/.test(u)) usernames[id] = u;
  const pending = Array.isArray(v.pending) ? v.pending.map(toWaiting).filter((w): w is Waiting => w !== null) : [];
  return { view, tokens, usernames, owners: toOwners(v.owners), ownerPlays: toPlays(v.ownerPlays), pending, writes: int(v.writes, 0) ?? 0, listed: readAuctionListed(v.listed) };
}

const HISTORY_KINDS = ["start", "open", "bid", "sold", "unsold", "pause", "resume", "extend", "undo", "retain", "release", "back", "finish", "again"];

export function toHistory(v: unknown): HistoryItem[] | null {
  if (!Array.isArray(v)) return null;
  const out: HistoryItem[] = [];
  for (const e of v) {
    if (!isObj(e)) continue;
    const id = int(e.id, 1);
    const at = int(e.at, 0);
    if (id === null || at === null || typeof e.k !== "string" || !HISTORY_KINDS.includes(e.k)) continue;
    out.push({
      id,
      at,
      k: e.k as HistoryItem["k"],
      lot: intOrNull(e.lot),
      player: int(e.player, 1, 5000),
      team: int(e.team, 1, MAX_TEAMS),
      amount: intOrNull(e.amount),
      who: e.who === "owner" || e.who === "timer" ? e.who : "auctioneer",
      undone: e.undone === true,
      what: typeof e.what === "string" ? e.what.slice(0, 12) : null,
    });
  }
  return out;
}

export function toMine(v: unknown): MineItem[] {
  if (!Array.isArray(v)) return [];
  const out: MineItem[] = [];
  for (const m of v) {
    if (!isObj(m)) continue;
    const code = typeof m.code === "string" && AUCTION_CODE_RE.test(m.code) ? m.code : null;
    const name = str(m.name, 60);
    const status = m.status === "setup" || m.status === "live" || m.status === "done" ? m.status : null;
    if (!code || !name || !status) continue;
    out.push({ code, name, status, created: int(m.created, 0) ?? 0, updated: int(m.updated, 0) ?? 0, teams: int(m.teams, 0) ?? 0, players: int(m.players, 0) ?? 0, sold: int(m.sold, 0) ?? 0, waiting: int(m.waiting, 0) ?? 0 });
  }
  return out;
}
