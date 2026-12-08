// Run with: npm run test:stats
import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_NUMBERS, type StatRow } from "./career";
import { getStats, postStats, readHideBody, type StatsDeps } from "./routes";

const ROW: StatRow = { ...NO_NUMBERS, code: "abcdefghijkl", match: "m1", on: "2026-12-05", team: "Titans", vs: "Strikers", res: "w", hidden: false };

function deps(over: Partial<StatsDeps> = {}): { deps: StatsDeps; calls: unknown[][] } {
  const calls: unknown[][] = [];
  return {
    calls,
    deps: {
      who: async (_req, kind) => {
        calls.push(["who", kind]);
        return { userId: "me" };
      },
      rows: async (id) => {
        calls.push(["rows", id]);
        return [ROW];
      },
      hide: async (...a) => {
        calls.push(["hide", ...a]);
        return "ok";
      },
      ...over,
    },
  };
}

const post = (body: unknown) => new Request("https://www.tapturf.in/api/me/stats", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
const get = () => new Request("https://www.tapturf.in/api/me/stats");

test("GET: the caller's own rows, never kept by a cache", async () => {
  const d = deps();
  const res = await getStats(get(), d.deps);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(await res.json(), { rows: [ROW] });
  assert.deepEqual(d.calls, [["who", "read"], ["rows", "me"]]);
});

test("GET: signed out gets the caller check's own reply; no read", async () => {
  const d = deps({ who: async () => ({ reply: Response.json({ error: "login" }, { status: 401 }) }) });
  const res = await getStats(get(), d.deps);
  assert.equal(res.status, 401);
  assert.deepEqual(d.calls, []);
});

test("GET: stats not available is a plain null, not an error", async () => {
  assert.deepEqual(await (await getStats(get(), deps({ rows: async () => null }).deps)).json(), { rows: null });
  const thrown = await getStats(
    get(),
    deps({
      rows: async () => {
        throw new Error("down");
      },
    }).deps,
  );
  assert.equal(thrown.status, 200);
  assert.deepEqual(await thrown.json(), { rows: null });
});

test("POST: takes one of the caller's matches out, or counts it again", async () => {
  const d = deps();
  const res = await postStats(post({ code: "abcdefghijkl", match: "m1", hide: true }), d.deps);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.deepEqual(d.calls, [["who", "write"], ["hide", "me", "abcdefghijkl", "m1", true]]);
  const back = deps();
  await postStats(post({ code: "abcdefghijkl", match: "m1", hide: false, userId: "someone-else" }), back.deps);
  assert.deepEqual(back.calls[1], ["hide", "me", "abcdefghijkl", "m1", false], "the account is the caller's, whatever the body says");
});

test("POST: refusals", async () => {
  for (const body of [{}, { code: "NOPE", match: "m1", hide: true }, { code: "abcdefghijkl", match: "bad id!", hide: true }, { code: "abcdefghijkl", match: "m1", hide: "yes" }, "not json", JSON.stringify({ code: "abcdefghijkl", match: "m1", hide: true, pad: "x".repeat(400) })]) {
    const d = deps();
    const res = await postStats(post(body), d.deps);
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: "bad" });
    assert.deepEqual(d.calls, [["who", "write"]], "nothing is asked of the database");
  }
  const none = await postStats(post({ code: "abcdefghijkl", match: "m1", hide: true }), deps({ hide: async () => "none" }).deps);
  assert.deepEqual([none.status, await none.json()], [404, { error: "none" }]);
  const down = await postStats(post({ code: "abcdefghijkl", match: "m1", hide: true }), deps({ hide: async () => "unavailable" }).deps);
  assert.deepEqual([down.status, await down.json()], [503, { error: "unavailable" }]);
  const thrown = await postStats(
    post({ code: "abcdefghijkl", match: "m1", hide: true }),
    deps({
      hide: async () => {
        throw new Error("down");
      },
    }).deps,
  );
  assert.equal(thrown.status, 503);
  const out = await postStats(post({ code: "abcdefghijkl", match: "m1", hide: true }), deps({ who: async () => ({ reply: Response.json({ error: "login" }, { status: 401 }) }) }).deps);
  assert.equal(out.status, 401);
});

test("a hide body is a live code, a match id and a real yes or no", () => {
  assert.deepEqual(readHideBody({ code: "abcdefghijkl", match: "M1x", hide: false, more: 1 }), { code: "abcdefghijkl", match: "M1x", hide: false });
  for (const bad of [null, [], "x", { code: "abcdefghijkl", match: "", hide: true }, { code: "abcdefghijk", match: "m1", hide: true }, { code: "abcdefghijkl", match: "m1" }]) assert.equal(readHideBody(bad), null);
});
