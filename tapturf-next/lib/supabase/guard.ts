// A fetch for the read-only Supabase client that gives up on a slow
// database and stops calling a failing one for a while.
// No "@/" imports so the unit test compiles it on its own (npm run test:cache).
//
// On 19/20 Oct PostgREST queued requests for minutes (the 3 s statement
// timeout only covers execution), the site kept waiting and retrying, and
// that extra load kept the database down. Now a request is abandoned after
// 5 s, and after 5 failures within 30 s this instance fails every request
// at once for 30 s, then lets one probe through. Cached pages keep serving
// their last copy meanwhile: a failed refresh leaves the old one in place.
//
// 20 Dec 2026: a timeout that comes late is not the database's. Vercel
// pauses an instance between requests; a refresh still in flight then
// sits until the next request wakes the instance, its 5 s are long gone
// and it is abandoned, though the database answered in time (12 Dec:
// about 1,700 such timeouts and open breakers on live scores, tournaments
// and auctions while Supabase logged no call over 3 s). So a timeout that
// arrives a second or more after it was due (by the wall clock) counts
// for nothing, and a plain read is sent once more. And every request is
// handed to Vercel's waitUntil, so the instance stays up until it ends.

import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { buildDataDir, buildDataStrict, TRIPWIRE_FILE } from "../build/env";

export type GuardOptions = {
  /** Abandon a request after this long. */
  timeoutMs?: number;
  /** Open the breaker after this many failures... */
  threshold?: number;
  /** ...within this window. */
  windowMs?: number;
  /** Fail fast for this long once open, then let one probe through. */
  openMs?: number;
  now?: () => number;
  fetchImpl?: typeof fetch;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
  /** Sees each request's URL before it goes out; a throw stops it (the build tripwire, below). */
  onRequest?: (url: string) => void;
  /** A timeout this long after it was due means the instance was paused, not that the database was slow. */
  lateMs?: number;
  /** May this request go out once more after a late timeout? Reads only, by default (safeToRepeat). */
  repeat?: (url: string, method: string) => boolean;
  /** Keeps the instance running until the request has ended. Vercel's waitUntil, by default. */
  keepAlive?: (ended: Promise<unknown>) => void;
};

/**
 * Database functions that only read: each is `stable` in production
 * (pg_proc.provolatile, read 20 Dec 2026), and Postgres lets a stable
 * function write nothing. Only these, and GET or HEAD, are sent again
 * after a late timeout: the first call may well have run, and a write run
 * twice is a second join request or a second count. A new read function
 * that is missing here is simply not sent again. Never add one that is
 * not `stable`.
 */
const READ_FUNCTIONS = new Set(
  (
    "auction_browse,auction_follow_state,auction_get,auction_host,auction_image,auction_listed_get,auction_manage_get," +
    "auction_mine,auction_owner,auction_pause_state,auction_quota,auction_tags,check_revalidate_secret,event_logo," +
    "event_logo_v,free_slots_now,game_series_public,game_tags_shown,live_browse,live_link_starter_known," +
    "live_match_get_k,live_tags_check,live_tournament,live_view_count,map_turf_heat,map_turf_trending," +
    "map_turf_trending_auto,player_badges_for,profile_get,tournament_activity,tournament_get,tournament_host," +
    "tournament_times,tournament_view_count,turf_availability,turf_claim_status,turf_events_now," +
    "turf_ground_size_peers,turf_list_part,turf_list_version,turf_managers,turf_page,turf_takes_requests,users_verified"
  ).split(","),
);

/** Whether sending a request a second time can change nothing: GET, HEAD, or a call of a read-only database function. */
export function safeToRepeat(url: string, method: string): boolean {
  if (method === "GET" || method === "HEAD") return true;
  if (method !== "POST") return false;
  let path: string;
  try {
    path = new URL(url).pathname;
  } catch {
    return false;
  }
  const fn = /\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(path);
  return !!fn && READ_FUNCTIONS.has(fn[1]);
}

type RequestContext = { waitUntil?: (p: Promise<unknown>) => void };
type ContextHolder = { get?: () => RequestContext | undefined };

