// Applies 20261216_auctions.sql and 20261222_auction_owner_tags.sql (twice) to an in-memory Postgres (PGlite)
// with stand-ins for what they read (Supabase's roles, the key check, public.usernames and private.player_badges
// as their own files shape them), and checks a team owner's tag: the file's rules (none of the destructive
// keywords even inside a word, no backslash, no function from before touched); that it refuses to run without
// what it reads; the organiser's change (the secret, a public profile only, one team per profile, clearing,
// a change that changes nothing, the rev); what everyone reads (only a profile public right now, with its medal,
// never an account id; the switch asked on every read); what only the organiser reads (the tags as stored);
// that a team taken out keeps no tag and a place used again starts without one; and that the desk's own
// changes (public.auction_act) leave a tag alone. Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auction_owner_tags.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: auction_owner_tags.check.mjs <supabase/migrations>");
const BASE = fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8");
const FILE = fs.readFileSync(`${M}/20261222_auction_owner_tags.sql`, "utf8");
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

const code = FILE.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive words, not even inside another word");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere (the apply tool mangles them)");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
assert.match(FILE, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /insert into|create table|cron\./i, "no new table, no row made, no job");
assert.deepEqual([...code.matchAll(/\bupdate\s+([a-z_.]+)/gi)].map((m) => m[1]), ["on", "private.auction_teams"], "its one write is the team's own tag (the other is the trigger's 'before update on')");
assert.deepEqual([...FILE.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), ["private.auction_team_owner_tag_keep", "public.auction_team_tag", "public.auction_owner_tags", "public.auction_owner_tags_manage"], "four new functions");
passed += 7;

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
const refuses = async (re, what) => {
  await assert.rejects(db.exec(`begin; ${FILE}; commit;`), re, what);
  await db.exec("rollback");
  passed++;
};
await refuses(/apply 20261216_auctions.sql first/, "without the auctions file it stops and says what is missing");
await db.exec(BASE);
await refuses(/20261021_accounts_usernames.sql and 20261121_player_badges.sql/, "and without usernames and badges");
await db.exec(`
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean not null default true);
create table private.player_badges (user_id uuid primary key, medal text, medals smallint not null default 0);
`);
const NEW_FNS = ["auction_team_owner_tag_keep", "auction_team_tag", "auction_owner_tags", "auction_owner_tags_manage"];
const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname <> all ($1) order by 1`, [NEW_FNS]);
const columns = () => q(`select table_schema, table_name, column_name, data_type from information_schema.columns where table_schema in ('public', 'private') order by 1, 2, ordinal_position`);
const before = { fns: await fns(), columns: await columns() };
await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`); // safe to run again
eq(await fns(), before.fns, "every function from before is as it was");
eq((await columns()).filter((c) => !before.columns.some((b) => b.table_name === c.table_name && b.column_name === c.column_name)).map((c) => `${c.table_schema}.${c.table_name}.${c.column_name} ${c.data_type}`), ["private.auction_teams.owner_username text"], "one new column");
eq((await q(`select count(*)::int as n from pg_trigger where tgname = 'auction_teams_owner_tag_keep'`))[0].n, 1, "one trigger after running it twice");
eq((await q(`select count(*)::int as n from pg_proc where proname = any ($1)`, [NEW_FNS]))[0].n, 4, "four functions, no overloads");

