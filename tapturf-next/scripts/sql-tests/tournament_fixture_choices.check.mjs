// Applies 20261021_live_matches.sql, the key checks of 20261021_accounts_usernames.sql,
// 20261102_live_tournaments.sql and then 20261215_tournament_fixture_choices.sql
// (twice) to an in-memory Postgres (PGlite), with the stand-ins
// live_tournaments.check.mjs uses, and checks: the file's rules (additive,
// none of the destructive keywords even inside a word or a comment, no
// backslash, one function made again and no other touched, no table, index,
// trigger or job); that the function before it is the body production has and
// the one after it is the body the file says; that the check only got wider
// (everything that passed still passes, the new legs and playoffs pass, what
// was refused for another reason is still refused); that a tri-series three
// and four times round and a league with the IPL's playoffs (Qualifier 2 a
// playoff with no slot) are made, read back and played through the functions
// from before, untouched; that the guard refuses a body it was not written
// against; and that live_tournaments.check.mjs and tournament_host.check.mjs
// pass with the file applied. Never touches a real database.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/tournament_fixture_choices.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: tournament_fixture_choices.check.mjs <supabase/migrations>");
const NAME = "20261215_tournament_fixture_choices.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
const BEFORE_MD5 = "f186f09b37881d892605b3f7304910fe";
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
// Word for word the body from before, but for the two lists.
const bodyOf = (sql) => {
  const a = sql.indexOf("create or replace function private.tournament_settings_ok");
  const b = sql.indexOf("$$;", a);
  assert.ok(a >= 0 && b > a);
  return sql.slice(sql.indexOf("as $$", a) + 5, b);
};
const OLD = fs.readFileSync(`${M}/20261102_live_tournaments.sql`, "utf8");
eq(bodyOf(NEW), bodyOf(OLD).replace("in ('1', '2')", "in ('1', '2', '3', '4')").replace("in ('none', 'final', 'semis')", "in ('none', 'final', 'semis', 'ipl')"), "the body from before with the two lists longer, and nothing else changed");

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
await db.exec(OLD);

const S1 = "ab".repeat(32);
const NET = (n = 0) => String(n).padStart(32, "0");
const settings = (over = {}) => ({ format: "league", legs: 1, matches: 0, playoffs: "semis", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: null, starts: null, ends: null, ...over });
const passes = async (s) => (await q(`select private.tournament_settings_ok($1::jsonb) as r`, [JSON.stringify(s)]))[0].r;
const team = (name) => ({ name, short: null });
const fx = (id, home, away, over = {}) => ({ id, stage: "league", slot: null, round: Math.min(id, 99), seq: id - 1, home, away, day: null, time: null, result: null, ...over });
const create = async (code, d, net = NET()) => (await q(`select public.tournament_create($1, $2, $3, $4::jsonb, $5) as r`, ["live-key", code, S1, JSON.stringify(d), net]))[0].r;
const update = async (code, op, d = {}) => (await q(`select public.tournament_update($1, $2, $3, $4, $5::jsonb) as r`, ["live-key", code, S1, op, JSON.stringify(d)]))[0].r;
const get = async (code) => (await q(`select public.tournament_get($1, $2) as r`, ["live-key", code]))[0].r;
const md5 = async () => (await q(`select md5(p.prosrc) as h from pg_proc p where p.oid = to_regprocedure('private.tournament_settings_ok(jsonb)')`))[0].h;
const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') order by 1`);
const shape = async () => q(`select c.relname, c.relkind, (select count(*)::int from pg_attribute a where a.attrelid = c.oid and a.attnum > 0) as cols, (select count(*)::int from pg_constraint k where k.conrelid = c.oid) as checks, (select count(*)::int from pg_trigger g where g.tgrelid = c.oid) as trg from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private') order by 1, 2`);

// Every combination the app could send before, and the ones it can send now.
const FORMATS = ["league", "bilateral", "tri"];
const grid = [];
for (const format of FORMATS) for (const legs of [0, 1, 2, 3, 4, 5, "2", null]) for (const playoffs of ["none", "final", "semis", "ipl", "quarters", null]) grid.push(settings({ format, legs, playoffs }));
const odd = [settings({ overs: 500 }), settings({ points: { win: 200, tie: 1, nr: 1, loss: 0 } }), settings({ matches: 10 }), settings({ format: "knockout" }), settings({ starts: "5 Dec" }), settings({ venue: { id: "x", name: "y" } }), [], "x", null, { ...settings(), listed: false }, { ...settings(), listed: true }];
const answers = async () => Promise.all([...grid, ...odd].map(passes));

