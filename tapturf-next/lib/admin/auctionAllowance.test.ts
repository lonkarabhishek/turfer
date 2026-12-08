import { test } from "node:test";
import assert from "node:assert/strict";
import { AUCTIONS_A_MONTH } from "../auction/quota";
import { ALLOWANCE_COPY, ALLOWANCE_MAX, ALLOWANCE_USUAL, allowanceErrorText, dayWords, holdsLine, isDay, parseSetBody, readMonthly, readWho, toAllowance, usedLine, whoLine, type Allowance } from "./auctionAllowance";
import { createAllowance } from "./auctionAllowance.server";
import type { AdminRpc } from "./outreach.server";

const FOUND = { r: "ok", name: "Asha Rao", username: "asha_rao", used: 2, limit: 6, own: false, monthly: 6, until: "2027-01-31", note: "Agreed by email, 8 Dec" };
const a = (patch: Partial<Allowance> = {}): Allowance => ({ ...(toAllowance(FOUND) as Allowance), ...patch });

test("the usual number is the one players are told", () => {
  assert.equal(ALLOWANCE_USUAL, AUCTIONS_A_MONTH);
  assert.match(ALLOWANCE_COPY.intro, /2 auctions a month/);
});

test("toAllowance reads the function's answer and never anything it was not given", () => {
  assert.deepEqual(toAllowance(FOUND), { name: "Asha Rao", username: "asha_rao", used: 2, limit: 6, own: false, monthly: 6, until: "2027-01-31", note: "Agreed by email, 8 Dec" });
  assert.deepEqual(toAllowance({ r: "ok", name: null, username: null, used: 0, limit: 2, own: true, monthly: null, until: null, note: null }), { name: "", username: null, used: 0, limit: 2, own: true, monthly: null, until: null, note: null });
  for (const bad of [null, [], {}, { r: "none" }, { error: "forbidden" }, { r: "ok", used: 1 }, { r: "ok", used: -1, limit: 2 }]) assert.equal(toAllowance(bad), null);
  // Nothing but the eight fields comes through.
  assert.deepEqual(Object.keys(toAllowance({ ...FOUND, id: "x", phone: "y", email: "z" }) as Allowance).sort(), ["limit", "monthly", "name", "note", "own", "until", "used", "username"]);
  assert.equal(toAllowance({ ...FOUND, until: "2027-02-31" })?.until, null);
});

test("who is meant: a code, a username, or a link to either", () => {
  assert.equal(readWho("ab12cd34ef56"), "ab12cd34ef56");
  assert.equal(readWho("  @Asha_Rao "), "asha_rao");
  assert.equal(readWho("https://www.tapturf.in/auction/ab12cd34ef56/manage"), "ab12cd34ef56");
  assert.equal(readWho("tapturf.in/u/asha_rao"), "asha_rao");
  for (const bad of [null, 5, "", "ab", "asha rao", "a".repeat(41), "asha-rao", "'; select 1"]) assert.equal(readWho(bad), null);
});

test("days are real calendar days", () => {
  assert.ok(isDay("2027-01-31"));
  for (const bad of ["2027-02-30", "2027-1-31", "31-01-2027", "", null, 20270131]) assert.ok(!isDay(bad));
  assert.equal(dayWords("2027-01-31"), "31 Jan 2027");
});

