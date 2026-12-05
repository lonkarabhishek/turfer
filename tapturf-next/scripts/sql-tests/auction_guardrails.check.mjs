// Applies 20261216_auctions.sql and then 20261217_auction_guardrails.sql (twice) to an in-memory Postgres
// (PGlite) with stand-ins for what they read (Supabase's roles, the key check, the site owner's accounts), and
// checks the two guardrails the site owner asked for on 5 Dec 2026: a registration carries the signed-in account
// and one account puts in at most 5 names for an auction; one account starts at most 2 auctions in 7 days, taken
// down ones counted, the site owner's own accounts not, and the answer says when the next may start. Also: the
// file refuses to write over a create function it was not written against, replaces nothing else, and the
// account on a registration is in nothing anyone is served. Never touches a real database.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auction_guardrails.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
const BASE = fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8");
const FILE = fs.readFileSync(`${M}/20261217_auction_guardrails.sql`, "utf8");
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive words, not even inside another word");
assert.doesNotMatch(FILE, /\\/, "no backslash anywhere (the apply tool mangles them)");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
assert.doesNotMatch(FILE, /cron\./i, "no job");
assert.deepEqual([...FILE.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]).sort(), ["private.auction_site_owner", "public.auction_create", "public.auction_register_as"], "three functions, and only auction_create is one from before");
passed += 5;

const PRELUDE = `
create role anon; create role authenticated;
create schema private;
create table private.app_secrets (name text primary key, value text not null);
insert into private.app_secrets values ('live_write', 'live-key');
create function private.live_key_ok(p_key text) returns boolean language sql stable security definer set search_path = '' as
  $$ select p_key is not null and p_key = (select s.value from private.app_secrets s where s.name = 'live_write') $$;
-- The site owner's accounts, as private.email_site_owner answers them (20261110_email.sql): a test list here.
create table private.test_owners (user_id uuid primary key);
-- public.usernames as 20261021_accounts_usernames.sql shapes what is read of it here.
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean not null default true);
create function private.email_site_owner(p_user_id uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from private.test_owners o where o.user_id = p_user_id) $$;
`;
const fresh = async () => {
  const db = new PGlite();
  await db.exec(PRELUDE);
  return db;
};

// ── The guard ──
{
  const db = await fresh();
  let said = "";
  try { await db.exec(FILE); } catch (e) { said = String(e.message); }
  ok(/apply 20261216_auctions.sql first/.test(said), "without the auctions file it stops and says what is missing");
  await db.exec(BASE);
  await db.exec(`create or replace function public.auction_create(p_key text, p_code text, p_secret text, p_user_id uuid, p_data jsonb, p_ip_hash text) returns jsonb language sql as $$ select '{"r":"someone elses"}'::jsonb $$`);
  said = "";
  try { await db.exec(FILE); } catch (e) { said = String(e.message); }
  ok(/not the body this file was written against/.test(said), "a create function it has not seen is never written over");
  eq((await db.query(`select public.auction_create('k','c','s',null,'{}','x') as r`)).rows[0].r, { r: "someone elses" }, "and is as it was");
  eq((await db.query(`select count(*)::int as n from information_schema.columns where table_schema = 'private' and table_name = 'auction_players' and column_name = 'user_id'`)).rows[0].n, 0, "nothing of the file was kept");
}

const db = await fresh();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(BASE);
const md5Of = async (fn) => (await q(`select md5(p.prosrc) as h from pg_proc p where p.oid = to_regprocedure($1)`, [fn]))[0].h;
const CREATE = "public.auction_create(text,text,text,uuid,jsonb,text)";
eq(await md5Of(CREATE), "e75056735c0b81a68e6b1e4f6c5e7329", "the create function from 20261216 is the body the file names");
const others = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.oid <> to_regprocedure('${CREATE}') and p.proname not in ('auction_register_as', 'auction_site_owner') order by 1`);
const before = await others();
await db.exec(FILE);
await db.exec(FILE); // safe to run again
eq(await others(), before, "every other function is as it was, auction_register among them");
const after = await md5Of(CREATE);
ok(FILE.includes(after) && FILE.split(after).length === 3, `the file names the create function's new md5 in its header and its guard (${after})`);
eq((await q(`select count(*)::int as n from pg_proc where proname in ('auction_create', 'auction_register_as', 'auction_site_owner')`))[0].n, 3, "no overload after running it twice");

