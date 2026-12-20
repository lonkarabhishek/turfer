import { test } from "node:test";
import assert from "node:assert/strict";
import { CircuitOpenError, createGuardedFetch, defaultGuardOptions, safeToRepeat } from "./guard";

function harness(statuses: number[] = []) {
  let t = 0;
  const calls: string[] = [];
  const logs: string[] = [];
  const queue = [...statuses];
  const fetchImpl = (async (input: RequestInfo | URL) => {
    calls.push(String(input));
    return new Response("{}", { status: queue.shift() ?? 200 });
  }) as typeof fetch;
  const guarded = createGuardedFetch({ fetchImpl, now: () => t, log: (m) => logs.push(m), threshold: 5, windowMs: 30_000, openMs: 30_000, timeoutMs: 50 });
  return { guarded, calls, logs, tick: (ms: number) => (t += ms) };
}

test("passes responses through, and 4xx never counts as a database failure", async () => {
  const h = harness([404, 400, 401, 404, 400, 409]);
  for (let i = 0; i < 6; i++) await h.guarded("https://db/rest/v1/turfs");
  assert.equal((await h.guarded("https://db/rest/v1/turfs")).status, 200);
  assert.equal(h.calls.length, 7);
  assert.deepEqual(h.logs, []);
});

test("five 5xx within 30 s open the breaker: later calls fail without reaching the database", async () => {
  const h = harness([500, 503, 500, 502, 500]);
  for (let i = 0; i < 5; i++) {
    await h.guarded("https://db/x");
    h.tick(1000);
  }
  assert.deepEqual(h.logs, ["supabase breaker: open"]);
  await assert.rejects(h.guarded("https://db/x"), CircuitOpenError);
  assert.equal(h.calls.length, 5);
});

test("successes in between do not reset the count (light queries pass while heavy ones time out)", async () => {
  const h = harness([500, 200, 500, 200, 500, 200, 500, 200, 500]);
  for (let i = 0; i < 9; i++) await h.guarded("https://db/x");
  await assert.rejects(h.guarded("https://db/x"), CircuitOpenError);
});

test("failures spread wider than the window do not open it", async () => {
  const h = harness([500, 500, 500, 500, 500, 500]);
  for (let i = 0; i < 6; i++) {
    await h.guarded("https://db/x");
    h.tick(10_000);
  }
  assert.deepEqual(h.logs, []);
  assert.equal((await h.guarded("https://db/x")).status, 200);
});

test("after 30 s one probe goes through; while it runs others still fail fast; success closes", async () => {
  let release: () => void = () => {};
  let t = 0;
  let n = 0;
  const logs: string[] = [];
  const fetchImpl = (async () => {
    n++;
    if (n <= 5) return new Response("", { status: 500 });
    if (n === 6) await new Promise<void>((r) => (release = r));
    return new Response("", { status: 200 });
  }) as typeof fetch;
  const g = createGuardedFetch({ fetchImpl, now: () => t, log: (m) => logs.push(m), timeoutMs: 10_000 });
  for (let i = 0; i < 5; i++) await g("https://db/x");
  await assert.rejects(g("https://db/x"), CircuitOpenError);
  t += 30_000;
  const probe = g("https://db/x");
  await assert.rejects(g("https://db/x"), CircuitOpenError);
  release();
  assert.equal((await probe).status, 200);
  assert.equal((await g("https://db/x")).status, 200);
  assert.deepEqual(logs, ["supabase breaker: open", "supabase breaker: closed"]);
});

test("a failed probe keeps it open for another period", async () => {
  const h = harness([500, 500, 500, 500, 500, 500]);
  for (let i = 0; i < 5; i++) await h.guarded("https://db/x");
  h.tick(30_000);
  await h.guarded("https://db/x"); // the probe: 500
  await assert.rejects(h.guarded("https://db/x"), CircuitOpenError);
  h.tick(29_000);
  await assert.rejects(h.guarded("https://db/x"), CircuitOpenError);
  h.tick(1_000);
  assert.equal((await h.guarded("https://db/x")).status, 200);
  assert.deepEqual(h.logs, ["supabase breaker: open", "supabase breaker: probe failed, staying open", "supabase breaker: closed"]);
});