test("the save body: a number 0 to 500 or the usual, a day only with a number, a note of 200 at most", () => {
  assert.deepEqual(parseSetBody({ who: "@asha_rao", monthly: 6, until: "2027-01-31", note: "  Agreed   by email " }), { who: "asha_rao", monthly: 6, until: "2027-01-31", note: "Agreed by email" });
  assert.deepEqual(parseSetBody({ who: "ab12cd34ef56", monthly: null, until: "2027-01-31", note: "" }), { who: "ab12cd34ef56", monthly: null, until: null, note: null });
  assert.deepEqual(parseSetBody({ who: "asha_rao", monthly: 0 }), { who: "asha_rao", monthly: 0, until: null, note: null });
  assert.deepEqual(parseSetBody({ who: "asha_rao", monthly: ALLOWANCE_MAX, until: "" }), { who: "asha_rao", monthly: ALLOWANCE_MAX, until: null, note: null });
  for (const bad of [null, [], "x", {}, { who: "", monthly: 3 }, { who: "asha_rao", monthly: 501 }, { who: "asha_rao", monthly: -1 }, { who: "asha_rao", monthly: 2.5 }, { who: "asha_rao", monthly: "6" }, { who: "asha_rao", monthly: 6, until: "soon" }, { who: "asha_rao", monthly: 6, note: 5 }, { who: "asha_rao", monthly: 6, note: "x".repeat(201) }]) assert.equal(parseSetBody(bad), null);
});

test("the number box: blank is the usual", () => {
  assert.equal(readMonthly(""), null);
  assert.equal(readMonthly("  "), null);
  assert.equal(readMonthly("0"), 0);
  assert.equal(readMonthly("12"), 12);
  assert.equal(readMonthly("500"), 500);
  for (const bad of ["501", "6.5", "-1", "six", "1000"]) assert.equal(readMonthly(bad), "bad");
});

test("the lines say who, what was started and what holds", () => {
  assert.equal(whoLine(a()), "Asha Rao (@asha_rao)");
  assert.equal(whoLine(a({ username: null })), "Asha Rao");
  assert.equal(whoLine(a({ name: "" })), "@asha_rao");
  assert.equal(whoLine(a({ name: "", username: null })), "An account with no name");
  assert.equal(usedLine(a()), "Started 2 of 6 this month.");
  assert.equal(usedLine(a({ own: true, used: 3 })), "One of your own accounts: not counted. It started 3 this month.");
  assert.equal(holdsLine(a(), "2026-12-08"), "Its own number: 6 a month until 31 Jan 2027.");
  assert.equal(holdsLine(a({ until: null }), "2026-12-08"), "Its own number: 6 a month until you change it.");
  assert.equal(holdsLine(a(), "2027-01-31"), "Its own number: 6 a month until 31 Jan 2027.");
  assert.equal(holdsLine(a({ limit: 2 }), "2027-02-01"), "Its own number, 6 a month, ended on 31 Jan 2027. The usual 2 a month holds again.");
  assert.equal(holdsLine(a({ monthly: null, until: null, limit: 2 }), "2026-12-08"), "The usual 2 a month.");
  for (const e of ["who", "monthly", "none", "bad", "forbidden", "not_set_up", "network", "unavailable"] as const) assert.ok(allowanceErrorText(e).length > 10);
});

/** A database that answers each function from a table, and notes what it was asked. */
function fake(answers: Record<string, Awaited<ReturnType<AdminRpc>> | Error>) {
  const asked: { fn: string; args: Record<string, unknown> }[] = [];
  const rpc: AdminRpc = async (fn, args) => {
    asked.push({ fn, args });
    const x = answers[fn];
    if (x instanceof Error) throw x;
    return x;
  };
  return { rpc, asked };
}
const body = async (r: Response) => ({ status: r.status, body: await r.json(), cache: r.headers.get("Cache-Control") });

test("GET: what an account has, private and never kept", async () => {
  const { rpc, asked } = fake({ admin_auction_allowance: { data: FOUND, error: null } });
  const r = await body(await createAllowance().get(rpc, "@Asha_Rao"));
  assert.equal(r.status, 200);
  assert.equal(r.cache, "private, no-store");
  assert.deepEqual(r.body, { ok: true, allowance: toAllowance(FOUND) });
  assert.deepEqual(asked, [{ fn: "admin_auction_allowance", args: { p_who: "asha_rao" } }]);
});

