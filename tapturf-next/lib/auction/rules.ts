import type { Auction, Lot, Player, Settings, Step, Team, Unit } from "./types";
import { readAt } from "./when";

/**
 * The auction's rules as the pages work them out: what the next bid must
 * be, what a team has left, how much it may bid while still able to fill
 * its minimum squad. The database decides (20261216_auctions.sql,
 * private.auction_bid_check); these are the same sums, so a button is only
 * offered when the database would take the bid, and both are run against
 * rules.cases.json (npm run test:auction, scripts/sql-tests/auctions.check.mjs).
 * Pure, relative imports only.
 */

/** The step at an amount: the first tier the amount is under, else the last. */
export function stepAt(steps: Step[], amount: number): number {
  let by = 1;
  for (const s of steps) {
    by = s.by;
    if (s.upTo === null || amount < s.upTo) return by;
  }
  return by;
}

/** The least the next bid can be: the base price with no bid yet, else one step over the highest. */
export function nextBid(steps: Step[], base: number, bid: number | null): number {
  return bid === null ? base : bid + stepAt(steps, bid);
}

export type TeamMoney = {
  /** Players held (bought or kept). */
  squad: number;
  spent: number;
  left: number;
  /** Places still open up to the maximum squad. */
  slots: number;
  /** Players still needed to reach the minimum squad. */
  needed: number;
  /** Kept back when bidding now: the base price for each place still to fill after this one. */
  keep: number;
  /** The most this team can bid on one player right now (0 when its squad is full). */
  maxBid: number;
};

export function teamMoney(team: Pick<Team, "id" | "purse">, players: Pick<Player, "team" | "price" | "status">[], settings: Pick<Settings, "minSquad" | "maxSquad" | "basePrice">): TeamMoney {
  let squad = 0;
  let spent = 0;
  for (const p of players) {
    if (p.status === "sold" && p.team === team.id) {
      squad++;
      spent += p.price ?? 0;
    }
  }
  const left = team.purse - spent;
  const slots = Math.max(0, settings.maxSquad - squad);
  const needed = Math.max(0, settings.minSquad - squad);
  const keep = Math.max(0, settings.minSquad - squad - 1) * settings.basePrice;
  const maxBid = slots === 0 ? 0 : Math.max(0, left - keep);
  return { squad, spent, left, slots, needed, keep, maxBid };
}

/**
 * A player a team already had before the bidding (an icon player, a
 * captain, an owner who plays): never on the block, in the squad from the
 * start, the price the organiser gave off the purse. The database's word is
 * "retained"; this is the one word every page, report and poster shows.
 */
export const PRESELECTED = "Pre-selected";

/** A team's pre-selected players, in list order. */
export function preselectedOf(a: Pick<Auction, "players">, teamId: number): Player[] {
  return a.players.filter((p) => p.status === "sold" && p.retained && p.team === teamId);
}

/**
 * What a team can still take as a kept player (the desk's "keep for a
 * team"), by the database's own sums (retain in auction_act): its leading
 * bid on the open lot is a place taken and money as good as spent, and as
 * for a bid enough stays back to fill the minimum squad at the base price.
 * `max` is the highest price it can be kept for; under 0, not even for nothing.
 */
export function keepRoom(team: Pick<Team, "id" | "purse">, a: Pick<Auction, "lot" | "players" | "settings">): { full: boolean; held: number; squad: number; max: number } {
  const m = teamMoney(team, a.players, a.settings);
  const leads = a.lot !== null && a.lot.team === team.id;
  const held = leads ? (a.lot?.bid ?? 0) : 0;
  const squad = m.squad + (leads ? 1 : 0);
  const keep = Math.max(0, a.settings.minSquad - squad - 1) * a.settings.basePrice;
  return { full: squad >= a.settings.maxSquad, held, squad, max: m.left - held - keep };
}

/** Why a bid can't stand, in the database's own words, or ok. */
export type BidWhy = "ok" | "closed" | "paused" | "leader" | "low" | "squad" | "purse" | "bad";