test("a request that hangs is abandoned after the timeout and counts as a failure", async () => {
  const logs: string[] = [];
  const hang = ((_: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)))) as typeof fetch;
  const g = createGuardedFetch({ fetchImpl: hang, timeoutMs: 20, threshold: 2, log: (m) => logs.push(m) });
  // AbortSignal.timeout's timer does not hold the process open (a real
  // request's socket does), so keep the test alive until it fires.
  const keepAlive = setTimeout(() => {}, 5000);
  const t0 = Date.now();
  await assert.rejects(g("https://db/x"));
  assert.ok(Date.now() - t0 < 1000);
  await assert.rejects(g("https://db/x"));
  assert.deepEqual(logs, ["supabase breaker: open"]);
  await assert.rejects(g("https://db/x"), CircuitOpenError);
  clearTimeout(keepAlive);
});

test("the caller's own abort is passed on and does not count", async () => {
  const logs: string[] = [];
  const hang = ((_: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))) as typeof fetch;
  const g = createGuardedFetch({ fetchImpl: hang, timeoutMs: 5000, threshold: 1, log: (m) => logs.push(m) });
  const ctl = new AbortController();
  const p = g("https://db/x", { signal: ctl.signal });
  ctl.abort();
  await assert.rejects(p);
  assert.deepEqual(logs, []);
});

// Requests already in flight when the breaker opens: only the probe may
// change its state (review of the 20 Oct guard).
function gated() {
  let t = 0;
  const logs: string[] = [];
  const held = new Map<string, (status: number) => void>();
  let calls = 0;
  const fetchImpl = (async (input: RequestInfo | URL) => {
    calls++;
    const url = String(input);
    if (url.includes("slow")) return new Response("", { status: await new Promise<number>((r) => held.set(url, r)) });
    return new Response("", { status: url.includes("bad") ? 500 : 200 });
  }) as typeof fetch;
  const g = createGuardedFetch({ fetchImpl, now: () => t, log: (m) => logs.push(m), timeoutMs: 60_000 });
  return { g, logs, held, calls: () => calls, tick: (ms: number) => (t += ms) };
}

test("a 200 that started before the breaker opened does not close it", async () => {
  const h = gated();
  const light = h.g("https://db/slow-light");
  for (let i = 0; i < 5; i++) await h.g("https://db/bad");
  assert.deepEqual(h.logs, ["supabase breaker: open"]);
  h.held.get("https://db/slow-light")!(200);
  assert.equal((await light).status, 200);
  await assert.rejects(h.g("https://db/heavy"), CircuitOpenError);
  assert.equal(h.calls(), 6);
  assert.deepEqual(h.logs, ["supabase breaker: open"]);
});

test("a late failure from before the breaker opened is not a failed probe, and no second probe starts", async () => {
  const h = gated();
  const late = h.g("https://db/slow-late");
  for (let i = 0; i < 5; i++) await h.g("https://db/bad");
  h.tick(30_000);
  const probe = h.g("https://db/slow-probe");
  h.held.get("https://db/slow-late")!(500);
  assert.equal((await late).status, 500);
  // The probe is still running: everyone else keeps failing fast.
  await assert.rejects(h.g("https://db/x"), CircuitOpenError);
  h.held.get("https://db/slow-probe")!(200);
  assert.equal((await probe).status, 200);
  assert.equal((await h.g("https://db/x")).status, 200);
  assert.deepEqual(h.logs, ["supabase breaker: open", "supabase breaker: closed"]);
});

