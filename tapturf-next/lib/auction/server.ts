import { cache } from "react";
import { revalidateTag, unstable_cache } from "next/cache";
import { createReadOnlyClient } from "../supabase/server";
import { liveWriteClient, liveWriteKey } from "../live/server";
import { MAX_TRACKED, windowCounter } from "../limits";
import { logoVersion } from "../logo/server";
import { getTournament } from "../tournament/server";
import {
  HOST_UNKNOWN,
  hostCopyFresh,
  toHostRead,
  type HostRead,
} from "../tournament/host";
import {
  AUCTION_BROWSE_TAG,
  readAuctionListed,
  type AuctionListed,
} from "./browse";
import { mintAuctionCode } from "./codes";
import { opData } from "./payload";
import { readQuota, type Quota } from "./quota";
import { toAuction, toHistory, toManage, toMine, toOwners } from "./read";
import {
  toOwnerTags,
  toPlays,
  toTags,
  type OwnerTags,
  type PlayerTags,
} from "./tags";
import {
  AUCTION_EVENT,
  AUCTION_KEPT_S,
  auctionTopic,
  type ActAnswer,
  type Auction,
  type AuctionError,
  type CreateBody,
  type HistoryItem,
  type Manage,
  type MineItem,
  type Op,
  type Role,
  type Stats,
} from "./types";

/**
 * Server side of live auctions: the read followers share (the data cache,
 * purged by every change), the organiser's desk, a team owner's bid, the
 * clock's settle, registrations, pictures, and the small "rev N" note sent
 * to every open page after a change. Every database call carries the live
 * write key (20261216_auctions.sql says why). Relative imports only.
 */

/** The key the auction functions check: the live write key. Unset means auctions are off. */
export const auctionKey = (): string | null => liveWriteKey();

/** PostgREST's (and Postgres's) "no such function": the migration is not applied yet. */
export const missingFn = (code: string | undefined) =>
  code === "PGRST202" || code === "42883";

const ANSWERS: readonly ActAnswer[] = [
  "ok",
  "forbidden",
  "gone",
  "taken",
  "limit",
  "busy",
  "closed",
  "paused",
  "low",
  "leader",
  "purse",
  "squad",
  "none",
  "moved",
  "week",
  "month",
  "mine",
  "room",
  "other",
  "bad",
  "unavailable",
];
const asAnswer = (r: unknown): ActAnswer =>
  ANSWERS.includes(r as ActAnswer) ? (r as ActAnswer) : "unavailable";

/** HTTP status per answer. */
export function auctionStatus(r: AuctionError | "ok"): number {
  const map: Record<AuctionError | "ok", number> = {
    ok: 200,
    forbidden: 403,
    gone: 410,
    taken: 409,
    limit: 429,
    slow: 429,
    busy: 409,
    closed: 409,
    paused: 409,
    low: 409,
    leader: 409,
    purse: 409,
    squad: 409,
    none: 409,
    moved: 409,
    week: 429,
    month: 429,
    mine: 429,
    room: 409,
    other: 403,
    bad: 400,
    login: 401,
    unavailable: 503,
  };
  return map[r];
}

/* ------------------------------------------------------------------ */
/* Ready                                                               */
/* ------------------------------------------------------------------ */

let readyAt = 0;
let readyWas = false;

/** Whether auctions can be used here: the key is set and the database has the functions. Remembered 5 minutes when yes, 1 when no. Never throws. */
export async function auctionsReady(): Promise<boolean> {
  const key = auctionKey();
  if (!key) return false;
  if (Date.now() < readyAt) return readyWas;
  let yes = false;
  try {
    const { error } = await createReadOnlyClient().rpc("auction_get", {
      p_key: key,
      p_code: null,
    });
    yes = !error;
    if (error && !missingFn(error.code))
      console.warn("auction: ready check failed", error.code, error.message);
  } catch (e) {
    console.warn("auction: ready check threw", e);
  }
  readyWas = yes;
  readyAt = Date.now() + (yes ? 5 : 1) * 60_000;
  return yes;
}

/* ------------------------------------------------------------------ */
/* Reads                                                               */
/* ------------------------------------------------------------------ */

async function readAuction(code: string): Promise<Auction | null> {
  const key = auctionKey();
  if (!key) throw new Error("auction read: no key");
  const { data, error } = await createReadOnlyClient().rpc("auction_get", {
    p_key: key,
    p_code: code,
  });
  // Thrown, so the data cache keeps its last copy instead of caching "not found".
  if (error)
    throw new Error(`auction read failed: ${error.code} ${error.message}`);
  if (data === null) return null;
  const a = toAuction(data);
  if (!a) throw new Error("auction read: an answer that is not an auction");
  return a;
}

const inflight = new Map<string, Promise<Auction | null>>();

/**
 * The newest rev this instance has seen for an auction (from its own
 * writes and reads). A read that began just before a change can finish
 * after the change's purge and put the older copy back in the shared
 * cache; a copy behind this number is never served from here.
 */
const newest = new Map<string, number>();
function sawRev(code: string, rev: number): void {
  if ((newest.get(code) ?? 0) >= rev) return;
  if (newest.size >= MAX_TRACKED) newest.clear();
  newest.set(code, rev);
}

/**
 * One auction as followers see it, from Next's data cache: every change
 * made through the routes purges its tag, so the database sees about one
 * read per change however many people watch. AUCTION_KEPT_S caps how
 * long a copy read just before a change (and stored just after its purge)
 * can stay: a page that follows by polling alone is never further behind
 * than that, and auctionView passes over a copy this instance knows is old.
 * Throws when it could not be read; null: no such auction.
 */
