// Applies 20261204_tool_weeks.sql (twice) to an in-memory Postgres (PGlite)
// with stand-ins for what it reads (private.tool_use_log as
// 20261027_tool_users.sql makes it, and the site owner check as a switch),
// and checks: the file's rules (none of the destructive keywords even in a
// comment or inside a word, no backslash, the guard first, one function and
// nothing else made, nothing written); only the site owner is answered; a
// week is India's Monday to Sunday; who came back the week after, who was
// seen in any earlier week, accounts and device tags counted apart, a use
// with neither counted as a use and as nobody; only counts come back.
// Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/tool_weeks.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: tool_weeks.check.mjs <supabase/migrations>");
const NEW = fs.readFileSync(`${M}/20261204_tool_weeks.sql`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

// ── 0. The file. ──
const code = NEW.replace(/^\s*--.*$/gm, "");
ok(!/drop|delete|truncate/i.test(NEW), "none of the destructive keywords, not in a comment, not inside a word");
ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
ok(!/[—–]/.test(NEW), "no em or en dashes");
ok(/^set local lock_timeout = '5s';\n/.test(NEW), "starts with the lock timeout");
ok(code.indexOf("do $$") >= 0 && code.indexOf("do $$") < code.indexOf("create "), "the guard comes before anything is made");
ok(!/\b(insert|update|alter|create\s+table|create\s+index|create\s+(or\s+replace\s+)?view|policy|trigger|cron\.)/i.test(code), "writes nothing and makes no table, index, view, policy, trigger or job");
eq([...code.matchAll(/create or replace function (\w+\.\w+)\(/gi)].map((m) => m[1]), ["public.admin_tool_weeks"], "exactly one function");
ok(/language plpgsql\s+stable\s+security definer\s+set search_path = ''/.test(code), "stable, security definer, empty search_path");
ok(/begin\s+if public\._is_site_owner\(p_firebase_token\) is not true then\s+raise exception 'not allowed' using errcode = '42501';/.test(code), "the site owner check comes first, and anything but a plain yes is refused");
ok(code.includes("revoke all on function public.admin_tool_weeks(text, integer) from public;"), "revoked from public");
ok(code.includes("grant execute on function public.admin_tool_weeks(text, integer) to anon, authenticated;"), "granted as the other admin reads are (the check inside is the gate)");
eq([...new Set([...code.matchAll(/\b(?:from|join)\s+((?:public|private)\.\w+)/g)].map((m) => m[1]))], ["private.tool_use_log"], "it reads the tool use log and nothing else");
ok(!/\bcity\b|public\.users|usernames/.test(code), "nothing about where anyone is or who they are");

// ── 1. A database with what the file stands on. ──
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(`
create role anon; create role authenticated;
create schema private;
create table public.owner_switch (yes boolean not null);
insert into public.owner_switch values (true);
`);
await assert.rejects(db.exec(NEW), /tool_weeks needs/, "the guard refuses a database without the log");
passed++;
await db.exec(`
create table private.tool_use_log (
  id bigint generated always as identity primary key,
  used_at timestamptz not null default now(),
  tool text not null,
  event text not null check (event in ('started', 'finished')),
  detail text not null default '',
  code text,
  user_id uuid,
  device text check (device is null or device ~ '^[a-z0-9]{8,32}$'),
  city text,
  check (user_id is null or device is null)
);
create function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as $f$ select yes and p_firebase_token = 'owner' from public.owner_switch $f$;
`);
await db.exec(NEW);
await db.exec(NEW);
passed++; // applies, and applies again

// ── 2. Only the site owner. ──
for (const [token, yes] of [[null, true], ["someone", true], ["owner", false]]) {
  await db.query(`update public.owner_switch set yes = $1`, [yes]);
  await assert.rejects(q(`select * from public.admin_tool_weeks($1)`, [token]), (e) => e.code === "42501", `refused: token ${token}, owner ${yes}`);
  passed++;
}
await db.exec(`update public.owner_switch set yes = true`);

// ── 3. Weeks, and who came back. ──
// This India week's Monday, by the database's own clock; W(n) is n weeks before it.
const monday = (await q(`select date_trunc('week', now() at time zone 'Asia/Kolkata')::date::text as d`))[0].d;
const W = (n) => `('${monday}'::date - ${7 * n})`;
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const D = (n) => `device${String(n).padStart(4, "0")}`;
// at: an India local time on day `day` (0 Monday .. 6 Sunday) of the week n weeks back.
const use = (n, day, time, who, event = "started") => {
  const [col, val] = who === null ? ["device", null] : typeof who === "number" ? ["user_id", U(who)] : ["device", who];
  return db.query(`insert into private.tool_use_log (used_at, tool, event, ${col}, city) values (((${W(n)} + ${day})::text || ' ${time}')::timestamp at time zone 'Asia/Kolkata', 'toss', $1, $2, 'Pune')`, [event, val]);
};
const weeks = async (n = 12) => q(`select week_start::text as week, signed, guests, signed_back, guests_back, signed_before, guests_before, uses, untagged from public.admin_tool_weeks('owner', $1)`, [n]);
const row = async (n) => (await weeks())[n];

eq((await weeks()).length, 12, "12 weeks by default");
eq((await weeks(3)).map((r) => r.week), (await q(`select (${W(0)})::text as a, (${W(1)})::text as b, (${W(2)})::text as c`)).flatMap((r) => [r.a, r.b, r.c]), "this week first, each a Monday");
eq([(await weeks(0)).length, (await weeks(500)).length, (await weeks(null)).length], [1, 52, 12], "1 to 52 weeks, 12 when none is given");
eq(await row(0), { week: monday, signed: 0, guests: 0, signed_back: 0, guests_back: 0, signed_before: 0, guests_before: 0, uses: 0, untagged: 0 }, "an empty week is zeros, not missing");

// Three weeks back: accounts 1 and 2, device A. Two weeks back: account 1 and device A again, account 3 and device B new.
// Last week: account 2 (back after a week away), account 3, device B. This week: account 1 only.
await use(3, 0, "00:00:00", 1);            // the very first minute of that Monday in India
await use(3, 2, "19:30:00", 1);            // the same person twice in a week is one person
await use(3, 2, "19:31:00", 1, "finished");
await use(3, 6, "23:59:59", 2);            // the very last second of that Sunday in India
await use(3, 3, "10:00:00", D(1));
await use(2, 0, "00:00:01", 1);
await use(2, 1, "10:00:00", D(1));
await use(2, 4, "10:00:00", 3);
await use(2, 5, "10:00:00", D(2));
await use(1, 1, "10:00:00", 2);
await use(1, 2, "10:00:00", 3);
await use(1, 3, "10:00:00", D(2));
await use(1, 3, "11:00:00", null);         // a guest who accepted no cookies: a use, and nobody
await use(1, 3, "11:05:00", null);
await use(0, 0, "00:00:00", 1);

const [w0, w1, w2, w3, w4] = await weeks();
eq(w3, { week: w3.week, signed: 2, guests: 1, signed_back: 0, guests_back: 0, signed_before: 0, guests_before: 0, uses: 4, untagged: 0 }, "three weeks back: two accounts and one device, nobody seen before; a finish is not a use started");
eq(w2, { week: w2.week, signed: 2, guests: 2, signed_back: 1, guests_back: 1, signed_before: 1, guests_before: 1, uses: 4, untagged: 0 }, "two weeks back: account 1 and device A came back, account 3 and device B are new");
eq(w1, { week: w1.week, signed: 2, guests: 1, signed_back: 1, guests_back: 1, signed_before: 2, guests_before: 1, uses: 5, untagged: 2 }, "last week: account 3 and device B came back from the week before; account 2 was seen before but not the week before; two uses by nobody who can be told apart");
eq(w0, { week: monday, signed: 1, guests: 0, signed_back: 0, guests_back: 0, signed_before: 1, guests_before: 0, uses: 1, untagged: 0 }, "this week: account 1, seen before, but not last week");
eq([w4.signed, w4.guests, w4.uses], [0, 0, 0], "the week before the first use is empty");
// The India week's edges: a use one second before Monday in India is the week before's.
await use(3, 0, "00:00:00", 9);
await db.exec(`update private.tool_use_log set used_at = used_at - interval '1 second' where user_id = '${U(9)}'`);
eq([(await row(3)).signed, (await row(4)).signed], [2, 1], "one second before Monday midnight in India belongs to the week before");
// An account and a device are never the same person to this count, and the same person in both is counted in both.
await use(0, 1, "10:00:00", D(1));
eq([(await row(0)).guests, (await row(0)).guests_back, (await row(0)).guests_before], [1, 0, 1], "device A this week: seen before, not last week");

// ── 4. Counts only, and reading writes nothing. ──
eq(Object.keys(w0).sort().join(), "guests,guests_back,guests_before,signed,signed_back,signed_before,untagged,uses,week", "nine numbers a week and nothing else");
const said = JSON.stringify(await weeks());
for (const hidden of [U(1), D(1), "Pune"]) ok(!said.includes(hidden), `never in the answer: ${hidden}`);
const n0 = (await q(`select count(*)::int as n from private.tool_use_log`))[0].n;
await weeks();
eq((await q(`select count(*)::int as n from private.tool_use_log`))[0].n, n0, "reading writes nothing");
eq((await q(`select has_function_privilege('anon', 'public.admin_tool_weeks(text, integer)', 'execute') as a, provolatile, prosecdef, proconfig from pg_proc where proname = 'admin_tool_weeks'`))[0], { a: true, provolatile: "s", prosecdef: true, proconfig: ['search_path=""'] }, "callable with the anon key (the owner check is the gate), stable, security definer, empty search_path");

console.log(`tool_weeks: ${passed} checks passed`);
