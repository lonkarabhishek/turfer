// Applies the auction files production has (20261216_auctions.sql, 20261217_auction_guardrails.sql,
// 20261222_auction_owner_tags.sql, 20261224_auction_owner_plays.sql, 20261231_auction_monthly.sql) and then
// 20270128_auction_30_teams.sql (twice) to an in-memory Postgres (PGlite) with stand-ins for what they read, and
// checks the site owner's ask of 19 Dec 2026, "Allow 30 teams to be in an auction" and "Atleast 500 players
// should be able to add": the file's own rules (its one "drop" is the table check it puts back, approved by him;
// no other destructive word; each of the four bodies is its last file's body with only the numbers changed);
// that it refuses a body it was not written against and keeps nothing then; that nothing else changes; and what
// an organiser can now do: start with 30 teams but not 31, add teams on the desk up to 30, tag a team 30's owner
// and say they play, sell to team 30, add 500 players from one sheet but not 501, and never pass 500 in all.
// Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auction_30_teams.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: auction_30_teams.check.mjs <supabase/migrations>");
const read = (f) => fs.readFileSync(`${M}/${f}`, "utf8");
const BASE = read("20261216_auctions.sql");
const WEEK = read("20261217_auction_guardrails.sql");
const TAGS = read("20261222_auction_owner_tags.sql");
const PLAYS = read("20261224_auction_owner_plays.sql");
const MONTH = read("20261231_auction_monthly.sql");
const FILE = read("20270128_auction_30_teams.sql");
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

// ── The file's own rules ──
const code = FILE.replace(/^\s*--.*$/gm, "");
eq((FILE.match(/drop/gi) ?? []).length, 1, "the word drop once in the whole file, comments included");
ok(/^alter table private\.auction_teams\n  drop constraint if exists auction_teams_id_check,\n  add constraint auction_teams_id_check check \(id between 1 and 30\);$/m.test(FILE), "and it is the one approved change: the team id check taken off and put back in the same statement");
assert.doesNotMatch(FILE, /delete|truncate/i, "no other destructive word, not even inside another word");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere (the apply tool mangles them)");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
assert.match(code.trimStart(), /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
// Outside the four function bodies (which are their old files' bodies, checked below).
const outside = code.replace(/as \$\$[\s\S]*?\$\$;/g, "as $$ $$;");
assert.doesNotMatch(outside, /insert into|update |create table|create (unique )?index|create (or replace )?trigger|create policy|cron\.|grant |revoke /i, "no row, table, index, trigger, policy, job or grant");
passed += 5;
const FNS = ["public.auction_create", "public.auction_act", "public.auction_team_tag", "public.auction_team_owner_plays"];
eq([...FILE.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)\(/g)].map((m) => m[1]), FNS, "exactly these four functions, made again");
// Each body is the body of the file it last came from, with only these numbers changed.
const fnOf = (sql, name) => {
  const i = sql.lastIndexOf(`create or replace function ${name}(`);
  assert.ok(i >= 0, `${name} is in its file`);
  const a = sql.indexOf("$$", i) + 2;
  return { head: sql.slice(i, a), body: sql.slice(a, sql.indexOf("$$", a)) };
};
const CHANGES = {
  "public.auction_create": [MONTH, [["if v_teams < 2 or v_teams > 16 ", "if v_teams < 2 or v_teams > 30 "]]],
  "public.auction_act": [BASE, [["          if v_n > 16 then\n", "          if v_n > 30 then\n"], ["jsonb_array_length(p_data -> 'players') > 400 then", "jsonb_array_length(p_data -> 'players') > 500 then"]]],
  "public.auction_team_tag": [TAGS, [["p_team < 1 or p_team > 16\n", "p_team < 1 or p_team > 30\n"]]],
  "public.auction_team_owner_plays": [PLAYS, [["p_team < 1 or p_team > 16 or p_plays is null", "p_team < 1 or p_team > 30 or p_plays is null"]]],
};
for (const [name, [from, swaps]] of Object.entries(CHANGES)) {
  const was = fnOf(from, name);
  const is = fnOf(FILE, name);
  eq(is.head, was.head, `${name}: the same signature, language, security and search_path`);
  let body = was.body;
  for (const [a, b] of swaps) {
    eq(body.split(a).length - 1, 1, `${name}: "${a.trim()}" is in the old body once`);
    body = body.replace(a, b);
  }
  eq(is.body, body, `${name}: the old body with only those numbers changed`);
}

