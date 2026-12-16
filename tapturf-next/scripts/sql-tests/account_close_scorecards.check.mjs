// 20270123_account_close_scorecards.sql against small stand-ins, in PGlite. Made-up accounts only.
// Proves: the file keeps the house rules; asking notes the account's links; keeping turns nothing off; erasing
// turns off the noted links and any still started, and nobody else's; a failing step never stops a closure.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/account_close_scorecards.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
const FILE = fs.readFileSync(`${M}/20270123_account_close_scorecards.sql`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
assert.doesNotMatch(FILE, /delete|truncate/i, "no destructive keywords");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
passed += 3;

const db = new PGlite();
await db.exec(`
  create schema private;
  create role anon; create role authenticated;
  create table private.account_closures (user_id uuid primary key, state text not null);
  create table private.live_link_starts (user_id uuid, code text);
  create table public.live_matches (code text primary key, match jsonb, status text, rev bigint default 1, updated_at timestamptz default now());
`);
await db.exec(FILE.replace(/^set local lock_timeout = '5s';\n/, ""));

const A = "00000000-0000-4000-8000-00000000000a", B = "00000000-0000-4000-8000-00000000000b";
await db.exec(`
  insert into private.live_link_starts values ('${A}', 'aaaaaaaaaaa1'), ('${A}', 'aaaaaaaaaaa2'), ('${B}', 'bbbbbbbbbbb1');
  insert into public.live_matches (code, match, status) values ('aaaaaaaaaaa1', '{"x":1}', 'done'), ('aaaaaaaaaaa2', '{"x":1}', 'live'), ('bbbbbbbbbbb1', '{"x":1}', 'done'), ('aaaaaaaaaaa3', '{"x":1}', 'live');
`);
const st = async (c) => (await db.query(`select status, match is null as cleared from public.live_matches where code = $1`, [c])).rows[0];

await db.exec(`insert into private.account_closures values ('${A}', 'waiting')`);
ok((await db.query(`select count(*)::int n from private.account_close_links where user_id = '${A}'`)).rows[0].n === 2, "asking notes the account's 2 links");
await db.exec(`update private.account_closures set state = 'kept' where user_id = '${A}'`);
ok((await st("aaaaaaaaaaa1")).status === "done", "keeping turns nothing off");
await db.exec(`update private.account_closures set state = 'waiting' where user_id = '${A}'`);
// During the 7 days a new link; then erase takes the starts away (as account_erase does) before marking erased.
await db.exec(`insert into private.live_link_starts values ('${A}', 'aaaaaaaaaaa3')`);
await db.exec(`update private.live_link_starts set user_id = null where user_id = '${A}' and code in ('aaaaaaaaaaa1', 'aaaaaaaaaaa2')`);
await db.exec(`update private.account_closures set state = 'erased' where user_id = '${A}'`);
for (const c of ["aaaaaaaaaaa1", "aaaaaaaaaaa2", "aaaaaaaaaaa3"]) {
  const s = await st(c);
  ok(s.status === "stopped" && s.cleared, `${c}: turned off on erase`);
}
const b = await st("bbbbbbbbbbb1");
ok(b.status === "done" && !b.cleared, "someone else's scorecard is untouched");
await db.exec(`update private.account_closures set state = 'erased' where user_id = '${A}'`);
ok((await db.query(`select rev from public.live_matches where code = 'aaaaaaaaaaa1'`)).rows[0].rev === 2, "erased again changes nothing more");
// A failing step is only a warning.
await db.exec(`alter table public.live_matches rename to live_matches_x`);
await db.exec(`insert into private.account_closures values ('${B}', 'waiting')`);
await db.exec(`update private.account_closures set state = 'erased' where user_id = '${B}'`);
ok((await db.query(`select state from private.account_closures where user_id = '${B}'`)).rows[0].state === "erased", "the closure still goes through");
console.log(`account_close_scorecards: ${passed} checks passed`);
