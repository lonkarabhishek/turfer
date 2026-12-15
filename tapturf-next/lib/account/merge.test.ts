import { test } from "node:test";
import assert from "node:assert/strict";
import {
  keepOf,
  mergeOpen,
  picksOf,
  postMerge,
  previewMerge,
  sideOf,
  type MergeSide,
} from "./merge";
import {
  dbProfile,
  googleSession,
  installNet,
  net,
  phoneToken,
  req,
  testEnv,
} from "./testkit";

// Linking two accounts of one person (lib/account/merge.ts; the database part is checked by
// scripts/sql-tests/account_merge.check.mjs). A fake network stands in for the database, Firebase and
// Supabase. Made-up people only.

testEnv();
installNet();

const json = async (res: Response) =>
  (await res.json()) as Record<string, unknown>;
const PHONE_ACC = "aaaaaaaa-0000-4000-8000-000000000001";
const GOOGLE_ACC = "bbbbbbbb-0000-4000-8000-000000000002";

const side = (
  id: string,
  way: string,
  since: string,
  over: Record<string, unknown> = {},
) => ({
  id,
  name: way === "phone" ? "Asha" : "Asha Rao",
  photo: null,
  username: way === "phone" ? null : "asha_rao",
  way,
  since,
  played: 3,
  hosted: 1,
  tournaments: 0,
  auctions: 0,
  reviews: 2,
  turfs: 0,
  ...over,
});

function start(o: { preview?: (a: Record<string, unknown>) => unknown } = {}) {
  net.reset();
  net.rpc.account_resolve = (a) =>
    dbProfile({ id: a.p_kind === "phone" ? PHONE_ACC : GOOGLE_ACC });
  net.rpc.account_merge_preview =
    o.preview ??
    ((a) => ({
      r: "ok",
      a: side(
        String(a.p_a),
        a.p_a === PHONE_ACC ? "phone" : "google",
        a.p_a === PHONE_ACC ? "2026-01-01T00:00:00Z" : "2026-06-01T00:00:00Z",
      ),
      b: side(
        String(a.p_b),
        a.p_b === PHONE_ACC ? "phone" : "google",
        a.p_b === PHONE_ACC ? "2026-01-01T00:00:00Z" : "2026-06-01T00:00:00Z",
      ),
    }));
}

test("preview: a fresh phone sign-in and a fresh Google proof show both, the older one kept, and change nothing", async () => {
  start();
  const res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: phoneToken(),
      body: { proof: googleSession() },
    }),
  );
  const body = await json(res);
  assert.equal(res.status, 200);
  assert.equal(body.keep, "mine", "the phone account is older");
  assert.equal((body.mine as MergeSide).way, "phone");
  assert.equal((body.other as MergeSide).username, "asha_rao");
  assert.equal(
    JSON.stringify(body).includes(PHONE_ACC),
    false,
    "no account id goes out",
  );
  assert.deepEqual(net.calls("account_merge_preview")[0].args, {
    p_key: "test-account-key",
    p_a: PHONE_ACC,
    p_b: GOOGLE_ACC,
  });
  assert.equal(net.calls("account_merge").length, 0);
  assert.equal(res.headers.get("cache-control"), "private, no-store");
});

test("both must be fresh: an old caller sign-in is reauth, an old proof is proof", async () => {
  start();
  let res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: phoneToken({ ageS: 3600, mintS: 3590 }),
      body: { proof: googleSession() },
    }),
  );
  assert.deepEqual([res.status, await json(res)], [403, { error: "reauth" }]);
  start();
  res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: phoneToken(),
      body: { proof: googleSession({ ageS: 3600 }) },
    }),
  );
  assert.deepEqual([res.status, await json(res)], [422, { error: "proof" }]);
  start();
  res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: googleSession({ ageS: 3600 }),
      body: { proof: phoneToken() },
    }),
  );
  assert.deepEqual([res.status, await json(res)], [403, { error: "reauth" }]);
  start();
  res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: phoneToken(),
      body: {},
    }),
  );
  assert.deepEqual([res.status, await json(res)], [400, { error: "bad" }]);
  start();
  res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: phoneToken(),
      body: { proof: "not-a-token" },
    }),
  );
  assert.deepEqual([res.status, await json(res)], [422, { error: "proof" }]);
  assert.equal(net.calls("account_merge_preview").length, 0);
});

