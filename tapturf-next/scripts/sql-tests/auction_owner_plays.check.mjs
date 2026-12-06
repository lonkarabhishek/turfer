// Applies 20261216_auctions.sql, 20261222_auction_owner_tags.sql and 20261224_auction_owner_plays.sql (twice) to an
// in-memory Postgres (PGlite) with stand-ins for what they read, and checks "the owner also plays": the file's
// rules (none of the destructive keywords even inside a word, no backslash, no function from before touched); that
// it refuses to run without the auctions; the organiser's change (the secret, a yes or a no, a change that changes
// nothing, the rev); what everyone reads (the team ids, never anything else); that a team taken out and a place
// used again go back to "no"; that the desk's own changes and the owner's tag leave it alone, and it leaves them
// alone. Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auction_owner_plays.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: auction_owner_plays.check.mjs <supabase/migrations>");
const BASE = fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8");
const TAGS = fs.readFileSync(`${M}/20261222_auction_owner_tags.sql`, "utf8");
const FILE = fs.readFileSync(`${M}/20261224_auction_owner_plays.sql`, "utf8");
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

const code = FILE.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive words, not even inside another word");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere (the apply tool mangles them)");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
assert.match(FILE, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /insert into|create table|create (unique )?index|cron\./i, "no new table, index, row or job");
assert.deepEqual([...code.matchAll(/\bupdate\s+([a-z_.]+)/gi)].map((m) => m[1]), ["on", "private.auction_teams"], "its one write is the team's own yes or no (the other is the trigger's 'before update on')");
assert.deepEqual([...FILE.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), ["private.auction_team_owner_plays_keep", "public.auction_team_owner_plays", "public.auction_owner_plays"], "three new functions");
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
await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /apply 20261216_auctions.sql first/, "without the auctions file it stops and says what is missing");
await db.exec("rollback");
passed++;
await db.exec(BASE);
await db.exec(`
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean not null default true);
create table private.player_badges (user_id uuid primary key, medal text, medals smallint not null default 0);
`);
await db.exec(`begin; ${TAGS}; commit;`);
const NEW_FNS = ["auction_team_owner_plays_keep", "auction_team_owner_plays", "auction_owner_plays"];
const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname <> all ($1) order by 1`, [NEW_FNS]);
const columns = () => q(`select table_schema, table_name, column_name, data_type from information_schema.columns where table_schema in ('public', 'private') order by 1, 2, ordinal_position`);
const before = { fns: await fns(), columns: await columns() };
await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`); // safe to run again
eq(await fns(), before.fns, "every function from before is as it was");
eq((await columns()).filter((c) => !before.columns.some((b) => b.table_name === c.table_name && b.column_name === c.column_name)).map((c) => `${c.table_schema}.${c.table_name}.${c.column_name} ${c.data_type}`), ["private.auction_teams.owner_plays boolean"], "one new column");
eq((await q(`select count(*)::int as n from pg_trigger where tgname = 'auction_teams_owner_plays_keep'`))[0].n, 1, "one trigger after running it twice");
eq((await q(`select count(*)::int as n from pg_proc where proname = any ($1)`, [NEW_FNS]))[0].n, 3, "three functions, no overloads");

