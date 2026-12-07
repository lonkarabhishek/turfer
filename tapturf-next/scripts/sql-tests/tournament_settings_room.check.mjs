// Applies 20261021_live_matches.sql, the key checks of 20261021_accounts_usernames.sql,
// 20261102_live_tournaments.sql, 20261215_tournament_fixture_choices.sql and then
// 20261227_tournament_settings_room.sql (twice) to an in-memory Postgres (PGlite),
// with the stand-ins tournament_fixture_choices.check.mjs uses, and checks: the
// file's rules (additive, none of the destructive keywords even inside a word or
// a comment, no backslash, one function made again and no other touched, no
// table, index, trigger or job); that the function before it is the body
// production has and the one after it is the body the file says; that the check
// only got wider, and only in size (every settings value that passed still
// passes, one over 2000 bytes and within 4000 passes now, one over 4000 is still
// refused, every other rule answers as before); that a tournament whose awards
// are customised as far as the app lets them be (the MVP, every award renamed,
// the section renamed, five awards of the organiser's own, every winner named,
// one award a player) with a venue and an owner for each of twelve teams is
// refused before the file and made, read back whole and changed after it; and
// that the guard refuses a body it was not written against. Never touches a
// real database.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/tournament_settings_room.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: tournament_settings_room.check.mjs <supabase/migrations>");
const NAME = "20261227_tournament_settings_room.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
const BEFORE_MD5 = "ca5b42bfadfefd7b21805e56363f514b";
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

