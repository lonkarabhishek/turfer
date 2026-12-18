import { hasSignIn, signInKnown, signInToken } from "@/lib/account/client";
import type { ActResponse, Auction, AuctionError, BidResponse, CreateBody, CreateResponse, HistoryItem, Manage, MineItem, Op, Role, Stats } from "@/lib/auction/types";
import type { PhotoLinkWhy } from "@/lib/auction/photoLink";
import { toAuction, toHistory, toManage, toMine } from "@/lib/auction/read";
import { monthText, readQuota, type Quota } from "@/lib/auction/quota";
import { readAuctionListed, type AuctionListed } from "@/lib/auction/browse";
import { readOwnerTags, readTags, toPlays, type OwnerTags, type PlayerTags } from "@/lib/auction/tags";
import { hostOf, type AuctionHost } from "@/lib/auction/host";

/**
 * The browser's side of live auctions: the calls to /api/auction
 * (lib/auction/types.ts has the flow). Every answer is read as JSON and
 * then into the auction's own shapes; a network failure or a page that is
 * not JSON is unavailable. Nothing here throws.
 */

type Answer<T> = { status: number; body: T | { error: AuctionError; field?: string } };

async function call<T>(path: string, init: RequestInit = {}, token?: string | null): Promise<Answer<T>> {
  try {
    const res = await fetch(path, {
      ...init,
      cache: "no-store",
      headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    const body = (await res.json().catch(() => null)) as T | null;
    return { status: res.status, body: body && typeof body === "object" ? body : { error: "unavailable" } };
  } catch {
    return { status: 0, body: { error: "unavailable" } };
  }
}

/** This device's sign-in token, or null. Right after a page load the sign-in may not be known yet: it waits for it a moment. */
async function token(): Promise<string | null> {
  if (hasSignIn() === null) await signInKnown(5_000);
  const t = await signInToken();
  return "token" in t ? t.token : null;
}

export async function signedInNow(): Promise<boolean> {
  return (await token()) !== null;
}

let readyOnce: Promise<boolean> | null = null;
/** Whether auctions can be made here. Asked once per page. */
export function auctionsReady(): Promise<boolean> {
  readyOnce ??= call<{ ready?: boolean }>("/api/auction").then((r) => (r.body as { ready?: boolean }).ready === true);
  return readyOnce;
}

export async function createAuction(body: CreateBody): Promise<Answer<CreateResponse>> {
  return call<CreateResponse>("/api/auction", { method: "POST", body: JSON.stringify(body) }, await token());
}

/** The auction as everyone sees it; with `rev`, at that rev or later. null: it could not be read (keep what you have). */
export async function readAuction(code: string, rev?: number): Promise<Auction | "gone" | null> {
  const r = await call<unknown>(`/api/auction/${code}${rev ? `?rev=${rev}` : ""}`);
  if (r.status === 404) return "gone";
  return r.status === 200 ? toAuction(r.body) : null;
}

export type Acted = { ok: true; rev: number; view: Auction | null; manage: Manage | null } | { ok: false; error: AuctionError; field?: string; view: Auction | null };

function readActed(r: Answer<ActResponse | BidResponse>): Acted {
  const b = r.body as Record<string, unknown>;
  const view = toAuction(b.view);
  if (r.status === 200 && b.ok === true && typeof b.rev === "number") {
    const m = b.manage && typeof b.manage === "object" ? toManage({ r: "ok", ...(b.manage as object) }) : null;
    return { ok: true, rev: b.rev, view: m?.view ?? view, manage: m };
  }
  return { ok: false, error: (typeof b.error === "string" ? b.error : "unavailable") as AuctionError, ...(typeof b.field === "string" ? { field: b.field } : {}), view };
}

/** One change from the organiser's desk. */
export async function act(code: string, secret: string, op: Op): Promise<Acted> {
  return readActed(await call<ActResponse>(`/api/auction/${code}`, { method: "PATCH", body: JSON.stringify({ secret, ...op }) }));
}

/** A player's photo from the web link in the organiser's sheet: the server fetches it, makes it small and keeps it (lib/auction/photoLink.ts). */
export async function photoFromLink(code: string, secret: string, id: number, url: string): Promise<{ ok: true } | { ok: false; why: PhotoLinkWhy | "save"; stop: boolean }> {
  const r = await call<{ ok?: boolean; error?: string; reason?: string }>(`/api/auction/${code}/photo-link`, { method: "POST", body: JSON.stringify({ secret, id, url }) });
  const b = r.body as { ok?: unknown; error?: unknown; reason?: unknown };
  if (r.status === 200 && b.ok === true) return { ok: true };
  const reason = b.reason;
  const why = reason === "link" || reason === "big" || reason === "picture" || reason === "save" ? reason : "fetch";
  // The desk is no longer this auction's (or it is gone, or the site says slow down): the photos still to come would be refused too.
  return { ok: false, why, stop: b.error === "forbidden" || b.error === "gone" || b.error === "slow" };
}

/** What only the organiser reads. */
export async function readManage(code: string, secret: string): Promise<Manage | AuctionError> {
  const r = await call<{ manage?: unknown }>(`/api/auction/${code}/manage`, { method: "POST", body: JSON.stringify({ secret }) });
  const m = (r.body as { manage?: unknown }).manage;
  const read = m && typeof m === "object" ? toManage({ r: "ok", ...(m as object) }) : null;
  if (read) return read;
  const e = (r.body as { error?: unknown }).error;
  return (typeof e === "string" ? e : "unavailable") as AuctionError;
}

/** The organiser makes the auction public or private (lib/auction/browse.ts). null: it could not be saved. */
export async function setListed(code: string, secret: string, listed: boolean): Promise<AuctionListed | null> {
  const r = await call<{ listed?: unknown }>(`/api/auction/${code}/listed`, { method: "POST", body: JSON.stringify({ secret, listed }) });
  return r.status === 200 ? readAuctionListed((r.body as { listed?: unknown }).listed) : null;
}

/** A bid from a team owner's phone. */
export async function bid(code: string, ownerLinkToken: string, player: number, amount: number): Promise<Acted> {
  return readActed(await call<BidResponse>(`/api/auction/${code}/bid`, { method: "POST", body: JSON.stringify({ token: ownerLinkToken, player, amount }) }));
}

/** Which team an owner's link bids for. */
export async function ownerTeam(code: string, ownerLinkToken: string): Promise<{ team: number } | { error: AuctionError }> {
  const r = await call<{ team?: number }>(`/api/auction/${code}/owner`, { method: "POST", body: JSON.stringify({ token: ownerLinkToken }) });
  const b = r.body as { team?: unknown; error?: unknown };
  return typeof b.team === "number" ? { team: b.team } : { error: (typeof b.error === "string" ? b.error : "unavailable") as AuctionError };
}

/**
 * The bid link of the team this signed-in account is the tagged owner of (GET /api/auction/<code>/my-team,
 * 20270105_auction_owner_link.sql), so a tagged owner bids without the organiser sending the link. null: not
 * signed in, tagged on no team, or it could not be asked (the organiser's link still works as always).
 */
export async function myTeamLink(code: string): Promise<{ team: number; token: string } | null> {
  // The page may ask before the sign-in is known: wait a moment for it, never for long.
  if (hasSignIn() === null) await signInKnown(3000);
  if (!hasSignIn()) return null;
  const t = await token();
  if (!t) return null;
  const r = await call<{ team?: unknown; token?: unknown }>(`/api/auction/${code}/my-team`, {}, t);
  const b = r.body as { team?: unknown; token?: unknown };
  return r.status === 200 && typeof b.team === "number" && typeof b.token === "string" && /^[0-9a-f]{32}$/.test(b.token) ? { team: b.team, token: b.token } : null;
}

/** Notify me (GET /api/auction/<code>/follow): how it stands, then on or off. null: signed out or it could not be said. */
export type FollowAnswer = { following: boolean; until: string | null } | { error: AuctionError | "off" };
export async function followAuction(code: string, on: boolean | null): Promise<FollowAnswer> {
  if (hasSignIn() === null) await signInKnown(3000);
  const t = hasSignIn() ? await token() : null;
  if (!t) return { error: "login" };
  const r = await call<{ following?: unknown; until?: unknown }>(`/api/auction/${code}/follow`, { method: on === null ? "GET" : on ? "POST" : "DELETE" }, t);
  const b = r.body as { following?: unknown; until?: unknown; error?: unknown };
  if (r.status === 200 && typeof b.following === "boolean") return { following: b.following, until: typeof b.until === "string" ? b.until : null };
  return { error: (typeof b.error === "string" ? b.error : "unavailable") as AuctionError };
}

/** Ask the server to do what the clock owes. */
export async function settle(code: string): Promise<{ rev: number | null; moved: boolean }> {
  const r = await call<{ rev: number | null; moved: boolean }>(`/api/auction/${code}/settle`, { method: "POST" });
  const b = r.body as { rev?: unknown; moved?: unknown };
  return { rev: typeof b.rev === "number" ? b.rev : null, moved: b.moved === true };
}

export type RegisterBody = { name: string; role: Role | null; stats: Stats; photo?: { mime: string; data: string }; profile?: true };

/** The players, and the teams' owners, tagged with a public TapTurf profile, with its best medal. null: it could not be read (keep what you have). */
export async function readAuctionTags(code: string): Promise<{ players: PlayerTags; owners: OwnerTags; plays: number[]; host: AuctionHost | null | undefined } | null> {
  const r = await call<{ tags?: unknown; owners?: unknown; plays?: unknown; host?: unknown }>(`/api/auction/${code}/tags`);
  if (r.status !== 200) return null;
  const b = r.body as { tags?: unknown; owners?: unknown; plays?: unknown; host?: unknown };
  // host: who organises it (lib/auction/host.ts); undefined when it could not be asked (keep what the page has).
  return { players: readTags(b.tags), owners: readOwnerTags(b.owners), plays: toPlays(b.plays), host: "host" in b ? hostOf(b.host) : undefined };
}
export async function register(code: string, body: RegisterBody): Promise<{ ok: true } | { error: AuctionError; field?: string }> {
  const r = await call<{ ok?: boolean }>(`/api/auction/${code}/register`, { method: "POST", body: JSON.stringify(body) }, await token());
  const b = r.body as { ok?: unknown; error?: unknown; field?: unknown };
  return b.ok === true ? { ok: true } : { error: (typeof b.error === "string" ? b.error : "unavailable") as AuctionError, ...(typeof b.field === "string" ? { field: b.field } : {}) };
}

/** On another device of the organiser's account: let this browser's secret run the desk. */
export async function claim(code: string, secret: string): Promise<"ok" | AuctionError> {
  const t = await token();
  if (!t) return "login";
  const r = await call<{ ok?: boolean }>(`/api/auction/${code}/claim`, { method: "POST", body: JSON.stringify({ secret }) }, t);
  const b = r.body as { ok?: unknown; error?: unknown };
  return b.ok === true ? "ok" : ((typeof b.error === "string" ? b.error : "unavailable") as AuctionError);
}

/** The signed-in account's auctions; null when signed out or they could not be read. */
export async function myAuctions(): Promise<MineItem[] | null> {
  const t = await token();
  if (!t) return null;
  const r = await call<{ list?: unknown }>("/api/auction/mine", {}, t);
  const list = (r.body as { list?: unknown }).list;
  return Array.isArray(list) ? toMine(list) : null;
}

/** What the signed-in account has this month; null when signed out, not read, or the limit is not set up yet. */
export async function myQuota(): Promise<Quota | null> {
  const t = await token();
  if (!t) return null;
  const r = await call<{ quota?: unknown }>("/api/auction/quota", {}, t);
  return r.status === 200 ? readQuota((r.body as { quota?: unknown }).quota) : null;
}

export async function readHistory(code: string): Promise<HistoryItem[] | null> {
  const r = await call<{ history?: unknown }>(`/api/auction/${code}/history`);
  return r.status === 200 ? toHistory((r.body as { history?: unknown }).history) : null;
}

/** The server's clock (ms) and how long the answer took; null when it could not be asked. */
export async function serverTime(): Promise<{ now: number; took: number; at: number } | null> {
  const t0 = performance.now();
  const sent = Date.now();
  try {
    const res = await fetch("/api/auction/time", { cache: "no-store" });
    const b = (await res.json()) as { now?: unknown };
    const took = performance.now() - t0;
    return typeof b.now === "number" ? { now: b.now, took, at: sent + took / 2 } : null;
  } catch {
    return null;
  }
}

/** A player's photo (kind p) or a team's logo (kind t), by its version. */
export const imageUrl = (code: string, kind: "p" | "t", id: number, v: number) => `/api/auction/${code}/img/${kind}${id}?v=${v}`;

/** A picture only the organiser may see yet (a registration waiting), as an object URL to show. */
export async function waitingImage(code: string, secret: string, id: number): Promise<string | null> {
  try {
    const res = await fetch(`/api/auction/${code}/img/p${id}`, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ secret }) });
    if (!res.ok) return null;
    return URL.createObjectURL(await res.blob());
  } catch {
    return null;
  }
}