// ── Stand-ins for what the files read ──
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
create table private.player_badges (user_id uuid primary key, medal text, medals smallint not null default 0);
create function private.email_site_owner(p_user_id uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from private.test_owners o where o.user_id = p_user_id) $$;
create function public._caller_key(p_token text) returns text language sql stable as $$ select case when p_token like 'key:%' then substr(p_token, 5) end $$;
create function public._is_admin_key(k text) returns boolean language sql stable as $$ select k = 'the-owner' $$;
`;
const production = async (db) => {
  await db.exec(PRELUDE);
  for (const f of [BASE, WEEK]) await db.exec(f);
  for (const f of [TAGS, PLAYS, MONTH]) await db.exec(`begin; ${f}; commit;`);
};
const md5s = async (db) => Object.fromEntries((await db.query(`select p.proname, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = any ($1)`, [FNS.map((f) => f.slice(7))])).rows.map((r) => [r.proname, r.h]));
const idCheck = async (db) => (await db.query(`select pg_get_constraintdef(oid) as d from pg_constraint where conrelid = 'private.auction_teams'::regclass and conname = 'auction_teams_id_check'`)).rows.map((r) => r.d);

// ── The guard ──
{
  const db = new PGlite();
  await db.exec(PRELUDE);
  await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /apply 20261216_auctions\.sql/, "without the auctions it stops and says what is missing");
  await db.exec("rollback");
  await db.close();
}
{
  const db = new PGlite();
  await production(db);
  // The bodies these files make are the bodies production had on 19 Dec 2026 (read that day).
  eq(await md5s(db), { auction_create: "955bc86a89084b77730898857761ced3", auction_act: "d0ec181d15bbd4da640753f48aaa56f4", auction_team_tag: "b449873c08eb1c8bfb3cc4e39992e3d8", auction_team_owner_plays: "6d94b5b1e272ef965df2aa53c60a28af" }, "the files make production's bodies");
  eq(await idCheck(db), ["CHECK (((id >= 1) AND (id <= 16)))"], "and production's team id check");
  await db.exec(`create or replace function public.auction_team_tag(p_key text, p_code text, p_secret text, p_team integer, p_username text) returns jsonb language sql as $$ select '{"r":"someone elses"}'::jsonb $$`);
  await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /auction_team_tag is not the body this file was written against/, "a body it was not written against is never written over");
  await db.exec("rollback");
  eq(await idCheck(db), ["CHECK (((id >= 1) AND (id <= 16)))"], "and nothing of the file was kept: the check is still 16");
  eq((await md5s(db)).auction_act, "d0ec181d15bbd4da640753f48aaa56f4", "nor the desk's function");
  await db.close();
}

// ── Applied ──
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await production(db);
const everything = async () => ({
  fns: await q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h, p.prosecdef, p.provolatile, array_to_string(p.proconfig, ',') as cfg, array_to_string(p.proacl, ',') as acl from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') order by 1`),
  cons: await q(`select c.conrelid::regclass::text as t, c.conname, pg_get_constraintdef(c.oid) as d from pg_constraint c join pg_namespace n on n.oid = c.connamespace where n.nspname in ('public', 'private') order by 1, 2`),
  cols: await q(`select table_schema, table_name, column_name, data_type, column_default, is_nullable from information_schema.columns where table_schema in ('public', 'private') order by 1, 2, ordinal_position`),
  idx: await q(`select indexname, indexdef from pg_indexes where schemaname in ('public', 'private') order by 1`),
  trg: await q(`select tgname, tgrelid::regclass::text as t from pg_trigger where not tgisinternal order by 1`),
});
const before = await everything();
await db.exec(`begin; ${FILE}; commit;`);
const once = await everything();
await db.exec(`begin; ${FILE}; commit;`); // safe to run again
const after = await everything();
eq(after, once, "running it a second time changes nothing");
eq(await md5s(db), { auction_create: "b215fc6b32a978c2af8cbff17e78219d", auction_act: "2c9040ffd6e953893fdc3e706e1a2fab", auction_team_tag: "9b10ab4e68d83350848a59fd9120a97a", auction_team_owner_plays: "e73a24cc69d7d18aca24ef886ccf4dd9" }, "the four bodies are the ones the file's guard names as its own");
eq(await idCheck(db), ["CHECK (((id >= 1) AND (id <= 30)))"], "the team id check is 1 to 30");
eq(after.fns.filter((x) => !FNS.some((f) => x.f.startsWith(`${f.slice(7)}(`))), before.fns.filter((x) => !FNS.some((f) => x.f.startsWith(`${f.slice(7)}(`))), "every other function is exactly as it was");
eq(after.fns.filter((x) => FNS.some((f) => x.f.startsWith(`${f.slice(7)}(`))).map(({ f, prosecdef, provolatile, cfg, acl }) => ({ f, prosecdef, provolatile, cfg, acl })), before.fns.filter((x) => FNS.some((f) => x.f.startsWith(`${f.slice(7)}(`))).map(({ f, prosecdef, provolatile, cfg, acl }) => ({ f, prosecdef, provolatile, cfg, acl })), "and the four keep their signature, security, search_path and grants");
eq(after.cons.filter((c) => c.conname !== "auction_teams_id_check"), before.cons.filter((c) => c.conname !== "auction_teams_id_check"), "every other constraint is as it was");
eq([after.cols, after.idx, after.trg], [before.cols, before.idx, before.trg], "no column, index or trigger changed");