// ── 1. The file's own rules ──
const code = NEW.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(NEW, /drop|delete|truncate/i, "none of the destructive keywords, not in a comment, not inside a word");
assert.ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(NEW, /[—–]/, "no em or en dashes");
assert.match(code.trimStart(), /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /create table|alter table|create index|insert |update |\bpolicy\b|\btrigger\b|cron\.schedule|references\s|grant /i, "makes no table or index, writes nothing, no policy, trigger, job or grant");
passed += 5;
eq([...NEW.matchAll(/create or replace function (\w+)\.(\w+)\(/gi)].map((m) => `${m[1]}.${m[2]}`), ["private.tournament_settings_ok"], "exactly this one function");
eq((code.match(/set search_path = ''/g) ?? []).length, 1, "an empty search_path");
eq((code.match(/revoke all on function private\.tournament_settings_ok\(jsonb\) from public, anon, authenticated;/g) ?? []).length, 1, "nobody is granted it");
ok(/\bimmutable\b/.test(code), "immutable, as a table's check needs");
// Word for word the body from before, but for the one number.
const bodyOf = (sql) => {
  const a = sql.indexOf("create or replace function private.tournament_settings_ok");
  const b = sql.indexOf("$$;", a);
  assert.ok(a >= 0 && b > a);
  return sql.slice(sql.indexOf("as $$", a) + 5, b);
};
const OLD = fs.readFileSync(`${M}/20261215_tournament_fixture_choices.sql`, "utf8");
eq(bodyOf(NEW), bodyOf(OLD).replace("octet_length(j::text) <= 2000", "octet_length(j::text) <= 4000"), "the body from before with the one number changed");
ok(bodyOf(OLD).includes("octet_length(j::text) <= 2000"), "and that number was there to change");

// ── 2. A database as production has it ──
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(`
create role anon; create role authenticated;
create schema private;
create schema cron;
create table cron.jobs (name text primary key, schedule text, command text);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as
  $$ insert into cron.jobs values (job_name, schedule, command) on conflict (name) do update set schedule = excluded.schedule, command = excluded.command returning 1::bigint $$;
create table private.app_secrets (name text primary key, value text not null);
create table public.users (id uuid primary key, name character varying, email text, phone text);
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean default true);
create function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as
  $$ select coalesce(current_setting('test.owner', true), '') = 'yes' $$;
`);
await db.exec(fs.readFileSync(`${M}/20261021_live_matches.sql`, "utf8"));
const accounts = fs.readFileSync(`${M}/20261021_accounts_usernames.sql`, "utf8");
const block = (from) => {
  const a = accounts.indexOf(from);
  const b = accounts.indexOf("$$;", a);
  assert.ok(a >= 0 && b > a, `no ${from}`);
  return accounts.slice(a, b + 3);
};
await db.exec(block("create or replace function private.account_key_ok"));
await db.exec(block("create or replace function private.live_key_ok"));
await db.exec(`
insert into private.app_secrets (name, value) values ('account', 'account-key') on conflict (name) do update set value = excluded.value;
update private.app_secrets set value = 'live-key' where name = 'live_write';
`);
await db.exec(fs.readFileSync(`${M}/20261102_live_tournaments.sql`, "utf8"));
await db.exec(`begin; ${OLD}; commit;`);

const S1 = "ab".repeat(32);
const NET = (n = 0) => String(n).padStart(32, "0");
const settings = (over = {}) => ({ format: "league", legs: 1, matches: 0, playoffs: "semis", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: null, starts: null, ends: null, ...over });
const passes = async (s) => (await q(`select private.tournament_settings_ok($1::jsonb) as r`, [JSON.stringify(s)]))[0].r;
// The size the database counts: the jsonb's own text.
const size = async (s) => (await q(`select octet_length($1::jsonb::text) as n`, [JSON.stringify(s)]))[0].n;
const team = (name) => ({ name, short: null });
const fx = (id, home, away, over = {}) => ({ id, stage: "league", slot: null, round: Math.min(id, 99), seq: id - 1, home, away, day: null, time: null, result: null, ...over });
const create = async (code, d, net = NET()) => (await q(`select public.tournament_create($1, $2, $3, $4::jsonb, $5) as r`, ["live-key", code, S1, JSON.stringify(d), net]))[0].r;
const update = async (code, op, d = {}) => (await q(`select public.tournament_update($1, $2, $3, $4, $5::jsonb) as r`, ["live-key", code, S1, op, JSON.stringify(d)]))[0].r;
const get = async (code) => (await q(`select public.tournament_get($1, $2) as r`, ["live-key", code]))[0].r;
const md5 = async () => (await q(`select md5(p.prosrc) as h from pg_proc p where p.oid = to_regprocedure('private.tournament_settings_ok(jsonb)')`))[0].h;
const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') order by 1`);
const shape = async () => q(`select c.relname, c.relkind, (select count(*)::int from pg_attribute a where a.attrelid = c.oid and a.attnum > 0) as cols, (select count(*)::int from pg_constraint k where k.conrelid = c.oid) as checks, (select count(*)::int from pg_trigger g where g.tgrelid = c.oid and not g.tgisinternal) as triggers from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private') and c.relkind in ('r', 'i', 'v') order by 1`);

// Awards as far as the app lets an organiser take them (lib/tournament/awards.ts readAwards: six awards, names of 30,
// winners of 40, five of their own), with a venue at full length and an owner for each of twelve teams.
const KEYS = ["match", "mvp", "player", "batter", "bowler", "fielder"];
const FULL_AWARDS = {
  has: KEYS,
  won: Object.fromEntries(KEYS.slice(1).map((k) => [k, { name: "w".repeat(40), team: 12 }])),
  title: "t".repeat(30),
  names: Object.fromEntries(KEYS.map((k) => [k, "n".repeat(30)])),
  more: Array.from({ length: 5 }, () => ({ name: "m".repeat(30), won: { name: "w".repeat(40), team: 12 } })),
  once: true,
};
const VENUE = { id: "0b6c9a52-6f2b-4d0e-9a53-3a5d8c1e2f11", slug: "x".repeat(120), name: "y".repeat(80), area: "z".repeat(60) };
const OWNERS = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [String(i + 1), { name: "o".repeat(40), plays: true }]));
const MOST = settings({ venue: VENUE, starts: "2026-12-12", ends: "2026-12-13", listed: true, owners: OWNERS, fixtureOvers: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [String(i + 1), 20])), awards: FULL_AWARDS });
const mostSize = await size(MOST);
ok(mostSize > 2000 && mostSize < 4000, `the most the app can send is over the old limit and inside the new one (${mostSize} bytes)`);
// As a tournament from before the MVP has them: well inside the old limit.
const PLAIN = settings({ awards: { has: ["match", "player", "batter", "bowler", "fielder"], won: { player: { name: "Asha Rao", team: 1 } } } });
ok((await size(PLAIN)) < 500, "awards as they were are small");

