// Applies 20261216_auctions.sql and 20261218_auction_tags.sql (twice) to an in-memory Postgres (PGlite) with
// stand-ins for what they read (Supabase's roles, the key check, public.usernames and private.player_badges as
// their own files shape them), and checks the read behind a player card's medals: only a listed player tagged
// with a profile that is public right now is answered, with that profile's best medal and count; a private
// profile, a username that is nobody's, and a player still waiting, turned away or taken out never are; turning
// "Let others find and tag me" off takes the tag away at the next read; never an account id. Nothing is stored
// and no function from before is touched. Never touches a real database.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auction_tags.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
const BASE = fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8");
const FILE = fs.readFileSync(`${M}/20261218_auction_tags.sql`, "utf8");
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive words, not even inside another word");
assert.doesNotMatch(FILE, /\\/, "no backslash anywhere (the apply tool mangles them)");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
assert.doesNotMatch(FILE, /insert into|update |alter table|create table|cron\./i, "it stores nothing, changes no table and makes no job");
assert.deepEqual([...FILE.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), ["public.auction_tags"], "one new function");
passed += 5;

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
let said = "";
try { await db.exec(FILE); } catch (e) { said = String(e.message); }
ok(/apply 20261216_auctions.sql first/.test(said), "without the auctions file it stops and says what is missing");
await db.exec(BASE);
said = "";
try { await db.exec(FILE); } catch (e) { said = String(e.message); }
ok(/20261021_accounts_usernames.sql and 20261121_player_badges.sql/.test(said), "and without usernames and badges");
await db.exec(`
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean not null default true);
create table private.player_badges (user_id uuid primary key, medal text, medals smallint not null default 0);
`);
const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname <> 'auction_tags' order by 1`);
const before = await fns();
await db.exec(FILE);
await db.exec(FILE); // safe to run again
eq(await fns(), before, "every function from before is as it was");

const S1 = "ab".repeat(32);
const ASHA = "11111111-1111-4111-8111-111111111111";
const RAVI = "22222222-2222-4222-8222-222222222222";
const MEERA = "33333333-3333-4333-8333-333333333333";
const settings = { purse: 10000, minSquad: 1, maxSquad: 4, basePrice: 1000, steps: [{ upTo: null, by: 500 }], timer: 30, bidTimer: 15, mode: "room", autoSell: false, autoNext: "off", unit: "points", registration: true, tournament: null };
const team = (name) => ({ name, short: null, color: "#e11d48", owner: null, purse: null });
const A = "t00000000001";
await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5)`, [A, S1, ASHA, JSON.stringify({ name: "Cup", settings, teams: [team("One"), team("Two")] }), "0".repeat(32)]);
const act = async (op, d = {}) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [A, S1, op, JSON.stringify(d)]))[0].r.r;
const player = (name, username = null) => ({ name, role: null, set: null, base: null, stats: {}, username });
const tags = async (code = A, key = "live-key") => (await q(`select public.auction_tags($1, $2) as r`, [key, code]))[0].r;

await db.exec(`
insert into public.usernames values ('${ASHA}', 'asha_rao', true), ('${RAVI}', 'ravi_k', false), ('${MEERA}', 'meera_p', true);
insert into private.player_badges values ('${ASHA}', 'turf-veteran', 7), ('${RAVI}', 'first-game', 1);
`);
eq(await tags(), [], "an auction with nobody tagged");
eq(await act("players_add", { players: [player("Asha", "asha_rao"), player("Ravi", "ravi_k"), player("Meera", "meera_p"), player("Ghost", "nobody_here"), player("Plain")] }), "ok", "five players, four with a username");
eq(await tags(), [{ p: 1, u: "asha_rao", m: "turf-veteran", n: 7 }, { p: 3, u: "meera_p", m: null, n: 0 }], "only public profiles are answered: one with its best medal and count, one with no medal yet");
ok(!JSON.stringify(await tags()).includes(ASHA) && !/user_id/.test(JSON.stringify(await tags())), "never an account id");
// The switch is asked again on every read.
await db.exec(`update public.usernames set taggable = false where username = 'asha_rao'`);
eq((await tags()).map((t) => t.u), ["meera_p"], "a profile switched off is gone from the auction at the next read");
await db.exec(`update public.usernames set taggable = true where username in ('asha_rao', 'ravi_k')`);
eq((await tags()).map((t) => [t.u, t.m, t.n]), [["asha_rao", "turf-veteran", 7], ["ravi_k", "first-game", 1], ["meera_p", null, 0]], "and back when it is on again");
// Sold, pre-selected and unsold players keep their tag; one taken out loses it.
eq(await act("retain", { id: 1, team: 1, price: 0 }), "ok", "a tagged player pre-selected for a team");
eq(await act("player_remove", { id: 2 }), "ok", "a tagged player taken out");
eq((await tags()).map((t) => t.p), [1, 3], "the one in a squad is still tagged, the one taken out is not");
// A registration still waiting is never answered.
await db.exec(`insert into private.auction_players (code, id, name, base, status, source, username) values ('${A}', 50, 'Waiting', 1000, 'pending', 'registered', 'meera_p'), ('${A}', 51, 'Turned Away', 1000, 'rejected', 'registered', 'meera_p')`);
eq((await tags()).map((t) => t.p), [1, 3], "a player waiting for the organiser's yes, or turned away, is not");
eq(await act("approve", { ids: [50] }), "ok", "approved");
eq((await tags()).map((t) => t.p), [1, 3, 50], "then they are");
// No such auction, a bad code, a wrong key, one taken down.
eq(await tags("zzzzzzzzzzzz"), null, "no such auction");
eq(await tags("BAD"), null, "a code that isn't one");
let threw = false;
try { await tags(A, "wrong"); } catch { threw = true; }
ok(threw, "not without the key");
eq(await act("remove"), "ok", "the auction taken down");
eq(await tags(), null, "answers nothing");
for (const role of ["anon", "authenticated"]) {
  const [{ can }] = await q(`select has_function_privilege($1, 'public.auction_tags(text, text)', 'execute') as can`, [role]);
  ok(can, `${role} can call the keyed read`);
}

console.log(`auction_tags.check: ${passed} checks passed`);
