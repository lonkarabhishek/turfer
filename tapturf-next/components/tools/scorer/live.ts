// Relative, not "@/", so live.test.ts compiles on its own (npm run test:scorer).
import { useEffect, useRef, useState } from "react";
import type { MatchView } from "../../../lib/cricket/scoring";
import { BOARD_SPORTS, type BoardShape, type BoardSport } from "../../../lib/board/types";
import {
  LIVE_CODE_RE,
  LIVE_IDLE_CLOSE_MS,
  LIVE_KEEPALIVE_MAX_BYTES,
  LIVE_LINKS_KEY,
  LIVE_RETRY_MS,
  LIVE_SEND_EVERY_MS,
  LIVE_SEND_TIMEOUT_MS,
  liveUrl,
  type LiveError,
  type LiveLinkRecord,
  type LiveListedBody,
  type LivePutBody,
  type LiveStopBody,
  type LiveSyncState,
} from "../../../lib/live/types";
import { LISTED_BY_DEFAULT } from "../../../lib/live/visibility";
import { loadLinks, saveLink } from "./links";

/**
 * The scorer's side of a live link (lib/live/types.ts has the flow).
 * Every local edit bumps the link's rev and queues a send of the whole
 * match as storage has it at send time. One request per match at a
 * time: the first edit goes at once, later ones at most once per
 * LIVE_SEND_EVERY_MS, an innings or match end straight away. Hiding
 * or leaving the page flushes with keepalive. Only edits made in this
 * tab and page lifecycle events send, never a storage event, so two
 * open tabs cannot keep waking each other.
 *
 * The decisions are the pure functions below (live.test.ts);
 * createLiveSync runs them against injected I/O, and useLiveSync wires
 * that to fetch, localStorage and the page events.
 *
 * Every send and the code carry this device's sign-in, read fresh for
 * each (lib/live/gate.ts checks it). A "login" answer is tried once more
 * with a fresh token; if it stands, scoring goes on here and the link
 * stays on, but sending waits until the scorer logs in again (the page
 * comes back from the login, or resume()). A stop needs only the secret.
 */

/** Why a link is not live, or why the last try to change it failed. Shown in the share sheet. closed: gone after 2 hours without an update. */
export type LiveFault = "offline" | "unavailable" | "busy" | "limit" | "too_big" | "forbidden" | "gone" | "closed" | "bad" | "login" | "not_off";

/** This device's sign-in for a send: a token, signed out, or can't tell right now (the shape of lib/account/client.ts TokenCheck). */
export type LiveToken = { token: string } | { none: true } | { unknown: true };

/** The server takes one write per link every 500 ms; a send sooner after the last answer comes back slow. */
const MIN_GAP_MS = 600;
/**
 * Offer a link to the next match only within a day: the server takes writes
 * for 36 hours from its first, and none after LIVE_IDLE_CLOSE_MS without one.
 */
const KEEP_LINK_MS = 24 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* Decisions                                                           */
/* ------------------------------------------------------------------ */

/** The rev for a local edit: the edit's time, but always past the last one, so a clock that steps back cannot make edits stale. */
export function nextRev(rev: number, now: number): number {
  return Math.max(now, rev + 1);
}

/** What a send's urgency is read from: a cricket MatchView, or a board's boardShape(view) (one "innings" per finished period or set). */
export type LiveShape = Pick<MatchView, "status" | "innings"> | BoardShape;

/** Status and innings count. When either changes, the send skips the throttle, so followers see an innings or match end at once. */
export function shapeOf(view: LiveShape): string {
  return `${view.status}:${view.innings.length}`;
}

/** On, and not waiting for a stop to reach the server. */
export function sendable(link: LiveLinkRecord | null | undefined): link is LiveLinkRecord {
  return !!link && link.on && !link.stopped;
}

/** Closed after 2 hours without an update (gone with idle): the server still shows its last score, so it stays on, to be turned off. Nothing more is sent. */
export function closedLink(link: LiveLinkRecord | null | undefined): link is LiveLinkRecord {
  return !!link && link.on && link.stopped === "closed";
}

/**
 * How long to wait before the next send; 0 sends now. A send goes on
 * the leading edge, then at most once per LIVE_SEND_EVERY_MS from the
 * last one's start. Urgent ones skip that, but never the gap after the
 * last answer or a backoff.
 */
export function sendWait(t: { now: number; lastStart: number; lastDone: number; retryAt: number; urgent: boolean }): number {
  const throttle = t.urgent ? 0 : t.lastStart + LIVE_SEND_EVERY_MS - t.now;
  return Math.max(0, throttle, t.lastDone + MIN_GAP_MS - t.now, t.retryAt - t.now);
}

/** Backoff after the nth network error or 5xx in a row (0 based). */
export function retryDelay(fails: number): number {
  return LIVE_RETRY_MS[Math.min(Math.max(0, fails), LIVE_RETRY_MS.length - 1)];
}