export function getAuction(code: string): Promise<Auction | null> {
  let p = inflight.get(code);
  if (!p) {
    p = unstable_cache(() => readAuction(code), ["auction", code], {
      revalidate: AUCTION_KEPT_S,
      tags: [`auction:${code}`],
    })().finally(() => {
      inflight.delete(code);
    });
    inflight.set(code, p);
  }
  return p;
}

export function purgeAuction(code: string): void {
  try {
    revalidateTag(`auction:${code}`, { expire: 0 });
  } catch (e) {
    console.warn(`revalidateTag(auction:${code}) failed`, e);
  }
}

/**
 * What the server puts beside the database's answer: the auction's own logo (its version, lib/logo/logo.ts: a
 * minute in the data cache under this auction's tag, which a logo change purges; left out when it could not be
 * asked) and the tournament it is for, by name, when that can be read (its own cached copy).
 */
async function withTournament(a: Auction | null): Promise<Auction | null> {
  if (!a || a.status === "removed") return a;
  const logo = await logoVersion("auction", a.code);
  // 0 is said too (none, or taken off), so an open page stops showing one that was removed.
  const out: Auction = logo === null ? a : { ...a, logo };
  if (!out.settings.tournament) return out;
  try {
    const t = await getTournament(out.settings.tournament);
    return {
      ...out,
      tournament:
        t && t.status !== "removed" ? { code: t.code, name: t.name } : null,
    };
  } catch {
    return out;
  }
}

/**
 * The auction for a page or a poll. With `atLeast` (the rev a note
 * promised) a shared copy older than that is passed over and the database
 * is asked; `fresh` always asks it (the organiser's own read after a
 * change). Throws when it could not be read.
 */
export async function auctionView(
  code: string,
  opts: { atLeast?: number; fresh?: boolean } = {},
): Promise<Auction | null> {
  const direct = async () => {
    const a = await readAuction(code);
    if (a) sawRev(code, a.rev);
    return a;
  };
  if (opts.fresh) return withTournament(await direct());
  const kept = await getAuction(code);
  const known = newest.get(code) ?? 0;
  // A copy behind what was asked for, or behind what this instance already knows, is passed over.
  if (kept && kept.rev < Math.max(opts.atLeast ?? 0, known)) {
    // A rev the database had not reached a moment ago is somebody's made-up note (anyone can post one on the
    // public channel): the database is asked about those once a second at most, and the kept copy answers meanwhile.
    const miss = unreached.get(code);
    if (
      kept.rev >= known &&
      miss &&
      miss.rev === kept.rev &&
      Date.now() - miss.at < UNREACHED_GAP_MS
    )
      return withTournament(kept);
    // Everyone asking at this moment shares one read (a room of phones gets the same note at once).
    let flight = catchingUp.get(code);
    if (!flight) {
      flight = direct().finally(() => catchingUp.delete(code));
      catchingUp.set(code, flight);
    }
    const a = await flight;
    // Only a copy that really was behind is cleared.
    if (!a || a.rev > kept.rev) purgeAuction(code);
    if (a && opts.atLeast !== undefined && a.rev < opts.atLeast) {
      if (unreached.size >= MAX_TRACKED) unreached.clear();
      unreached.set(code, { rev: a.rev, at: Date.now() });
    }
    return withTournament(a);
  }
  if (kept) sawRev(code, kept.rev);
  return withTournament(kept);
}

/** Per instance: the read under way for pages that asked for a rev the shared copy had not reached. */
const catchingUp = new Map<string, Promise<Auction | null>>();
/** Per instance: the last time a read was asked for a rev the database had not reached, and the rev it had. */
const unreached = new Map<string, { rev: number; at: number }>();
const UNREACHED_GAP_MS = 1_000;

/** The same, once per render: generateMetadata and the page share one call. */
export const auctionViewForPage = cache((code: string) => auctionView(code));

/** The whole trail, kept with the auction's shared copy (the same tag, so a change refreshes it). */
export function getHistory(code: string): Promise<HistoryItem[] | null> {
  return unstable_cache(
    async () => {
      const key = auctionKey();
      if (!key) throw new Error("auction history: no key");
      const { data, error } = await createReadOnlyClient().rpc(
        "auction_history",
        { p_key: key, p_code: code },
      );
      if (error)
        throw new Error(
          `auction history failed: ${error.code} ${error.message}`,
        );
      return data === null ? null : toHistory(data);
    },
    ["auction-history", code],
    { revalidate: 5, tags: [`auction:${code}`] },
  )();
}

/* ------------------------------------------------------------------ */
/* The note to every open page                                         */
/* ------------------------------------------------------------------ */

/**
 * Tells every page watching this auction that it has moved to `rev`, over
 * Supabase Realtime's broadcast (its HTTP side, so the server holds no
 * socket). The note carries the number alone: a page that gets one reads
 * the auction again from this server, so a note someone else made up can
 * cause a read and nothing more. Best effort: a page that misses one
 * catches up on its slow poll. Never throws.
 */
export async function pokeAuction(code: string, rev: number): Promise<void> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !anon) return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2_500);
  try {
    const res = await fetch(
      new URL(
        "realtime/v1/api/broadcast",
        base.endsWith("/") ? base : `${base}/`,
      ),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: anon,
          Authorization: `Bearer ${anon}`,
        },
        body: JSON.stringify({
          messages: [
            {
              topic: auctionTopic(code),
              event: AUCTION_EVENT,
              payload: { rev },
            },
          ],
        }),
        signal: ctrl.signal,
        cache: "no-store",
      },
    );
    if (!res.ok && !pokeWarned) {
      pokeWarned = true;
      console.warn("auction: the live note was refused", res.status);
    }
  } catch (e) {
    if (!pokeWarned) {
      pokeWarned = true;
      console.warn(
        "auction: the live note could not be sent",
        e instanceof Error ? e.message : e,
      );
    }
  } finally {
    clearTimeout(timer);
  }
}
let pokeWarned = false;

