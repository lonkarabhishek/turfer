// Applies 20261202_admin_usernames_given.sql (twice) to an in-memory
// Postgres (PGlite) with small stand-ins for what it reads: public.users,
// public.usernames and private.username_assigned as their own files make
// them, and public._is_site_owner as a switch the check flips.
//
// It checks: the file's rules (none of the destructive keywords, not even
// in a comment or inside a word; no backslash; additive; one new function
// and nothing else made); that only the site owner is answered (anyone
// else gets 42501 and no row); that it lists exactly the names still
// waiting, for accounts that exist and have no public username; that a
// name kept, changed or set aside is not listed; that it writes nothing;
// and that anon cannot read the private table itself. Never touches a real
// database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/admin_usernames_given.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: admin_usernames_given.check.mjs <supabase/migrations>");
const NAME = "20261202_admin_usernames_given.sql";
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
assert.ok(code.indexOf("do $$") >= 0 && code.indexOf("do $$") < code.indexOf("create "), "the guard comes before anything is made");
assert.doesNotMatch(code, /\b(insert|update|alter|create\s+table|create\s+index|create\s+(or\s+replace\s+)?view|policy|trigger|cron\.)/i, "writes nothing and makes no table, index, view, policy, trigger or job");
passed += 6;
eq([...code.matchAll(/create or replace function (\w+\.\w+)\(/gi)].map((m) => m[1]), ["public.admin_usernames_given"], "exactly one function");
ok(/language plpgsql\s+stable\s+security definer\s+set search_path = ''/.test(code), "stable, security definer, empty search_path");
ok(/begin\s+if public\._is_site_owner\(p_firebase_token\) is not true then\s+raise exception 'not allowed' using errcode = '42501';/.test(code), "the site owner check comes first, and anything but a plain yes is refused");
ok(code.includes("revoke all on function public.admin_usernames_given(text) from public;"), "revoked from public");
ok(code.includes("grant execute on function public.admin_usernames_given(text) to anon, authenticated;"), "granted as admin_ticks is (the check inside is the gate)");

// ── 1. A database with what the file stands on. ──
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(`
create role anon; create role authenticated;
create schema private;
create table public.users (id uuid primary key, name text);
create table public.usernames (user_id uuid primary key references public.users(id), username text not null unique, taggable boolean not null default true);
create table private.username_assigned (
  user_id uuid primary key,
  username text not null check (username ~ '^[a-z][a-z0-9_]{2,19}$'),
  source text not null check (source in ('backfill', 'signin')),
  assigned_at timestamptz not null default now(),
  chosen_at timestamptz,
  chosen_how text check (chosen_how is null or chosen_how in ('kept', 'changed', 'own', 'off')),
  constraint username_assigned_chosen_both check ((chosen_at is null) = (chosen_how is null))
);
alter table private.username_assigned enable row level security;
revoke all on private.username_assigned from public, anon, authenticated;
create table public.owner_switch (yes boolean not null);
insert into public.owner_switch values (false);
`);

// Without the owner check's function the guard refuses.
await assert.rejects(db.exec(NEW), /apply 20261025_claims_account\.sql and 20261128_usernames_assigned\.sql first/, "the guard refuses a database without what it stands on");
passed++;
await db.exec(`create function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as $f$ select yes and p_firebase_token = 'owner' from public.owner_switch $f$;`);

const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
await db.exec(`
insert into public.users (id, name) values
  ('${U(1)}', 'Asha Rao'), ('${U(2)}', 'Vikram'), ('${U(3)}', 'Meera'), ('${U(4)}', 'Kabir'), ('${U(5)}', 'Zoya'), ('${U(6)}', 'Own Pick');
-- 1: waiting (backfill). 2: waiting (signin). 3: kept it. 4: changed to another. 5: set aside by hand.
-- 6: picked their own before any was given (no row). 7: a row whose account is gone.
insert into private.username_assigned (user_id, username, source, assigned_at, chosen_at, chosen_how) values
  ('${U(1)}', 'asha_rao', 'backfill', '2026-11-28T04:00:00Z', null, null),
  ('${U(2)}', 'vikram', 'signin', '2026-11-29T10:00:00Z', null, null),
  ('${U(3)}', 'meera', 'backfill', '2026-11-28T04:00:00Z', '2026-11-28T09:00:00Z', 'kept'),
  ('${U(4)}', 'kabir', 'backfill', '2026-11-28T04:00:00Z', '2026-11-28T09:30:00Z', 'changed'),
  ('${U(5)}', 'zoya', 'backfill', '2026-11-28T04:00:00Z', '2026-11-28T10:00:00Z', 'off'),
  ('${U(7)}', 'ghost', 'backfill', '2026-11-28T04:00:00Z', null, null);
insert into public.usernames (user_id, username) values ('${U(3)}', 'meera'), ('${U(4)}', 'kabir_k'), ('${U(6)}', 'ownpick');
`);

await db.exec(NEW);
await db.exec(NEW);
passed++; // applies, and applies again

const before = await q(`select count(*)::int as a, (select count(*)::int from public.usernames) as n, (select count(*)::int from public.users) as u from private.username_assigned`);

// ── 2. Only the site owner. ──
for (const [token, yes] of [[null, true], ["someone", true], ["owner", false]]) {
  await db.query(`update public.owner_switch set yes = $1`, [yes]);
  await assert.rejects(q(`select * from public.admin_usernames_given($1)`, [token]), (e) => e.code === "42501", `refused: token ${token}, owner ${yes}`);
  passed++;
}
await db.exec(`update public.owner_switch set yes = true`);

// ── 3. Exactly the names still waiting. ──
const rows = await q(`select user_id, username, source, assigned_at from public.admin_usernames_given('owner')`);
eq(rows.map((r) => [r.user_id, r.username, r.source]), [[U(1), "asha_rao", "backfill"], [U(2), "vikram", "signin"]], "the two waiting names, by account; kept, changed, set aside, own pick and a gone account are not listed");
ok(rows.every((r) => r.assigned_at instanceof Date), "with when each was given");
eq(Object.keys(rows[0]).sort(), ["assigned_at", "source", "user_id", "username"], "four columns and no more");

// Someone waiting who picks a public username some other way is no longer listed, whatever their row still says.
await db.exec(`insert into public.usernames (user_id, username) values ('${U(2)}', 'vik')`);
eq((await q(`select username from public.admin_usernames_given('owner')`)).map((r) => r.username), ["asha_rao"], "an account with a public username is never listed as waiting");
// Keep it: the row is marked chosen and the name is public.
await db.exec(`update private.username_assigned set chosen_at = now(), chosen_how = 'kept' where user_id = '${U(1)}'; insert into public.usernames (user_id, username) values ('${U(1)}', 'asha_rao');`);
eq(await q(`select username from public.admin_usernames_given('owner')`), [], "none waiting once each has chosen");

// ── 4. Reads only, and the table stays private. ──
const after = await q(`select count(*)::int as a, (select count(*)::int from public.usernames) as n, (select count(*)::int from public.users) as u from private.username_assigned`);
eq([after[0].a, after[0].u], [before[0].a, before[0].u], "the function wrote nothing (the check's own rows aside)");
eq((await q(`select has_table_privilege('anon', 'private.username_assigned', 'select') as a, has_table_privilege('authenticated', 'private.username_assigned', 'select') as b`))[0], { a: false, b: false }, "anon and authenticated still cannot read the table itself");
eq((await q(`select has_function_privilege('anon', 'public.admin_usernames_given(text)', 'execute') as a, provolatile, prosecdef from pg_proc where oid = 'public.admin_usernames_given(text)'::regprocedure`))[0], { a: true, provolatile: "s", prosecdef: true }, "callable with the anon key (the owner check is the gate), stable, security definer");

console.log(`admin_usernames_given: ${passed} checks passed`);