/** A write's answer: ok, a LiveError, or network when the request never got one. idle: a gone for a link closed after 2 hours without an update. */
export type Reply = { r: "ok" | LiveError | "network"; rev?: number; idle?: true; listed?: boolean };

const ERRORS = new Set<string>(["stale", "slow", "forbidden", "gone", "limit", "busy", "too_big", "bad", "login", "unavailable"] satisfies LiveError[]);

/** Read a PUT or DELETE answer. Anything that is not ours (a proxy's page, a 5xx without a body) counts as unavailable. */
export function readReply(status: number, body: unknown): Reply {
  const b = (body && typeof body === "object" ? body : {}) as { ok?: unknown; error?: unknown; rev?: unknown; idle?: unknown; listed?: unknown };
  const rev = typeof b.rev === "number" && Number.isSafeInteger(b.rev) && b.rev >= 0 ? b.rev : undefined;
  // listed: the Public or Private choice the server recorded with this write (lib/live/visibility.ts).
  if (status >= 200 && status < 300 && b.ok === true) return typeof b.listed === "boolean" ? { r: "ok", rev, listed: b.listed } : { r: "ok", rev };
  if (b.error === "gone" && b.idle === true) return { r: "gone", rev, idle: true };
  if (typeof b.error === "string" && ERRORS.has(b.error)) return { r: b.error as LiveError, rev };
  return { r: "unavailable" };
}

/** Read the POST /api/live/new answer. */
export function readNew(status: number, body: unknown): { code: string } | { fault: LiveFault } {
  const b = (body && typeof body === "object" ? body : {}) as { code?: unknown; error?: unknown };
  if (status === 200 && typeof b.code === "string" && LIVE_CODE_RE.test(b.code)) return { code: b.code };
  return { fault: b.error === "limit" ? "limit" : b.error === "login" ? "login" : "unavailable" };
}

/** What to do after an answer. wait: ms before the next try (0: when the throttle allows). */
export type Step = { link: LiveLinkRecord; wait: number; fails: number; offline: boolean; fault: LiveFault | null; halt: boolean };

/**
 * Apply a write's answer to the link as stored now (local edits may
 * have bumped its rev since the send), following LiveError's table.
 * sent is the rev that went out; fails counts network errors and 5xx
 * in a row before this one.
 */
export function handleResult(link: LiveLinkRecord, sent: number, reply: Reply, fails: number, online: boolean): Step {
  const step: Step = { link, wait: 0, fails: 0, offline: false, fault: null, halt: false };
  switch (reply.r) {
    case "ok":
      return { ...step, link: { ...link, sentRev: Math.max(link.sentRev, reply.rev ?? sent) } };
    case "stale": {
      const server = reply.rev ?? sent;
      // Only this browser writes, and every edit gets a new rev: the same rev means the server already has the latest.
      if (server === link.rev) return { ...step, link: { ...link, sentRev: Math.max(link.sentRev, server) } };
      return { ...step, link: { ...link, rev: Math.max(link.rev, server + 1) } };
    }
    case "slow":
      return { ...step, wait: LIVE_SEND_EVERY_MS / 2, fails };
    case "forbidden":
    case "gone":
      // Closed after 2 hours without an update: the server keeps its last score until the link is turned off (which
      // clears it), so it stays on for that, as for limit below. Nothing more is sent; the scorer can start a new one.
      if (reply.r === "gone" && reply.idle) return { ...step, link: { ...link, stopped: "closed" }, fault: "closed" };
      return { ...step, link: { ...link, on: false, stopped: reply.r }, fault: reply.r };
    case "limit":
    case "too_big":
      // Once the server has taken a write it keeps showing it: stay on, so the link can still be turned off, but stop sending.
      if (link.sentRev > 0) return { ...step, fault: reply.r, halt: true };
      return { ...step, link: { ...link, on: false, stopped: reply.r }, fault: reply.r };
    case "bad":
      return { ...step, fault: "bad", halt: true };
    case "login":
      // Nothing was written, after a second try with a fresh token. The link stays on and every ball is kept here:
      // sending waits for the scorer to log in again.
      return { ...step, fault: "login", halt: true };
    case "busy":
      // The site-wide cap on new links, not this network's doing: retry like a 5xx, and say why.
      return { ...step, wait: retryDelay(fails), fails: fails + 1, fault: "busy" };
    default:
      // network or unavailable.
      return { ...step, wait: retryDelay(fails), fails: fails + 1, offline: reply.r === "network" || !online };
  }
}

/**
 * Whether a flush may go with keepalive: only with something unsent
 * that is not already out (unless the page is going, which cancels
 * plain requests), one at a time, and small enough for the 64 KiB a
 * page gets for all of its keepalive bodies. A bigger one waits for the
 * send when the page comes back.
 */