/** After a change: the shared copy goes, and every page is told. */
function moved(code: string, rev: number): Promise<void> {
  sawRev(code, rev);
  purgeAuction(code);
  return pokeAuction(code, rev);
}

/* ------------------------------------------------------------------ */
/* Changes                                                             */
/* ------------------------------------------------------------------ */

type Changed =
  | { rev: number; told: Promise<void> }
  | { error: AuctionError; rev?: number; told?: Promise<void> };

/**
 * What the database answered a change. A refusal can still have moved the
 * auction: the clock closed or opened a lot on the way in, or an undo
 * marked an outcome that no longer stood. Its rev says so (it is ahead of
 * what this instance knew), and then every page is told exactly as after a
 * change that went through. Without this a lot the clock sold inside a
 * refused "Sold" tap stayed on every screen.
 */
function answer(code: string, data: unknown, what: string): Changed {
  const d = (data ?? {}) as { r?: unknown; rev?: unknown };
  const r = asAnswer(d.r);
  const rev = Number.isSafeInteger(d.rev) ? (d.rev as number) : undefined;
  if (r === "ok" && rev !== undefined) return { rev, told: moved(code, rev) };
  if (r === "unavailable" || (r === "ok" && rev === undefined))
    console.warn(`auction: unexpected ${what} answer`, code, data);
  const ahead = rev !== undefined && rev > (newest.get(code) ?? 0);
  return {
    error: r === "ok" ? "unavailable" : r,
    ...(rev !== undefined ? { rev } : {}),
    ...(ahead ? { told: moved(code, rev) } : {}),
  };
}

/** A new auction: a code minted here, kept with the organiser's account. Never throws. */
export async function createAuction(
  input: CreateBody,
  userId: string,
  ipHash: string,
): Promise<
  { code: string } | { error: AuctionError; next?: number; limit?: number }
> {
  const key = auctionKey();
  if (!key) return { error: "unavailable" };
  const data = {
    name: input.name,
    settings: input.settings,
    teams: input.teams,
  };
  for (let i = 0; i < 2; i++) {
    const code = mintAuctionCode(key);
    try {
      const { data: out, error } = await liveWriteClient().rpc(
        "auction_create",
        {
          p_key: key,
          p_code: code,
          p_secret: input.secret,
          p_user_id: userId,
          p_data: data,
          p_ip_hash: ipHash,
        },
      );
      if (error) {
        if (!missingFn(error.code))
          console.warn("auction: create failed", error.code, error.message);
        return { error: "unavailable" };
      }
      const r = asAnswer((out as { r?: unknown } | null)?.r);
      if (r === "ok") return { code };
      if (r === "taken") continue;
      if (r === "busy") console.warn("auction: site-wide create cap reached");
      // An account's auctions for the month (or, before 20261231, 2 in 7 days): the answer says when the next may be started.
      const { next, limit } = (out ?? {}) as {
        next?: unknown;
        limit?: unknown;
      };
      const timed = r === "week" || r === "month";
      return {
        error: r,
        ...(timed && typeof next === "number" && Number.isSafeInteger(next)
          ? { next }
          : {}),
        ...(r === "month" &&
        typeof limit === "number" &&
        Number.isSafeInteger(limit) &&
        limit >= 0
          ? { limit }
          : {}),
      };
    } catch (e) {
      console.warn("auction: create threw", e);
      return { error: "unavailable" };
    }
  }
  return { error: "unavailable" };
}

/** One change from the organiser's desk. Never throws. */
export async function actAuction(
  code: string,
  secret: string,
  op: Op,
): Promise<Changed> {
  const key = auctionKey();
  if (!key) return { error: "unavailable" };
  try {
    // A team owner's tag is its own small function (20261222_auction_owner_tags.sql): auction_act knows nothing of it.
    const { data, error } =
      op.op === "team_tag"
        ? await liveWriteClient().rpc("auction_team_tag", {
            p_key: key,
            p_code: code,
            p_secret: secret,
            p_team: op.id,
            p_username: op.username,
          })
        : op.op === "team_owner_plays"
          ? await liveWriteClient().rpc("auction_team_owner_plays", {
              p_key: key,
              p_code: code,
              p_secret: secret,
              p_team: op.id,
              p_plays: op.plays,
            })
          : await liveWriteClient().rpc("auction_act", {
              p_key: key,
              p_code: code,
              p_secret: secret,
              ...opData(op),
            });
    if (error) {
      if (!missingFn(error.code))
        console.warn(
          "auction: act failed",
          code,
          op.op,
          error.code,
          error.message,
        );
      return { error: "unavailable" };
    }
    return answer(code, data, op.op);
  } catch (e) {
    console.warn("auction: act threw", code, op.op, e);
    return { error: "unavailable" };
  }
}

