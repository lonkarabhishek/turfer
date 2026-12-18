import { test } from "node:test";
import assert from "node:assert/strict";
import { appLinkGoogle } from "./linkRoutes";
import {
  dbProfile,
  googleSession,
  installNet,
  net,
  phoneToken,
  req,
  testEnv,
} from "./testkit";

// Adding Google or Apple to a phone account from the app (POST /api/account/link/google/app): the website's three
// steps in one request, with both sign-ins checked fresh. A fake network stands in for the database, Firebase and
// Supabase. Made-up people only.

testEnv();
installNet();

const json = async (res: Response) =>
  (await res.json()) as Record<string, unknown>;
const PATH = "/api/account/link/google/app";
const start = () => {
  net.reset();
  net.rpc.account_link_start = () => ({
    r: "ok",
    expires_at: "2026-12-15T12:00:00Z",
  });
  net.rpc.account_link_attach = () => ({ r: "ok" });
  net.rpc.account_link_google = () =>
    dbProfile({ google_email: "shaik.test@example.com" });
};

test("a fresh phone sign-in and a fresh Google sign-in: start, attach, link, in that order, with one attempt", async () => {
  start();
  const res = await appLinkGoogle(
    req(PATH, {
      method: "POST",
      token: phoneToken(),
      body: { google: googleSession() },
    }),
  );
  assert.equal(res.status, 200);
  assert.equal(
    ((await json(res)).profile as { id?: string }).id,
    "acc-1",
  );
  const steps = net.rpcCalls
    .map((c) => c.fn)
    .filter((f) => f.startsWith("account_link_"));
  assert.deepEqual(steps, [
    "account_link_start",
    "account_link_attach",
    "account_link_google",
  ]);
  const hash = net.calls("account_link_start")[0].args.p_secret_hash;
  assert.equal(
    net.calls("account_link_attach")[0].args.p_secret_hash,
    hash,
    "the same attempt throughout",
  );
  assert.equal(
    net.calls("account_link_attach")[0].args.p_auth_uid,
    "11111111-2222-3333-4444-555555555555",
  );
});

test("both must be fresh; the Google token must be a Google or Apple sign-in", async () => {
  start();
  let res = await appLinkGoogle(
    req(PATH, {
      method: "POST",
      token: phoneToken({ ageS: 3600, mintS: 3590 }),
      body: { google: googleSession() },
    }),
  );
  assert.deepEqual([res.status, await json(res)], [403, { error: "reauth" }]);
  start();
  res = await appLinkGoogle(
    req(PATH, {
      method: "POST",
      token: phoneToken(),
      body: { google: googleSession({ ageS: 3600 }) },
    }),
  );
  assert.deepEqual([res.status, await json(res)], [422, { error: "proof" }]);
  start();
  res = await appLinkGoogle(
    req(PATH, {
      method: "POST",
      token: phoneToken(),
      body: { google: phoneToken() },
    }),
  );
  assert.deepEqual(
    [res.status, await json(res)],
    [422, { error: "proof" }],
    "a phone token is not a Google sign-in",
  );
  start();
  res = await appLinkGoogle(
    req(PATH, {
      method: "POST",
      token: googleSession(),
      body: { google: googleSession() },
    }),
  );
  assert.deepEqual(
    [res.status, await json(res)],
    [400, { error: "bad" }],
    "only from a phone sign-in",
  );
  assert.equal(net.calls("account_link_start").length, 0, "nothing started");
});

test("a Google account with a used TapTurf account of its own is refused, and the attempt ended", async () => {
  start();
  net.rpc.account_link_attach = () => ({
    r: "has_account",
    other_empty: false,
    other_made_on: "2026-09-01",
  });
  const res = await appLinkGoogle(
    req(PATH, {
      method: "POST",
      token: phoneToken(),
      body: { google: googleSession() },
    }),
  );
  assert.deepEqual(
    [res.status, await json(res)],
    [
      409,
      { otherEmpty: false, otherMadeOn: "2026-09-01", error: "has_account" },
    ],
  );
  assert.equal(net.calls("account_link_google").length, 0, "no link made");
  assert.equal(net.calls("account_link_cancel").length, 1, "the attempt ended");
});
