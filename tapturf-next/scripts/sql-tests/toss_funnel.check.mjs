// Applies 20261209_toss_funnel.sql (twice) to an in-memory Postgres (PGlite)
// with stand-ins for private.account_key_ok and public._is_site_owner, and
// checks: the file's rules (additive, none of the destructive keywords even
// inside a word or a comment, no backslash, search_path '', nothing from
// before replaced, no table but its own touched); the grants; a step only
// with the server key and only one of the seven; one number per step per
// India day; the cap; the admin's totals and days only for the site owner,
// in its window. Never touches a real database.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/toss_funnel.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: toss_funnel.check.mjs <supabase/migrations>");
const NAME = "20261209_toss_funnel.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

const code = NEW.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(NEW, /drop|delete|truncate/i, "none of the destructive keywords, not in a comment, not inside a word");
assert.ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(NEW, /[—–]/, "no em or en dashes");
assert.match(NEW, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /public\.(users|turfs|notifications|games)|\bpolicy\b|\btrigger\b|cron\.schedule|references\s/i, "touches no table of the app's, no policy, trigger, job or foreign key");
assert.doesNotMatch(code, /user_id|ip_hash|anon_id|device|email|phone/i, "keeps nothing about who");
passed += 6;
const MADE = [...NEW.matchAll(/create or replace function (\w+)\.(\w+)\(/gi)].map((m) => `${m[1]}.${m[2]}`);
eq([...MADE].sort(), ["public.admin_toss_funnel", "public.toss_funnel_add"], "exactly these two functions");
const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql") && f !== NAME);
for (const fn of MADE) ok(!FILES.some((file) => new RegExp(`function\\s+${fn.replace(".", "\\.")}\\s*\\(`, "i").test(fs.readFileSync(`${M}/${file}`, "utf8"))), `${fn} is new`);
eq([...code.matchAll(/create table if not exists (\w+\.\w+)/gi)].map((m) => m[1]), ["private.toss_funnel_days"], "one table, private");
eq((code.match(/set search_path = ''/g) ?? []).length, 2, "each function has an empty search_path");
eq((code.match(/revoke all on function public\.\w+\([^)]*\) from public, anon, authenticated;/g) ?? []).length, 2, "each revoked before its grant");

const db = new PGlite();
const val = async (sql, params = []) => Object.values((await db.query(sql, params)).rows[0])[0];
await db.exec(`
  create role anon; create role authenticated;
  create schema private;
  create table public.switches (owner_yes boolean);
  insert into public.switches values (true);
  create function private.account_key_ok(p_key text) returns boolean language sql stable as $f$ select p_key = 'k' $f$;
  create function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as $f$ select owner_yes and p_firebase_token = 'owner' from public.switches $f$;
`);
await db.exec(NEW);
await db.exec(NEW);
passed++;

const can = (role, what) => val(`select has_function_privilege($1, $2, 'execute')`, [role, what]);
eq(await can("anon", "public.toss_funnel_add(text, text)"), true, "the count: anon, behind the server key");
eq(await can("authenticated", "public.toss_funnel_add(text, text)"), false, "not authenticated");
eq(await can("anon", "public.admin_toss_funnel(text, integer)"), true, "the admin read: callable, the site owner check inside is the gate");
for (const role of ["anon", "authenticated"]) for (const p of ["select", "insert", "update"]) eq(await val(`select has_table_privilege($1, 'private.toss_funnel_days', $2)`, [role, p]), false, `${role} cannot ${p} the table`);
eq(await val(`select relrowsecurity from pg_class where oid = 'private.toss_funnel_days'::regclass`), true, "row level security is on");

const add = (step, key = "k") => val(`select public.toss_funnel_add($1, $2)`, [key, step]);
const rows = () => val(`select count(*)::int from private.toss_funnel_days`);
eq(await add("toss", "no"), { r: "unavailable" }, "without the server key: nothing");
eq(await add("toss", null), { r: "unavailable" }, "a null key too (a key check that answers null is no yes)");
for (const bad of [null, "", "nonsense", "TOSS", "toss ", "share; select 1"]) eq(await add(bad), { r: "bad" }, `not a step: ${bad}`);
eq(await rows(), 0, "nothing counted yet");

const STEPS = ["toss", "share", "tool", "scorer", "signup", "match", "game"];
for (const s of STEPS) eq(await add(s), { r: "ok" }, `${s} is counted`);
for (let i = 0; i < 9; i++) await add("toss");
await add("share");
eq(await rows(), 7, "one row a step a day");
eq(await val(`select jsonb_object_agg(step, n) from private.toss_funnel_days`), { toss: 10, share: 2, tool: 1, scorer: 1, signup: 1, match: 1, game: 1 }, "each a number");
eq(await val(`select count(distinct day)::int from private.toss_funnel_days where day = (now() at time zone 'Asia/Kolkata')::date`), 1, "under India's date");

await db.exec(`update private.toss_funnel_days set n = 200000 where step = 'tool'`);
eq(await add("tool"), { r: "capped" }, "past the day's cap for a step");
eq(await val(`select n from private.toss_funnel_days where step = 'tool'`), 200000, "and the number stays");
eq(await add("share"), { r: "ok" }, "another step is still counted");

const read = (token = "owner", days = 30) => val(`select public.admin_toss_funnel($1, $2)`, [token, days]);
await assert.rejects(() => read("someone"), /not allowed/);
await assert.rejects(() => read(null), /not allowed/);
await db.exec(`update public.switches set owner_yes = null`);
await assert.rejects(() => read("owner"), /not allowed/, "anything but a plain yes is refused");
await db.exec(`update public.switches set owner_yes = true`);
passed += 3;
// Earlier days: one inside a 30 day window, one outside it.
await db.exec(`
  insert into private.toss_funnel_days (day, step, n) values
    ((now() at time zone 'Asia/Kolkata')::date - 3, 'toss', 5),
    ((now() at time zone 'Asia/Kolkata')::date - 3, 'match', 2),
    ((now() at time zone 'Asia/Kolkata')::date - 40, 'toss', 99);
`);
const f = await read();
eq(f.days, 30, "thirty days");
eq(f.totals, { toss: 15, share: 3, tool: 200000, scorer: 1, signup: 1, match: 3, game: 1 }, "the window's totals: the day 40 days back is outside it");
eq(f.daily.length, 2, "a row for each day with a count");
eq([f.daily[0].toss, f.daily[1].toss, f.daily[1].match, f.daily[1].share], [10, 5, 2, 0], "the newest day first, a step with no count is zero");
eq(Object.keys(f.daily[0]).sort(), ["day", "game", "match", "scorer", "share", "signup", "tool", "toss"], "a day's keys");
eq((await read("owner", 90)).totals.toss, 114, "ninety days reaches the older one");
eq((await read("owner", 9999)).days, 90, "ninety at most");
eq((await read("owner", 0)).days, 1, "one at least");
eq((await read("owner", 1)).totals.toss, 10, "one day is today");
eq(await rows(), 10, "the reads wrote nothing");

console.log(`toss_funnel: ${passed} checks passed`);
