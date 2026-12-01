import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { FUNNEL_COPY, FUNNEL_ORDER, RATE_MIN, funnelRows, shareOf, toTossFunnel, windowLine } from "./funnel";
import { STEPS_PER_NET, parseStep, postFunnel } from "./funnelRoute";
import { FUNNEL_STEPS } from "./tossMatch";
import { installNet, net, phoneToken, req, testEnv } from "../account/testkit";

testEnv();
installNet();

// The toss funnel: the admin's table, and POST /api/tools/funnel.

const answer = { days: 30, since: "2026-11-02", today: "2026-12-01", totals: { toss: 400, share: 48, tool: 20, scorer: 31, signup: 2, match: 12, game: 0 }, daily: [{ day: "2026-12-01", toss: 40, share: 5, tool: 1, scorer: 3, signup: 0, match: 2, game: 0 }, { day: "x" }, 5] };

test("the admin's table: each step's count and its share of the tosses", () => {
  const f = toTossFunnel(answer);
  assert.ok(f);
  assert.equal(f.daily.length, 1, "a row that is no day is left out");
  assert.equal(windowLine(f), "Last 30 days, 2 Nov to 1 Dec");
  assert.deepEqual(funnelRows(f.totals).map((r) => [r.step, r.n, r.share]), [["toss", 400, null], ["share", 48, "12%"], ["tool", 20, "5%"], ["scorer", 31, "7.8%"], ["match", 12, "3%"], ["signup", 2, "0.5%"], ["game", 0, "0%"]]);
  assert.equal(shareOf(3, RATE_MIN - 1), null, "too few tosses for a percentage");
  assert.equal(shareOf(3, RATE_MIN), "15%");
  for (const bad of [null, [], "x", { since: "2026-11-02", today: "soon", daily: [] }, { since: "2026-11-02", today: "2026-12-01" }]) assert.equal(toTossFunnel(bad), null);
  assert.deepEqual(toTossFunnel({ since: "2026-11-02", today: "2026-12-01", daily: [], totals: { toss: -3, share: "9" } })?.totals, { toss: 0, share: 0, tool: 0, scorer: 0, signup: 0, match: 0, game: 0 });
  // Every step has its words, and the page says what the numbers cannot.
  assert.deepEqual([...FUNNEL_ORDER].sort(), [...FUNNEL_STEPS].sort());
  assert.match(FUNNEL_COPY.limits, /counts of tosses, not of people/);
  for (const w of [FUNNEL_COPY.heading, FUNNEL_COPY.sub, FUNNEL_COPY.limits, ...Object.values(FUNNEL_COPY.steps)]) assert.doesNotMatch(w, /\bbook|customers?\b|[—–]/i);
});

test("the steps are the database's own, and a row is a number per step per day and nothing else", () => {
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261209_toss_funnel.sql"), "utf8");
  const list = `(${FUNNEL_STEPS.map((s) => `'${s}'`).join(", ")})`;
  assert.equal(sql.split(`step in ${list}`).length - 1 + (sql.split(`p_step not in ${list}`).length - 1), 2, "the table's check and the function's");
  const from = sql.indexOf("create table if not exists private.toss_funnel_days (");
  const table = sql.slice(from, sql.indexOf("\n);", from));
  assert.deepEqual([...table.matchAll(/^  (?!primary)(\w+) /gm)].map((m) => m[1]), ["day", "step", "n"]);
});

const PHONE_UA = "Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
const page = { "user-agent": PHONE_UA, "sec-fetch-site": "same-origin" };
const post = (b: unknown, o: { headers?: Record<string, string>; token?: string; limit?: (net: string) => boolean } = {}) =>
  postFunnel(req("/api/tools/funnel", { method: "POST", body: b, token: o.token, headers: { ...page, ...o.headers } }), { limit: o.limit });
function reset(a: unknown = { r: "ok" }) {
  net.reset();
  net.rpc.toss_funnel_add = () => a;
}
const added = () => net.calls("toss_funnel_add").map((c) => c.args);

test("route: a step is counted as its name and nothing else", async () => {
  reset();
  for (const step of FUNNEL_STEPS) {
    const res = await post({ step }, { token: phoneToken() });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
  }
  assert.deepEqual(added(), FUNNEL_STEPS.map((s) => ({ p_key: "test-account-key", p_step: s })));
  assert.equal(net.rpcCalls.length, FUNNEL_STEPS.length, "no sign-in is checked and no account is looked up, even when a token is sent");
});

test("route: what is no step, a bot, another site's page, the network's limit, a database that can't count", async () => {
  reset();
  for (const bad of [{}, { step: "nonsense" }, { step: "toss", user: "u" }, { step: 5 }, [{ step: "toss" }], "x".repeat(200)]) assert.equal((await post(bad)).status, 400, JSON.stringify(bad).slice(0, 40));
  assert.equal(parseStep({ step: "share" }), "share");
  const not: Record<string, string>[] = [{ "user-agent": "Googlebot/2.1" }, { "sec-fetch-site": "cross-site" }, { purpose: "prefetch" }];
  for (const headers of not) assert.equal((await post({ step: "toss" }, { headers })).status, 204);
  let n = 0;
  const limit = () => ++n <= STEPS_PER_NET;
  for (let i = 0; i < STEPS_PER_NET; i++) assert.equal((await post({ step: "toss" }, { limit })).status, 200);
  assert.equal((await post({ step: "toss" }, { limit })).status, 204);
  assert.equal(added().length, STEPS_PER_NET);
  for (const a of [{ r: "capped" }, { r: "bad" }, { r: "unavailable" }, new Response(JSON.stringify({ code: "PGRST202", message: "no function" }), { status: 404 }), new Response("{}", { status: 500 })]) {
    reset(a);
    const res = await post({ step: "toss" });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: false });
  }
});
