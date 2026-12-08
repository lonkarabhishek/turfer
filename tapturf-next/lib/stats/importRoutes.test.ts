// Run with: npm run test:stats
import { test } from "node:test";
import assert from "node:assert/strict";
import { readImportedNumbers } from "./imported";
import { SHOT_MAX_BYTES, deleteImport, postImportRead, putImport, readShotsBody, type ImportDeps } from "./importRoutes";
import { getStats } from "./routes";

const NUMBERS = { m: 120, i: 104, no: 18, r: 2456, hs: 98, hsno: true, w: 88 };
const LINK = "https://cricheroes.com/player-profile/6610560/asha-rao";
const SHOT = { media: "image/jpeg", data: "A".repeat(400) };

function deps(over: Partial<ImportDeps> = {}): { deps: ImportDeps; calls: unknown[][] } {
  const calls: unknown[][] = [];
  return {
    calls,
    deps: {
      who: async (_r, kind) => (calls.push(["who", kind]), { userId: "me" }),
      save: async (...a) => (calls.push(["save", ...a]), "ok"),
      clear: async (id) => (calls.push(["clear", id]), "ok"),
      note: async (id) => (calls.push(["note", id]), "ok"),
      ready: () => true,
      shots: async (s) => (calls.push(["shots", s.length]), { ok: { m: 12, r: 300, hsno: false } }),
      ...over,
    },
  };
}
const req = (method: string, body?: unknown) => new Request("https://www.tapturf.in/api/me/stats/import", { method, ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }) });
const signedOut: Partial<ImportDeps> = { who: async () => ({ reply: Response.json({ error: "sign_in" }, { status: 401 }) }) };

test("PUT: saves the caller's own set, the link read out of whatever was pasted", async () => {
  const d = deps();
  const res = await putImport(req("PUT", { numbers: { ...NUMBERS, extra: 1 }, link: `My profile ${LINK}/stats on CricHeroes`, method: "screenshot", agree: true, userId: "someone-else" }), d.deps);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(await res.json(), { ok: true, link: LINK });
  assert.deepEqual(d.calls, [["who", "write"], ["save", "me", LINK, readImportedNumbers(NUMBERS), "screenshot"]]);
  // No link is fine, and a method that is not one of the two is typed.
  const plain = deps();
  assert.deepEqual(await (await putImport(req("PUT", { numbers: NUMBERS, link: "  ", method: "magic", agree: true }), plain.deps)).json(), { ok: true, link: null });
  assert.deepEqual(plain.calls[1], ["save", "me", null, readImportedNumbers(NUMBERS), "typed"]);
});

test("PUT: refusals, each before anything is saved", async () => {
  const cases: [unknown, number, object][] = [
    ["not json", 400, { error: "bad" }],
    [[], 400, { error: "bad" }],
    [{ numbers: NUMBERS, agree: false }, 400, { error: "agree" }],
    [{ numbers: NUMBERS }, 400, { error: "agree" }],
    [{ numbers: { r: 100 }, agree: true }, 400, { error: "bad" }],
    [{ numbers: { m: 10, i: 11 }, agree: true }, 400, { error: "bad", message: "Innings can't be more than matches." }],
    [{ numbers: NUMBERS, link: "https://example.com/me", agree: true }, 400, { error: "link" }],
    [{ numbers: NUMBERS, link: "https://cricheroes.com/team-profile/1/x", agree: true }, 400, { error: "link" }],
    [JSON.stringify({ numbers: NUMBERS, agree: true, pad: "x".repeat(5000) }), 400, { error: "bad" }],
  ];
  for (const [body, status, want] of cases) {
    const d = deps();
    const res = await putImport(req("PUT", body), d.deps);
    assert.deepEqual([res.status, await res.json()], [status, want]);
    assert.deepEqual(d.calls, [["who", "write"]]);
  }
  const answers: ["limit" | "bad" | "none" | "unavailable", number, string][] = [["limit", 429, "limit"], ["bad", 400, "bad"], ["none", 503, "unavailable"], ["unavailable", 503, "unavailable"]];
  for (const [r, status, error] of answers) {
    const res = await putImport(req("PUT", { numbers: NUMBERS, agree: true }), deps({ save: async () => r }).deps);
    assert.deepEqual([res.status, await res.json()], [status, { error }]);
  }
  const thrown = await putImport(req("PUT", { numbers: NUMBERS, agree: true }), deps({ save: async () => Promise.reject(new Error("down")) }).deps);
  assert.equal(thrown.status, 503);
  const out = deps(signedOut);
  assert.equal((await putImport(req("PUT", { numbers: NUMBERS, agree: true }), out.deps)).status, 401);
  assert.deepEqual(out.calls, []);
});