test("a caller abort on a request from before the breaker opened leaves the probe in charge", async () => {
  let t = 0;
  const logs: string[] = [];
  let n = 0;
  let releaseProbe: () => void = () => {};
  const fetchImpl = ((_: RequestInfo | URL, init?: RequestInit) => {
    n++;
    if (n === 1) return new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))));
    if (n <= 6) return Promise.resolve(new Response("", { status: 500 }));
    if (n === 7) return new Promise<Response>((r) => (releaseProbe = () => r(new Response("", { status: 200 }))));
    return Promise.resolve(new Response("", { status: 200 }));
  }) as typeof fetch;
  const g = createGuardedFetch({ fetchImpl, now: () => t, log: (m) => logs.push(m), timeoutMs: 60_000 });
  const ctl = new AbortController();
  const early = g("https://db/early", { signal: ctl.signal });
  for (let i = 0; i < 5; i++) await g("https://db/bad");
  t += 30_000;
  const probe = g("https://db/probe");
  ctl.abort();
  await assert.rejects(early);
  await assert.rejects(g("https://db/x"), CircuitOpenError);
  releaseProbe();
  assert.equal((await probe).status, 200);
  assert.deepEqual(logs, ["supabase breaker: open", "supabase breaker: closed"]);
});

test("next build gets no breaker (a blip must not fail the deploy), other phases do", () => {
  assert.deepEqual(defaultGuardOptions({ NEXT_PHASE: "phase-production-build" }), { threshold: Infinity });
  assert.deepEqual(defaultGuardOptions({ NEXT_PHASE: "phase-production-server" }), {});
  assert.deepEqual(defaultGuardOptions({}), {});
});

test("with the build options, failures never open it", async () => {
  let calls = 0;
  const fetchImpl = (async () => {
    calls++;
    return new Response("", { status: 500 });
  }) as typeof fetch;
  const logs: string[] = [];
  const g = createGuardedFetch({ ...defaultGuardOptions({ NEXT_PHASE: "phase-production-build" }), fetchImpl, log: (m) => logs.push(m) });
  for (let i = 0; i < 20; i++) assert.equal((await g("https://db/x")).status, 500);
  assert.equal(calls, 20);
  assert.deepEqual(logs, []);
});

// 20 Dec 2026: a timeout that fires long after it was due is the instance
// having been paused (Vercel, between requests), not the database.
function paused(opts: { lateFirst?: number; status?: number; onTime?: boolean } = {}) {
  let t = 0;
  let calls = 0;
  const logs: string[] = [];
  const kept: Promise<unknown>[] = [];
  const lateFirst = opts.lateFirst ?? Infinity;
  const fetchImpl = ((_: RequestInfo | URL, init?: RequestInit) => {
    calls++;
    if (calls <= lateFirst) {
      // The clock runs a minute on while the request is in flight: the pause.
      if (!opts.onTime) t += 60_000;
      return new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
    }
    return Promise.resolve(new Response("{}", { status: opts.status ?? 200 }));
  }) as typeof fetch;
  const g = createGuardedFetch({ fetchImpl, now: () => t, log: (m) => logs.push(m), timeoutMs: 20, threshold: 2, keepAlive: (p) => kept.push(p) });
  // AbortSignal.timeout's timer does not hold the process open.
  const timer = setTimeout(() => {}, 5000);
  return { g, logs, kept, calls: () => calls, tick: (ms: number) => (t += ms), done: () => clearTimeout(timer) };
}

const WRITE = "https://db/rest/v1/rpc/game_request_send";
const READ = "https://db/rest/v1/rpc/live_match_get_k";
const post = { method: "POST", body: "{}" };
const LATE = "supabase guard: a timeout came late, the instance was paused (not counted)";

test("late timeouts never open the breaker, however many there are", async () => {
  const h = paused();
  for (let i = 0; i < 6; i++) await assert.rejects(h.g(WRITE, post), { name: "TimeoutError" });
  // Six requests, each sent once (a write is never sent again), no breaker.
  assert.equal(h.calls(), 6);
  // The harness's clock runs a minute per request, so each is said; never "open".
  assert.deepEqual(h.logs, Array(6).fill(LATE));
  h.done();
});