const S1 = "ab".repeat(32);
const S2 = "cd".repeat(32);
const ASHA = "11111111-1111-4111-8111-111111111111";
const RAVI = "22222222-2222-4222-8222-222222222222";
const MEERA = "33333333-3333-4333-8333-333333333333";
const settings = { purse: 10000, minSquad: 1, maxSquad: 4, basePrice: 1000, steps: [{ upTo: null, by: 500 }], timer: 30, bidTimer: 15, mode: "room", autoSell: false, autoNext: "off", unit: "points", registration: true, tournament: null };
const team = (name, owner = null) => ({ name, short: null, color: "#e11d48", owner, purse: null });
const A = "t00000000001";
const B = "t00000000002";
for (const c of [A, B]) await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5)`, [c, S1, ASHA, JSON.stringify({ name: "Cup", settings, teams: [team("One", "Asha"), team("Two"), team("Three")] }), "0".repeat(32)]);
const act = async (op, d = {}, code = A) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [code, S1, op, JSON.stringify(d)]))[0].r.r;
const tag = async (teamId, username, o = {}) => (await q(`select public.auction_team_tag($1, $2, $3, $4, $5) as r`, [o.key ?? "live-key", o.code ?? A, o.secret ?? S1, teamId, username]))[0].r;
const tags = async (code = A, key = "live-key") => (await q(`select public.auction_owner_tags($1, $2) as r`, [key, code]))[0].r;
const mine = async (code = A, secret = S1, key = "live-key") => (await q(`select public.auction_owner_tags_manage($1, $2, $3) as r`, [key, code, secret]))[0].r;
const rev = async (code = A) => Number((await q(`select rev from private.auctions where code = $1`, [code]))[0].rev);

await db.exec(`
insert into public.usernames values ('${ASHA}', 'asha_rao', true), ('${RAVI}', 'ravi_k', false), ('${MEERA}', 'meera_p', true);
insert into private.player_badges values ('${ASHA}', 'turf-veteran', 7), ('${RAVI}', 'first-game', 1);
`);
eq(await tags(), [], "an auction with no owner tagged");
eq(await mine(), { r: "ok", owners: {} }, "and the organiser's own read");

// The organiser's change.
const r0 = await rev();
eq(await tag(1, "asha_rao"), { r: "ok", rev: r0 + 1 }, "a public profile is tagged, and the rev everyone follows goes up");
eq(await tag(1, "asha_rao"), { r: "ok", rev: r0 + 1 }, "the same tag again changes nothing and counts as no change");
eq((await tag(2, "ravi_k")).r, "bad", "a profile that is not public can't be tagged");
eq((await tag(2, "nobody_here")).r, "bad", "nor a username that is nobody's");
eq((await tag(2, "asha_rao")).r, "taken", "one profile is one team's owner in an auction");
eq((await tag(1, "asha_rao", { code: B })).r, "ok", "the same profile can own a team in another auction");
eq((await tag(9, "meera_p")).r, "bad", "no such team");
eq((await tag(0, "meera_p")).r, "bad", "a team number that is none");
eq((await tag(2, "Not A Name")).r, "bad", "a username that isn't one");
eq((await tag(2, "meera_p", { secret: S2 })).r, "forbidden", "not without the organiser's secret");
eq((await tag(2, "meera_p", { key: "wrong" })).r, "unavailable", "not without the key");
eq((await tag(2, "meera_p", { code: "zzzzzzzzzzzz" })).r, "gone", "no such auction");
eq(await rev(), r0 + 1, "no refusal moved the rev");
eq((await tag(2, "meera_p")).r, "ok", "a second team's owner");
eq(await mine(), { r: "ok", owners: { 1: "asha_rao", 2: "meera_p" } }, "the organiser reads the tags as stored");
eq((await mine(A, S2)).r, "forbidden", "only with the secret");
eq((await mine(A, S1, "wrong")).r, "unavailable", "and the key");

// What everyone reads.
eq(await tags(), [{ t: 1, u: "asha_rao", m: "turf-veteran", n: 7 }, { t: 2, u: "meera_p", m: null, n: 0 }], "public profiles with their best medal and count");
ok(!JSON.stringify(await tags()).includes(ASHA) && !/user_id/.test(JSON.stringify(await tags())), "never an account id");
await db.exec(`update public.usernames set taggable = false where username = 'asha_rao'`);
eq((await tags()).map((t) => t.u), ["meera_p"], "a profile switched off is gone at the next read");
eq((await mine()).owners, { 1: "asha_rao", 2: "meera_p" }, "the organiser still sees what was saved");
await db.exec(`update public.usernames set taggable = true where username = 'asha_rao'`);
eq((await tags()).map((t) => t.t), [1, 2], "and back when it is on again");

// The desk's own changes leave a tag alone.
eq(await act("team_edit", { id: 1, name: "One FC", short: "ONE", color: "#e11d48", owner: "Asha R", purse: 10000 }), "ok", "the team edited on the desk");
eq((await mine()).owners["1"], "asha_rao", "keeps its tag");
// Clearing.
eq((await tag(2, null)).r, "ok", "a tag cleared");
eq((await tag(2, "")).r, "ok", "clearing again changes nothing");
eq((await mine()).owners, { 1: "asha_rao" }, "is gone from the organiser's read");
eq((await tags()).map((t) => t.t), [1], "and from everyone's");
// A team taken out keeps no tag; its place used again starts without one.
eq((await tag(3, "meera_p")).r, "ok", "the third team tagged");
eq(await act("team_remove", { id: 3 }), "ok", "then taken out");
eq((await q(`select owner_username from private.auction_teams where code = $1 and id = 3`, [A]))[0].owner_username, null, "its tag went with it");
eq((await tag(3, "meera_p")).r, "bad", "a team that is out can't be tagged");
eq(await act("team_add", { name: "New Three", short: null, color: "#e11d48", owner: null, purse: null }), "ok", "its place used again for a new team");
eq((await q(`select id, removed, owner_username from private.auction_teams where code = $1 and name = 'New Three'`, [A]))[0], { id: 3, removed: false, owner_username: null }, "which starts with no tag");
eq((await tag(3, "meera_p")).r, "ok", "and can be given one (the profile is free again)");

// No such auction, a bad code, a wrong key, one taken down.
eq(await tags("zzzzzzzzzzzz"), null, "no such auction");
eq(await tags("BAD"), null, "a code that isn't one");
let threw = false;
try { await tags(A, "wrong"); } catch { threw = true; }
ok(threw, "not without the key");
eq(await act("remove"), "ok", "the auction taken down");
eq(await tags(), null, "answers nothing");
eq((await mine()).r, "gone", "to the organiser neither");
eq((await tag(1, null)).r, "gone", "and takes no change");
for (const [fn, args] of [["auction_team_tag", "text, text, text, integer, text"], ["auction_owner_tags", "text, text"], ["auction_owner_tags_manage", "text, text, text"]]) {
  for (const role of ["anon", "authenticated"]) {
    const [{ can }] = await q(`select has_function_privilege($1, 'public.${fn}(${args})', 'execute') as can`, [role]);
    ok(can, `${role} can call the keyed ${fn}`);
  }
}
const [{ can: trig }] = await q(`select has_function_privilege('anon', 'private.auction_team_owner_tag_keep()', 'execute') as can`);
ok(!trig, "the trigger's function is nobody's to call");

console.log(`auction_owner_tags.check: ${passed} checks passed`);