// ── Helpers ──
const S1 = "ab".repeat(32);
const NET = (n = 0) => String(n).padStart(32, "0");
const ASHA = "11111111-1111-4111-8111-111111111111";
const RAVI = "22222222-2222-4222-8222-222222222222";
const OWNER = "99999999-9999-4999-8999-999999999999";
const settings = { purse: 10000, minSquad: 3, maxSquad: 4, basePrice: 1000, steps: [{ upTo: 5000, by: 500 }, { upTo: null, by: 1000 }], timer: 30, bidTimer: 15, mode: "online", autoSell: false, autoNext: "off", unit: "points", registration: true, tournament: null };
const team = (name) => ({ name, short: null, color: "#e11d48", owner: null, purse: null });
let net = 0;
const create = async (code, user = ASHA) => (await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5) as r`, [code, S1, user, JSON.stringify({ name: "Cup", settings, teams: [team("One"), team("Two")] }), NET(++net)]))[0].r;
const act = async (code, op, d = {}) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [code, S1, op, JSON.stringify(d)]))[0].r;
const reg = async (code, user, d = { name: "Walk In" }, n = NET(900), key = "live-key") => (await q(`select public.auction_register_as($1, $2, $3, $4::jsonb, $5) as r`, [key, code, user, JSON.stringify(d), n]))[0].r;
const count = async (table, where = "true") => (await q(`select count(*)::int as n from private.${table} where ${where}`))[0].n;

// ── Two auctions an account in 7 days ──
eq(await create("w00000000001"), { r: "ok", rev: 1 }, "an account's first auction this week");
eq(await create("w00000000002"), { r: "ok", rev: 1 }, "and its second");
const third = await create("w00000000003");
eq(third.r, "week", "the third in 7 days is refused, on another network too");
eq(await count("auctions", "code = 'w00000000003'"), 0, "and nothing is made");
const [{ due }] = await q(`select (extract(epoch from min(created_at) + interval '7 days') * 1000)::bigint as due from private.auctions where user_id = $1`, [ASHA]);
eq(third.next, Number(due), "the answer says when the next may start: 7 days after the older of the two");
eq((await create("w00000000004", RAVI)).r, "ok", "another account is not held back by it");
eq((await act("w00000000001", "remove")).r, "ok", "one of the two taken down");
eq((await create("w00000000003")).r, "week", "taking one down is no way round the limit");
await db.exec(`update private.auctions set created_at = now() - interval '6 days 23 hours' where code = 'w00000000001'`);
eq((await create("w00000000003")).r, "week", "an hour short of 7 days is still inside them");
await db.exec(`update private.auctions set created_at = now() - interval '7 days 1 minute' where code = 'w00000000001'`);
eq(await create("w00000000003"), { r: "ok", rev: 1 }, "once the older one is 7 days old, the next is made");
eq((await create("w00000000005")).r, "week", "and the count starts from the two newest again");
// The site owner's own accounts are not counted.
await db.exec(`insert into private.test_owners values ('${OWNER}')`);
for (let i = 1; i <= 4; i++) eq((await create(`o0000000000${i}`, OWNER)).r, "ok", `the site owner's auction ${i} this week`);
// The limits from before still hold, after the weekly one.
eq((await q(`select public.auction_create('wrong', 'x00000000001', $1, $2, '{}'::jsonb, $3) as r`, [S1, RAVI, NET(1)]))[0].r, { r: "unavailable" }, "a wrong key makes nothing");
eq((await q(`select public.auction_create('live-key', 'x00000000001', $1, null, '{}'::jsonb, $2) as r`, [S1, NET(1)]))[0].r, { r: "bad" }, "no account, no auction, as before");
net = 500;
const many = [];
for (let i = 1; i <= 6; i++) many.push((await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5) as r`, [`n0000000000${i}`, S1, OWNER, JSON.stringify({ name: "Cup", settings, teams: [team("One"), team("Two")] }), NET(777)]))[0].r.r);
eq(many, ["ok", "ok", "ok", "ok", "ok", "limit"], "the network's 5 an hour still holds, for the site owner too");

// ── A registration carries the account ──
const A = "w00000000002";
eq(await reg(A, ASHA, { name: "Walk In" }, NET(900), "wrong"), { r: "unavailable" }, "registration needs the key");
eq(await reg(A, null), { r: "bad" }, "and an account: none is refused");
eq(await count("auction_players", `code = '${A}'`), 0, "with nothing made");
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 7)]).toString("base64");
eq(await reg(A, ASHA, { name: "Walk In", role: "bowl", stats: { wickets: 14 }, photo: { mime: "image/png", data: PNG } }), { r: "ok" }, "a signed-in player puts their name in");
eq((await q(`select name, role, status, source, user_id::text as u, photo_v from private.auction_players where code = $1`, [A]))[0], { name: "Walk In", role: "bowl", status: "pending", source: "registered", u: ASHA, photo_v: 1 }, "kept with their account, waiting");
// The account is in nothing anyone is served.
const served = JSON.stringify([
  (await q(`select public.auction_get('live-key', $1) as r`, [A]))[0].r,
  (await q(`select public.auction_manage_get('live-key', $1, $2) as r`, [A, S1]))[0].r,
  (await q(`select public.auction_history('live-key', $1) as r`, [A]))[0].r,
]);
ok(!served.includes(ASHA) && !/user_id/.test(served), "not the public read, not the organiser's own read, not the history");
ok(served.includes("Walk In"), "though the organiser's read has the name that waits");
// 5 names an account for one auction, whatever became of them.
for (let i = 2; i <= 5; i++) eq((await reg(A, ASHA, { name: `Mate ${i}` })).r, "ok", `name ${i} from one account`);
eq(await reg(A, ASHA, { name: "One Too Many" }), { r: "mine" }, "the sixth from one account is refused");
const ids = (await q(`select id from private.auction_players where code = $1 order by id`, [A])).map((r) => r.id);
eq((await act(A, "reject", { ids: [ids[0]] })).r, "ok", "one of them turned away");
eq((await act(A, "approve", { ids: [ids[1]] })).r, "ok", "one approved");
eq((await act(A, "player_remove", { id: ids[1] })).r, "ok", "then taken out");
eq(await reg(A, ASHA, { name: "Still Too Many" }), { r: "mine" }, "neither gives the place back");
eq(await reg(A, RAVI, { name: "Other Account" }), { r: "ok" }, "another account is not held back");
eq((await reg("w00000000004", ASHA, { name: "Other Auction" })).r, "ok", "nor is another auction");
// The limits from before still hold.
eq(await reg(A, RAVI, { name: "" }), { r: "bad" }, "no name");
eq(await reg(A, RAVI, { name: "Bad Photo", photo: { mime: "image/gif", data: PNG } }), { r: "bad" }, "a picture type it doesn't take");
eq(await count("auction_players", `code = '${A}' and name = 'Bad Photo'`), 0, "and that player is not half made");
await act(A, "settings", { name: "Cup", settings: { ...settings, registration: false } });
eq(await reg(A, RAVI, { name: "Too Late" }), { r: "closed" }, "registration turned off");
eq(await reg("w00000000001", RAVI, { name: "Gone" }), { r: "gone" }, "an auction taken down");
await act(A, "settings", { name: "Cup", settings });
await db.exec(`insert into private.auction_players (code, id, name, base, status, source, ip_hash, user_id) select '${A}', 100 + g, 'Crowd ' || g, 1000, 'pending', 'registered', '${NET(901)}', gen_random_uuid() from generate_series(1, 40) g`);
eq(await reg(A, "33333333-3333-4333-8333-333333333333", { name: "Forty One" }, NET(901)), { r: "limit" }, "the network's 40 a day still holds");
// A player who asks for it is tagged with their own username, only when their profile is public at that moment.
const B = "w00000000004";
await db.exec(`insert into public.usernames values ('${ASHA}', 'asha_rao', true), ('${RAVI}', 'ravi_k', false)`);
eq((await reg(B, ASHA, { name: "Asha Tagged", profile: true })).r, "ok", "a player with a public profile asks for it");
eq((await reg(B, ASHA, { name: "Asha Plain" })).r, "ok", "the same player without asking");
eq((await reg(B, RAVI, { name: "Ravi Private", profile: true })).r, "ok", "a player whose profile is private asks for it");
eq((await reg(B, "33333333-3333-4333-8333-333333333333", { name: "No Username", profile: true })).r, "ok", "a player with no username asks for it");
eq((await q(`select name, username from private.auction_players where code = $1 and name in ('Asha Tagged', 'Asha Plain', 'Ravi Private', 'No Username') order by id`, [B])), [{ name: "Asha Tagged", username: "asha_rao" }, { name: "Asha Plain", username: null }, { name: "Ravi Private", username: null }, { name: "No Username", username: null }], "only the one who asked and whose profile is public is tagged, with their own username");
eq((await reg(B, ASHA, { name: "Asha Friend", profile: true })).r, "ok", "the same account asks again for a second name");
eq(await count("auction_players", `code = '${B}' and username = 'asha_rao'`), 1, "and the username stays on one name in the auction");
eq((await reg(B, ASHA, { name: "Asha Text", profile: "yes" })).r, "ok", "anything but true is not asking");
eq(await count("auction_players", `code = '${B}' and name = 'Asha Text' and username is null`), 1, "and tags nobody");

// Players added by the organiser carry no account.
await act(A, "player_add", { name: "By Hand", role: null, set: null, base: null, stats: {}, username: null });
eq(await count("auction_players", `code = '${A}' and name = 'By Hand' and user_id is null`), 1, "a player the organiser adds has no account on it");

// ── Nobody reads or calls what they should not ──
for (const role of ["anon", "authenticated"]) {
  const [{ can }] = await q(`select has_function_privilege($1, 'private.auction_site_owner(uuid)', 'execute') as can`, [role]);
  ok(!can, `${role} can't call private.auction_site_owner`);
  const [{ col }] = await q(`select has_column_privilege($1, 'private.auction_players', 'user_id', 'select') as col`, [role]);
  ok(!col, `${role} can't read the account on a registration`);
  const [{ fn }] = await q(`select has_function_privilege($1, 'public.auction_register_as(text, text, uuid, jsonb, text)', 'execute') as fn`, [role]);
  ok(fn, `${role} can call the keyed registration`);
}

console.log(`auction_guardrails.check: ${passed} checks passed`);
