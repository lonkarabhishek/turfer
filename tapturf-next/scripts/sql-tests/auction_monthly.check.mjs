// Applies 20261216_auctions.sql, 20261217_auction_guardrails.sql and then 20261231_auction_monthly.sql (twice)
// to an in-memory Postgres (PGlite) with stand-ins for what they read (Supabase's roles, the key check, the site
// owner's accounts, the admin key), and checks the rule the site owner asked for on 8 Dec 2026: one account
// starts at most 2 auctions in one month of India's calendar, taken down ones counted, the site owner's own
// accounts not, and the answer says when the next month begins and what the account's number is; an account
// the site owner gave its own number to has that number, while it holds; the create page's count; that only
// the site owner reads or sets a number, by an auction's code or a username, and never learns an id, a phone
// number or an email; and the file's own rules (additive, it refuses to write over a create function it was
// not written from, changes nothing else, and is the 20261217 body with one block changed). Never touches a
// real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auction_monthly.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: auction_monthly.check.mjs <supabase/migrations>");
const BASE = fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8");
const WEEK = fs.readFileSync(`${M}/20261217_auction_guardrails.sql`, "utf8");
const NAME = "20261231_auction_monthly.sql";
const FILE = fs.readFileSync(`${M}/${NAME}`, "utf8");
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

// ── The file's own rules ──
const code = FILE.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive keywords, not in a comment, not inside a word");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
assert.match(code.trimStart(), /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /cron\.|create policy|create (?:or replace )?trigger|create index|alter table (?!private\.auction_allowances)/i, "no job, policy, trigger or index, and no table from before is altered");
passed += 5;
const FNS = ["private.auction_month_limit", "public.auction_create", "public.auction_quota", "private.auction_allowance_who", "public.admin_auction_allowance", "public.admin_auction_allowance_set"];
eq([...FILE.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), FNS, "exactly these functions");
eq((code.match(/set search_path = ''/g) ?? []).length, FNS.length, "each with an empty search_path");
eq([...code.matchAll(/create table if not exists ([a-z_.]+)/g)].map((m) => m[1]), ["private.auction_allowances"], "one new table");
ok(/alter table private\.auction_allowances enable row level security;/.test(code) && /revoke all on private\.auction_allowances from public, anon, authenticated;/.test(code), "the table is nobody's to read");
// Every function but auction_create is new: none of them is in an earlier file.
for (const f of fs.readdirSync(M).filter((x) => x.endsWith(".sql") && x < NAME)) {
  const sql = fs.readFileSync(`${M}/${f}`, "utf8");
  for (const fn of FNS) if (fn !== "public.auction_create") assert.ok(!sql.includes(`function ${fn}(`), `${fn} is new (found in ${f})`);
}
passed++;
// The create function is 20261217's body with one block changed and two names declared, and nothing else.
const bodyOf = (sql) => {
  const a = sql.indexOf("as $$", sql.indexOf("create or replace function public.auction_create(")) + 5;
  return sql.slice(a, sql.indexOf("$$;", a));
};
{
  // Before the block and after it, the two bodies are the same text, but for the names the block declares.
  const START = "  -- One account starts at most 2 auctions";
  const END = "  -- The network hashes are for these limits only";
  const cut = (body) => [body.slice(0, body.indexOf(START)), body.slice(body.indexOf(START), body.indexOf(END)), body.slice(body.indexOf(END))];
  const [wasHead, wasBlock, wasTail] = cut(bodyOf(WEEK));
  const [isHead, isBlock, isTail] = cut(bodyOf(FILE));
  ok(wasBlock.includes("interval '7 days'") && !isBlock.includes("7 days") && isBlock.includes("private.auction_month_limit(p_user_id)") && isBlock.includes("'month'"), "the 7 days block went and the month block came");
  eq(isTail, wasTail, "everything after the block is as it was");
  eq(isHead, wasHead.replace("  v_next timestamptz;\n", "  v_month timestamp;\n  v_limit integer;\n"), "everything before it too, but for the two names the block declares");
}

