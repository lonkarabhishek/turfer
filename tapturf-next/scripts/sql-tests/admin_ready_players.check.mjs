// Applies 20270109_admin_ready_players.sql (twice) to an in-memory Postgres
// (PGlite) with stand-ins for what it reads (private.ready_players and
// private.ready_on as 20261210_ready_players.sql has them,
// public._is_site_owner, public.users, public.usernames) and checks: the
// file's rules (additive, none of the destructive keywords even inside a
// word or a comment, no backslash, read only: no table, index, write,
// trigger or job; nothing from before replaced); the grants; that only the
// site owner reads it; who is listed (the ready ones first, the latest set
// first; past ones only when asked; never a row whose account is gone);
// the counts; and that no phone number or email address is ever answered.
// Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/admin_ready_players.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: admin_ready_players.check.mjs <supabase/migrations>");
const NAME = "20270109_admin_ready_players.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

// ── 0. The file. ──
const code = NEW.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(NEW, /drop|delete|truncate/i, "none of the destructive keywords, not in a comment, not inside a word");
assert.ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(NEW, /[—–]/, "no em or en dashes");
assert.match(NEW, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /create table|create (unique )?index|insert into|update |\bpolicy\b|\btrigger\b|cron\.schedule|alter /i, "read only: no table, index, write, policy, trigger or job");
assert.doesNotMatch(code, /phone|email/i, "no phone number and no email address is read");
passed += 6;
const MADE = [...NEW.matchAll(/create or replace function (\w+)\.(\w+)\(/gi)].map((m) => `${m[1]}.${m[2]}`);
eq(MADE, ["public.admin_ready_players"], "one function");
const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql") && f !== NAME);
ok(!FILES.some((file) => /function\s+public\.admin_ready_players\s*\(/i.test(fs.readFileSync(`${M}/${file}`, "utf8"))), "it is new: nothing from before is replaced");
ok(/language plpgsql\s+stable\s+security definer\s+set search_path = ''/.test(code), "stable, security definer, an empty search_path");
ok(code.indexOf("do $$") < code.indexOf("create or replace function"), "the guard runs before anything is made");
for (const w of ["Replaced: none.", "Read only", "The app works before this", "No phone number and no email address"]) ok(NEW.replace(/\s*\n--\s*/g, " ").includes(w), `the header says: ${w}`);

// ── 1. A database to run it on. ──
const db = new PGlite();
const val = async (sql, params = []) => Object.values((await db.query(sql, params)).rows[0])[0];
const U = (n) => `33333333-3333-4333-8333-${String(n).padStart(12, "0")}`;
await assert.rejects(() => db.exec(NEW), /run this after the Ready to Play file/, "refuses to run before Ready to Play");
passed++;
await db.exec(`
  create role anon; create role authenticated;
  create schema private;
  create table public.users (id uuid primary key, name text, email text, phone text);
  create table public.usernames (user_id uuid primary key, username text, taggable boolean not null default true);
  create table private.ready_players (user_id uuid primary key, rid uuid not null default gen_random_uuid(), city text not null, sports text[] not null, areas text[] not null default '{}', from_day date not null, to_day date not null, bands text[] not null default '{}', set_at timestamptz not null default now(), off_at timestamptz, sets smallint not null default 1, sets_day date not null);
  create function private.ready_today() returns date language sql stable as $f$ select (now() at time zone 'Asia/Kolkata')::date $f$;
  create function private.ready_on(r private.ready_players) returns boolean language sql stable as $f$ select r.off_at is null and r.to_day >= private.ready_today() $f$;
  create table public.switches (owner_yes boolean); insert into public.switches values (true);
  create function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as $f$ select owner_yes and p_firebase_token = 'owner' from public.switches $f$;
  insert into public.users values ('${U(1)}', 'Asha Rao', 'asha@example.test', '9000000001'), ('${U(2)}', 'Rohan', null, '9000000002'), ('${U(3)}', 'Kabir', null, null), ('${U(4)}', 'Meera', null, null), ('${U(5)}', 'Dev', null, null);
  insert into public.usernames values ('${U(1)}', 'asha_rao', true), ('${U(2)}', 'rohan', false);
  insert into private.ready_players (user_id, city, sports, areas, from_day, to_day, bands, set_at, off_at, sets_day) values
    ('${U(1)}', 'pune', '{football,cricket}', '{Baner,Aundh}', private.ready_today(), private.ready_today() + 2, '{evening}', now() - interval '3 hours', null, private.ready_today()),
    ('${U(2)}', 'pune', '{football}', '{}', private.ready_today(), private.ready_today(), '{}', now() - interval '1 hour', null, private.ready_today()),
    ('${U(3)}', 'nashik', '{cricket}', '{}', private.ready_today() + 1, private.ready_today() + 3, '{}', now() - interval '2 hours', null, private.ready_today()),
    ('${U(4)}', 'pune', '{football}', '{}', private.ready_today() - 5, private.ready_today() - 3, '{}', now() - interval '5 days', null, private.ready_today() - 5),
    ('${U(5)}', 'mumbai', '{badminton}', '{}', private.ready_today(), private.ready_today() + 1, '{}', now() - interval '30 minutes', now() - interval '10 minutes', private.ready_today()),
    ('${U(9)}', 'pune', '{football}', '{}', private.ready_today(), private.ready_today(), '{}', now(), null, private.ready_today());
`);
await db.exec(NEW);
await db.exec(NEW);
passed++; // safe to run twice

// ── 2. Grants. ──
const FN = "public.admin_ready_players(text, boolean, integer)";
for (const role of ["anon", "authenticated"]) eq(await val(`select has_function_privilege($1, $2, 'execute')`, [role, FN]), true, `${role} may call it: the site owner check inside is the gate`);
eq(await val(`select has_function_privilege('public', $1, 'execute')`, [FN]), false, "not everyone by default");

// ── 3. Only the site owner. ──
await assert.rejects(() => db.query(`select public.admin_ready_players('nope')`), /not allowed/, "anyone else is refused");
await assert.rejects(() => db.query(`select public.admin_ready_players(null)`), /not allowed/, "no token is no yes");
await db.exec(`update public.switches set owner_yes = null`);
await assert.rejects(() => db.query(`select public.admin_ready_players('owner')`), /not allowed/, "a check that answers null is no yes");
await db.exec(`update public.switches set owner_yes = true`);
passed += 3;

// ── 4. Who is listed. ──
const read = (past = false, limit = 200) => val(`select public.admin_ready_players('owner', $1, $2)`, [past, limit]);
const now = await read();
eq([now.on, now.all], [3, 5], "three are ready now; five rows have an account (the one whose account is gone is never counted)");
eq(now.cities, [{ city: "pune", n: 2 }, { city: "nashik", n: 1 }], "the ready ones by city, the biggest first");
eq(now.rows.map((r) => r.name), ["Rohan", "Kabir", "Asha Rao"], "only the ready ones, the latest set first");
const asha = now.rows[2];
eq([asha.username, asha.public, asha.city, asha.sports, asha.areas, asha.bands, asha.on, asha.off], ["asha_rao", true, "pune", ["football", "cricket"], ["Baner", "Aundh"], ["evening"], true, false], "what they picked");
ok(/^\d{4}-\d{2}-\d{2}$/.test(asha.from) && /^\d{4}-\d{2}-\d{2}$/.test(asha.to) && typeof asha.at === "string", "with the days and when it was set");
eq([now.rows[0].username, now.rows[0].public, now.rows[1].username, now.rows[1].public], ["rohan", false, null, false], "a username that is not public is marked so; no username is none");
eq(Object.keys(asha).sort(), ["areas", "at", "bands", "city", "from", "name", "off", "on", "public", "sports", "to", "username"], "and nothing else: no account id, phone number or email address");
ok(!JSON.stringify(now).includes("example.test") && !JSON.stringify(now).includes("90000000"), "no address or number anywhere in the answer");
const all = await read(true);
eq(all.rows.map((r) => `${r.name}:${r.on}:${r.off}`), ["Rohan:true:false", "Kabir:true:false", "Asha Rao:true:false", "Dev:false:true", "Meera:false:false"], "with the past ones: the ready first, then the ones turned off or whose days have passed, the latest first");
eq([all.on, all.all, all.cities.length], [3, 5, 2], "the counts are the same either way");
eq((await read(true, 2)).rows.length, 2, "a limit");
eq((await read(true, 99999)).rows.length, 5, "500 at most, and never more than there are");
eq((await read(false, 0)).rows.length, 1, "at least one");
// It wrote nothing.
eq(await val(`select count(*)::int from private.ready_players`), 6, "read only: every row is as it was");

console.log(`admin_ready_players.check: ${passed} checks passed`);
