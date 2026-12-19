import { MAX_TEAMS } from "./types";
/**
 * A player on an auction's list who is tagged with a TapTurf profile: the
 * profile's username, its best medal (an id in lib/profile/medals.ts) and
 * how many medals it has. Served only for a profile that is public right
 * now (public.auction_tags, 20261218_auction_tags.sql), by player id.
 * Pure, relative imports only (npm run test:auction).
 */
export type PlayerTag = { u: string; medal: string | null; medals: number };
export type PlayerTags = Record<number, PlayerTag>;
/**
 * A team whose owner is tagged with a TapTurf profile (public.auction_owner_tags,
 * 20261222_auction_owner_tags.sql): the same three values, by team id, and
 * again only for a profile that is public right now.
 */
export type OwnerTags = Record<number, PlayerTag>;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** What the database answered, read whole: anything that is not a tag is left out. */
export function toTags(v: unknown): PlayerTags {
  const out: PlayerTags = {};
  if (!Array.isArray(v)) return out;
  for (const t of v) {
    if (!isObj(t)) continue;
    const p = t.p;
    if (typeof p !== "number" || !Number.isSafeInteger(p) || p < 1 || p > 5000) continue;
    if (typeof t.u !== "string" || !/^[a-z][a-z0-9_]{2,19}$/.test(t.u)) continue;
    const medal = typeof t.m === "string" && /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(t.m) && t.m.length <= 32 ? t.m : null;
    const n = typeof t.n === "number" && Number.isSafeInteger(t.n) && t.n >= 0 && t.n <= 99 ? t.n : 0;
    out[p] = { u: t.u, medal, medals: medal ? Math.max(1, n) : 0 };
  }
  return out;
}

/** The same shape again from a route's JSON ({ "<player id>": { u, medal, medals } }). */
export function readTags(v: unknown): PlayerTags {
  const out: PlayerTags = {};
  if (!isObj(v)) return out;
  for (const [id, t] of Object.entries(v)) {
    if (!/^[0-9]{1,4}$/.test(id) || !isObj(t)) continue;
    const one = toTags([{ p: Number(id), u: t.u, m: t.medal, n: t.medals }]);
    if (one[Number(id)]) out[Number(id)] = one[Number(id)];
  }
  return out;
}

/** Team owners' tags as the database answers them ([{t, u, m, n}]), read whole. */
export function toOwnerTags(v: unknown): OwnerTags {
  const out: OwnerTags = {};
  if (!Array.isArray(v)) return out;
  for (const t of v) {
    if (!isObj(t)) continue;
    const id = t.t;
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 || id > MAX_TEAMS) continue;
    const one = toTags([{ p: id, u: t.u, m: t.m, n: t.n }]);
    if (one[id]) out[id] = one[id];
  }
  return out;
}

/** The same shape again from a route's JSON ({ "<team id>": { u, medal, medals } }). */
export function readOwnerTags(v: unknown): OwnerTags {
  const out: OwnerTags = {};
  for (const [id, t] of Object.entries(readTags(v))) if (Number(id) >= 1 && Number(id) <= MAX_TEAMS) out[Number(id)] = t;
  return out;
}

/**
 * "Owner: Asha" and "@asha_rao": what a screen says of a team's owner, the typed name first. Null with neither.
 * plays: the organiser said the owner also plays (below); the screens add PLAYS_WORD.
 */
export function ownerWords(owner: string | null | undefined, tag: PlayerTag | null | undefined, plays = false): { name: string | null; handle: string | null; href: string | null; plays: boolean } | null {
  const name = owner && owner.trim() ? owner.trim() : null;
  if (!name && !tag) return null;
  return { name, handle: tag ? `@${tag.u}` : null, href: tag ? `/u/${tag.u}` : null, plays };
}

// A team's owner who also plays (the site owner, 7 Dec 2026: "give an option to show if Owner is also a player or no,
// like a toggle. In Auction as well as tournaments"; public.auction_owner_plays, 20261224_auction_owner_plays.sql).

export const PLAYS_WORD = "also plays";
export const PLAYS_COPY = {
  toggle: "The owner also plays",
  toggleSub: "The owner is listed first in the team's squad, here and on its tournament's page, and is in the team's list of names for scoring. It does not count in the squad's size or its money.",
  needsName: "Type the owner's name first.",
  owner: "Owner",
} as const;

/** The ids of the teams whose owner also plays, as the database or a route's JSON answers them: whole numbers 1 to MAX_TEAMS (30), each once, in order. */
export function toPlays(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  const out = new Set<number>();
  for (const x of v) if (typeof x === "number" && Number.isSafeInteger(x) && x >= 1 && x <= MAX_TEAMS) out.add(x);
  return [...out].sort((a, b) => a - b);
}

/**
 * A team's names for scoring with its owner among them when the owner plays: the owner first, never twice (a name
 * already on the list, any case, stays where it is).
 */
export function namesWithOwner(names: readonly string[], owner: string | null | undefined, plays: boolean): string[] {
  const o = owner ? owner.trim().replace(/\s+/g, " ") : "";
  if (!plays || !o || names.some((n) => n.trim().toLowerCase() === o.toLowerCase())) return [...names];
  return [o, ...names];
}

/**
 * The owner as one of the squad, when the organiser said the owner also plays (the site owner, 7 Dec 2026, of his
 * own auction: "i edited my auction teams to enable owner also plays toggle but it hasn't reflected in the squads
 * and then in the tournament squads as well"). Null when the owner does not play or has no name. `player`: the
 * squad's own player who is the owner (the same name, any case and spacing), so that row is marked and the owner
 * is never listed twice; null when the owner is not among them, and then gets a row of their own, first. The
 * owner is still no lot of the auction: no price, and not counted in the squad's size or its money.
 */
export type PlayingOwner = { name: string; player: number | null };
export function playingOwner(owner: string | null | undefined, plays: boolean, squad: readonly { id: number; name: string }[]): PlayingOwner | null {
  const o = owner ? owner.trim().replace(/\s+/g, " ") : "";
  if (!plays || !o) return null;
  const same = squad.find((p) => p.name.trim().replace(/\s+/g, " ").toLowerCase() === o.toLowerCase());
  return { name: o, player: same ? same.id : null };
}

/** What the owner's own row says where a price would be, and the mark on a player who is the owner. */
export const OWNER_ROW = { tag: "Owner", plays: "Owner, also plays" } as const;