/**
 * Whether this team may bid this amount on the lot now. `now` is the
 * server's clock (ms), for an auction whose clock closes lots.
 */
export function bidCheck(a: Pick<Auction, "status" | "paused" | "settings" | "lot" | "players">, team: Pick<Team, "id" | "purse">, amount: number, now: number): BidWhy {
  const lot = a.lot;
  if (a.status !== "live" || !lot) return "closed";
  if (a.paused) return "paused";
  if (a.settings.autoSell && lot.endsAt !== null && now >= lot.endsAt) return "closed";
  if (!Number.isSafeInteger(amount) || amount < 1) return "bad";
  if (lot.team === team.id) return "leader";
  const player = a.players.find((p) => p.id === lot.player);
  if (!player) return "closed";
  if (amount < nextBid(a.settings.steps, player.base, lot.bid)) return "low";
  const m = teamMoney(team, a.players, a.settings);
  if (m.slots === 0) return "squad";
  if (amount > m.left - m.keep) return "purse";
  return "ok";
}

/** The least the lot's next bid can be. */
export function lotNext(a: Pick<Auction, "settings" | "players">, lot: Lot): number {
  const base = a.players.find((p) => p.id === lot.player)?.base ?? a.settings.basePrice;
  return nextBid(a.settings.steps, base, lot.bid);
}

/** The next bid and two raises over it, for the quick buttons (each a valid amount on its own). */
export function bidChoices(a: Pick<Auction, "settings" | "players">, lot: Lot): number[] {
  const first = lotNext(a, lot);
  const second = first + stepAt(a.settings.steps, first);
  const third = second + stepAt(a.settings.steps, second);
  return [first, second, third];
}

/** Milliseconds left on the lot's clock by the server's time; null when it has none running. */
export function clockLeft(lot: Lot | null, paused: boolean, serverNow: number): number | null {
  if (!lot) return null;
  if (paused) return lot.leftMs;
  if (lot.endsAt === null) return null;
  return Math.max(0, lot.endsAt - serverNow);
}

/* ------------------------------------------------------------------ */
/* Money in words                                                      */
/* ------------------------------------------------------------------ */

const trim = (n: number, digits: number) => {
  const s = n.toFixed(digits);
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
};

/** 1250000 -> "12.5 L", 25000000 -> "2.5 Cr", 45000 -> "45,000": India's way of saying big numbers. */
export function shortAmount(n: number): string {
  const v = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (v >= 10_000_000) return `${sign}${trim(v / 10_000_000, 2)} Cr`;
  if (v >= 100_000) return `${sign}${trim(v / 100_000, 2)} L`;
  return `${sign}${v.toLocaleString("en-IN")}`;
}

/** An amount in the auction's unit: "₹12.5 L" or "45,000 pts". */
export function money(n: number | null | undefined, unit: Unit): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "";
  return unit === "rupees" ? `₹${shortAmount(n)}` : `${shortAmount(n)} pts`;
}

/** The whole number, grouped India's way, for reports and inputs: "12,50,000". */
export function fullAmount(n: number): string {
  return n.toLocaleString("en-IN");
}

/* ------------------------------------------------------------------ */
/* Reading the room                                                    */
/* ------------------------------------------------------------------ */

/**
 * sold: bought in the bidding. pre: pre-selected for a team before it. The two are never added together as
 * "sold" (a hall that has not seen one bid must not read "4 sold"); spent is all the money off the purses, both kinds.
 */
export type Totals = { players: number; sold: number; pre: number; unsold: number; upcoming: number; spent: number; top: Player | null };

/** "2 pre-selected · 5 sold": how players came to their squads, in the words every page uses. */
export function soldWords(t: Pick<Totals, "sold" | "pre">): string {
  return `${t.pre > 0 ? `${t.pre} pre-selected · ` : ""}${t.sold} sold`;
}