// Every rule the check has, each tried at both sizes.
const FORMATS = ["league", "bilateral", "tri"];
const grid = [];
for (const format of FORMATS) for (const legs of [0, 1, 2, 3, 4, 5, "2", null]) for (const playoffs of ["none", "final", "semis", "ipl", "quarters", null]) grid.push(settings({ format, legs, playoffs }));
const odd = [settings({ overs: 500 }), settings({ points: { win: 200, tie: 1, nr: 1, loss: 0 } }), settings({ matches: 10 }), settings({ format: "knockout" }), settings({ starts: "5 Dec" }), settings({ venue: { id: "x", name: "y" } }), settings({ each: 4 }), "x", [], null];
const pad = (n) => ({ pad: "p".repeat(n) });
const big = [...grid, ...odd.filter((s) => s && typeof s === "object" && !Array.isArray(s))].map((s) => ({ ...s, ...pad(2500) }));
const answers = async (list) => Promise.all(list.map(passes));

eq(await md5(), BEFORE_MD5, "before the file: the body production has (md5 read from production on 7 Dec 2026)");
const was = await answers([...grid, ...odd]);
ok(await passes(PLAIN), "before the file: awards as they were pass");
ok(!(await passes(MOST)), "before the file: the most the app can send is refused for its size");
ok((await answers(big)).every((r) => !r), "before the file: nothing over 2000 bytes passes");
const TWELVE = Array.from({ length: 12 }, (_, i) => team(`Team ${i + 1}`));
eq(await create("room00000001", { name: "Too soon", settings: MOST, teams: TWELVE, fixtures: [fx(1, 1, 2)] }), { r: "bad" }, "before the file a create with them is refused whole");
eq((await q(`select count(*)::int as n from private.tournaments`))[0].n, 0, "nothing was made");
eq(await create("room00000002", { name: "Plain Cup", settings: PLAIN, teams: TWELVE, fixtures: [fx(1, 1, 2)] }, NET(1)), { r: "ok", rev: 1 }, "before the file a tournament with the usual awards is made");
eq((await update("room00000002", "settings", { name: "Plain Cup", settings: MOST })).r, "bad", "and a change that takes it over 2000 bytes is refused");
eq((await get("room00000002")).settings, PLAIN, "leaving it as it was");

const before = { fns: await fns(), shape: await shape() };
await db.exec(`begin; ${NEW}; commit;`);
const AFTER_MD5 = await md5();
await db.exec(`begin; ${NEW}; commit;`); // safe to run again
eq(await md5(), AFTER_MD5, "run twice: the same body");
ok(NEW.includes(`'${BEFORE_MD5}', '${AFTER_MD5}'`), `the guard names the body before and the body after (${AFTER_MD5})`);
ok(new RegExp(`after it, ${AFTER_MD5}\\.`).test(NEW), "and the header says the md5 to compare with production once applied");
eq((await fns()).filter((r) => !/tournament_settings_ok/.test(r.f)), before.fns.filter((r) => !/tournament_settings_ok/.test(r.f)), "every other function is as it was");
eq(await shape(), before.shape, "no table, column, constraint, index or trigger added or changed");
eq(await q(`select name from cron.jobs order by 1`), [{ name: "live-matches-expire" }, { name: "live-tournaments-iphash" }], "no job added");
eq((await q(`select has_function_privilege('anon', 'private.tournament_settings_ok(jsonb)', 'execute') as a, has_function_privilege('authenticated', 'private.tournament_settings_ok(jsonb)', 'execute') as b`))[0], { a: false, b: false }, "still nobody's to call");