/** A bid from a team owner's phone. A refusal can still have moved the auction (the clock closed the lot): answer() tells everyone. */
export async function bidAuction(
  code: string,
  token: string,
  player: number,
  amount: number,
): Promise<Changed> {
  const key = auctionKey();
  if (!key) return { error: "unavailable" };
  try {
    const { data, error } = await liveWriteClient().rpc("auction_bid", {
      p_key: key,
      p_code: code,
      p_token: token,
      p_player: player,
      p_amount: amount,
    });
    if (error) {
      if (!missingFn(error.code))
        console.warn("auction: bid failed", code, error.code, error.message);
      return { error: "unavailable" };
    }
    return answer(code, data, "bid");
  } catch (e) {
    console.warn("auction: bid threw", code, e);
    return { error: "unavailable" };
  }
}

/** Which team a link's token bids for. */
export async function ownerTeam(
  code: string,
  token: string,
): Promise<{ team: number } | { error: AuctionError }> {
  const key = auctionKey();
  if (!key) return { error: "unavailable" };
  try {
    const { data, error } = await createReadOnlyClient().rpc("auction_owner", {
      p_key: key,
      p_code: code,
      p_token: token,
    });
    if (error) return { error: "unavailable" };
    const d = (data ?? {}) as { r?: unknown; team?: unknown };
    if (d.r === "ok" && typeof d.team === "number") return { team: d.team };
    const r = asAnswer(d.r);
    return { error: r === "ok" ? "unavailable" : r };
  } catch {
    return { error: "unavailable" };
  }
}

/**
 * The bid link of the team whose owner tag is this account's username (20270105_auction_owner_link.sql): the
 * tagged owner's own team, so they bid without the organiser sending the link. userId is the verified caller's,
 * never a browser's word. null team: tagged on no team of this auction. "off": the database has no function yet
 * (asked again after a minute per instance).
 */
let ownerLinkOffUntil = 0;
export async function ownerLinkFor(
  code: string,
  userId: string,
  now = Date.now(),
): Promise<
  | { team: number; token: string }
  | { team: null }
  | { error: AuctionError | "off" }
> {
  const key = auctionKey();
  if (!key) return { error: "unavailable" };
  if (now < ownerLinkOffUntil) return { error: "off" };
  try {
    const { data, error } = await createReadOnlyClient().rpc(
      "auction_owner_link_for",
      { p_key: key, p_code: code, p_user_id: userId },
    );
    if (error) {
      if (missingFn(error.code)) {
        ownerLinkOffUntil = now + 60_000;
        return { error: "off" };
      }
      console.warn(
        "auction: owner link read failed",
        code,
        error.code,
        error.message,
      );
      return { error: "unavailable" };
    }
    const d = (data ?? {}) as { r?: unknown; team?: unknown; token?: unknown };
    if (
      d.r === "ok" &&
      typeof d.team === "number" &&
      typeof d.token === "string" &&
      /^[0-9a-f]{32}$/.test(d.token)
    )
      return { team: d.team, token: d.token };
    if (d.r === "none") return { team: null };
    if (d.r === "gone") return { error: "gone" };
    return { error: "unavailable" };
  } catch (e) {
    console.warn("auction: owner link read threw", code, e);
    return { error: "unavailable" };
  }
}

/**
 * Notify me on an auction (20270106_auction_alerts.sql), for the verified caller: on, off, or how it stands. The
 * notifications themselves are written by the database as the desk's changes happen. "off": the database has no
 * function yet (asked again after a minute per instance).
 */
let followOffUntil = 0;
export type FollowRead = { following: boolean; until: string | null };
export async function auctionFollow(
  code: string,
  userId: string,
  on: boolean | null,
  now = Date.now(),
): Promise<FollowRead | { error: AuctionError | "off" }> {
  const key = auctionKey();
  if (!key) return { error: "unavailable" };
  if (now < followOffUntil) return { error: "off" };
  try {
    const { data, error } =
      on === null
        ? await createReadOnlyClient().rpc("auction_follow_state", {
            p_key: key,
            p_code: code,
            p_user_id: userId,
          })
        : await liveWriteClient().rpc("auction_follow", {
            p_key: key,
            p_code: code,
            p_user_id: userId,
            p_on: on,
          });
    if (error) {
      if (missingFn(error.code)) {
        followOffUntil = now + 60_000;
        return { error: "off" };
      }
      console.warn("auction: follow failed", code, error.code, error.message);
      return { error: "unavailable" };
    }
    const d = (data ?? {}) as {
      r?: unknown;
      following?: unknown;
      until?: unknown;
    };
    if (d.r === "ok")
      return {
        following: d.following === true,
        until: typeof d.until === "string" ? d.until : null,
      };
    if (d.r === "gone") return { error: "gone" };
    if (d.r === "limit") return { error: "limit" };
    if (d.r === "bad") return { error: "bad" };
    return { error: "unavailable" };
  } catch (e) {
    console.warn("auction: follow threw", code, e);
    return { error: "unavailable" };
  }
}

/** Per instance: a settle for this auction asked a moment ago is not asked again. */
const settled = new Map<string, { at: number; rev: number | null }>();
const SETTLE_GAP_MS = 400;

/**
 * What the clock owes (a lot whose time ran out, the next player coming
 * up). Any page may ask when its countdown reaches zero, so a room full
 * of phones asks at once: one call per instance in 400 ms reaches the
 * database, and the database closes a lot once whoever asks.
 */
