// Applies 20270203_auction_views.sql (twice) to an in-memory Postgres (PGlite) built by games_lockdown.db.mjs, with
// private.traffic_pages made as 20261104_traffic.sql makes it (the file's own create table statement).
// Checks: the file's text rules; it refuses without the traffic table; an auction's total is the sum of its own page's
// views since 5 Dec 2026, its sub-pages, other pages and days before left out; a code with no views answers 0; bad
// codes are left out and 30 codes at most; the API roles may call it but still cannot read the table; a second run
// changes nothing. Never touches a real database. Made-up codes and counts only.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auction_views.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";
import { makeDb } from "./games_lockdown.db.mjs";

const [M] = process.argv.slice(2);
const sql = fs.readFileSync(`${M}/20270203_auction_views.sql`, "utf8");
const traffic = fs.readFileSync(`${M}/20261104_traffic.sql`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

ok(sql.startsWith("set local lock_timeout = '5s';\n"), "waits 5 s at most for a lock");
ok(!/drop|delete|truncate/i.test(sql), "no destructive words");
ok(!/[—–]/.test(sql), "no em or en dashes");
ok(!sql.includes(String.fromCharCode(92)), "no backslash");
const code = sql.replace(/^--.*$/gm, "");
ok(!/create\s+table|alter\s+table|create\s+index/i.test(code), "makes or changes no table or index");
ok(!/insert|update\s+\w/i.test(code), "writes nothing");

const table = /create table if not exists private\.traffic_pages \([\s\S]*?\n\);/.exec(traffic)[0];
{
  const bare = await makeDb(PGlite);
  await assert.rejects(bare.exec(sql), /auction views: apply 20261104_traffic\.sql first/, "without the traffic table it refuses");
  passed++;
  await bare.close();
}
const db = await makeDb(PGlite);
await db.exec(`create schema if not exists private; ${table} revoke all on private.traffic_pages from public, anon, authenticated;`);
const A = "abcdefghij12", B = "zyxwvutsrq34", C = "nothingyet00";
const rows = [
  ["2026-12-04", `/auction/${A}`, 50], // before 5 Dec: not counted
  ["2026-12-05", `/auction/${A}`, 10],
  ["2026-12-20", `/auction/${A}`, 7],
  ["2026-12-20", `/auction/${A}/register`, 40],
  ["2026-12-20", `/auction/${A}/bid`, 90],
  ["2026-12-21", `/auction/${A}/screen`, 30],
  ["2026-12-21", `/auction/${A}/manage`, 12],
  ["2026-12-21", `/auction/${B}`, 3],
  ["2026-12-22", "/auctions", 500],
  ["2026-12-22", "/auction/new", 20],
];
for (const [day, path, views] of rows) await db.query(`insert into private.traffic_pages (day, path, kind, views, visits) values ($1, $2, 'other', $3, 0)`, [day, path, views]);
await db.exec(sql);
await db.exec(sql);
const call = async (codes, role) => {
  if (role) await db.query(`set role ${role}`);
  try { return (await db.query(`select public.auction_views($1::text[]) r`, [codes])).rows[0].r; } finally { if (role) await db.query("reset role"); }
};
eq(await call([A]), { [A]: 17 }, "its own page since 5 Dec: 10 + 7; sub-pages and 4 Dec left out");
eq(await call([A, B, C]), { [A]: 17, [B]: 3, [C]: 0 }, "several at once; none yet is 0");
eq(await call(["Bad-Code", "short", "/auction/x", "new"]), {}, "anything that is not a code is left out");
eq(await call([]), {}, "nothing asked, nothing answered");
eq(await call(null), {}, "null asked, nothing answered");
eq(Object.keys(await call(Array.from({ length: 40 }, (_, i) => `code${String(i).padStart(8, "0")}`))).length, 30, "30 codes at most");
eq(await call([A, A]), { [A]: 17 }, "a code asked twice answers once");
eq(await call([A], "anon"), { [A]: 17 }, "the app's anon key may call it");
eq(await call([A], "authenticated"), { [A]: 17 }, "a signed-in caller too");
await db.query("set role anon");
await assert.rejects(db.query("select * from private.traffic_pages"), /permission denied/, "the table itself stays closed to the API roles");
passed++;
await db.query("reset role");
eq((await db.query(`select provolatile from pg_proc where proname = 'auction_views'`)).rows[0].provolatile, "s", "stable: it can write nothing");
await db.close();
console.log(`auction_views: ${passed} checks passed`);
