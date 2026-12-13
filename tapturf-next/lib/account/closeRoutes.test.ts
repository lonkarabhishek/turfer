import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CLOSE_COPY, CLOSE_DAYS, dueDay, effectLines, errorLine, toClosing, toDue, toEffects } from "./close";
import { deleteDeletion, getDeletion, postDeletion } from "./closeRoutes";
import { closingOf, resetClosingMemo } from "./closeServer";
import { getMe, postMe } from "./meRoutes";
import { dbProfile, googleSession, installNet, net, phoneToken, req, SUB, testEnv } from "./testkit";
import { bannedCopy } from "../seo/defaults";

// Deleting your own account (the site owner, 13 Dec 2026: "Can you also enable Account Deletion on the website?
// Which we can use in our app as well?"): the routes, the words, and what the sign-in is told (npm run
// test:account). A fake network stands in for the database, Firebase and Supabase. Made-up people only.

testEnv();
installNet();

const json = async (res: Response) => (await res.json()) as Record<string, unknown>;
const KEY = "test-account-key";
const noFunction = () => Response.json({ code: "PGRST202", message: "Could not find the function" }, { status: 404 });
const DUE = "2026-12-20T08:00:00.000Z";
const PATH = "/api/account/deletion";
const wait = () => new Promise((r) => setTimeout(r, 20));
const start = () => {
  net.reset();
  resetClosingMemo();
  net.rpc.account_resolve = () => dbProfile({ name: "Asha Rao", username: "asha" });
};