export async function settleAuction(
  code: string,
  now = Date.now(),
): Promise<{ rev: number | null; moved: boolean }> {
  const key = auctionKey();
  if (!key) return { rev: null, moved: false };
  const last = settled.get(code);
  if (last && now - last.at < SETTLE_GAP_MS)
    return { rev: last.rev, moved: false };
  if (settled.size >= MAX_TRACKED) settled.clear();
  settled.set(code, { at: now, rev: last?.rev ?? null });
  try {
    const { data, error } = await liveWriteClient().rpc("auction_settle", {
      p_key: key,
      p_code: code,
    });
    if (error) return { rev: null, moved: false };
    const d = (data ?? {}) as { r?: unknown; rev?: unknown };
    const rev = Number.isSafeInteger(d.rev) ? (d.rev as number) : null;
    settled.set(code, { at: now, rev });
    if (d.r === "ok" && rev !== null) {
      await moved(code, rev);
      return { rev, moved: true };
    }
    return { rev, moved: false };
  } catch {
    return { rev: null, moved: false };
  }
}

/** The organiser's own read: the view, each team's owner link, and who is waiting. */
export async function manageAuction(
  code: string,
  secret: string,
): Promise<{ ok: Manage } | { error: AuctionError }> {
  const key = auctionKey();
  if (!key) return { error: "unavailable" };
  try {
    const { data, error } = await liveWriteClient().rpc("auction_manage_get", {
      p_key: key,
      p_code: code,
      p_secret: secret,
    });
    if (error) {
      if (!missingFn(error.code))
        console.warn(
          "auction: manage read failed",
          code,
          error.code,
          error.message,
        );
      return { error: "unavailable" };
    }
    const m = toManage(data);
    if (m) {
      const [owners, ownerPlays, listed] = await Promise.all([
        ownerTagsStored(code, secret, key),
        ownerPlaysNow(code, key),
        listedNow(code, secret, key),
      ]);
      return {
        ok: {
          ...m,
          owners,
          ownerPlays,
          listed,
          view: (await withTournament(m.view)) as Auction,
        },
      };
    }
    const r = asAnswer((data as { r?: unknown } | null)?.r);
    return { error: r === "ok" ? "unavailable" : r };
  } catch (e) {
    console.warn("auction: manage read threw", code, e);
    return { error: "unavailable" };
  }
}

/**
 * Whether this secret runs this auction, and which players are on its list: the one read a route makes before it
 * does work for the organiser that is not a change itself (fetching a photo from a link). Never throws.
 */
export async function organiserPlayers(
  code: string,
  secret: string,
): Promise<{ ok: Set<number> } | { error: AuctionError }> {
  const key = auctionKey();
  if (!key) return { error: "unavailable" };
  try {
    const { data, error } = await liveWriteClient().rpc("auction_manage_get", {
      p_key: key,
      p_code: code,
      p_secret: secret,
    });
    if (error) {
      if (!missingFn(error.code))
        console.warn(
          "auction: organiser read failed",
          code,
          error.code,
          error.message,
        );
      return { error: "unavailable" };
    }
    const m = toManage(data);
    if (m) return { ok: new Set(m.view.players.map((p) => p.id)) };
    const r = asAnswer((data as { r?: unknown } | null)?.r);
    return { error: r === "ok" ? "unavailable" : r };
  } catch (e) {
    console.warn("auction: organiser read threw", code, e);
    return { error: "unavailable" };
  }
}

/** Before 20270103_auctions_page.sql the functions are not there: left alone a minute per instance. */
let listedOffUntil = 0;

/** Public or Private as it stands, for the organiser's desk (lib/auction/browse.ts). null when it can't be read: the desk then offers no choice. */
async function listedNow(
  code: string,
  secret: string,
  key: string,
  now = Date.now(),
): Promise<AuctionListed | null> {
  if (now < listedOffUntil) return null;
  try {
    const { data, error } = await liveWriteClient().rpc("auction_listed_get", {
      p_key: key,
      p_code: code,
      p_secret: secret,
    });
    if (error) {
      if (missingFn(error.code)) listedOffUntil = now + 60_000;
      else
        console.warn(
          "auction: listed read failed",
          code,
          error.code,
          error.message,
        );
      return null;
    }
    return (data as { r?: unknown } | null)?.r === "ok"
      ? readAuctionListed(data)
      : null;
  } catch (e) {
    console.warn("auction: listed read threw", code, e);
    return null;
  }
}

/**
 * The organiser makes the auction public or private. The Auctions page's
 * shared list is purged, so it follows within the CDN's own minute.
 * unavailable also before the migration is applied.
 */
export async function setAuctionListed(
  code: string,
  secret: string,
  listed: boolean,
): Promise<{ ok: AuctionListed } | { error: AuctionError }> {
  const key = auctionKey();
  if (!key) return { error: "unavailable" };
  try {
    const { data, error } = await liveWriteClient().rpc("auction_listed_set", {
      p_key: key,
      p_code: code,
      p_secret: secret,
      p_listed: listed,
    });
    if (error) {
      if (missingFn(error.code)) listedOffUntil = Date.now() + 60_000;
      else
        console.warn(
          "auction: listed write failed",
          code,
          error.code,
          error.message,
        );
      return { error: "unavailable" };
    }
    const r = asAnswer((data as { r?: unknown } | null)?.r);
    if (r !== "ok") return { error: r };
    try {
      revalidateTag(AUCTION_BROWSE_TAG, { expire: 0 });
      // Who organises it is named only while it is public: the auction's own page follows the choice.
      revalidateTag(`auction:${code}`, { expire: 0 });
    } catch (e) {
      console.warn(`revalidateTag(${AUCTION_BROWSE_TAG}) failed`, e);
    }
    return { ok: { listed, chosen: true } };
  } catch (e) {
    console.warn("auction: listed write threw", code, e);
    return { error: "unavailable" };
  }
}

/** Before 20261222_auction_owner_tags.sql the function is not there: left alone a minute per instance. */
let ownersOffUntil = 0;