test("two of a kind, one account, or a way in with no account: nothing to merge", async () => {
  start();
  let res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: phoneToken(),
      body: { proof: phoneToken({ phone: "+919000000002", sub: "fb-other" }) },
    }),
  );
  assert.deepEqual(
    [res.status, await json(res)],
    [409, { why: "shape", error: "not_allowed" }],
  );
  start();
  net.rpc.account_resolve = () => dbProfile({ id: PHONE_ACC });
  res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: phoneToken(),
      body: { proof: googleSession() },
    }),
  );
  assert.deepEqual(
    [res.status, await json(res)],
    [409, { why: "same", error: "not_allowed" }],
  );
  start();
  net.rpc.account_resolve = (a) =>
    a.p_kind === "phone"
      ? dbProfile({ id: PHONE_ACC })
      : { r: "new", was_used: false };
  res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: phoneToken(),
      body: { proof: googleSession() },
    }),
  );
  assert.deepEqual(
    [res.status, await json(res)],
    [409, { why: "missing", error: "not_allowed" }],
  );
  assert.equal(
    net
      .calls("account_resolve")
      .every((c) => c.args.p_create === false && c.args.p_log === false),
    true,
    "never makes or logs an account",
  );
});

test("the database's refusals are passed on by name; a database without the file is unavailable", async () => {
  for (const why of [
    "closed",
    "recent",
    "owner",
    "closing",
    "merged",
    "shape",
  ]) {
    start({ preview: () => ({ r: why }) });
    const res = await previewMerge(
      req("/api/account/merge/preview", {
        method: "POST",
        token: phoneToken(),
        body: { proof: googleSession() },
      }),
    );
    assert.deepEqual(
      [res.status, await json(res)],
      [409, { why, error: "not_allowed" }],
      why,
    );
  }
  start({
    preview: () =>
      Response.json(
        { code: "PGRST202", message: "Could not find the function" },
        { status: 404 },
      ),
  });
  const res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: phoneToken(),
      body: { proof: googleSession() },
    }),
  );
  assert.deepEqual(
    [res.status, await json(res)],
    [503, { error: "unavailable" }],
  );
});

test("merge: keeps the older account, maps the picks to accounts, answers the kept profile", async () => {
  start();
  net.rpc.account_merge = () => ({
    r: "ok",
    moved: { games: 1 },
    profile: dbProfile({ id: PHONE_ACC, r: undefined }),
  });
  const res = await postMerge(
    req("/api/account/merge", {
      method: "POST",
      token: googleSession(),
      body: {
        proof: phoneToken(),
        name: "mine",
        photo: "other",
        username: "mine",
      },
    }),
  );
  const body = await json(res);
  assert.equal(res.status, 200);
  assert.equal(
    body.kept,
    "other",
    "the caller's Google account is newer: the phone account stays",
  );
  assert.deepEqual(net.calls("account_merge")[0].args, {
    p_key: "test-account-key",
    p_keep: PHONE_ACC,
    p_absorb: GOOGLE_ACC,
    p_name_from: GOOGLE_ACC,
    p_photo_from: PHONE_ACC,
    p_username_from: GOOGLE_ACC,
  });
  assert.equal((body.profile as { id: string }).id, PHONE_ACC);
});

test("merge: picks are required and checked; the database's no is passed on", async () => {
  start();
  let res = await postMerge(
    req("/api/account/merge", {
      method: "POST",
      token: phoneToken(),
      body: {
        proof: googleSession(),
        name: "mine",
        photo: "both",
        username: "mine",
      },
    }),
  );
  assert.deepEqual([res.status, await json(res)], [400, { error: "bad" }]);
  assert.equal(net.calls("account_merge").length, 0);
  start();
  net.rpc.account_merge = () => ({ r: "recent" });
  res = await postMerge(
    req("/api/account/merge", {
      method: "POST",
      token: phoneToken(),
      body: {
        proof: googleSession(),
        name: "mine",
        photo: "mine",
        username: "other",
      },
    }),
  );
  assert.deepEqual(
    [res.status, await json(res)],
    [409, { why: "recent", error: "not_allowed" }],
  );
});