/** What an answer says to the person who asked. Never "book", no hurry. */
/** Two auctions an account in 7 days: what the refusal says, with when the next may be started (India time). */
export function weekText(next?: number): string {
  const base = "You've started 2 auctions in the last 7 days, the most one account can.";
  if (!next) return `${base} Try again in a few days.`;
  const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(next));
  return `${base} You can start the next one from ${when}. What you typed here stays until then if you leave this tab open.`;
}

export function errorText(e: AuctionError | string | undefined, field?: string): string {
  switch (e) {
    case "forbidden":
      return "This phone can't run this auction. Open it on the phone that set it up, or sign in with the account it is kept with.";
    case "gone":
      return "This auction has been taken down.";
    case "taken":
      return "Another team already has that name.";
    case "limit":
      return "That's the limit for now. Try again later.";
    case "slow":
      return "One moment, then try again.";
    case "busy":
      return "Finish with the player on the block first.";
    case "closed":
      return "Bidding on this player has closed.";
    case "paused":
      return "The auction is paused.";
    case "low":
      return "Someone bid first. Bid again at the new price.";
    case "leader":
      return "This team already has the highest bid.";
    case "purse":
      return "That is more than this team can spend and still fill its squad.";
    case "squad":
      return "This team's squad is full.";
    case "moved":
      return "Something changed just before that. Check what is on the block and try again.";
    case "week":
      return "You've started 2 auctions in the last 7 days, the most one account can. Try again in a few days.";
    case "month":
      return monthText();
    case "mine":
      return "You've put in 5 names for this auction, the most one account can. Ask the organiser to add anyone else.";
    case "none":
      return "There is nothing to do that with yet.";
    case "room":
      return "Bids are being taken in the room. Raise your paddle.";
    case "other":
      return "This auction is kept with another account.";
    case "login":
      return "Sign in first.";
    case "bad":
      return field === "team_names"
        ? "Every team needs a name, and no two the same."
        : field === "name"
          ? "Give it a name."
          : field === "purse_small"
            ? "The purse is too small to fill the minimum squad at the base price."
            : field === "photo"
              ? "That picture didn't work. Try another one."
              : field === "steps"
                ? "Check the bid steps: each limit above the last."
                : field === "at"
                  ? "Check the auction day: pick the date again."
                  : "Something in that didn't look right. Check it and try again.";
    default:
      return "Couldn't reach TapTurf. Check your connection and try again.";
  }
}