test("a timeout that comes on time still counts, with the same options", async () => {
  const h = paused({ onTime: true });
  await assert.rejects(h.g(READ, post));
  await assert.rejects(h.g(READ, post));
  assert.deepEqual(h.logs, ["supabase breaker: open"]);
  await assert.rejects(h.g(READ, post), CircuitOpenError);
  assert.equal(h.calls(), 2);
  h.done();
});

test("a read that timed out late goes out once more, and its answer is the caller's", async () => {
  const h = paused({ lateFirst: 1 });
  assert.equal((await h.g(READ, post)).status, 200);
  assert.equal(h.calls(), 2);
  assert.deepEqual(h.logs, [LATE]);
  // GET and HEAD read by definition.
  const h2 = paused({ lateFirst: 1 });
  assert.equal((await h2.g("https://db/rest/v1/turfs?select=id")).status, 200);
  assert.equal(h2.calls(), 2);
  h.done();
  h2.done();
});

test("only once: a second late timeout is the caller's error, and still no breaker", async () => {
  const h = paused();
  await assert.rejects(h.g(READ, post), { name: "TimeoutError" });
  assert.equal(h.calls(), 2);
  await assert.rejects(h.g(READ, post), { name: "TimeoutError" });
  await assert.rejects(h.g(READ, post), { name: "TimeoutError" });
  assert.equal(h.calls(), 6);
  assert.deepEqual(h.logs, Array(6).fill(LATE));
  h.done();
});

test("the second go counts like any request: a 5xx from it is a failure", async () => {
  const h = paused({ lateFirst: 1, status: 503 });
  assert.equal((await h.g(READ, post)).status, 503);
  assert.equal((await h.g(READ, post)).status, 503);
  assert.deepEqual(h.logs, [LATE, "supabase breaker: open"]);
  await assert.rejects(h.g(READ, post), CircuitOpenError);
  h.done();
});

test("a write, a body that is not text and a Request are never sent twice", async () => {
  for (const send of [
    (g: typeof fetch) => g(WRITE, post),
    (g: typeof fetch) => g("https://db/rest/v1/turfs", { method: "PATCH", body: "{}" }),
    (g: typeof fetch) => g(READ, { method: "POST", body: new Uint8Array([1]) }),
    (g: typeof fetch) => g(new Request(READ, post)),
  ]) {
    const h = paused({ lateFirst: 1 });
    await assert.rejects(send(h.g));
    assert.equal(h.calls(), 1);
    h.done();
  }
});

test("a probe that timed out late hands its turn back: the breaker neither closes nor starts a new period", async () => {
  let t = 0;
  let n = 0;
  const logs: string[] = [];
  const fetchImpl = ((_: RequestInfo | URL, init?: RequestInit) => {
    n++;
    if (n <= 2) return Promise.resolve(new Response("", { status: 500 }));
    if (n === 3) {
      t += 60_000;
      return new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
    }
    return Promise.resolve(new Response("", { status: 200 }));
  }) as typeof fetch;
  const g = createGuardedFetch({ fetchImpl, now: () => t, log: (m) => logs.push(m), timeoutMs: 20, threshold: 2, keepAlive: () => {} });
  const timer = setTimeout(() => {}, 5000);
  await g(WRITE, post);
  await g(WRITE, post);
  await assert.rejects(g(WRITE, post), CircuitOpenError);
  t += 30_000;
  // The probe: paused in flight, not sent again (a write).
  await assert.rejects(g(WRITE, post), { name: "TimeoutError" });
  // The next request is the probe now, at once.
  assert.equal((await g(WRITE, post)).status, 200);
  assert.deepEqual(logs, ["supabase breaker: open", LATE, "supabase breaker: closed"]);
  assert.equal(n, 4);
  clearTimeout(timer);
});