const PRELUDE = `
create role anon; create role authenticated;
create schema private;
create table private.app_secrets (name text primary key, value text not null);
insert into private.app_secrets values ('live_write', 'live-key');
create function private.live_key_ok(p_key text) returns boolean language sql stable security definer set search_path = '' as
  $$ select p_key is not null and p_key = (select s.value from private.app_secrets s where s.name = 'live_write') $$;
create table private.test_owners (user_id uuid primary key);
create table public.users (id uuid primary key, name character varying, email text, phone text);
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean not null default true);
create function private.email_site_owner(p_user_id uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from private.test_owners o where o.user_id = p_user_id) $$;
`;
const ADMIN = `
create function public._caller_key(p_token text) returns text language sql stable as $$ select case when p_token like 'key:%' then substr(p_token, 5) end $$;
create function public._is_admin_key(k text) returns boolean language sql stable as $$ select k = 'the-owner' $$;
`;

// ── The guard ──
{
  const db = new PGlite();
  await db.exec(PRELUDE);
  await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /auction_monthly needs 20261216_auctions\.sql and 20261217_auction_guardrails\.sql first/, "without the auctions it stops");
  await db.exec("rollback");
  await db.exec(BASE);
  await db.exec(WEEK);
  await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /the admin key functions are not here/, "without the admin key functions it stops");
  await db.exec("rollback");
  await db.exec(ADMIN);
  await db.exec(`create or replace function public.auction_create(p_key text, p_code text, p_secret text, p_user_id uuid, p_data jsonb, p_ip_hash text) returns jsonb language sql as $$ select '{"r":"someone elses"}'::jsonb $$`);
  await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /is not the body this file was written from/, "a create function it was not written from is never written over");
  await db.exec("rollback");
  eq((await db.query(`select public.auction_create('k','c','s',null,'{}','x') as r`)).rows[0].r, { r: "someone elses" }, "and is as it was");
  eq((await db.query(`select to_regclass('private.auction_allowances') is null as none`)).rows[0].none, true, "nothing of the file was kept");
  passed += 3;
  await db.close();
}

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(PRELUDE);
await db.exec(BASE);
await db.exec(WEEK);
await db.exec(ADMIN);
const md5Of = async (fn) => (await q(`select md5(p.prosrc) as h from pg_proc p where p.oid = to_regprocedure($1)`, [fn]))[0].h;
const CREATE = "public.auction_create(text,text,text,uuid,jsonb,text)";
const OLD = await md5Of(CREATE);
eq(OLD, "67e642e88f8637c0ce77f8a353796ced", "the create function from 20261217 is the body production had on 8 Dec");
const others = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.oid <> to_regprocedure('${CREATE}') and p.proname not in ('auction_month_limit', 'auction_quota', 'auction_allowance_who', 'admin_auction_allowance', 'admin_auction_allowance_set') order by 1`);
const before = await others();
await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`);
ok(true, "the file runs, and runs again");
eq(await others(), before, "every other function is as it was");
const NEW = await md5Of(CREATE);
ok(NEW !== OLD && FILE.split(NEW).length === 3, `the file names the create function's new md5 in its header and its guard (${NEW})`);
ok(FILE.split(OLD).length === 3, "and the one it was written from");
eq((await q(`select count(*)::int as n from pg_proc where proname = 'auction_create'`))[0].n, 1, "no overload");
eq((await q(`select has_function_privilege('anon', $1, 'execute') as a, has_function_privilege('authenticated', $1, 'execute') as b`, [CREATE]))[0], { a: true, b: true }, "its grants are as they were");