export function totals(a: Pick<Auction, "players">): Totals {
  let sold = 0;
  let pre = 0;
  let unsold = 0;
  let upcoming = 0;
  let spent = 0;
  let top: Player | null = null;
  for (const p of a.players) {
    if (p.status === "sold") {
      if (p.retained) pre++;
      else sold++;
      spent += p.price ?? 0;
      if (!p.retained && (top === null || (p.price ?? 0) > (top.price ?? 0))) top = p;
    } else if (p.status === "unsold") unsold++;
    else upcoming++;
  }
  return { players: a.players.length, sold, pre, unsold, upcoming, spent, top };
}

/** A team's players, kept ones first, then in the order they were bought. */
export function squadOf(a: Pick<Auction, "players">, team: number): Player[] {
  return a.players
    .filter((p) => p.status === "sold" && p.team === team)
    .sort((x, y) => Number(y.retained) - Number(x.retained) || (x.at ?? 0) - (y.at ?? 0) || x.id - y.id);
}

/** Sold players, the dearest first (kept players left out: nobody bid for them). */
export function topBuys(a: Pick<Auction, "players">, n: number): Player[] {
  return a.players
    .filter((p) => p.status === "sold" && !p.retained)
    .sort((x, y) => (y.price ?? 0) - (x.price ?? 0) || (x.at ?? 0) - (y.at ?? 0))
    .slice(0, n);
}

/** The sets in the order their first player is listed; players with none come under "". */
export function setsOf(players: Pick<Player, "set">[]): string[] {
  const out: string[] = [];
  for (const p of players) {
    const s = p.set ?? "";
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

/** Whether the settings hold together (the database's own check, private.auction_settings_ok). */
export function settingsWhy(s: Settings): string | null {
  const whole = (n: number, lo: number, hi: number) => Number.isSafeInteger(n) && n >= lo && n <= hi;
  if (!whole(s.purse, 1, 10_000_000_000)) return "purse";
  if (!whole(s.basePrice, 1, s.purse)) return "basePrice";
  if (!whole(s.minSquad, 1, 40) || !whole(s.maxSquad, s.minSquad, 40)) return "squad";
  if (!whole(s.timer, 5, 300) || !whole(s.bidTimer, 5, 300)) return "timer";
  if (!Array.isArray(s.steps) || s.steps.length < 1 || s.steps.length > 6) return "steps";
  let last = 0;
  for (let i = 0; i < s.steps.length; i++) {
    const st = s.steps[i];
    if (!st || !whole(st.by, 1, 10_000_000_000)) return "steps";
    if (i === s.steps.length - 1) {
      if (st.upTo !== null) return "steps";
    } else {
      if (st.upTo === null || !whole(st.upTo, last + 1, 10_000_000_000)) return "steps";
      last = st.upTo;
    }
  }
  if (s.mode !== "room" && s.mode !== "online") return "mode";
  if (typeof s.autoSell !== "boolean" || typeof s.registration !== "boolean") return "mode";
  if (s.autoNext !== "off" && s.autoNext !== "order" && s.autoNext !== "random") return "mode";
  if (s.unit !== "rupees" && s.unit !== "points") return "unit";
  if (s.tournament !== null && !/^[a-z0-9]{12}$/.test(s.tournament)) return "tournament";
  // The auction day, when one is said: a real day (and time) on India's clock. The database does not look at it, so this is its one check.
  if (s.at !== null && s.at !== undefined && readAt(s.at) === null) return "at";
  // A team must be able to fill its minimum squad at the base price.
  if (s.minSquad * s.basePrice > s.purse) return "purse_small";
  return null;
}

/** Sensible steps for a base price: three tiers that grow with the bid. */
export function stepsFor(base: number): Step[] {
  const unit = Math.max(1, niceStep(base / 4));
  return [
    { upTo: base * 5, by: unit },
    { upTo: base * 15, by: unit * 2 },
    { upTo: null, by: unit * 4 },
  ];
}

/** A round number near n: 1, 2, 2.5 or 5 times a power of ten. */
function niceStep(n: number): number {
  if (n <= 1) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(n)));
  const m = n / pow;
  const nice = m < 1.5 ? 1 : m < 2.25 ? 2 : m < 3.5 ? 2.5 : m < 7.5 ? 5 : 10;
  return Math.max(1, Math.round(nice * pow));
}
