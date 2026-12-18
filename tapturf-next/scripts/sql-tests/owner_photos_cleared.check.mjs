// Applies 20270126_owner_photos_cleared.sql (twice) to an in-memory Postgres (PGlite) on a stand-in for
// public.turf_owner_photos and private.owner_photo_terms_at(), and checks the site owner's "Hide until confirmed"
// (16 Dec 2026): only live photos that were confirmed, or added after the terms, are answered; by their ids only.
// Never touches a real database. Made-up rows.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/owner_photos_cleared.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
const NEW = fs.readFileSync(`${M}/20270126_owner_photos_cleared.sql`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };
ok(!/drop|delete|truncate/i.test(NEW), "no destructive keyword");
ok(!NEW.includes(String.fromCharCode(92)), "no backslash");
ok(!new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`).test(NEW), "no em or en dashes");
ok(!/create\s+table|alter\s+table|insert\s+into|update\s+\w|create\s+policy/i.test(NEW.replace(/^\s*--.*$/gm, "")), "reads only");

const db = new PGlite();
const q = async (sql, p) => (await db.query(sql, p)).rows;
await db.exec(`
create role anon; create role authenticated; create schema private;
create table public.turf_owner_photos (id uuid primary key default gen_random_uuid(), turf_id uuid, user_key text, name text, status text,
  url text, created_at timestamptz, rights_confirmed_at timestamptz);
create function private.owner_photo_terms_at() returns timestamptz language sql immutable as $$ select timestamptz '2026-12-16 16:30:00+00' $$;
insert into public.turf_owner_photos (name, status, created_at, rights_confirmed_at) values
  ('aaaaaaaaaaaaaaaaaaaaaaaa', 'live', '2026-12-01', null),
  ('bbbbbbbbbbbbbbbbbbbbbbbb', 'live', '2026-12-01', '2026-12-17'),
  ('cccccccccccccccccccccccc', 'live', '2026-12-18', null),
  ('dddddddddddddddddddddddd', 'removed', '2026-12-18', null),
  ('eeeeeeeeeeeeeeeeeeeeeeee', 'checking', '2026-12-01', '2026-12-17'),
  ('not-an-id', 'live', '2026-12-18', null);
`);
for (let i = 0; i < 2; i++) await db.exec(NEW);
const got = (await q(`select public.owner_photos_cleared() as x`))[0].x;
eq(got, ["bbbbbbbbbbbbbbbbbbbbbbbb", "cccccccccccccccccccccccc"], "confirmed or after the terms, live, ids only");
ok(!got.includes("aaaaaaaaaaaaaaaaaaaaaaaa"), "an unconfirmed photo from before the terms is hidden");
eq((await q(`select has_function_privilege('anon', 'public.owner_photos_cleared()', 'execute') as x`))[0].x, true, "the app (anon) may read it");
console.log(`owner_photos_cleared: ${passed} passed`);