// ── 3. Only wider, and only in size ──
eq(await answers([...grid, ...odd]), was, "every answer under 2000 bytes is exactly as before");
// Over the old limit and inside the new one: the answer is the same settings' own answer, so size alone no longer decides.
const smallOf = [...grid, ...odd.filter((s) => s && typeof s === "object" && !Array.isArray(s))];
eq(await answers(big), await answers(smallOf), "between 2000 and 4000 bytes: each passes exactly when it would at its usual size");
ok((await answers(big)).some((r) => r) && (await answers(big)).some((r) => !r), "some of those pass and some are refused: every other rule still decides");
ok(await passes(MOST), "the most the app can send passes now");
ok(await passes(PLAIN), "awards as they were pass as before");
ok(!(await passes(settings(pad(4100)))), "over 4000 bytes is still refused");
ok(await passes(settings(pad(3800))), "and just inside it passes");
{
  // The limit is the settings' own text: exactly 4000 bytes passes, one more does not.
  const base = await size(settings(pad(0)));
  eq([await size(settings(pad(4000 - base))), await passes(settings(pad(4000 - base)))], [4000, true], "4000 bytes exactly: passes");
  eq([await size(settings(pad(4001 - base))), await passes(settings(pad(4001 - base)))], [4001, false], "4001 bytes: refused");
}

// ── 4. Made, read back and changed through the functions from before ──
eq(await create("room00000003", { name: "Sunday Cup", settings: MOST, teams: TWELVE, fixtures: [fx(1, 1, 2), fx(2, 3, 4)] }, NET(2)), { r: "ok", rev: 1 }, "a tournament with awards customised all the way is made");
let t = await get("room00000003");
eq(t.settings, MOST, "and its settings are read back whole, awards and all");
eq(t.settings.awards.more.length, 5, "the organiser's five own awards among them");
eq((await update("room00000002", "settings", { name: "Plain Cup", settings: MOST })).r, "ok", "the change that was refused before passes now");
eq((await get("room00000002")).settings.awards, FULL_AWARDS, "and is kept");
// Renaming one award and naming a winner, as the Awards sheet sends it: the settings whole.
const renamed = { ...MOST, awards: { ...FULL_AWARDS, names: { ...FULL_AWARDS.names, mvp: "Man of the tournament" }, once: undefined } };
eq((await update("room00000003", "settings", { name: t.name, settings: renamed })).r, "ok", "a later change to the awards passes");
t = await get("room00000003");
eq([t.settings.awards.names.mvp, Object.hasOwn(t.settings.awards, "once")], ["Man of the tournament", false], "the new name is kept and the choice that was taken off is gone");
eq((await update("room00000003", "settings", { name: t.name, settings: { ...MOST, ...pad(2000) } })).r, "bad", "settings over 4000 bytes are still refused on a change");
eq((await update("room00000003", "settings", { name: t.name, settings: { ...MOST, playoffs: "quarters" } })).r, "bad", "and so is anything the check refused before");
eq((await q(`select count(*)::int as n from private.tournaments t where not private.tournament_settings_ok(t.settings)`))[0].n, 0, "every stored tournament passes its own check");

// ── 5. The guard ──
await db.exec(`create or replace function private.tournament_settings_ok(j jsonb) returns boolean language sql immutable set search_path = '' as $$ select true $$;`);
let refused = "";
try { await db.exec(`begin; ${NEW}; commit;`); } catch (e) { refused = String(e.message); await db.exec("rollback"); }
ok(/not the body this file was written against/.test(refused), "a body it was not written against is refused");
eq((await q(`select private.tournament_settings_ok('"x"'::jsonb) as r`))[0].r, true, "and left as it was");
// On a database that has not had 20261215 yet, the body is an earlier one: refused too.
const FIRST = fs.readFileSync(`${M}/20261102_live_tournaments.sql`, "utf8");
const firstAt = FIRST.indexOf("create or replace function private.tournament_settings_ok");
await db.exec(`begin; ${FIRST.slice(firstAt, FIRST.indexOf("$$;", firstAt) + 3)} commit;`);
refused = "";
try { await db.exec(`begin; ${NEW}; commit;`); } catch (e) { refused = String(e.message); await db.exec("rollback"); }
ok(/not the body this file was written against/.test(refused), "and so is the body from before 20261215");
await db.close();

console.log(`tournament_settings_room: ${passed} checks passed`);