test("GET says what deleting would do, for the account the sign-in opens, and changes nothing", async () => {
  start();
  net.rpc.account_close_check = () => ({ r: "ok", can: true, state: "none", due: null, plan: { games: 2, told: 5, repeats: 1, joined: 0, turfs: 1, tournaments: 0, auctions: 3 } });
  const res = await getDeletion(req(PATH, { token: phoneToken() }));
  assert.deepEqual([res.status, await json(res)], [200, { state: "none", can: true, effects: { games: 2, told: 5, repeats: 1, joined: 0, turfs: 1, tournaments: 0, auctions: 3 } }]);
  assert.equal(res.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(net.calls("account_close_check")[0].args, { p_key: KEY, p_user_id: "acc-1" });
  assert.deepEqual(net.rpcCalls.map((c) => c.fn).filter((f) => f.startsWith("account_close")), ["account_close_check"]);
});

test("GET: an account that already waits is told its date; a team account that it cannot be deleted here", async () => {
  start();
  net.rpc.account_close_check = () => ({ r: "ok", can: true, state: "waiting", due: "2026-12-20T13:30:00+05:30", plan: {} });
  let res = await getDeletion(req(PATH, { token: phoneToken() }));
  assert.deepEqual([res.status, await json(res)], [200, { state: "waiting", due: DUE }]);
  start();
  net.rpc.account_close_check = () => ({ r: "ok", can: false, why: "team", state: "none" });
  res = await getDeletion(req(PATH, { token: phoneToken() }));
  assert.deepEqual([res.status, await json(res)], [200, { state: "none", can: false, why: "team" }]);
});

test("no sign-in, no answer: every method wants the Bearer token", async () => {
  for (const [fn, method] of [[getDeletion, "GET"], [postDeletion, "POST"], [deleteDeletion, "DELETE"]] as const) {
    start();
    const res = await fn(req(PATH, { method, body: method === "POST" ? {} : undefined }));
    assert.deepEqual([res.status, await json(res)], [401, { error: "sign_in" }], method);
    assert.equal(net.rpcCalls.length, 0, `${method}: the database is not asked`);
  }
});

test("POST asks for the verified account, says where from, and answers the date", async () => {
  start();
  net.rpc.account_close_request = () => ({ r: "ok", state: "waiting", due: DUE, off: 2 });
  const removed: string[] = [];
  const token = phoneToken();
  const res = await postDeletion(req(PATH, { method: "POST", token, body: { via: "app", user: "someone-else" } }), { removeFirebase: async (t) => (removed.push(t), true) });
  assert.deepEqual([res.status, await json(res)], [200, { state: "waiting", due: DUE, calledOff: 2 }]);
  assert.deepEqual(net.calls("account_close_request")[0].args, { p_key: KEY, p_user_id: "acc-1", p_via: "app" }, "never an account the request names");
  await wait();
  // After the reply: the phone sign-in's own record at Firebase is removed with its own token, and nothing is left to note.
  assert.deepEqual(removed, [token]);
  assert.deepEqual(net.calls("account_close_note")[0].args, { p_key: KEY, p_user_id: "acc-1", p_fb: null });
});

test("POST: a Firebase record that could not be removed is noted for the team, by its id there", async () => {
  start();
  net.rpc.account_close_request = () => ({ r: "ok", state: "waiting", due: DUE, off: 0 });
  const res = await postDeletion(req(PATH, { method: "POST", token: phoneToken(), body: {} }), { removeFirebase: async () => false });
  assert.deepEqual([res.status, await json(res)], [200, { state: "waiting", due: DUE, calledOff: 0 }]);
  assert.equal(net.calls("account_close_request")[0].args.p_via, "web", "the website unless the app says so");
  await wait();
  assert.deepEqual(net.calls("account_close_note")[0].args, { p_key: KEY, p_user_id: "acc-1", p_fb: SUB });
});

test("POST from a Google sign-in ends its sessions everywhere, and touches no Firebase record", async () => {
  start();
  net.rpc.account_close_request = () => ({ r: "ok", state: "waiting", due: DUE, off: 0 });
  const ended: string[] = [];
  let firebase = 0;
  const token = googleSession();
  const res = await postDeletion(req(PATH, { method: "POST", token, body: {} }), { endSessions: async (t) => void ended.push(t), removeFirebase: async () => (firebase++, true) });
  assert.equal(res.status, 200);
  await wait();
  assert.deepEqual([ended, firebase, net.calls("account_close_note").length], [[token], 0, 0]);
});

test("POST refusals: a team account, a database from before the file, a database that is down", async () => {
  for (const [answer, status, error] of [
    [() => ({ r: "team" }), 409, "team"],
    [() => ({ r: "bad" }), 400, "bad"],
    [noFunction, 503, "off"],
    [() => ({ r: "unavailable" }), 503, "unavailable"],
    [() => new Response("upstream", { status: 502 }), 503, "unavailable"],
    [() => ({ r: "ok", state: "waiting", due: "soon" }), 503, "unavailable"],
  ] as const) {
    start();
    net.rpc.account_close_request = answer;
    let side = 0;
    const res = await postDeletion(req(PATH, { method: "POST", token: phoneToken(), body: {} }), { removeFirebase: async () => (side++, true) });
    assert.deepEqual([res.status, await json(res)], [status, { error }]);
    await wait();
    assert.equal(side, 0, `${error}: no sign-in record is touched when nothing was asked`);
  }
  start();
  const res = await postDeletion(new Request("http://localhost:3000" + PATH, { method: "POST", headers: { authorization: `Bearer ${phoneToken()}`, "x-forwarded-for": "10.9.9.9" }, body: "[1]" }));
  assert.deepEqual([res.status, await json(res)], [400, { error: "bad" }]);
  assert.equal(net.calls("account_close_request").length, 0);
});

test("DELETE keeps the account; keeping when nothing waits answers the same, kept false", async () => {
  start();
  net.rpc.account_close_keep = () => ({ r: "ok", state: "none", was: true });
  let res = await deleteDeletion(req(PATH, { method: "DELETE", token: phoneToken() }));
  assert.deepEqual([res.status, await json(res)], [200, { state: "none", kept: true }]);
  assert.deepEqual(net.calls("account_close_keep")[0].args, { p_key: KEY, p_user_id: "acc-1" });
  start();
  net.rpc.account_close_keep = () => ({ r: "ok", state: "none", was: false });
  res = await deleteDeletion(req(PATH, { method: "DELETE", token: phoneToken() }));
  assert.deepEqual([res.status, await json(res)], [200, { state: "none", kept: false }]);
  start();
  net.rpc.account_close_keep = noFunction;
  res = await deleteDeletion(req(PATH, { method: "DELETE", token: phoneToken() }));
  assert.deepEqual([res.status, await json(res)], [503, { error: "off" }]);
});

test("the sign-in is told while an account waits: GET and POST /api/account/me carry closing", async () => {
  start();
  net.rpc.account_close_state = () => ({ r: "ok", state: "waiting", due: DUE });
  let res = await getMe(req("/api/account/me", { token: phoneToken() }));
  let body = await json(res);
  assert.deepEqual([res.status, body.closing], [200, { due: DUE }]);
  res = await postMe(req("/api/account/me", { method: "POST", token: phoneToken(), body: {} }));
  body = await json(res);
  assert.deepEqual([res.status, body.closing], [200, { due: DUE }]);
  // A waiting answer is never remembered: both reads asked.
  assert.equal(net.calls("account_close_state").length, 2);
  // Nothing waits: the reply is the profile alone, exactly as before.
  start();
  net.rpc.account_close_state = () => ({ r: "ok", state: "none" });
  res = await getMe(req("/api/account/me", { token: phoneToken() }));
  body = await json(res);
  assert.deepEqual([res.status, Object.keys(body)], [200, ["profile"]]);
});

test("the usual answer is remembered for a minute per account; a database without the function is left alone for ten", async () => {
  start();
  net.rpc.account_close_state = () => ({ r: "ok", state: "none" });
  const t = 1_800_000_000_000;
  assert.equal(await closingOf("acc-1", t), null);
  assert.equal(await closingOf("acc-1", t + 59_000), null);
  assert.equal(net.calls("account_close_state").length, 1, "asked once in the minute");
  assert.equal(await closingOf("acc-2", t + 1), null);
  assert.equal(net.calls("account_close_state").length, 2, "another account is its own question");
  await closingOf("acc-1", t + 61_000);
  assert.equal(net.calls("account_close_state").length, 3, "and again after it");
  // Asking to be deleted forgets that "no" on this instance, so the very next read sees it.
  net.rpc.account_close_request = () => ({ r: "ok", state: "waiting", due: DUE, off: 0 });
  await postDeletion(req(PATH, { method: "POST", token: phoneToken(), body: {} }), { removeFirebase: async () => true });
  net.rpc.account_close_state = () => ({ r: "ok", state: "waiting", due: DUE });
  assert.deepEqual(await closingOf("acc-1", t + 62_000), { due: DUE });
  // A database from before the file.
  start();
  net.rpc.account_close_state = noFunction;
  assert.equal(await closingOf("acc-1", t), null);
  assert.equal(await closingOf("acc-9", t + 9 * 60_000), null);
  assert.equal(net.calls("account_close_state").length, 1, "not asked again for ten minutes, for anybody");
  await closingOf("acc-9", t + 11 * 60_000);
  assert.equal(net.calls("account_close_state").length, 2);
  // A database that is down is no answer, and is asked again next time; the profile read is never failed by it.
  start();
  net.rpc.account_close_state = () => new Response("upstream", { status: 502 });
  const res = await getMe(req("/api/account/me", { token: phoneToken() }));
  assert.deepEqual([res.status, Object.keys(await json(res))], [200, ["profile"]]);
  await closingOf("acc-1", t);
  assert.equal(net.calls("account_close_state").length, 2);
});

test("the words: plain, true of the account, and by the house rules", () => {
  const all = [...Object.values(CLOSE_COPY), ...effectLines({ games: 2, told: 3, repeats: 2, joined: 1, turfs: 1, tournaments: 1, auctions: 0 }), errorLine("team"), errorLine("off"), errorLine("slow"), errorLine(null)];
  for (const s of all) {
    assert.equal(bannedCopy(s), null, s);
    assert.ok(!/[—–]/.test(s), s);
  }
  assert.equal(CLOSE_DAYS, 7);
  assert.match(CLOSE_COPY.lead, /7 days/);
  assert.deepEqual(effectLines({ games: 0, told: 0, repeats: 0, joined: 0, turfs: 0, tournaments: 0, auctions: 0 }), [], "an account with nothing to call off is told nothing extra");
  assert.deepEqual(effectLines({ games: 1, told: 0, repeats: 1, joined: 0, turfs: 0, tournaments: 0, auctions: 0 }), ["1 game you host will be called off now.", "Your repeat game stops now."]);
  assert.deepEqual(effectLines({ games: 2, told: 1, repeats: 0, joined: 2, turfs: 2, tournaments: 0, auctions: 1 }), [
    "2 games you host will be called off now, and 1 player will be told.",
    "You stay in the 2 games you joined until your account is erased. Tell the host if you won't play.",
    "Your access to the 2 turfs you run on myTapturf ends when your account is erased. The listing stays.",
    CLOSE_COPY.events,
  ]);
  // The date is India's day, whatever the clock of the device.
  assert.equal(dueDay("2026-12-19T18:45:00.000Z", new Date("2026-12-13T00:00:00Z")), "Sun 20 Dec");
  assert.equal(dueDay("2027-01-02T08:00:00.000Z", new Date("2026-12-28T00:00:00Z")), "Sat 2 Jan 2027");
  assert.equal(dueDay("nonsense"), "");
  assert.deepEqual([toDue("2026-12-20T13:30:00+05:30"), toDue("soon"), toDue(5), toClosing({ due: DUE }), toClosing({}), toClosing(null)], [DUE, null, null, { due: DUE }, null, null]);
  assert.deepEqual(toEffects({ games: "2", told: -1, repeats: 1.9, turfs: 1e9 }), { games: 0, told: 0, repeats: 1, joined: 0, turfs: 100_000, tournaments: 0, auctions: 0 });
});

test("the 7 days are the database's own number, and the routes are the ones the notes name", () => {
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20270111_account_close.sql"), "utf8");
  assert.match(sql, new RegExp(`interval '${CLOSE_DAYS} days'`));
  const route = fs.readFileSync(path.join(process.cwd(), "app/api/account/deletion/route.ts"), "utf8");
  for (const m of ["GET", "POST", "DELETE"]) assert.match(route, new RegExp(`export function ${m}\\(`));
});