// ── Helpers ──
const S1 = "ab".repeat(32);
const NET = (n = 0) => String(n).padStart(32, "0");
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [ASHA, RAVI, OWNER, PAID] = [1, 2, 9, 4].map(U);
await db.exec(`
insert into public.users (id, name, email, phone) values ('${ASHA}', 'Asha Rao', 'asha@example.com', '+919999900001'), ('${RAVI}', 'Ravi Kulkarni', null, '+919999900002'), ('${OWNER}', 'The Owner', null, null), ('${PAID}', 'Paid Organiser', 'paid@example.com', null);
insert into public.usernames (user_id, username) values ('${ASHA}', 'asha'), ('${RAVI}', 'ravi_k'), ('${PAID}', 'league_admin');
insert into private.test_owners values ('${OWNER}');
`);
const settings = { purse: 10000, minSquad: 3, maxSquad: 4, basePrice: 1000, steps: [{ upTo: 5000, by: 500 }, { upTo: null, by: 1000 }], timer: 30, bidTimer: 15, mode: "online", autoSell: false, autoNext: "off", unit: "points", registration: true, tournament: null };
const team = (name) => ({ name, short: null, color: "#e11d48", owner: null, purse: null });
let net = 0;
const create = async (c, user = ASHA) => (await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5) as r`, [c, S1, user, JSON.stringify({ name: "Cup", settings, teams: [team("One"), team("Two")] }), NET(++net)]))[0].r;
const act = async (c, op, d = {}) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [c, S1, op, JSON.stringify(d)]))[0].r;
const quota = async (user, key = "live-key") => (await q(`select public.auction_quota($1, $2) as r`, [key, user]))[0].r;
const adminGet = async (who, token = "key:the-owner") => (await q(`select public.admin_auction_allowance($1, $2) as r`, [token, who]))[0].r;
const adminSet = async (who, monthly, until = null, note = null, token = "key:the-owner") => (await q(`select public.admin_auction_allowance_set($1, $2, $3, $4::date, $5) as r`, [token, who, monthly, until, note]))[0].r;
const count = async (where = "true") => (await q(`select count(*)::int as n from private.auctions where ${where}`))[0].n;
const [{ next: NEXT, today: TODAY }] = await q(`select (extract(epoch from (date_trunc('month', now() at time zone 'Asia/Kolkata') + interval '1 month') at time zone 'Asia/Kolkata') * 1000)::bigint as next, to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD') as today`);

// ── Two auctions an account a month ──
eq(await quota(ASHA), { r: "ok", used: 0, limit: 2, next: Number(NEXT) }, "a fresh account has 2 to start, and the answer says when the month turns");
eq(await create("m00000000001"), { r: "ok", rev: 1 }, "an account's first auction this month");
eq(await create("m00000000002"), { r: "ok", rev: 1 }, "and its second");
eq(await quota(ASHA), { r: "ok", used: 2, limit: 2, next: Number(NEXT) }, "none left");
eq(await create("m00000000003"), { r: "month", next: Number(NEXT), limit: 2 }, "the third in the month is refused, on another network too: when the next month begins, and its number");
eq(await count("code = 'm00000000003'"), 0, "and nothing is made");
eq((await create("m00000000004", RAVI)).r, "ok", "another account is not held back by it");
eq((await act("m00000000001", "remove")).r, "ok", "one of the two taken down");
eq((await create("m00000000005")).r, "month", "one taken down still counts");
// Last month's do not count: the month is India's calendar, not 30 days.
await q(`update private.auctions set created_at = (date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') - interval '1 minute' where code = 'm00000000001'`);
eq((await quota(ASHA)).used, 1, "an auction started a minute before the month began is last month's");
eq((await create("m00000000006")).r, "ok", "so one more may be started");
eq((await create("m00000000007")).r, "month", "and then no more");
await q(`update private.auctions set created_at = (date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') where code = 'm00000000001'`);
eq((await quota(ASHA)).used, 3, "one started on the first second of the month is this month's");
// The 7 days rule is gone: 2 in a week are no longer the test, the month is.
await q(`update private.auctions set created_at = now() - interval '40 days' where user_id = $1`, [RAVI]);
eq([(await create("m00000000008", RAVI)).r, (await create("m00000000009", RAVI)).r, (await create("m00000000010", RAVI)).r], ["ok", "ok", "month"], "two in a day are fine for an account with none this month; the third is not");
// The site owner's own accounts are not counted.
for (let i = 0; i < 4; i++) assert.equal((await create(`own00000000${i}`, OWNER)).r, "ok");
passed++;
eq(await quota(OWNER), { r: "ok", own: true }, "the site owner's own accounts are not counted, and the page is told so");
eq(await quota(ASHA, "wrong"), { r: "unavailable" }, "a count needs the live key");
eq(await quota(null), { r: "bad" }, "and an account");