/** Team owners' tags as stored, for the organiser's desk. Nothing when it can't be read: the desk then shows no tag. */
async function ownerTagsStored(
  code: string,
  secret: string,
  key: string,
  now = Date.now(),
): Promise<Record<string, string>> {
  if (now < ownersOffUntil) return {};
  try {
    const { data, error } = await liveWriteClient().rpc(
      "auction_owner_tags_manage",
      { p_key: key, p_code: code, p_secret: secret },
    );
    if (error) {
      if (missingFn(error.code)) ownersOffUntil = now + 60_000;
      else
        console.warn(
          "auction: owner tags read failed",
          code,
          error.code,
          error.message,
        );
      return {};
    }
    return toOwners((data as { owners?: unknown } | null)?.owners);
  } catch (e) {
    console.warn("auction: owner tags read threw", code, e);
    return {};
  }
}

/** Before 20261224_auction_owner_plays.sql the function is not there: left alone a minute per instance. */
let playsOffUntil = 0;

/** The teams whose owner also plays, asked now (the desk's own read). Nothing when it can't be read. */
async function ownerPlaysNow(
  code: string,
  key: string,
  now = Date.now(),
): Promise<number[]> {
  if (now < playsOffUntil) return [];
  try {
    const { data, error } = await liveWriteClient().rpc("auction_owner_plays", {
      p_key: key,
      p_code: code,
    });
    if (error) {
      if (missingFn(error.code)) playsOffUntil = now + 60_000;
      else
        console.warn(
          "auction: owner plays read failed",
          code,
          error.code,
          error.message,
        );
      return [];
    }
    return toPlays(data);
  } catch (e) {
    console.warn("auction: owner plays read threw", code, e);
    return [];
  }
}

/**
 * The same for everyone: kept a minute in the data cache under the auction's own tag, as the tags are. A database
 * without the function answers none; throws when it could not be asked.
 */
export async function auctionOwnerPlays(
  code: string,
  now = Date.now(),
): Promise<number[]> {
  const key = auctionKey();
  if (!key || now < playsOffUntil) return [];
  const read = unstable_cache(
    async (): Promise<number[] | "off"> => {
      const { data, error } = await createReadOnlyClient().rpc(
        "auction_owner_plays",
        { p_key: key, p_code: code },
      );
      if (error) {
        if (missingFn(error.code)) return "off";
        throw new Error(
          `auction owner plays failed: ${error.code} ${error.message}`,
        );
      }
      return toPlays(data);
    },
    ["auction-owner-plays", code],
    { revalidate: 60, tags: [`auction:${code}`] },
  );
  const out = await read();
  if (out === "off") {
    playsOffUntil = now + 60_000;
    return [];
  }
  return out;
}

/** A player's own registration. */
/**
 * A signed-in player puts their own name in. The account goes with the registration (one account, 5 names an
 * auction; it is served to nobody). Before 20261217_auction_guardrails.sql the function that takes an account is
 * not there: the registration is then made without one (the route has still verified the sign-in), and the
 * database is asked for the new function again after a minute.
 */
export async function registerPlayer(
  code: string,
  input: {
    name: string;
    role: Role | null;
    stats: Stats;
    photo?: { mime: string; data: string };
    profile?: true;
  },
  ipHash: string,
  userId: string,
  now = Date.now(),
): Promise<"ok" | AuctionError> {
  const key = auctionKey();
  if (!key) return "unavailable";
  try {
    if (now >= registerAsOffUntil) {
      const { data, error } = await liveWriteClient().rpc(
        "auction_register_as",
        {
          p_key: key,
          p_code: code,
          p_user_id: userId,
          p_data: input,
          p_ip_hash: ipHash,
        },
      );
      if (!error) return asAnswer((data as { r?: unknown } | null)?.r);
      if (!missingFn(error.code)) {
        console.warn(
          "auction: register failed",
          code,
          error.code,
          error.message,
        );
        return "unavailable";
      }
      registerAsOffUntil = now + 60_000;
    }
    const { data, error } = await liveWriteClient().rpc("auction_register", {
      p_key: key,
      p_code: code,
      p_data: input,
      p_ip_hash: ipHash,
    });
    if (error) {
      if (!missingFn(error.code))
        console.warn(
          "auction: register failed",
          code,
          error.code,
          error.message,
        );
      return "unavailable";
    }
    return asAnswer((data as { r?: unknown } | null)?.r);
  } catch {
    return "unavailable";
  }
}
let registerAsOffUntil = 0;

/** Another device of the organiser's account takes the desk. */
export async function claimAuction(
  code: string,
  userId: string,
  secret: string,
): Promise<"ok" | AuctionError> {
  const key = auctionKey();
  if (!key) return "unavailable";
  try {
    const { data, error } = await liveWriteClient().rpc("auction_claim", {
      p_key: key,
      p_code: code,
      p_user_id: userId,
      p_secret: secret,
    });
    if (error) return "unavailable";
    return asAnswer((data as { r?: unknown } | null)?.r);
  } catch {
    return "unavailable";
  }
}

let quotaAskAt = 0;
/**
 * What that account has this month (public.auction_quota). null: it could
 * not be asked, or the database has no such function yet
 * (20261231_auction_monthly.sql; asked again after a minute), and the
 * create page then says nothing of a number. Never throws.
 */