export function keepaliveAllowed(k: { link: LiveLinkRecord; inFlightRev: number; busy: boolean; bytes: number; unloading: boolean }): boolean {
  if (k.busy || !sendable(k.link) || k.link.rev <= k.link.sentRev) return false;
  if (!k.unloading && k.link.rev <= k.inFlightRev) return false;
  return k.bytes <= LIVE_KEEPALIVE_MAX_BYTES;
}

/** What the engine knows about a match beyond its stored record. */
export type LiveNet = { offline: boolean; halted: boolean; fault: LiveFault | null; mode: "starting" | "stopping" | null };

export function syncState(link: LiveLinkRecord | null, net: LiveNet | undefined): LiveSyncState {
  if (!link || link.stopped === "off") return net?.fault && net.fault !== "not_off" ? "error" : "off";
  // On but stopped: closed (closedLink).
  if (!link.on || link.stopped || net?.halted) return "error";
  if (link.rev <= link.sentRev) return "synced";
  return net?.offline ? "offline" : "sending";
}

/**
 * Everything the UI shows about one match's link. on: followers get this
 * match's updates. closed: they do not, but still see its last score: it
 * closed after 2 hours without an update (closedLink), or by this phone's
 * clock has (idleHere) while the match is in play. It can be turned off,
 * or a new link started. A finished match's link is not shown closed by
 * the clock: its result is still worth sharing.
 */
export type LiveInfo = { link: LiveLinkRecord | null; on: boolean; state: LiveSyncState; fault: LiveFault | null; mode: LiveNet["mode"]; closed: boolean };

/** hint: the time now and whether the match is in play, for the clock's closed. Without it only the server's answer counts. */
export function liveInfo(link: LiveLinkRecord | null, net: LiveNet | undefined, hint?: { now: number; inPlay: boolean }): LiveInfo {
  const refused = link && !link.on && link.stopped && link.stopped !== "off" ? link.stopped : null;
  const mode = net?.mode ?? null;
  // The clock's closed only changes what is shown: the next edit is still sent, and an ok puts the link back.
  if (closedLink(link) || (link && hint?.inPlay && idleHere(link, hint.now))) return { link, on: false, state: "error", fault: net?.fault ?? "closed", mode, closed: true };
  return { link, on: sendable(link), state: syncState(link, net), fault: net?.fault ?? refused, mode, closed: false };
}

/**
 * What Start (or Turn on) live link does, read from the LiveInfo the share
 * sheet shows (with the match's inPlay): signed out, or the server wants a
 * login again, off to the login; on and still taking updates, nothing to
 * start (resume() sends what waited for a login); anything else, a link
 * closed by this phone's clock too, start(), which turns a closed link off
 * before the new one.
 */
export function startStep(info: LiveInfo, signedIn: boolean): "login" | "on" | "start" {
  if (!signedIn || info.fault === "login") return "login";
  return info.on ? "on" : "start";
}

/** The dot on the scorer's LIVE pill, or null for no pill. */
export function pillTone(info: LiveInfo): "green" | "amber" | "red" | null {
  if (info.mode === "starting") return "amber";
  if (info.state === "synced") return "green";
  if (info.state === "sending" || info.state === "offline") return "amber";
  return info.state === "error" ? "red" : null;
}

/**
 * When a link that is on goes LIVE_IDLE_CLOSE_MS without an accepted
 * write, by this phone's clock: from okAt, when the server last said ok
 * (on a record from before okAt, sentRev: the time of the last edit it
 * took). null while nothing has been taken. A hint only; the server's
 * gone (idle) is what closes it.
 */
export function idleAt(link: LiveLinkRecord): number | null {
  return sendable(link) && link.sentRev > 0 ? (link.okAt ?? link.sentRev) + LIVE_IDLE_CLOSE_MS : null;
}

export function idleHere(link: LiveLinkRecord, now: number): boolean {
  const at = idleAt(link);
  return at !== null && now >= at;
}

/** Whether Setup offers to move this link to the next match: not once it has closed for want of updates. */
export function canKeepLink(link: LiveLinkRecord | null | undefined, now: number): boolean {
  return sendable(link) && now - link.createdAt < KEEP_LINK_MS && !idleHere(link, now);
}

export function makeSecret(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** tapturf.in/live/xxxxxxxxxxxx, as people read it. */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, "");
}

/** The follower link for a code, on this site. Browser only. */
export function linkUrl(code: string): string {
  return liveUrl(window.location.origin, code);
}