test("GET: nobody, a refusal, a bad ask and a failure are each said plainly, and the database is not asked for nonsense", async () => {
  const none = fake({ admin_auction_allowance: { data: { r: "none" }, error: null } });
  assert.deepEqual(await body(await createAllowance().get(none.rpc, "nobody_here")), { status: 404, body: { ok: false, error: "none" }, cache: "private, no-store" });
  const no = fake({ admin_auction_allowance: { data: { error: "forbidden" }, error: null } });
  assert.equal((await body(await createAllowance().get(no.rpc, "asha_rao"))).status, 403);
  const bad = fake({});
  assert.deepEqual((await body(await createAllowance().get(bad.rpc, "asha rao"))).body, { ok: false, error: "bad" });
  assert.equal(bad.asked.length, 0);
  const down = fake({ admin_auction_allowance: { data: null, error: { code: "57014" } } });
  assert.equal((await body(await createAllowance().get(down.rpc, "asha_rao"))).status, 503);
  const threw = fake({ admin_auction_allowance: new Error("network") });
  assert.equal((await body(await createAllowance().get(threw.rpc, "asha_rao"))).status, 503);
  const odd = fake({ admin_auction_allowance: { data: { r: "ok" }, error: null } });
  assert.equal((await body(await createAllowance().get(odd.rpc, "asha_rao"))).status, 502);
});

test("before the database file: not set up, a plain 200, and asked again only after a minute", async () => {
  const { rpc, asked } = fake({ admin_auction_allowance: { data: null, error: { code: "PGRST202" } } });
  const allowance = createAllowance(60_000);
  assert.deepEqual(await body(await allowance.get(rpc, "asha_rao", 1_000)), { status: 200, body: { ok: false, error: "not_set_up" }, cache: "private, no-store" });
  assert.equal((await body(await allowance.get(rpc, "asha_rao", 30_000))).body.error, "not_set_up");
  assert.equal((await body(await allowance.set(rpc, { who: "asha_rao", monthly: 6 }, 40_000))).body.error, "not_set_up");
  assert.equal(asked.length, 1);
  await allowance.get(rpc, "asha_rao", 61_001);
  assert.equal(asked.length, 2);
});

test("POST: sets it, then answers what the account has now", async () => {
  const { rpc, asked } = fake({ admin_auction_allowance_set: { data: { r: "ok" }, error: null }, admin_auction_allowance: { data: FOUND, error: null } });
  const r = await body(await createAllowance().set(rpc, { who: "ab12cd34ef56", monthly: 6, until: "2027-01-31", note: "Agreed by email, 8 Dec" }));
  assert.deepEqual(r.body, { ok: true, allowance: toAllowance(FOUND) });
  assert.deepEqual(asked, [
    { fn: "admin_auction_allowance_set", args: { p_who: "ab12cd34ef56", p_monthly: 6, p_until: "2027-01-31", p_note: "Agreed by email, 8 Dec" } },
    { fn: "admin_auction_allowance", args: { p_who: "ab12cd34ef56" } },
  ]);
});

test("POST: a body that is not one changes nothing, and the database's own refusals come through", async () => {
  const none = fake({});
  assert.equal((await body(await createAllowance().set(none.rpc, { who: "asha_rao", monthly: 501 }))).status, 400);
  assert.equal(none.asked.length, 0);
  const gone = fake({ admin_auction_allowance_set: { data: { r: "none" }, error: null } });
  assert.equal((await body(await createAllowance().set(gone.rpc, { who: "asha_rao", monthly: 6 }))).status, 404);
  assert.equal(gone.asked.length, 1);
  const bad = fake({ admin_auction_allowance_set: { data: { r: "bad" }, error: null } });
  assert.equal((await body(await createAllowance().set(bad.rpc, { who: "asha_rao", monthly: 6 }))).status, 400);
  const no = fake({ admin_auction_allowance_set: { data: { error: "forbidden" }, error: null } });
  assert.equal((await body(await createAllowance().set(no.rpc, { who: "asha_rao", monthly: 6 }))).status, 403);
});