export async function auctionQuota(userId: string): Promise<Quota | null> {
  const key = auctionKey();
  if (!key || Date.now() < quotaAskAt) return null;
  try {
    const { data, error } = await createReadOnlyClient().rpc("auction_quota", {
      p_key: key,
      p_user_id: userId,
    });
    if (error) {
      if (missingFn(error.code)) quotaAskAt = Date.now() + 60_000;
      else
        console.warn("auction: quota read failed", error.code, error.message);
      return null;
    }
    return (data as { r?: unknown } | null)?.r === "ok"
      ? readQuota(data)
      : null;
  } catch (e) {
    console.warn("auction: quota read threw", e);
    return null;
  }
}

export async function myAuctions(userId: string): Promise<MineItem[] | null> {
  const key = auctionKey();
  if (!key) return null;
  try {
    const { data, error } = await createReadOnlyClient().rpc("auction_mine", {
      p_key: key,
      p_user_id: userId,
    });
    if (error) return null;
    return toMine(data);
  } catch {
    return null;
  }
}

/** A picture's bytes, or null. With the organiser's secret, one of a player still waiting too. */
export async function auctionImage(
  code: string,
  kind: "p" | "t",
  id: number,
  secret: string | null = null,
): Promise<{ mime: string; bytes: Buffer; v: number } | null | "unavailable"> {
  const key = auctionKey();
  if (!key) return "unavailable";
  try {
    const { data, error } = await createReadOnlyClient().rpc("auction_image", {
      p_key: key,
      p_code: code,
      p_kind: kind,
      p_id: id,
      p_secret: secret,
    });
    if (error) return "unavailable";
    const d = data as { mime?: unknown; data?: unknown; v?: unknown } | null;
    if (
      !d ||
      typeof d.mime !== "string" ||
      typeof d.data !== "string" ||
      typeof d.v !== "number" ||
      d.v < 1
    )
      return null;
    return { mime: d.mime, bytes: Buffer.from(d.data, "base64"), v: d.v };
  } catch {
    return "unavailable";
  }
}

/** Before 20261218_auction_tags.sql the function is not there: left alone a minute per instance. */
let tagsOffUntil = 0;

/**
 * The players of an auction who are tagged with a TapTurf profile that is public right now, with its best medal
 * (the medal on a player's card). Kept a minute in the data cache under the auction's own tag. A database without
 * the function answers no tags; throws when it could not be asked.
 */
export async function auctionTags(
  code: string,
  now = Date.now(),
): Promise<PlayerTags> {
  const key = auctionKey();
  if (!key || now < tagsOffUntil) return {};
  const read = unstable_cache(
    async (): Promise<PlayerTags | "off"> => {
      const { data, error } = await createReadOnlyClient().rpc("auction_tags", {
        p_key: key,
        p_code: code,
      });
      if (error) {
        if (missingFn(error.code)) return "off";
        throw new Error(`auction tags failed: ${error.code} ${error.message}`);
      }
      return toTags(data);
    },
    ["auction-tags", code],
    { revalidate: 60, tags: [`auction:${code}`] },
  );
  const out = await read();
  if (out === "off") {
    tagsOffUntil = now + 60_000;
    return {};
  }
  return out;
}

/** Before 20270103_auctions_page.sql the function is not there: left alone a minute per instance. */
let hostOffUntil = 0;

/** Who organises the auction, straight from the database (public.auction_host). Never throws: a failed read is "could not be asked". */
async function readAuctionHost(code: string): Promise<HostRead> {
  const key = auctionKey();
  if (!key || Date.now() < hostOffUntil) return HOST_UNKNOWN;
  try {
    const { data, error } = await createReadOnlyClient().rpc("auction_host", {
      p_key: key,
      p_code: code,
    });
    if (error) {
      if (missingFn(error.code)) hostOffUntil = Date.now() + 60_000;
      else
        console.warn(
          "auction: host read failed",
          code,
          error.code,
          error.message,
        );
      return HOST_UNKNOWN;
    }
    return toHostRead(data);
  } catch (e) {
    console.warn("auction: host read failed", code, e);
    return HOST_UNKNOWN;
  }
}

/**
 * Who organises an auction, when that can be said (lib/auction/host.ts: a
 * public auction whose organiser has a public profile right now). Kept
 * half a minute in the data cache under the auction's own tag, exactly as
 * a tournament's organiser is (getTournamentHost): a copy older than a
 * minute and a half is never shown, the database is asked there and then.
 * known false: it could not be asked, and nobody is named.
 */
export async function auctionHost(code: string): Promise<HostRead> {
  const read = async () => ({
    ...(await readAuctionHost(code)),
    at: Date.now(),
  });
  try {
    const copy = await unstable_cache(read, ["auction-host", code], {
      revalidate: 30,
      tags: [`auction:${code}`],
    })();
    if (hostCopyFresh(copy.at, Date.now()))
      return { known: copy.known === true, host: copy.host ?? null };
  } catch (e) {
    console.warn("auction: host copy failed", code, e);
  }
  return readAuctionHost(code);
}

/** Before 20261222_auction_owner_tags.sql the function is not there: left alone a minute per instance. */
let ownerTagsOffUntil = 0;

/**
 * The teams of an auction whose owner is tagged with a TapTurf profile that is public right now, with its best
 * medal. Kept a minute in the data cache under the auction's own tag, as the players' tags are. A database without
 * the function answers no tags; throws when it could not be asked.
 */
export async function auctionOwnerTags(
  code: string,
  now = Date.now(),
): Promise<OwnerTags> {
  const key = auctionKey();
  if (!key || now < ownerTagsOffUntil) return {};
  const read = unstable_cache(
    async (): Promise<OwnerTags | "off"> => {
      const { data, error } = await createReadOnlyClient().rpc(
        "auction_owner_tags",
        { p_key: key, p_code: code },
      );
      if (error) {
        if (missingFn(error.code)) return "off";
        throw new Error(
          `auction owner tags failed: ${error.code} ${error.message}`,
        );
      }
      return toOwnerTags(data);
    },
    ["auction-owner-tags", code],
    { revalidate: 60, tags: [`auction:${code}`] },
  );
  const out = await read();
  if (out === "off") {
    ownerTagsOffUntil = now + 60_000;
    return {};
  }
  return out;
}