test("the late line is said once a minute, with how many there were", async () => {
  const seen: (Record<string, unknown> | undefined)[] = [];
  let t = 0;
  const fetchImpl = ((_: RequestInfo | URL, init?: RequestInit) => {
    t += 10_000;
    return new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
  }) as typeof fetch;
  const g = createGuardedFetch({ fetchImpl, now: () => t, log: (_, extra) => seen.push(extra), timeoutMs: 20, keepAlive: () => {} });
  const timer = setTimeout(() => {}, 5000);
  for (let i = 0; i < 8; i++) await assert.rejects(g(WRITE, post));
  // At 10 s (said), 20 to 60 s (five, quiet), 70 s (said: six since), 80 s (quiet).
  assert.deepEqual(seen, [
    { waitedMs: 10_000, again: false, seen: 1 },
    { waitedMs: 10_000, again: false, seen: 6 },
  ]);
  clearTimeout(timer);
});

test("every request is handed to keepAlive as a promise that never rejects", async () => {
  const h = paused({ lateFirst: 1 });
  await h.g(READ, post);
  await assert.rejects(h.g(WRITE, post).then(() => h.g(WRITE, post)).then(() => Promise.reject(new Error("done"))), { message: "done" });
  // Two goes of the read, then two writes.
  assert.equal(h.kept.length, 4);
  await Promise.all(h.kept);
  h.done();
  // A fetch that fails outright settles too.
  const kept: Promise<unknown>[] = [];
  const g = createGuardedFetch({ fetchImpl: (() => Promise.reject(new Error("no network"))) as typeof fetch, keepAlive: (p) => kept.push(p), log: () => {} });
  await assert.rejects(g(READ, post));
  await Promise.all(kept);
  assert.equal(kept.length, 1);
});

test("a keepAlive that throws, or a host without one, never fails a read", async () => {
  const g = createGuardedFetch({ fetchImpl: (async () => new Response("{}")) as typeof fetch });
  assert.equal((await g(READ, post)).status, 200);
  const key = Symbol.for("@vercel/request-context");
  const world = globalThis as unknown as Record<symbol, unknown>;
  const got: Promise<unknown>[] = [];
  try {
    world[key] = { get: () => ({ waitUntil: (p: Promise<unknown>) => got.push(p) }) };
    assert.equal((await g(READ, post)).status, 200);
    assert.equal(got.length, 1);
    world[key] = {
      get: () => {
        throw new Error("no context");
      },
    };
    assert.equal((await g(READ, post)).status, 200);
    world[key] = { get: () => undefined };
    assert.equal((await g(READ, post)).status, 200);
  } finally {
    delete world[key];
  }
});

test("what may be sent again: GET, HEAD and read-only database functions, nothing else", () => {
  assert.equal(safeToRepeat("https://db/rest/v1/turfs?select=id", "GET"), true);
  assert.equal(safeToRepeat("https://db/storage/v1/object/public/turf-photos/a.jpg", "HEAD"), true);
  assert.equal(safeToRepeat(READ, "POST"), true);
  assert.equal(safeToRepeat("https://db/rest/v1/rpc/tournament_get", "POST"), true);
  assert.equal(safeToRepeat("https://db/rest/v1/rpc/auction_get?x=1", "POST"), true);
  for (const fn of ["game_request_send", "auction_bid", "live_match_put", "ask_ai_take", "ask_begin_v2", "traffic_add", "live_view_add", "tournament_update"]) {
    assert.equal(safeToRepeat(`https://db/rest/v1/rpc/${fn}`, "POST"), false, fn);
  }
  assert.equal(safeToRepeat("https://db/rest/v1/turfs", "POST"), false);
  assert.equal(safeToRepeat("https://db/rest/v1/turfs?id=eq.1", "PATCH"), false);
  assert.equal(safeToRepeat("https://db/rest/v1/turfs?id=eq.1", "DELETE"), false);
  assert.equal(safeToRepeat("https://db/storage/v1/object/turf-photos/a.jpg", "PUT"), false);
  assert.equal(safeToRepeat("https://db/rest/v1/rpc/live_match_get_k/more", "POST"), false);
  assert.equal(safeToRepeat("not a url", "POST"), false);
});
