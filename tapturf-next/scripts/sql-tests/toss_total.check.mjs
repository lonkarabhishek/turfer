// Applies 20261214_toss_total.sql (twice) to an in-memory Postgres (PGlite) with
// a stand-in for private.account_key_ok and the tools' own table as
// 20261026_tool_uses.sql makes it, and checks: the file's rules (additive, none
// of the destructive keywords even inside a word or a comment, no backslash,
// search_path '', nothing from before replaced, no table made or written,
// nothing about who); the grants; the number only with the server key; that it
// is the finished tosses and nothing else, with the first day one was counted;
// zero and no day when there are none. Never touches a real database.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/toss_total.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: toss_total.check.mjs <supabase/migrations>");
const NAME = "20261214_toss_total.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

const code = NEW.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(NEW, /drop|delete|truncate/i, "none of the destructive keywords, not in a comment, not inside a word");
assert.ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(NEW, /[—–]/, "no em or en dashes");
assert.match(code.trimStart(), /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /create table|alter table|insert |update |\bpolicy\b|\btrigger\b|cron\.schedule|references\s/i, "makes no table, writes nothing, no policy, trigger or job");
assert.doesNotMatch(code, /user_id|ip_hash|anon_id|device|email|phone|tool_use_log/i, "reads nothing about who");
passed += 6;
const MADE = [...NEW.matchAll(/create or replace function (\w+)\.(\w+)\(/gi)].map((m) => `${m[1]}.${m[2]}`);
eq(MADE, ["public.toss_total"], "exactly this one function");
const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql") && f !== NAME);
ok(!FILES.some((file) => /function\s+public\.toss_total\s*\(/i.test(fs.readFileSync(`${M}/${file}`, "utf8"))), "public.toss_total is new");
eq((code.match(/set search_path = ''/g) ?? []).length, 1, "an empty search_path");
eq((code.match(/revoke all on function public\.toss_total\(text\) from public, anon, authenticated;/g) ?? []).length, 1, "revoked before its grant");
ok(/\bstable\b/.test(code), "a read: stable");

const db = new PGlite();
const val = async (sql, params = []) => Object.values((await db.query(sql, params)).rows[0])[0];
await db.exec(`
  create role anon; create role authenticated;
  create schema private;
  create function private.account_key_ok(p_key text) returns boolean language sql stable as $f$ select p_key = 'k' $f$;
  create table private.tool_uses (
    day date not null,
    tool text not null,
    event text not null,
    detail text not null default '',
    n integer not null default 0,
    primary key (day, tool, event, detail)
  );
`);
await db.exec(NEW);
await db.exec(NEW);
passed++;

const can = (role) => val(`select has_function_privilege($1, 'public.toss_total(text)', 'execute')`, [role]);
eq(await can("anon"), true, "anon, behind the server key");
eq(await can("authenticated"), false, "not authenticated");

const total = (key = "k") => val(`select public.toss_total($1)`, [key]);
eq(await total("nope"), { r: "unavailable" }, "a wrong key gets nothing");
eq(await total(null), { r: "unavailable" }, "no key gets nothing");
eq(await total(), { r: "ok", n: 0, since: null }, "no toss yet: zero and no day");

await db.exec(`
  insert into private.tool_uses (day, tool, event, detail, n) values
    ('2026-10-26', 'toss', 'finished', '', 7),
    ('2026-10-26', 'toss', 'started', '', 9),
    ('2026-10-27', 'toss', 'finished', '', 30),
    ('2026-10-27', 'toss', 'finished', 'x', 3),
    ('2026-10-20', 'toss', 'started', '', 100),
    ('2026-10-01', 'live_scorer', 'finished', '', 500),
    ('2026-11-30', 'team_generator', 'finished', '', 12);
`);
eq(await total(), { r: "ok", n: 40, since: "2026-10-26" }, "the finished tosses of every day, and the first day one was finished: no started ones, no other tool");
eq(Object.keys(await total()).sort(), ["n", "r", "since"], "a number and a day, nothing else");
eq(await val(`select count(*)::int from private.tool_uses`), 7, "the read wrote nothing");
eq(await val(`select sum(n)::int from private.tool_uses`), 661, "and changed nothing");

console.log(`toss_total: ${passed} checks passed`);