/** Before 20261216_auctions.sql the function is not there: left alone a minute per instance. */
let ofTournamentOffUntil = 0;

/**
 * The auction held for a tournament, or null: the newest one whose settings
 * name it and that is kept with the same account (the database checks that,
 * so nobody can put squads on someone else's tournament's page). Kept a
 * minute in the data cache. Throws when it could not be asked.
 */
export function auctionOfTournament(
  tournament: string,
): Promise<string | null> {
  return unstable_cache(
    async () => {
      const key = auctionKey();
      if (!key || Date.now() < ofTournamentOffUntil) return null;
      const { data, error } = await createReadOnlyClient().rpc(
        "auction_of_tournament",
        { p_key: key, p_tournament: tournament },
      );
      if (error) {
        if (missingFn(error.code)) {
          ofTournamentOffUntil = Date.now() + 60_000;
          return null;
        }
        throw new Error(
          `auction of tournament failed: ${error.code} ${error.message}`,
        );
      }
      const code = (data as { code?: unknown } | null)?.code;
      return typeof code === "string" ? code : null;
    },
    ["auction-of-tournament", tournament],
    { revalidate: 60 },
  )();
}

/* ------------------------------------------------------------------ */
/* Per-instance limits                                                 */
/* ------------------------------------------------------------------ */

/**
 * Soft limits per instance, checked before any database call. A whole
 * room is often on one Wi-Fi, so bids and reads are counted generously per
 * network and tightly per team link; the real limits are in the database.
 */
export function createAuctionLimiter(now: () => number = Date.now) {
  const creates = windowCounter(10, 10 * 60_000, now);
  const acts = windowCounter(600, 60_000, now);
  const bidsNet = windowCounter(1_200, 60_000, now);
  const bidsLink = windowCounter(90, 60_000, now);
  // A whole club can sign up from one ground's Wi-Fi: the database's own caps (40 a network a day, 300 waiting) bound it.
  const registers = windowCounter(60, 10 * 60_000, now);
  // A hall of phones behind one address each ask at zero. The 400 ms gap per instance is what protects the database,
  // so this is only a ceiling on the route itself: low enough to stop a flood, never so low that a lot is not closed.
  const settles = windowCounter(6_000, 60_000, now);
  // Pictures are kept at the CDN, so only a miss comes here: a new picture, or an address someone made up.
  const images = windowCounter(600, 60_000, now);
  // A photo fetched from a sheet's link: a sheet is 500 players at most, three at a time from one desk.
  const photoLinks = windowCounter(300, 60_000, now);
  return {
    create: (net: string) => creates(net),
    act: (net: string) => acts(net),
    bid: (net: string, token: string) => bidsLink(token) && bidsNet(net),
    register: (net: string) => registers(net),
    settle: (net: string) => settles(net),
    image: (net: string) => images(net),
    photoLink: (net: string) => photoLinks(net),
  };
}

/**
 * An auction paused for a long time (20270117_auction_pause_watch.sql): what the desk's banner shows. paused false for
 * one that is running or not live; watched: kept with an account (only those are warned and finished). Never throws.
 */
export type PauseState =
  | { paused: false }
  | {
      paused: true;
      watched: boolean;
      since: string;
      warnAt: string;
      warned: boolean;
      finishAt: string;
    };
export async function pauseState(
  code: string,
  secret: string,
): Promise<{ ok: PauseState } | { error: AuctionError }> {
  const key = auctionKey();
  if (!key) return { error: "unavailable" };
  try {
    const { data, error } = await liveWriteClient().rpc("auction_pause_state", {
      p_key: key,
      p_code: code,
      p_secret: secret,
    });
    if (error) {
      if (!missingFn(error.code))
        console.warn(
          "auction: pause state failed",
          code,
          error.code,
          error.message,
        );
      return { error: "unavailable" };
    }
    const d = (data ?? {}) as Record<string, unknown>;
    const r = asAnswer(d.r);
    if (r !== "ok") return { error: r };
    if (d.paused !== true) return { ok: { paused: false } };
    const s = (x: unknown) => (typeof x === "string" ? x : "");
    return {
      ok: {
        paused: true,
        watched: d.watched === true,
        since: s(d.since),
        warnAt: s(d.warnAt),
        warned: d.warned === true,
        finishAt: s(d.finishAt),
      },
    };
  } catch (e) {
    console.warn("auction: pause state threw", code, e);
    return { error: "unavailable" };
  }
}

/** Keep paused: one change, so the 24 hours start again. Never throws. */
export async function keepPaused(
  code: string,
  secret: string,
): Promise<Changed> {
  const key = auctionKey();
  if (!key) return { error: "unavailable" };
  try {
    const { data, error } = await liveWriteClient().rpc("auction_pause_keep", {
      p_key: key,
      p_code: code,
      p_secret: secret,
    });
    if (error) {
      if (!missingFn(error.code))
        console.warn(
          "auction: keep paused failed",
          code,
          error.code,
          error.message,
        );
      return { error: "unavailable" };
    }
    return answer(code, data, "keep_paused");
  } catch (e) {
    console.warn("auction: keep paused threw", code, e);
    return { error: "unavailable" };
  }
}