eq(await md5(), BEFORE_MD5, "before the file: the body production has (md5 read from production on 3 Dec 2026)");
const was = await answers();
ok(!(await passes(settings({ legs: 3, format: "tri" }))) && !(await passes(settings({ playoffs: "ipl" }))), "before the file: three times round and the IPL's playoffs are refused");
eq(await create("c00000000001", { name: "Too soon", settings: settings({ playoffs: "ipl" }), teams: ["A", "B", "C", "D"].map(team), fixtures: [fx(1, 1, 2)] }), { r: "bad" }, "before the file a create with the new playoffs is refused, and makes nothing");
eq((await q(`select count(*)::int as n from private.tournaments`))[0].n, 0, "nothing was made");

// A league's matches per team (the site owner, 4 Dec 2026: "4 matches per team before playoffs") is the key `each`,
// which the check has never named: it passes on the body production has, so it needs nothing from this file.
ok(await passes(settings({ each: 4, playoffs: "final" })), "before the file: a league's matches per team passes, as any key the check does not name");
// One match with overs of its own (the final 7 overs, 4 Dec 2026) is the key fixtureOvers, also unnamed: it passes too, and a settings change keeps it.
ok(await passes(settings({ fixtureOvers: { 13: 7 } })), "before the file: a match's own overs passes, as any key the check does not name");
const SIX = ["Titans", "Strikers", "Royals", "Kings", "Blasters", "Warriors"].map(team);
const FOUR_EACH = [[1, 6], [5, 2], [3, 4], [5, 1], [4, 6], [2, 3], [1, 4], [3, 5], [6, 2], [3, 1], [2, 4], [5, 6]].map(([h, a], i) => fx(i + 1, h, a, { round: Math.floor(i / 3) + 1 }));
eq(await create("each00000001", { name: "Four each", settings: settings({ each: 4, playoffs: "final" }), teams: SIX, fixtures: [...FOUR_EACH, fx(13, null, null, { stage: "final", slot: "f", round: 5 })] }, NET(7)), { r: "ok", rev: 1 }, "before the file: six teams, four matches each and a final is made");
{
  const made = await get("each00000001");
  eq([made.settings.each, made.settings.legs, made.fixtures.length], [4, 1, 13], "and read back with its matches per team, 12 league matches and the final");
  eq((await update("each00000001", "settings", { name: made.name, settings: { ...made.settings, overs: 8 } })).r, "ok", "a settings change keeps it");
  eq((await get("each00000001")).settings.each, 4, "and it stays");
  eq((await update("each00000001", "settings", { name: made.name, settings: { ...made.settings, fixtureOvers: { 13: 7 } } })).r, "ok", "the final is given 7 overs of its own");
  eq((await get("each00000001")).settings.fixtureOvers, { 13: 7 }, "and they are read back");
}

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

// ── 3. Only wider ──
const now = await answers();
ok(was.every((r, i) => !r || now[i]), "everything that passed still passes");
const all = [...grid, ...odd];
const gained = all.filter((_, i) => !was[i] && now[i]);
ok(gained.length > 0 && gained.every((s) => [3, 4].includes(s.legs) || s.playoffs === "ipl"), "what passes now and did not: only three or four times round, or the IPL's playoffs");
// legs is compared as text, as before, so the JSON string "2" reads as 2.
ok(gained.every((s) => ["1", "2", "3", "4"].includes(String(s.legs)) && ["none", "final", "semis", "ipl"].includes(s.playoffs)), "and never a value outside the two lists");
for (const [s, what] of [[settings({ legs: 5 }), "five times round"], [settings({ legs: 0 }), "no times round"], [settings({ legs: "2" }), "legs as text is still read as its number"], [settings({ playoffs: "quarters" }), "playoffs it doesn't know"], [settings({ playoffs: "ipl", overs: 500 }), "the new playoffs with overs out of range"], [settings({ legs: 3, format: "knockout" }), "a format it doesn't know"]]) {
  eq(await passes(s), what.startsWith("legs as text"), what);
}
eq(odd.map((_, i) => now[grid.length + i]), odd.map((_, i) => was[grid.length + i]), "everything refused for another reason is refused as before; a key it does not name still passes");