// ── An account with its own number ──
eq(await adminGet("league_admin"), { r: "ok", name: "Paid Organiser", username: "league_admin", used: 0, limit: 2, own: false, monthly: null, until: null, note: null }, "the site owner looks an account up by username: no id, number or email in the answer");
eq(await adminSet("@League_Admin ", 5, null, "5 a month, paid for Dec"), { r: "ok" }, "and gives it 5 a month (an @ and capitals are fine)");
eq(await adminGet("league_admin"), { r: "ok", name: "Paid Organiser", username: "league_admin", used: 0, limit: 5, own: false, monthly: 5, until: null, note: "5 a month, paid for Dec" }, "it reads back");
for (let i = 1; i <= 5; i++) assert.equal((await create(`paid0000000${i}`, PAID)).r, "ok", `auction ${i} of 5`);
passed++;
eq(await create("paid00000006", PAID), { r: "month", next: Number(NEXT), limit: 5 }, "the 6th is refused, and the answer has its own number");
eq(await quota(PAID), { r: "ok", used: 5, limit: 5, next: Number(NEXT) }, "the page's count has it too");
// By an auction's code: its organiser's account.
eq((await adminGet("paid00000001")).username, "league_admin", "an auction's code means its organiser");
eq(await adminSet("paid00000001", 8, TODAY, null), { r: "ok" }, "8 a month until today");
eq([(await adminGet("league_admin")).limit, (await adminGet("league_admin")).until, (await adminGet("league_admin")).note], [8, TODAY, null], "holds today, the note cleared");
eq((await create("paid00000007", PAID)).r, "ok", "so a 6th may be started");
await q(`update private.auction_allowances set until = until - 1`);
eq([(await adminGet("league_admin")).limit, (await adminGet("league_admin")).monthly], [2, 8], "a day past its last day the number is the 2 everyone has, though the row still says 8");
eq((await create("paid00000008", PAID)).r, "month", "and no more may be started");
// A number under 2: an account the site owner holds back.
eq(await adminSet("asha", 0), { r: "ok" }, "0 a month");
eq((await quota(ASHA)).limit, 0, "is 0");
eq(await adminSet("asha", null, TODAY, "back to normal"), { r: "ok" }, "no number: back to the 2 everyone has");
eq([(await adminGet("asha")).limit, (await adminGet("asha")).monthly, (await adminGet("asha")).until], [2, null, null], "and no last day is kept without a number");
// Refusals.
eq(await adminGet("nobody_here"), { r: "none" }, "none: a username nobody has");
eq(await adminGet("zzzzzzzzzzzz"), { r: "none" }, "none: a code that is no auction and no username");
eq(await adminSet("nobody_here", 5), { r: "none" }, "nothing is set for nobody");
eq(await adminSet("asha", 501), { r: "bad" }, "bad: more than 500");
eq(await adminSet("asha", -1), { r: "bad" }, "bad: under 0");
eq(await adminSet("asha", 5, null, "x".repeat(201)), { r: "bad" }, "bad: a note over 200 characters");
eq(await adminGet("asha", "key:someone"), { error: "forbidden" }, "only the site owner reads a number");
eq(await adminGet("asha", null), { error: "forbidden" }, "not without a sign-in");
eq(await adminSet("asha", 50, null, null, "key:someone"), { error: "forbidden" }, "and only the site owner sets one");
eq((await adminGet("asha")).limit, 2, "nothing was set by that");
{
  const all = JSON.stringify([await adminGet("asha"), await adminGet("league_admin"), await quota(ASHA)]);
  ok(!all.includes(ASHA) && !all.includes(PAID) && !all.includes("example.com") && !all.includes("99999"), "no account id, email or phone number in any answer");
}

// ── Who may call what ──
const may = async (role, fn) => (await q("select has_function_privilege($1, $2, 'execute') as r", [role, fn]))[0].r;
eq([await may("anon", "public.auction_quota(text, uuid)"), await may("authenticated", "public.auction_quota(text, uuid)")], [true, false], "the count: the server's key role only");
for (const fn of ["private.auction_month_limit(uuid)", "private.auction_allowance_who(text)"]) eq([await may("anon", fn), await may("authenticated", fn)], [false, false], `${fn}: nobody's to call`);
eq((await q("select has_table_privilege('anon', 'private.auction_allowances', 'select') as a, has_table_privilege('authenticated', 'private.auction_allowances', 'select') as b, (select relrowsecurity from pg_class where oid = 'private.auction_allowances'::regclass) as rls"))[0], { a: false, b: false, rls: true }, "the table is read by neither, row level security on");

await db.close();
console.log(`auction_monthly: ${passed} checks passed`);