test("DELETE: takes the caller's own set off; none to take off is still fine", async () => {
  const d = deps();
  assert.deepEqual(await (await deleteImport(req("DELETE"), d.deps)).json(), { ok: true });
  assert.deepEqual(d.calls, [["who", "write"], ["clear", "me"]]);
  assert.equal((await deleteImport(req("DELETE"), deps({ clear: async () => "none" }).deps)).status, 200);
  assert.equal((await deleteImport(req("DELETE"), deps({ clear: async () => "unavailable" }).deps)).status, 503);
  assert.equal((await deleteImport(req("DELETE"), deps(signedOut).deps)).status, 401);
});

test("reading screenshots: counted first, nothing saved", async () => {
  const d = deps();
  const res = await postImportRead(req("POST", { shots: [SHOT, SHOT] }), d.deps);
  assert.deepEqual([res.status, await res.json()], [200, { numbers: { m: 12, r: 300, hsno: false } }]);
  assert.deepEqual(d.calls, [["who", "write"], ["note", "me"], ["shots", 2]], "the day's count is taken before the pictures are read, and nothing is saved");
  // A body that is not screenshots costs no read.
  for (const body of [{}, { shots: [] }, { shots: [SHOT, SHOT, SHOT, SHOT] }, { shots: [{ ...SHOT, media: "image/gif" }] }, { shots: [{ ...SHOT, data: "not base64!!" }] }, { shots: [{ ...SHOT, data: "AAAA" }] }, "x"]) {
    const bad = deps();
    assert.equal((await postImportRead(req("POST", body), bad.deps)).status, 400);
    assert.deepEqual(bad.calls, [["who", "write"]]);
  }
  // Past the day's reads: no picture is read.
  const limit = deps({ note: async () => "limit" });
  assert.deepEqual([(await postImportRead(req("POST", { shots: [SHOT] }), limit.deps)).status, limit.calls.length], [429, 1]);
  // The reader not set up: said before a read is counted.
  const off = deps({ ready: () => false });
  assert.deepEqual([(await postImportRead(req("POST", { shots: [SHOT] }), off.deps)).status, off.calls.length], [503, 1]);
  assert.equal((await postImportRead(req("POST", { shots: [SHOT] }), deps({ note: async () => "unavailable" }).deps)).status, 503);
  for (const [answer, status, error] of [[{ nothing: true }, 422, "nothing"], [{ unreadable: true }, 422, "unreadable"], [{ down: true }, 503, "unavailable"]] as const) {
    const r = await postImportRead(req("POST", { shots: [SHOT] }), deps({ shots: async () => answer }).deps);
    assert.deepEqual([r.status, await r.json()], [status, { error }]);
  }
  assert.equal((await postImportRead(req("POST", { shots: [SHOT] }), deps({ shots: async () => Promise.reject(new Error("down")) }).deps)).status, 503);
  assert.equal((await postImportRead(req("POST", { shots: [SHOT] }), deps(signedOut).deps)).status, 401);
});

test("a screenshot is one of three picture types, base64, within the size", () => {
  assert.deepEqual(readShotsBody({ shots: [SHOT] }), [SHOT]);
  assert.equal(readShotsBody({ shots: [{ media: "image/png", data: "A".repeat(Math.ceil((SHOT_MAX_BYTES * 4) / 3) + 8) }] }), null, "too big");
  assert.equal(readShotsBody(null), null);
});

test("GET /api/me/stats carries the set beside the matches, and leaves it out when it can't be said", async () => {
  const who = async () => ({ userId: "me" });
  const set = { source: "cricheroes" as const, link: LINK, method: "typed" as const, on: "2026-12-08", n: readImportedNumbers(NUMBERS)! };
  const base = { who, rows: async () => [], hide: async () => "ok" as const };
  const get = () => new Request("https://www.tapturf.in/api/me/stats");
  assert.deepEqual(await (await getStats(get(), { ...base, imported: async () => set })).json(), { rows: [], imported: set });
  assert.deepEqual(await (await getStats(get(), { ...base, imported: async () => null })).json(), { rows: [], imported: null });
  assert.deepEqual(await (await getStats(get(), { ...base, imported: async () => undefined })).json(), { rows: [] });
  assert.deepEqual(await (await getStats(get(), { ...base, imported: async () => Promise.reject(new Error("down")) })).json(), { rows: [] });
  assert.deepEqual(await (await getStats(get(), base)).json(), { rows: [] });
});