const S1 = "ab".repeat(32);
const S2 = "cd".repeat(32);
const ASHA = "11111111-1111-4111-8111-111111111111";
const settings = { purse: 10000, minSquad: 1, maxSquad: 4, basePrice: 1000, steps: [{ upTo: null, by: 500 }], timer: 30, bidTimer: 15, mode: "room", autoSell: false, autoNext: "off", unit: "points", registration: true, tournament: null };
const team = (name, owner = null) => ({ name, short: null, color: "#e11d48", owner, purse: null });
const A = "t00000000001";
await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5)`, [A, S1, ASHA, JSON.stringify({ name: "Cup", settings, teams: [team("One", "Asha"), team("Two"), team("Three", "Meera")] }), "0".repeat(32)]);
const act = async (op, d = {}) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [A, S1, op, JSON.stringify(d)]))[0].r.r;
const set = async (teamId, plays, o = {}) => (await q(`select public.auction_team_owner_plays($1, $2, $3, $4, $5) as r`, [o.key ?? "live-key", o.code ?? A, o.secret ?? S1, teamId, plays]))[0].r;
const plays = async (c = A, key = "live-key") => (await q(`select public.auction_owner_plays($1, $2) as r`, [key, c]))[0].r;
const rev = async () => Number((await q(`select rev from private.auctions where code = $1`, [A]))[0].rev);
await db.exec(`insert into public.usernames values ('${ASHA}', 'asha_rao', true)`);

eq(await plays(), [], "no owner is said to play until the organiser says so");
const r0 = await rev();
eq(await set(1, true), { r: "ok", rev: r0 + 1 }, "the organiser says team 1's owner plays, and the rev everyone follows goes up");
eq(await set(1, true), { r: "ok", rev: r0 + 1 }, "the same again changes nothing and counts as no change");
eq(await set(3, true), { r: "ok", rev: r0 + 2 }, "and team 3's");
eq(await plays(), [1, 3], "everyone reads the team ids, in order");
eq((await set(9, true)).r, "bad", "no such team");
eq((await set(0, true)).r, "bad", "a team number that is none");
eq((await set(2, null)).r, "bad", "neither yes nor no");
eq((await set(2, true, { secret: S2 })).r, "forbidden", "not without the organiser's secret");
eq((await set(2, true, { key: "wrong" })).r, "unavailable", "not without the key");
eq((await set(2, true, { code: "zzzzzzzzzzzz" })).r, "gone", "no such auction");
eq(await rev(), r0 + 2, "no refusal moved the rev");
eq((await set(3, false)).r, "ok", "and back to no");
eq(await plays(), [1], "it is gone from everyone's read");

// The desk's own changes and the owner's tag leave it alone; it leaves them alone.
eq(await act("team_edit", { id: 1, name: "One FC", short: "ONE", color: "#e11d48", owner: "Asha R", purse: 10000 }), "ok", "the team edited on the desk");
eq((await q(`select public.auction_team_tag('live-key', $1, $2, 1, 'asha_rao') as r`, [A, S1]))[0].r.r, "ok", "its owner tagged with a profile");
eq(await plays(), [1], "its owner still plays");
eq((await set(1, false)).r, "ok", "said not to play");
eq((await q(`select owner, owner_username, owner_plays from private.auction_teams where code = $1 and id = 1`, [A]))[0], { owner: "Asha R", owner_username: "asha_rao", owner_plays: false }, "the name and the tag are as they were");
// The squad and the money are untouched: the owner is no player row.
eq((await set(1, true)).r, "ok", "plays again");
eq((await q(`select count(*)::int as n from private.auction_players where code = $1`, [A]))[0].n, 0, "no player row is made for an owner");
eq(Number((await q(`select private.auction_left($1, 1::smallint) as n`, [A]))[0].n), 10000, "and the purse is whole");

// A team taken out goes back to no; its place used again starts at no.
eq((await set(3, true)).r, "ok", "the third team's owner plays");
eq(await act("team_remove", { id: 3 }), "ok", "then the team is taken out");
eq((await q(`select owner_plays from private.auction_teams where code = $1 and id = 3`, [A]))[0].owner_plays, false, "its yes went with it");
eq((await set(3, true)).r, "bad", "a team that is out takes no change");
eq(await act("team_add", { name: "New Three", short: null, color: "#e11d48", owner: null, purse: null }), "ok", "its place used again for a new team");
eq((await q(`select id, removed, owner_plays from private.auction_teams where code = $1 and name = 'New Three'`, [A]))[0], { id: 3, removed: false, owner_plays: false }, "which starts at no");
eq(await plays(), [1], "only team 1's owner plays");

eq(await plays("zzzzzzzzzzzz"), null, "no such auction");
eq(await plays("BAD"), null, "a code that isn't one");
let threw = false;
try { await plays(A, "wrong"); } catch { threw = true; }
ok(threw, "not without the key");
eq(await act("remove"), "ok", "the auction taken down");
eq(await plays(), null, "answers nothing");
eq((await set(1, false)).r, "gone", "and takes no change");
for (const [fn, args] of [["auction_team_owner_plays", "text, text, text, integer, boolean"], ["auction_owner_plays", "text, text"]]) {
  for (const role of ["anon", "authenticated"]) {
    const [{ can }] = await q(`select has_function_privilege($1, 'public.${fn}(${args})', 'execute') as can`, [role]);
    ok(can, `${role} can call the keyed ${fn}`);
  }
}
const [{ can: trig }] = await q(`select has_function_privilege('anon', 'private.auction_team_owner_plays_keep()', 'execute') as can`);
ok(!trig, "the trigger's function is nobody's to call");

console.log(`auction_owner_plays.check: ${passed} checks passed`);
