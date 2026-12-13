// Applies 20261216_auctions.sql, 20261222_auction_owner_tags.sql and 20270105_auction_owner_link.sql (twice) to an
// in-memory Postgres (PGlite) with stand-ins for what they read, and checks "a tagged owner gets their team's bid link":
// the file's rules (none of the destructive keywords even inside a word, no backslash, one new function and nothing
// from before touched); that it refuses to run without the auctions or the owner tags; the answer for the tagged
// owner (the team and its token), for anybody else (none), for an account without a username, after the tag is
// changed or cleared, after a new link is made, after the team is taken out, for an auction taken down or missing,
// and with a wrong key. Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auction_owner_link.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: auction_owner_link.check.mjs <supabase/migrations>");
const BASE = fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8");
const TAGS = fs.readFileSync(`${M}/20261222_auction_owner_tags.sql`, "utf8");
const FILE = fs.readFileSync(`${M}/20270105_auction_owner_link.sql`, "utf8");
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

const code = FILE.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive words, not even inside another word");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere (the apply tool mangles them)");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
assert.match(FILE, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /insert into|create table|create (unique )?index|alter table|create trigger|cron\.|\bupdate\s/i, "reads only: no table, index, column, trigger, row or job");
assert.deepEqual([...FILE.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), ["public.auction_owner_link_for"], "one new function");
passed += 6;

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(`
create role anon; create role authenticated;
create schema private;
create table private.app_secrets (name text primary key, value text not null);
insert into private.app_secrets values ('live_write', 'live-key');
create function private.live_key_ok(p_key text) returns boolean language sql stable security definer set search_path = '' as
  $$ select p_key is not null and p_key = (select s.value from private.app_secrets s where s.name = 'live_write') $$;
`);
await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /apply 20261216_auctions.sql first/, "without the auctions file it stops and says what is missing");
await db.exec("rollback");
passed++;
await db.exec(BASE);
await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /apply 20261222_auction_owner_tags.sql first/, "without the owner tags it stops and says so");
await db.exec("rollback");
passed++;
await db.exec(`
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean not null default true);
create table private.player_badges (user_id uuid primary key, medal text, medals smallint not null default 0);
`);
await db.exec(`begin; ${TAGS}; commit;`);
const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname <> 'auction_owner_link_for' order by 1`);
const columns = () => q(`select table_schema, table_name, column_name from information_schema.columns where table_schema in ('public', 'private') order by 1, 2, ordinal_position`);
const before = { fns: await fns(), columns: await columns() };
await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`); // safe to run again
eq(await fns(), before.fns, "every function from before is as it was");
eq(await columns(), before.columns, "no column is added");
eq((await q(`select count(*)::int as n from pg_proc where proname = 'auction_owner_link_for'`))[0].n, 1, "one function, no overloads");

const S1 = "ab".repeat(32);
const ASHA = "11111111-1111-4111-8111-111111111111";
const MEERA = "22222222-2222-4222-8222-222222222222";
const RAVI = "33333333-3333-4333-8333-333333333333";
const settings = { purse: 10000, minSquad: 1, maxSquad: 4, basePrice: 1000, steps: [{ upTo: null, by: 500 }], timer: 30, bidTimer: 15, mode: "online", autoSell: false, autoNext: "off", unit: "points", registration: true, tournament: null };
const team = (name, owner = null) => ({ name, short: null, color: "#e11d48", owner, purse: null });
const A = "t00000000001";
await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5)`, [A, S1, ASHA, JSON.stringify({ name: "Cup", settings, teams: [team("One", "Asha"), team("Two", "Meera"), team("Three")] }), "0".repeat(32)]);
await db.exec(`insert into public.usernames values ('${ASHA}', 'asha_rao', true), ('${MEERA}', 'meera_k', false)`);
const link = async (who, o = {}) => (await q(`select public.auction_owner_link_for($1, $2, $3) as r`, [o.key ?? "live-key", o.code ?? A, who]))[0].r;
const tag = async (t, u) => (await q(`select public.auction_team_tag('live-key', $1, $2, $3, $4) as r`, [A, S1, t, u]))[0].r.r;
const act = async (op, d = {}) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [A, S1, op, JSON.stringify(d)]))[0].r.r;
const token = async (t) => (await q(`select token from private.auction_teams where code = $1 and id = $2`, [A, t]))[0].token;

eq(await link(ASHA), { r: "none" }, "nobody is tagged yet: none");
eq(await tag(1, "asha_rao"), "ok", "the organiser tags Asha as team 1's owner");
eq(await link(ASHA), { r: "ok", team: 1, token: await token(1) }, "Asha gets team 1 and its own link");
eq(await link(MEERA), { r: "none" }, "Meera, tagged on no team, gets none");
eq(await link(RAVI), { r: "none" }, "an account with no username gets none");
eq(await link(null), { r: "none" }, "no account at all gets none");
const hidden = await q(`select public.auction_team_tag('live-key', $1, $2, 2, 'meera_k') as r`, [A, S1]);
eq(hidden[0].r.r, "bad", "a profile that is not public can't be tagged (the tags file's own rule), so it gets nothing either");
eq(await link(MEERA), { r: "none" }, "still none");

const old = await token(1);
eq(await act("team_token", { id: 1 }), "ok", "the organiser makes a new link for team 1");
const fresh = await token(1);
ok(fresh !== old, "the token changed");
eq(await link(ASHA), { r: "ok", team: 1, token: fresh }, "Asha's next ask gets the new link, never the old one");

eq(await tag(1, null), "ok", "the tag is cleared");
eq(await link(ASHA), { r: "none" }, "and the link is no longer hers");
eq(await tag(3, "asha_rao"), "ok", "tagged on team 3 instead");
eq(await link(ASHA), { r: "ok", team: 3, token: await token(3) }, "she gets team 3");
eq(await act("team_remove", { id: 3 }), "ok", "team 3 taken out");
eq(await link(ASHA), { r: "none" }, "a team taken out hands out nothing");

eq(await tag(2, "asha_rao"), "ok", "tagged on team 2");
eq((await link(ASHA, { key: "wrong" })), { r: "unavailable" }, "a wrong key: unavailable, and no token");
eq((await link(ASHA, { code: "zzzzzzzzzzzz" })), { r: "gone" }, "no such auction");
eq((await link(ASHA, { code: "BAD" })), { r: "gone" }, "a code that isn't one");
eq(await act("finish"), "bad", "(an auction not started can't be finished; it stays as it is)");
eq((await link(ASHA)).r, "ok", "a team's owner gets the link in any state of the auction");
eq(await act("remove"), "ok", "the auction taken down");
eq(await link(ASHA), { r: "gone" }, "a taken-down auction hands out nothing");

for (const role of ["anon", "authenticated"]) {
  const [{ can }] = await q(`select has_function_privilege($1, 'public.auction_owner_link_for(text, text, uuid)', 'execute') as can`, [role]);
  ok(can, `${role} can call the keyed function (the key is the server's)`);
}
const [{ def }] = await q(`select prosecdef as def from pg_proc where proname = 'auction_owner_link_for'`);
ok(def, "security definer, so it reads the private tables for the server");

console.log(`auction_owner_link.check: ${passed} checks passed`);