/** Control characters out, spaces single, trimmed and cut: a query value typed by anyone. */
const plain = (x: string | null, max: number) =>
  (x ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();

/**
 * A game reminder's ?venue, ?from=game (which turns the live link on),
 * and for the Live Scoreboard ?sport (a board sport, else null) and
 * &name (the game's own name, for "Other sport"); and the query string
 * without any of them: read once, so a reload in the middle of the match
 * resumes it instead of offering a new one. The cricket scorer ignores
 * sport and name.
 */
export function readReminder(search: string): { venue: string; fromGame: boolean; sport: BoardSport | null; name: string; rest: string } {
  const q = new URLSearchParams(search);
  const venue = (q.get("venue") ?? "").trim().slice(0, 48);
  const fromGame = q.get("from") === "game";
  const s = plain(q.get("sport"), 24).toLowerCase();
  const sport = BOARD_SPORTS.find((x) => x === s) ?? null;
  const name = plain(q.get("name"), 32);
  for (const k of ["venue", "from", "sport", "name"]) q.delete(k);
  const rest = q.toString();
  return { venue, fromGame, sport, name, rest: rest ? `?${rest}` : "" };
}

/* ------------------------------------------------------------------ */
/* The engine                                                          */
/* ------------------------------------------------------------------ */

export type LiveIo = {
  now: () => number;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (t: unknown) => void;
  online: () => boolean;
  /** Rejects on a network error or timeout. token: this device's sign-in, sent as Authorization: Bearer (null: none). */
  request: (method: "POST" | "PUT" | "DELETE" | "PATCH", url: string, body: string | null, keepalive: boolean, token?: string | null) => Promise<{ status: number; body: unknown }>;
  /** This device's sign-in, read fresh for each mint and send. Left out: none (no sign-in is sent). */
  token?: () => Promise<LiveToken>;
  links: () => Record<string, LiveLinkRecord>;
  saveLink: (id: string, rec: LiveLinkRecord | null) => void;
  /** The match as stored now. */
  match: (id: string) => unknown;
  secret: () => string;
  /** Something the UI shows changed. */
  emit: () => void;
};

/** at: io.now() when it was taken, for liveInfo's hint. */
export type LiveSnapshot = { links: Record<string, LiveLinkRecord>; net: Record<string, LiveNet>; at: number };

type Run = LiveNet & {
  /** The page's own send is out. A flush may go alongside it. */
  busy: boolean;
  /** Every PUT still out, the page's own and keepalive ones. A stop waits for them. */
  out: Set<Promise<void>>;
  inFlightRev: number;
  lastStart: number;
  lastDone: number;
  retryAt: number;
  fails: number;
  timer: unknown;
  /** shapeOf the latest local edit, and of the last match the server took. */
  shape: string | null;
  sentShape: string | null;
  /** The match was deleted while stop() was under way: drop the record, do not keep it as off. */
  removed: boolean;
};

/** Whether the host's Public or Private choice still has to reach the server. */
export const listedDue = (link: LiveLinkRecord): boolean => link.listed !== undefined && link.listedSent !== link.listed;
const putBody = (link: LiveLinkRecord, match: unknown) =>
  JSON.stringify({ secret: link.secret, match, rev: link.rev, ...(listedDue(link) ? { listed: link.listed } : {}) } satisfies LivePutBody);
const listedBody = (link: LiveLinkRecord, listed: boolean) => JSON.stringify({ secret: link.secret, listed } satisfies LiveListedBody);
const stopBody = (link: LiveLinkRecord) => JSON.stringify({ secret: link.secret } satisfies LiveStopBody);
/** ok, or the link is already off or not ours: either way it is off for this browser. */
const stopTook = (reply: Reply) => reply.r === "ok" || reply.r === "gone" || reply.r === "forbidden";
const byteLength = (s: string) => new TextEncoder().encode(s).length;

export type LiveSync = ReturnType<typeof createLiveSync>;

export function createLiveSync(io: LiveIo) {
  const runs = new Map<string, Run>();
  let keepaliveOut = false;
  let alive = true;

  const run = (id: string): Run => {
    let r = runs.get(id);
    if (!r) {
      r = { offline: false, halted: false, fault: null, mode: null, busy: false, out: new Set(), inFlightRev: 0, lastStart: 0, lastDone: 0, retryAt: 0, fails: 0, timer: null, shape: null, sentShape: null, removed: false };
      runs.set(id, r);
    }
    return r;
  };
  const linkOf = (id: string): LiveLinkRecord | null => io.links()[id] ?? null;
  const cancel = (r: Run) => {
    if (r.timer !== null) io.clearTimer(r.timer);
    r.timer = null;
  };

  const call = async (method: "PUT" | "DELETE" | "PATCH", code: string, body: string, keepalive: boolean, token: string | null = null): Promise<Reply> => {
    try {
      const res = await io.request(method, `/api/live/${code}`, body, keepalive, token);
      return readReply(res.status, res.body);
    } catch {
      return { r: "network" };
    }
  };

  /** The last token a send carried: a flush on pagehide has no time to ask for one. */
  let lastToken: string | null = null;
  const freshToken = async (): Promise<LiveToken> => {
    let t: LiveToken;
    try {
      t = io.token ? await io.token() : { none: true };
    } catch {
      t = { unknown: true };
    }
    if ("token" in t) lastToken = t.token;
    else if ("none" in t) lastToken = null;
    return t;
  };

  /**
   * A PUT with this device's sign-in. A login answer is tried once more
   * with a token read again (the old one may have run out on the way);
   * signed out, or on pagehide, there is nothing better to send. A flush
   * takes the last token as it is, so it leaves before the page is
   * frozen; without io.token nothing is awaited either, so the request
   * goes out in this tick.
   */
  const sendPut = async (code: string, body: string, keepalive: boolean, unloading: boolean): Promise<Reply> => {
    const first: LiveToken = !io.token ? { none: true } : keepalive && lastToken ? { token: lastToken } : unloading ? { none: true } : await freshToken();
    if ("unknown" in first) return { r: "unavailable" };
    const reply = await call("PUT", code, body, keepalive, "token" in first ? first.token : null);
    if (reply.r !== "login" || unloading || !("token" in first)) return reply;
    // Past the route's gap between two writes to one link, which counts the refused one: sooner would come back slow.
    await new Promise<void>((resolve) => io.setTimer(resolve, MIN_GAP_MS));
    const again = await freshToken();
    if ("unknown" in again) return { r: "unavailable" };
    return "token" in again ? call("PUT", code, body, keepalive, again.token) : reply;
  };

  /** Send the link's latest rev if it has one, now or once the throttle, gap or backoff allows. now: a lifecycle event, skip the throttle and backoff. */
  const pump = (id: string, now = false) => {
    if (!alive) return;
    const r = run(id);
    if (now) r.retryAt = 0;
    if (r.busy || r.halted || r.mode === "stopping") return;
    const link = linkOf(id);
    cancel(r);
    if (!sendable(link) || link.rev <= link.sentRev) return;
    const wait = sendWait({ now: io.now(), lastStart: r.lastStart, lastDone: r.lastDone, retryAt: r.retryAt, urgent: now || r.shape !== r.sentShape });
    if (wait > 0) {
      r.timer = io.setTimer(() => {
        r.timer = null;
        pump(id);
      }, wait);
      return;
    }
    const match = io.match(id);
    if (match) put(id, link, putBody(link, match), false);
  };

  const put = (id: string, link: LiveLinkRecord, body: string, keepalive: boolean, unloading = false) => {
    const r = run(id);
    const own = !r.busy;
    const shape = r.shape;
    if (own) {
      r.busy = true;
      r.inFlightRev = link.rev;
      r.lastStart = io.now();
    }
    if (keepalive) keepaliveOut = true;
    io.emit();
    const out = sendPut(link.code, body, keepalive, unloading).then((reply) => {
      if (keepalive) keepaliveOut = false;
      if (own) {
        r.busy = false;
        r.inFlightRev = 0;
        r.lastDone = io.now();
      }
      r.out.delete(out);
      settle(id, link, shape, reply);
    });
    r.out.add(out);
  };

  /** shape: what the send carried. It counts as sent only once the server has it, so a failed innings end stays urgent. */
  const settle = (id: string, sent: LiveLinkRecord, shape: string | null, reply: Reply) => {
    const r = run(id);
    const link = linkOf(id);
    // Turned off (here or in another tab), moved to another match or replaced while the send was out: the answer is
    // not this link's. A link turned on again meanwhile has its first send waiting for this one to finish.
    if (!link || link.code !== sent.code || link.secret !== sent.secret || link.stopped === "off") {
      // A stop on its way, and the server says the link is off or not ours already: nothing left to tell it. Not when
      // it closed after 2 hours (idle): the server still shows its last score, which the stop clears.
      if (link && pendingStop(link) && link.code === sent.code && ((reply.r === "gone" && !reply.idle) || reply.r === "forbidden")) io.saveLink(id, { ...link, on: false });
      io.emit();
      pump(id);
      return;
    }
    const step = handleResult(link, sent.rev, reply, r.fails, io.online());
    // The server closes the link LIVE_IDLE_CLOSE_MS after the last write it took: when that was, by this clock (idleAt).
    if (reply.r === "ok") step.link = { ...step.link, okAt: io.now() };
    // The choice this write carried is the server's now (it says so only when it recorded it).
    if (reply.r === "ok" && reply.listed !== undefined) step.link = { ...step.link, listedSent: reply.listed };
    if (step.link !== link) io.saveLink(id, step.link);
    if (step.link.sentRev >= sent.rev) r.sentShape = shape;
    r.fails = step.fails;
    r.retryAt = step.wait ? io.now() + step.wait : 0;
    r.offline = step.offline;
    r.halted = step.halt;
    if (step.fault || r.fault !== "not_off") r.fault = step.fault;
    io.emit();
    pump(id);
  };

  /** On, with a stop on its way: remove() took the match while its link was on. */
  const pendingStop = (link: LiveLinkRecord | null): boolean => !!link?.on && link.stopped === "off";

  /** A stop that has not reached the server yet (remove()). Tried again on wake. */
  const finishStop = async (id: string, keepalive: boolean) => {
    const r = run(id);
    if (r.mode || !pendingStop(linkOf(id))) return;
    r.mode = "stopping";
    cancel(r);
    // As in stop().
    while (r.out.size) await Promise.allSettled([...r.out]);
    const link = linkOf(id);
    const reply = link && pendingStop(link) ? await call("DELETE", link.code, stopBody(link), keepalive) : null;
    r.mode = null;
    if (link && reply && stopTook(reply) && linkOf(id)?.code === link.code) io.saveLink(id, null);
    io.emit();
  };

  /** Keepalive send of what is unsent, if keepaliveAllowed. unloading: pagehide, which cancels plain requests. */
  const flush = (id: string, unloading = false) => {
    const r = run(id);
    const link = linkOf(id);
    if (!sendable(link) || r.halted || r.mode === "stopping") return;
    const match = io.match(id);
    if (!match) return;
    const body = putBody(link, match);
    if (!keepaliveAllowed({ link, inFlightRev: r.inFlightRev, busy: keepaliveOut, bytes: byteLength(body), unloading })) return;
    cancel(r);
    put(id, link, body, true, unloading);
  };

  const api = {
    /** A local edit to this match, already saved. */
    changed(id: string, view: LiveShape) {
      const r = run(id);
      r.shape = shapeOf(view);
      const link = linkOf(id);
      if (!sendable(link)) return;
      io.saveLink(id, { ...link, rev: nextRev(link.rev, io.now()) });
      pump(id);
      io.emit();
    },

    /**
     * Public or Private, changed by the host (lib/live/visibility.ts).
     * Resolves to whether the choice is kept. Before the first write has
     * reached the server the choice is kept here and that write carries
     * it; after it, the server is told at once, with the link's secret
     * alone, so a link that has closed can still be made private. gone:
     * the link shows no score any more, so there is nothing to list.
     */
    async setListed(id: string, listed: boolean): Promise<"ok" | "gone" | "failed"> {
      const link = linkOf(id);
      if (!link || !link.on) return "gone";
      if (link.sentRev === 0) {
        // A new rev, so a write goes with the choice even when the first one is already on its way with the old one.
        io.saveLink(id, { ...link, listed, rev: nextRev(link.rev, io.now()) });
        pump(id);
        io.emit();
        return "ok";
      }
      const reply = await call("PATCH", link.code, listedBody(link, listed), false);
      const now = linkOf(id);
      if (reply.r === "ok") {
        if (now && now.code === link.code && now.secret === link.secret) io.saveLink(id, { ...now, listed, listedSent: listed });
        io.emit();
        return "ok";
      }
      return reply.r === "gone" || reply.r === "forbidden" ? "gone" : "failed";
    },

    /**
     * Get a code, make the secret, send. Resolves to why it failed, or null.
     * listed: the host's Public or Private choice for the new link.
     * A closed link (closedLink, or idleHere) is turned off first: the
     * server still shows its last score, and only its secret can clear it.
     */
    async start(id: string, listed: boolean = LISTED_BY_DEFAULT): Promise<LiveFault | null> {
      const r = run(id);
      const old = linkOf(id);
      if (r.mode || (sendable(old) && !idleHere(old, io.now()))) return null;
      if ((closedLink(old) || sendable(old)) && !(await api.stop(id))) return "not_off";
      if (r.mode) return null;
      r.mode = "starting";
      r.fault = null;
      io.emit();
      let fault: LiveFault | null = null;
      try {
        // The code needs the sign-in too. One that can't be read now is not "logged out": try again.
        const t: LiveToken = io.token ? await freshToken() : { none: true };
        if ("unknown" in t) fault = io.online() ? "unavailable" : "offline";
        else {
          const res = await io.request("POST", "/api/live/new", null, false, "token" in t ? t.token : null);
          const got = readNew(res.status, res.body);
          if ("code" in got) {
            const at = io.now();
            // Public unless the host picked Private: the first write carries the choice (putBody).
            io.saveLink(id, { code: got.code, secret: io.secret(), on: true, rev: nextRev(0, at), sentRev: 0, createdAt: at, listed });
          } else fault = got.fault;
        }
      } catch {
        fault = "offline";
      }
      Object.assign(r, { mode: null, fault, halted: false, offline: false, fails: 0, retryAt: 0 });
      io.emit();
      if (!fault) pump(id, true);
      return fault;
    },

    /** Turn the link off, a closed one too. Resolves false if the server could not be told; the link then stays as it was. */
    async stop(id: string): Promise<boolean> {
      const r = run(id);
      if (!sendable(linkOf(id)) && !closedLink(linkOf(id))) return true;
      if (r.mode) return false;
      // Waiting for a login: a stop that does not get through lets the next send ask for it again (below).
      const paused = r.fault === "login";
      r.mode = "stopping";
      r.fault = null;
      r.removed = false;
      cancel(r);
      // Saved as a pending stop first: if the tab is killed during the wait below (up to a send timeout on a bad
      // network), the next visit's wake() still sends the DELETE instead of carrying on with the link.
      const before = linkOf(id)!;
      io.saveLink(id, { ...before, stopped: "off" });
      io.emit();
      // After every PUT still out (mode holds new ones back): a PUT that landed after the DELETE could make the link again.
      while (r.out.size) await Promise.allSettled([...r.out]);
      const link = linkOf(id);
      // Off here already: a PUT that was out came back gone or forbidden, which counts as off just the same.
      const reply: Reply = link?.on ? await call("DELETE", link.code, stopBody(link), false) : { r: "gone" };
      const done = stopTook(reply);
      const cur = linkOf(id);
      if (link && cur?.code === link.code) {
        // The match was deleted meanwhile: its record goes with it. Not through: back on, as it was, to try again.
        if (done) io.saveLink(id, r.removed ? null : { ...cur, on: false, stopped: "off" });
        else if (!r.removed) io.saveLink(id, { ...cur, on: true, stopped: before.stopped });
      }
      Object.assign(r, done ? { mode: null, fault: null, halted: false, offline: false, fails: 0 } : { mode: null, fault: "not_off", ...(paused ? { halted: false } : {}) });
      io.emit();
      if (!done) pump(id);
      return done;
    },

    /** Logged in again (or back from the login): a link waiting for that sends at once. Nothing else that stopped sending starts again. */
    resume(id: string) {
      const r = run(id);
      if (r.fault !== "login") return;
      Object.assign(r, { halted: false, fault: null, fails: 0, retryAt: 0 });
      pump(id, true);
      io.emit();
    },

    /** The same link for the next match: followers move over. false if from has no live link. */
    move(from: string, to: string): boolean {
      const link = linkOf(from);
      if (from === to || !sendable(link)) return false;
      cancel(run(from));
      io.saveLink(to, { ...link, rev: nextRev(link.rev, io.now()) });
      io.saveLink(from, null);
      pump(to, true);
      io.emit();
      return true;
    },

    /**
     * The match is being deleted, or pushed out of storage. Live or done,
     * nothing here could turn its link off afterwards, so it goes off
     * too, and the record goes once the server has the stop.
     */
    remove(id: string) {
      cancel(run(id));
      const link = linkOf(id);
      if (!link) return;
      // Off already: nothing to stop. A stop already on its way is left for finishStop, or for stop() (which then drops the record).
      // On, closed ones too (they still show their last score): the stop goes now.
      if (!link.on) io.saveLink(id, null);
      else if (link.stopped === "off") run(id).removed = true;
      else {
        io.saveLink(id, { ...link, stopped: "off" });
        void finishStop(id, true);
      }
      io.emit();
    },

    flush,

    /** Hidden or leaving: flush every link with something unsent, newest first (one keepalive fits at a time). */
    flushAll(unloading: boolean) {
      const waiting = Object.entries(io.links())
        .filter(([, l]) => sendable(l) && l.rev > l.sentRev)
        .sort((a, b) => b[1].rev - a[1].rev);
      for (const [id] of waiting) flush(id, unloading);
    },

    /** Mount, online, pageshow, visible: send what waits at once, and finish stops that did not get through. */
    wake() {
      for (const [id, link] of Object.entries(io.links())) {
        if (pendingStop(link)) void finishStop(id, false);
        else if (sendable(link) && link.rev > link.sentRev) pump(id, true);
      }
      io.emit();
    },

    snapshot(): LiveSnapshot {
      const net: Record<string, LiveNet> = {};
      for (const [id, r] of runs) net[id] = { offline: r.offline, halted: r.halted, fault: r.fault, mode: r.mode };
      return { links: io.links(), net, at: io.now() };
    },

    /** Stop scheduling. Answers still out are written to storage when they land. */
    dispose() {
      alive = false;
      for (const r of runs.values()) cancel(r);
    },
  };
  return api;
}

/* ------------------------------------------------------------------ */
/* The hook                                                            */
/* ------------------------------------------------------------------ */

function timeoutSignal(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  // Older Android WebViews.
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

const browserIo: Omit<LiveIo, "emit" | "match"> = {
  now: () => Date.now(),
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
  online: () => navigator.onLine !== false,
  request: async (method, url, body, keepalive, token) => {
    const headers: Record<string, string> = {};
    if (body !== null) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(url, {
      method,
      body,
      keepalive,
      cache: "no-store",
      headers,
      signal: timeoutSignal(LIVE_SEND_TIMEOUT_MS),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  },
  links: () => loadLinks().links,
  saveLink,
  secret: () => makeSecret(crypto.getRandomValues(new Uint8Array(32))),
};

/**
 * The browser's I/O, reading each match through load: the cricket
 * scorer's loadMatch, or the Live Scoreboard's board loader (which
 * stamps sentAt). Passed in, so neither tool's bundle loads the other's
 * engine. It runs right before each PUT body is
 * built, retries and keepalive flushes included. token reads this
 * device's sign-in (the tools pass liveToken, ./liveToken.ts).
 */
export function browserIoFor(load: (id: string) => unknown, token?: () => Promise<LiveToken>): Omit<LiveIo, "emit"> {
  return { ...browserIo, match: load, token };
}

const NO_LINKS: LiveSnapshot = { links: {}, net: {}, at: 0 };

/**
 * Live links for LiveScorer and LiveScoreboard, which stay mounted while
 * the scorer opens and closes. Off (enabled false): no listeners and no
 * requests. opts.load reads a match by id for sending (the cricket
 * scorer's loadMatch, or the board loader), opts.token this device's
 * sign-in for each send; both are read once, at mount, so an inline opts
 * object does not rebuild the sync on every render.
 */
export function useLiveSync(enabled: boolean, opts: { load: (id: string) => unknown; token?: () => Promise<LiveToken> }) {
  const [snap, setSnap] = useState<LiveSnapshot>(NO_LINKS);
  const ref = useRef<LiveSync | null>(null);
  const [load] = useState(() => opts.load);
  const [token] = useState(() => opts.token);

  useEffect(() => {
    if (!enabled) return;
    const sync: LiveSync = createLiveSync({ ...browserIoFor(load, token), emit: () => setSnap(sync.snapshot()) });
    ref.current = sync;
    const wake = () => sync.wake();
    const onVisibility = () => (document.visibilityState === "hidden" ? sync.flushAll(false) : sync.wake());
    const onPageHide = () => sync.flushAll(true);
    // Another tab changed a link: show it. Never a send from here.
    const onStorage = (e: StorageEvent) => {
      if (e.key === LIVE_LINKS_KEY || e.key === null) setSnap(sync.snapshot());
    };
    window.addEventListener("online", wake);
    window.addEventListener("pageshow", wake);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibility);
    // Whatever the last visit left unsent goes now; also fills the UI.
    sync.wake();
    return () => {
      window.removeEventListener("online", wake);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibility);
      sync.flushAll(false);
      sync.dispose();
      ref.current = null;
    };
  }, [enabled, load, token]);

  // A link closes LIVE_IDLE_CLOSE_MS after the server last took a write, with no answer to say so: show it then (idleAt).
  useEffect(() => {
    const due = Object.values(snap.links)
      .map(idleAt)
      .filter((t): t is number => t !== null && t > snap.at);
    if (!due.length) return;
    const t = setTimeout(() => {
      if (ref.current) setSnap(ref.current.snapshot());
    }, Math.min(...due) - snap.at);
    return () => clearTimeout(t);
  }, [snap]);

  return {
    /** inPlay: the match is not finished, so a link closed by this phone's clock shows closed (liveInfo). */
    info: (id: string, inPlay = false): LiveInfo => liveInfo(snap.links[id] ?? null, snap.net[id], { now: snap.at, inPlay }),
    /** Call from persist(), after the match is saved: a MatchView, or boardShape(view) for a board. */
    changed: (id: string, view: LiveShape) => ref.current?.changed(id, view),
    /** listed: the host's Public or Private choice for the new link (public when left out). */
    start: async (id: string, listed?: boolean): Promise<LiveFault | null> => (ref.current ? ref.current.start(id, listed) : "unavailable"),
    /** Public or Private, changed by the host: whether the choice is kept (createLiveSync setListed). */
    setListed: async (id: string, listed: boolean): Promise<"ok" | "gone" | "failed"> => (ref.current ? ref.current.setListed(id, listed) : "failed"),
    stop: async (id: string): Promise<boolean> => (ref.current ? ref.current.stop(id) : false),
    /** Logged in again: a link that waits for that sends at once. */
    resume: (id: string) => ref.current?.resume(id),
    move: (from: string, to: string): boolean => ref.current?.move(from, to) ?? false,
    flush: (id: string) => ref.current?.flush(id),
    remove: (id: string) => ref.current?.remove(id),
    /** The code of the match's link while it is on, as stored now (not this render's snapshot), for the tools' use log. */
    codeNow: (id: string): string | null => {
      const link = ref.current?.snapshot().links[id];
      return link?.on ? link.code : null;
    },
  };
}