/**
 * Vercel's waitUntil, found the way @vercel/functions 4.0.5 finds it
 * (get-context.js: the request context under a global symbol), without
 * the package. Outside a request on Vercel (the build, a test, another
 * host) there is no context and this does nothing.
 */
export function vercelKeepAlive(ended: Promise<unknown>): void {
  try {
    const holder = (globalThis as unknown as Record<symbol, ContextHolder | undefined>)[Symbol.for("@vercel/request-context")];
    holder?.get?.()?.waitUntil?.(ended);
  } catch {
    // Keeping the instance up is a help, never a reason to fail a read.
  }
}

const settled = () => {};

export class CircuitOpenError extends Error {
  constructor() {
    super("Database circuit open: failing fast");
    this.name = "CircuitOpenError";
  }
}

function combine(timeout: AbortSignal, caller?: AbortSignal | null): AbortSignal {
  if (!caller) return timeout;
  if (typeof AbortSignal.any === "function") return AbortSignal.any([caller, timeout]);
  const ctl = new AbortController();
  const abort = (s: AbortSignal) => () => ctl.abort(s.reason);
  if (caller.aborted || timeout.aborted) ctl.abort();
  caller.addEventListener("abort", abort(caller), { once: true });
  timeout.addEventListener("abort", abort(timeout), { once: true });
  return ctl.signal;
}

export function createGuardedFetch(opts: GuardOptions = {}): typeof fetch {
  const timeoutMs = opts.timeoutMs ?? 5000;
  const threshold = opts.threshold ?? 5;
  const windowMs = opts.windowMs ?? 30_000;
  const openMs = opts.openMs ?? 30_000;
  const now = opts.now ?? Date.now;
  const log = opts.log ?? ((msg, extra) => console.warn(msg, extra ?? ""));
  const lateMs = opts.lateMs ?? 1000;
  const repeat = opts.repeat ?? safeToRepeat;
  const keepAlive = opts.keepAlive ?? vercelKeepAlive;

  let failures: number[] = [];
  let openedAt: number | null = null;
  let probing = false;

  // fail() and succeed() run only for the probe, or for a call that both
  // started and ended while the breaker was closed (see `counts` below).
  const fail = (why: string) => {
    const t = now();
    if (openedAt !== null) {
      // The probe failed: stay open for another period.
      openedAt = t;
      probing = false;
      log("supabase breaker: probe failed, staying open", { why });
      return;
    }
    failures = failures.filter((f) => t - f < windowMs);
    failures.push(t);
    if (failures.length >= threshold) {
      openedAt = t;
      failures = [];
      log("supabase breaker: open", { why, forMs: openMs });
    }
  };
  // A success closes an open breaker (the probe got through) but does not
  // clear failures while closed: a database where the light queries pass
  // and the heavy ones time out is still in trouble.
  const succeed = () => {
    if (openedAt === null) return;
    log("supabase breaker: closed");
    openedAt = null;
    probing = false;
    failures = [];
  };

  // Late timeouts are said once a minute per instance, with how many there were.
  let lateSeen = 0;
  let lateSaidAt = -Infinity;
  const late = (waitedMs: number, again: boolean) => {
    lateSeen++;
    const t = now();
    if (t - lateSaidAt < 60_000) return;
    log("supabase guard: a timeout came late, the instance was paused (not counted)", { waitedMs, again, seen: lateSeen });
    lateSaidAt = t;
    lateSeen = 0;
  };

  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    opts.onRequest?.(url);
    let probe = false;
    if (openedAt !== null) {
      // One request at a time may test the database once the period is over.
      if (probing || now() - openedAt < openMs) throw new CircuitOpenError();
      probing = probe = true;
    }
    // Only the probe, or a call that ends while the breaker is still
    // closed, may change its state. A light query that started before it
    // opened and returns 200 afterwards must not close it, and a slow one
    // failing late must not count as a failed probe (or a second probe
    // would start while the real one runs).
    const counts = () => probe || openedAt === null;
    const callerSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    // One more go after a late timeout, for a request that reads only and
    // whose body can be sent again (a string, or none: what supabase-js sends).
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    let again = !(input instanceof Request) && (init?.body == null || typeof init.body === "string") && repeat(url, method);
    for (;;) {
      const timeout = AbortSignal.timeout(timeoutMs);
      const startedAt = now();
      let res: Response;
      try {
        // Resolved per call so Next's patched fetch is the one used.
        const sent = (opts.fetchImpl ?? globalThis.fetch)(input, { ...init, signal: combine(timeout, callerSignal) });
        keepAlive(Promise.resolve(sent).then(settled, settled));
        res = await sent;
      } catch (e) {
        // A caller's own abort says nothing about the database.
        if (callerSignal?.aborted && !timeout.aborted) {
          if (probe) probing = false;
          throw e;
        }
        // Nor does a timeout that fires long after it was due: the instance
        // was paused with the request in flight. The breaker is left as it
        // is (a probe hands its turn back), and a read goes out once more.
        const waitedMs = now() - startedAt;
        if (timeout.aborted && waitedMs >= timeoutMs + lateMs) {
          const retry = again && !callerSignal?.aborted;
          late(waitedMs, retry);
          if (retry) {
            again = false;
            continue;
          }
          if (probe) probing = false;
          throw e;
        }
        if (counts()) fail(timeout.aborted ? `timeout ${timeoutMs} ms` : String((e as Error)?.message ?? e));
        throw e;
      }
      // 5xx covers statement timeouts (57014), PGRST002 schema reloads and
      // gateway timeouts. 4xx is the caller's problem, not the database's.
      if (counts()) {
        if (res.status >= 500) fail(`HTTP ${res.status}`);
        else succeed();
      }
      return res;
    }
  }) as typeof fetch;
}