// ── 4. Made, read back and played through the functions from before ──
const TRI = ["Titans", "Strikers", "Royals"].map(team);
for (const legs of [3, 4]) {
  const pairs = [[3, 2], [3, 1], [1, 2]];
  const league = Array.from({ length: 3 * legs }, (_, i) => fx(i + 1, ...(Math.floor(i / 3) % 2 ? [...pairs[i % 3]].reverse() : pairs[i % 3])));
  const fixtures = [...league, fx(3 * legs + 1, null, null, { stage: "final", slot: "f", round: 3 * legs + 1 })];
  const code = `tri00000000${legs}`;
  eq(await create(code, { name: `Tri ${legs}`, settings: settings({ format: "tri", legs, playoffs: "final" }), teams: TRI, fixtures }, NET(legs)), { r: "ok", rev: 1 }, `a tri-series ${legs} times round is made`);
  const t = await get(code);
  eq([t.settings.legs, t.settings.playoffs, t.fixtures.length], [legs, "final", 3 * legs + 1], `and read back: ${3 * legs} league matches and the final`);
}
const FIVE = ["Titans", "Strikers", "Royals", "Kings", "Blasters"].map(team);
const IPL = [fx(1, 1, 2), fx(2, 3, 4), fx(3, 5, 1), fx(4, null, null, { stage: "semi", slot: "s1", round: 6 }), fx(5, null, null, { stage: "semi", slot: "s2", round: 6 }), fx(6, null, null, { stage: "semi", slot: null, round: 7 }), fx(7, null, null, { stage: "final", slot: "f", round: 8 })];
eq(await create("ipl000000001", { name: "Sunday Cup", settings: settings({ playoffs: "ipl" }), teams: FIVE, fixtures: IPL }, NET(9)), { r: "ok", rev: 1 }, "a league with the IPL's playoffs is made");
let t = await get("ipl000000001");
eq(t.settings.playoffs, "ipl", "the setting is kept as it was sent");
eq(t.fixtures.filter((f) => f.stage !== "league").map((f) => [f.id, f.stage, f.slot, f.home, f.away]), [[4, "semi", "s1", null, null], [5, "semi", "s2", null, null], [6, "semi", null, null, null], [7, "final", "f", null, null]], "Qualifier 1, the Eliminator, Qualifier 2 (a playoff with no slot) and the final, teams to come");
// Qualifier 2 is played like any playoff: its teams set, then its result.
const inn = (runs) => ({ runs, wickets: 4, balls: 36, allOut: false });
eq((await update("ipl000000001", "fixture_edit", { id: 6, round: 7, home: 1, away: 4, day: null, time: null })).r, "ok", "Qualifier 2's teams are set");
eq((await update("ipl000000001", "result", { id: 6, result: { a: inn(63), b: inn(54), result: "auto", battedFirst: "a" } })).r, "ok", "and its result goes on");
t = await get("ipl000000001");
const q2 = t.fixtures.find((f) => f.id === 6);
eq([q2.stage, q2.slot, q2.home, q2.away, q2.result.a.runs], ["semi", null, 1, 4, 63], "kept on the fixture with no slot");
// A settings change keeps the playoffs it has (the Manage sheet sends the settings whole).
eq((await update("ipl000000001", "settings", { name: t.name, settings: { ...t.settings, overs: 8 } })).r, "ok", "a settings change with the IPL's playoffs passes");
eq((await get("ipl000000001")).settings.playoffs, "ipl", "and they stay");
eq((await update("ipl000000001", "settings", { name: t.name, settings: { ...t.settings, playoffs: "quarters" } })).r, "bad", "playoffs it doesn't know are still refused on a change");
eq((await q(`select count(*)::int as n from private.tournaments t where not private.tournament_settings_ok(t.settings)`))[0].n, 0, "every stored tournament passes its own check");

// ── 5. The guard ──
await db.exec(`create or replace function private.tournament_settings_ok(j jsonb) returns boolean language sql immutable set search_path = '' as $$ select true $$;`);
let refused = "";
try { await db.exec(`begin; ${NEW}; commit;`); } catch (e) { refused = String(e.message); await db.exec("rollback"); }
ok(/not the body this file was written against/.test(refused), "a body it was not written against is refused");
eq((await q(`select private.tournament_settings_ok('"x"'::jsonb) as r`))[0].r, true, "and left as it was");
await db.close();

// ── 6. The checks from before, with this file applied on top ──
const here = path.dirname(fileURLToPath(import.meta.url));
for (const other of ["live_tournaments", "tournament_host"]) {
  const run = spawnSync(process.execPath, [path.join(here, `${other}.check.mjs`), M], { env: { ...process.env, TOURNAMENT_CHECK_WITH: NAME }, encoding: "utf8" });
  const last = run.stdout.trim().split("\n").at(-1) ?? "";
  if (run.status !== 0) console.error(run.stdout, run.stderr);
  eq(run.status, 0, `${other}.check.mjs passes with ${NAME} applied`);
  ok(new RegExp(`^${other}: \\d+ checks passed$`).test(last), `${other}: ${last}`);
  console.log(`  with ${NAME}: ${last}`);
}

console.log(`tournament_fixture_choices: ${passed} checks passed`);