// ── What an organiser can do now ──
const S1 = "ab".repeat(32);
const MEERA = "22222222-2222-4222-8222-222222222222";
const OWNER = "44444444-4444-4444-8444-444444444444";
await db.exec(`insert into private.test_owners values ('${OWNER}')`);
await db.exec(`insert into public.usernames values ('${MEERA}', 'meera_k', true)`);
const settings = { purse: 100000, minSquad: 1, maxSquad: 30, basePrice: 1000, steps: [{ upTo: null, by: 500 }], timer: 30, bidTimer: 15, mode: "room", autoSell: false, autoNext: "off", unit: "points", registration: true, tournament: null };
const team = (i) => ({ name: `Team ${i}`, short: null, color: "#e11d48", owner: `Owner ${i}`, purse: null });
const teams = (n) => Array.from({ length: n }, (_, i) => team(i + 1));
let net = 0;
const NET = () => (++net).toString(16).padStart(32, "0");
const create = async (c, n, user = OWNER) => (await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5) as r`, [c, S1, user, JSON.stringify({ name: "Cup", settings, teams: teams(n) }), NET()]))[0].r;
const act = async (c, op, d = {}) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [c, S1, op, JSON.stringify(d)]))[0].r;
const teamCount = async (c) => (await q(`select count(*)::int as n, max(id)::int as top from private.auction_teams where code = $1 and not removed`, [c]))[0];
const playerCount = async (c) => (await q(`select count(*)::int as n from private.auction_players where code = $1 and status in ('upcoming', 'sold', 'unsold', 'pending')`, [c]))[0].n;

// Starting one.
eq((await create("a30000000001", 31)).r, "bad", "31 teams are refused");
eq((await create("a30000000002", 30)).r, "ok", "30 teams are taken");
eq(await teamCount("a30000000002"), { n: 30, top: 30 }, "with ids 1 to 30");
eq((await create("a30000000003", 17)).r, "ok", "17 are taken (16 was the most before)");
eq((await create("a30000000004", 2)).r, "ok", "and 2 still are");
eq((await create("a30000000005", 1)).r, "bad", "and 1 still isn't");

// Teams added on the desk.
const D = "a30000000003";
for (let i = 18; i <= 30; i++) eq((await act(D, "team_add", { name: `Desk ${i}`, short: null, color: "#0f766e", owner: null, purse: null })).r, "ok", `team ${i} added on the desk`);
eq(await teamCount(D), { n: 30, top: 30 }, "30 teams now");
eq((await act(D, "team_add", { name: "One too many", short: null, color: "#0f766e", owner: null, purse: null })).r, "limit", "a 31st is refused as over the limit");
eq((await act("a30000000002", "team_add", { name: "Thirty one", short: null, color: "#0f766e", owner: null, purse: null })).r, "limit", "and on an auction made with 30");
eq((await act(D, "team_remove", { id: 30 })).r, "ok", "team 30 taken out");
eq((await act(D, "team_add", { name: "New 30", short: null, color: "#0f766e", owner: null, purse: null })).r, "ok", "its place used again");
eq((await q(`select id from private.auction_teams where code = $1 and name = 'New 30'`, [D]))[0].id, 30, "as team 30");

// Team 30's owner: tagged and playing.
const tag = async (c, t, u) => (await q(`select public.auction_team_tag('live-key', $1, $2, $3, $4) as r`, [c, S1, t, u]))[0].r.r;
const plays = async (c, t, p) => (await q(`select public.auction_team_owner_plays('live-key', $1, $2, $3, $4) as r`, [c, S1, t, p]))[0].r.r;
eq(await tag(D, 30, "meera_k"), "ok", "team 30's owner tagged with a public profile");
eq(await tag(D, 31, "meera_k"), "bad", "there is no team 31 to tag");
eq(await tag(D, 0, "meera_k"), "bad", "nor a team 0");
eq(await plays(D, 30, true), "ok", "team 30's owner said to play");
eq(await plays(D, 31, true), "bad", "team 31 refused");
eq((await q(`select public.auction_owner_plays('live-key', $1) as r`, [D]))[0].r, [30], "everyone reads team 30's owner plays");

// Players: 500 from one sheet, and never more than 500 in all.
const P = "a30000000002";
const player = (i) => ({ name: `Player ${i}`, role: "all", set: null, base: null, stats: {}, username: null });
const sheet = (from, n) => Array.from({ length: n }, (_, i) => player(from + i));
eq((await act(P, "players_add", { players: sheet(1, 501) })).r, "bad", "a sheet of 501 is refused");
eq(await playerCount(P), 0, "and adds nobody");
const big = await act(P, "players_add", { players: sheet(1, 500) });
eq(big.r, "ok", "a sheet of 500 is taken in one go");
eq(await playerCount(P), 500, "500 players on the list");
eq((await act(P, "player_add", player(501))).r, "limit", "a 501st by hand is refused");
eq((await act(P, "players_add", { players: sheet(501, 1) })).r, "limit", "and from a sheet");
eq((await act(P, "player_remove", { id: 500 })).r, "ok", "one taken out");
eq((await act(P, "player_add", player(502))).r, "ok", "makes room for one");
const Q = "a30000000004";
eq((await act(Q, "players_add", { players: sheet(1, 100) })).r, "ok", "100 first");
eq((await act(Q, "players_add", { players: sheet(101, 401) })).r, "limit", "then 401 more would pass 500 and are refused whole");
eq(await playerCount(Q), 100, "nobody of them added");
eq((await act(Q, "players_add", { players: sheet(101, 400) })).r, "ok", "400 more makes exactly 500");

// Selling to team 30 works like any team.
eq((await act(P, "start")).r, "ok", "the auction starts");
eq((await act(P, "open", { player: 1 })).r, "ok", "a player up");
eq((await act(P, "bid", { player: 1, team: 30, amount: 1000 })).r, "ok", "team 30 bids");
eq((await act(P, "sold", { player: 1 })).r, "ok", "and the player is sold");
eq((await q(`select team, price from private.auction_players where code = $1 and id = 1`, [P]))[0], { team: 30, price: 1000 }, "to team 30");
const view = (await q(`select public.auction_get('live-key', $1) as v`, [P]))[0].v;
eq(view.teams.length, 30, "everyone reads 30 teams");
eq(view.teams.find((t) => t.id === 30).name, "Team 30", "team 30 among them");

console.log(`auction_30_teams.check: ${passed} checks passed`);