test("the pure parts", () => {
  const a = sideOf(side(PHONE_ACC, "phone", "2026-01-01T00:00:00Z"))!.side;
  const b = sideOf(side(GOOGLE_ACC, "google", "2026-06-01T00:00:00Z"))!.side;
  assert.equal(keepOf(a, b), "mine");
  assert.equal(keepOf(b, a), "other");
  assert.equal(keepOf(a, a), "mine", "a tie keeps the caller's");
  assert.equal(
    sideOf(side(PHONE_ACC, "other", "2026-01-01T00:00:00Z")),
    null,
    "only a phone or a Google side",
  );
  assert.equal(sideOf({ id: PHONE_ACC }), null);
  assert.deepEqual(
    picksOf({ name: "mine", photo: "other", username: "mine" }),
    { name: "mine", photo: "other", username: "mine" },
  );
  assert.equal(picksOf({ name: "mine", photo: "other" }), null);
});

test("self: an old sign-in made fresh by a new token of the same sign-in, never another one", async () => {
  const old = phoneToken({ ageS: 3600, mintS: 3590 });
  start();
  let res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: old,
      body: { proof: googleSession(), self: phoneToken() },
    }),
  );
  assert.equal(
    res.status,
    200,
    "the same number and Firebase user, signed in just now",
  );
  start();
  res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: old,
      body: {
        proof: googleSession(),
        self: phoneToken({ phone: "+919000000009", sub: "fb-someone" }),
      },
    }),
  );
  assert.deepEqual(
    [res.status, await json(res)],
    [422, { error: "proof" }],
    "another number is not this sign-in",
  );
  start();
  res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: old,
      body: {
        proof: googleSession(),
        self: phoneToken({ ageS: 3600, mintS: 3590 }),
      },
    }),
  );
  assert.deepEqual(
    [res.status, await json(res)],
    [403, { error: "reauth" }],
    "an old self is no better",
  );
  start();
  res = await previewMerge(
    req("/api/account/merge/preview", {
      method: "POST",
      token: googleSession({ ageS: 3600 }),
      body: { proof: phoneToken(), self: googleSession() },
    }),
  );
  assert.equal(
    res.status,
    200,
    "a Google caller: a new Google sign-in of the same user",
  );
  assert.equal(net.calls("account_merge").length, 0);
});

test("open: what the database says for the caller's own account; no file or no account is not open", async () => {
  start();
  net.rpc.account_merge_open = () => ({ r: "ok", open: true });
  let res = await mergeOpen(
    req("/api/account/merge/preview", {
      token: phoneToken({ ageS: 3600, mintS: 3590 }),
    }),
  );
  assert.deepEqual(
    [res.status, await json(res)],
    [200, { open: true }],
    "an old sign-in may ask",
  );
  assert.deepEqual(net.calls("account_merge_open")[0].args, {
    p_key: "test-account-key",
    p_id: PHONE_ACC,
  });
  start();
  net.rpc.account_merge_open = () =>
    Response.json(
      { code: "PGRST202", message: "Could not find the function" },
      { status: 404 },
    );
  res = await mergeOpen(
    req("/api/account/merge/preview", { token: phoneToken() }),
  );
  assert.deepEqual([res.status, await json(res)], [200, { open: false }]);
  start();
  net.rpc.account_resolve = () => ({ r: "new", was_used: false });
  res = await mergeOpen(
    req("/api/account/merge/preview", { token: phoneToken() }),
  );
  assert.deepEqual([res.status, await json(res)], [200, { open: false }]);
  assert.equal(net.calls("account_merge_open").length, 0);
  res = await mergeOpen(req("/api/account/merge/preview", {}));
  assert.equal(res.status, 401);
});