/**
 * While `next build` prerenders from the build-data step's files
 * (lib/build/data.ts), no page should read the database: a read the step
 * did not record is logged once per path in each worker ("build: a page
 * read the database <path>") and noted in the step's folder, where
 * scripts/build.ts counts the notes for its summary. With
 * TAPTURF_BUILD_DATA_STRICT=1 (test builds and measurements) the read also
 * fails, and so does the build. Undefined when not building from files.
 * (turbopackIgnore: the folder is named at run time; see lib/build/data.ts.)
 */
export function buildTripwire(
  env: Record<string, string | undefined>,
  log: (msg: string) => void = (msg) => console.warn(msg),
  note: (dir: string, path: string) => void = (dir, path) => appendFileSync(/* turbopackIgnore: true */ join(/* turbopackIgnore: true */ dir, TRIPWIRE_FILE), `${path}\n`),
): ((url: string) => void) | undefined {
  const dir = buildDataDir(env);
  if (!dir) return undefined;
  const strict = buildDataStrict(env);
  const seen = new Set<string>();
  return (url) => {
    let path = url;
    try {
      path = new URL(url).pathname;
    } catch {
      // Not a URL: log it as it is.
    }
    if (!seen.has(path)) {
      seen.add(path);
      log(`build: a page read the database ${path}`);
      try {
        note(dir, path);
      } catch {
        // The log line is enough.
      }
    }
    if (strict) throw new Error(`build: a page read the database ${path} (TAPTURF_BUILD_DATA_STRICT=1)`);
  };
}

/**
 * No breaker while `next build` prerenders (Next sets NEXT_PHASE before
 * it starts the build workers). One per worker would fail every page in
 * that worker for 30 s after a short blip, retries included, and fail the
 * deploy (the daily blog push). The 5 s timeout still applies. Building
 * from the step's files, the tripwire watches every request.
 */
export function defaultGuardOptions(env: Record<string, string | undefined> = process.env): GuardOptions {
  if (env.NEXT_PHASE !== "phase-production-build") return {};
  const onRequest = buildTripwire(env);
  return onRequest ? { threshold: Infinity, onRequest } : { threshold: Infinity };
}

/** One breaker per server instance, shared by every read-only client. */
export const guardedFetch = createGuardedFetch(defaultGuardOptions());
