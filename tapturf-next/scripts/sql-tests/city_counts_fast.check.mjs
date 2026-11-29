// Applies 20261201_city_counts_fast.sql (twice) to an in-memory Postgres
// (PGlite) on top of the cache queue and list snapshot as production has
// them (the setup of cache_list_unseen.check.mjs, copied: the real
// 20261019_revalidate_skip_photo_only.sql, 20261020_cache_queue.sql,
// 20261025_turf_claimed.sql, the three 20261026 cache files and
// 20261110_cache_list_unseen.sql, with stand-ins only for pg_net and
// pg_cron) and the view as 20261028_city_centroids.sql makes it, with
// production's grants. The old view is kept beside it under another name
// (the same statement of that file), and the checks are:
//   the file's rules (none of the destructive keywords even inside a word or
//   a comment, no backslash, no long dashes, the lock timeout first, a guard
//   before anything is made, the header's md5s);
//   the guard refuses to run without each thing the file stands on, and on
//   a view that is not the one it starts from;
//   the view keeps its columns, types, owner, grants and options, and anon
//   reads it while reading nothing in schema private;
//   the view equals the old view row for row (values compared exactly, as
//   Postgres prints them) at every step: after inserts, updates of a point,
//   a move to another city, a turf switched off, a turf taken out, a city
//   emptied and filled again, cities with no usable point, and 400 random
//   writes; each time both right after the write (before the job has run)
//   and after the job;
//   which arm ran is read from the plan: the kept table when the copy is
//   current (public.turfs "never executed"), the table itself otherwise;
//   a list post, a time zone or a date style never makes the copy stale; a
//   late commit with an early time does;
//   a write made with the trigger off is behind until the 5 minute refresh,
//   and never past 10 minutes; the switch (off) sends every read to the
//   table; the job does nothing on a quiet minute and rewrites only the
//   rows that changed.
// Never touches a real database. Time moves by shifting the stored
// timestamps back.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/city_counts_fast.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const DIR = process.argv[2];
if (!DIR) throw new Error("usage: city_counts_fast.check.mjs <supabase/migrations>");
const read = (f) => fs.readFileSync(path.join(DIR, f), "utf8");
const NAME = "20261201_city_counts_fast.sql";
const NEW = read(NAME);
const CENTROIDS = read("20261028_city_centroids.sql");
const QUEUE = ["20261026_cache_legacy_webhook_off.sql", "20261026_cache_list_cap.sql", "20261026_cache_list_snapshot.sql", "20261110_cache_list_unseen.sql"];
const VIEW_MD5 = "4a061c74fd7c495b33717ba5bfe816b7"; // production, 29 Nov 2026 (a SELECT)
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };
const md5 = (s) => createHash("md5").update(s).digest("hex");

// ── 0. The file. ──
const code = NEW.replace(/^\s*--.*$/gm, "");
{
  assert.doesNotMatch(NEW, /drop|delete|truncate/i, "none of the destructive keywords, not in a comment, not inside a word");
  assert.ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
  assert.doesNotMatch(NEW, /[—–]/, "no em or en dashes");
  assert.match(NEW, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
  assert.doesNotMatch(NEW, /to_regproc\s*\(/, "a function is looked for by its arguments (to_regprocedure), never by a bare name");
  assert.match(NEW, /to_regprocedure\('cron\.schedule\(text,text,text\)'\) is null/, "pg_cron by its arguments");
  assert.doesNotMatch(code, /\balter\s+(table|view|function|trigger)\b|\bcreate\s+(or\s+replace\s+)?trigger\b|security_invoker/i, "no table altered, no trigger made, no view option");
  assert.doesNotMatch(code, /\bcreate\s+(unique\s+)?index\b|\bcreate\s+policy\b|\benable\s+row\b/i, "no index, no policy");
  passed += 8;
  ok(NEW.indexOf("set local lock_timeout") < NEW.indexOf("--") && NEW.indexOf("--") < NEW.indexOf("do $$"), "the lock timeout, then the header, then the guard");
  ok(code.indexOf("do $$") < code.search(/create (table|or replace)/), "the guard runs before anything is made");
  eq([...code.matchAll(/create or replace function (\w+\.\w+)\(/g)].map((m) => m[1]), ["private.city_counts_refresh"], "one function, a new one");
  eq([...code.matchAll(/create or replace view (\w+\.\w+)/g)].map((m) => m[1]), ["private.city_counts_live", "private.city_counts_check", "public.city_turf_counts"], "two helper views, then the public view");
  eq([...code.matchAll(/create table if not exists (\w+\.\w+)/g)].map((m) => m[1]), ["private.city_counts", "private.city_counts_state"], "two tables, only if not there");
  ok(/security definer\nset search_path = ''\nset lock_timeout = '5s'/.test(code), "the function: security definer, an empty search_path, a lock timeout");
  ok(code.includes("revoke all on function private.city_counts_refresh(boolean) from public, anon, authenticated;"), "and nobody but its owner runs it");
  for (const t of ["private.city_counts", "private.city_counts_state", "private.city_counts_live", "private.city_counts_check"])
    ok(code.includes(`revoke all on ${t} from public, anon, authenticated;`), `${t}: revoked from public, anon and authenticated`);
  // The helper view's live answer is the old view's statement, word for word.
  const oldBody = CENTROIDS.slice(CENTROIDS.indexOf("create or replace view public.city_turf_counts as") + "create or replace view public.city_turf_counts as".length).trim();
  const liveBody = NEW.slice(NEW.indexOf("create or replace view private.city_counts_live as") + "create or replace view private.city_counts_live as".length);
  eq(liveBody.slice(0, liveBody.indexOf(";") + 1).trim(), oldBody, "private.city_counts_live is 20261028_city_centroids.sql's statement, word for word");
  // The header, as one run of words.
  const HEAD = NEW.slice(0, NEW.indexOf("do $$")).replace(/\n--[ ]*/g, " ");
  for (const w of [
    "ran 26,752 times, 338 ms on average, 9,054 s in all",
    "Replaced: the view public.city_turf_counts only",
    `md5(pg_get_viewdef('public.city_turf_counts'::regclass, true)) ${VIEW_MD5}`,
    "No function is replaced.",
    "A write the trigger sees (every write made the usual way): not at all.",
    "so 6 minutes; and never more than 10 minutes, even with the job stopped",
    "update private.city_counts_state set off = true where id;",
    "select cron.unschedule('city-counts');",
    "no row is ever taken out",
    "it names at least one city (an empty copy is never the answer)",
    "no trigger is added to public.turfs",
    "Safe to run again",
  ])
    ok(HEAD.includes(w), `the header says: ${w}`);
  // The new function's md5 in the header is its body's, as md5(prosrc) gives it.
  const from = NEW.indexOf("as $$", NEW.indexOf("create or replace function private.city_counts_refresh(")) + 5;
  const body = NEW.slice(from, NEW.indexOf("$$;", from));
  ok(HEAD.includes(`private.city_counts_refresh(boolean), md5(prosrc) ${md5(body)}`), `the header's md5 of the new function is its body's (${md5(body)})`);
}

// ── 1. The database as production has it (cache_list_unseen.check.mjs's setup). ──
const STUBS = `
create role anon; create role authenticated; create role service_role;
create schema net; create schema cron; create schema extensions; create schema private;
create table net._http_response (id bigint primary key, status_code int, content text, timed_out boolean, error_msg text, created timestamptz not null default now());
create table net.sent (id bigserial primary key, url text, body jsonb, at timestamptz default clock_timestamp());
create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$
  insert into net.sent (url, body) values (url, body) returning id $$;
create table cron.job (jobid serial, jobname text unique, schedule text, command text);
create table cron.job_run_details (end_time timestamptz);
create function cron.schedule(n text, s text, c text) returns bigint language sql as $$
  insert into cron.job (jobname, schedule, command) values (n, s, c) on conflict (jobname) do update set command = excluded.command returning jobid::bigint $$;
create table private.app_secrets (name text primary key, value text not null);
insert into private.app_secrets values ('revalidate', 'test-secret');
create table public.turfs (
  id uuid primary key default gen_random_uuid(), owner_id uuid, slug text unique, name varchar, address text, area text, city text,
  sports jsonb, images jsonb, cover_image text, rating numeric, total_reviews int, lat double precision, lng double precision,
  morning_price numeric(10,2), afternoon_price numeric(10,2), evening_price numeric(10,2),
  weekend_morning_price numeric(10,2), weekend_afternoon_price numeric(10,2), weekend_evening_price numeric(10,2),
  price_mentions jsonb, price_unit text, slot_minutes int, is_covered boolean, has_floodlights boolean,
  start_time time, end_time time, is_24x7 boolean, membership_required boolean, is_active boolean default true,
  amenities jsonb, parking_available boolean, washroom_available boolean, changing_room_available boolean, has_cafeteria boolean,
  equipment_provided boolean, image_review jsonb,
  description text, owner_phone text, listing_review jsonb, updated_at timestamptz default now());
create index turfs_city_active_idx on public.turfs using btree (city, is_active) where (is_active = true);
create table public.trending_turfs (id serial, city text, turf_id uuid, starts_at timestamptz, ends_at timestamptz);
create table public.games (id serial, turf_id uuid, updated_at timestamptz);
create table public.reviews (id serial primary key, turf_id uuid, updated_at timestamptz);
create table public.turf_suggestions (id serial, turf_id uuid, updated_at timestamptz, ai_review jsonb, reviewed_at timestamptz);
create table public.turf_owners (turf_id uuid not null, user_key text not null, status text not null, via text default 'admin', role text,
  created_at timestamptz default now(), decided_at timestamptz, primary key (turf_id, user_key));
create table public.review_votes (id serial, review_id int);
create table public.turf_edit_log (id serial, turf_id uuid);
`;
// Made-up turfs: odd and even counts, points outside India's box, no point, no city, an inactive one.
const SEED = `
insert into public.turfs (slug, name, city, is_active, lat, lng) values
  ('p1', 'P1', 'pune', true, 18.50, 73.80), ('p2', 'P2', 'pune', true, 18.60, 73.90), ('p3', 'P3', 'pune', true, 18.554000000000002, 73.819),
  ('p4', 'P4', 'pune', true, 0, 0), ('p5', 'P5', 'pune', true, 51.5, -0.12), ('p6', 'P6', 'pune', true, null, null),
  ('p7', 'P7', 'pune', false, 25.0, 85.0),
  ('t1', 'T1', 'testpur', true, 21.0, 80.0), ('t2', 'T2', 'testpur', true, 22.1, 81.3),
  ('k1', 'K1', 'kottayam', true, 9.59, 76.52), ('k2', 'K2', 'kottayam', true, 9.60, 99.00),
  ('n1', 'N1', 'nowhere', true, null, null), ('n2', 'N2', 'nowhere', true, 40.0, 100.0),
  ('e1', 'E1', 'edge', true, 6, 68), ('e2', 'E2', 'edge', true, 37, 98),
  ('x1', 'X1', null, true, 19.0, 73.0), ('x2', 'X2', '', true, 19.0, 73.0),
  ('g1', 'G1', 'gone', false, 20.0, 75.0),
  ('s1', 'S1', 'solo', true, 12.97, 77.59);
`;
// The old view, under another name: the statement of 20261028_city_centroids.sql itself.
const OLD_VIEW = CENTROIDS.slice(CENTROIDS.indexOf("create or replace view public.city_turf_counts as")).replace("public.city_turf_counts", "public.city_turf_counts_old");
ok(OLD_VIEW.startsWith("create or replace view public.city_turf_counts_old as\nselect"), "the old view's statement is read from 20261028_city_centroids.sql");

/** The cache queue, and with `view` the view as production has it. */
async function base({ seed = true, queue = true, view = true } = {}) {
  const db = new PGlite();
  await db.exec(STUBS);
  if (seed) await db.exec(SEED);
  await db.exec(read("20261019_revalidate_skip_photo_only.sql"));
  await db.exec(`
    create trigger on_turfs_change_notify_revalidate after insert or update or delete on public.turfs
      for each row execute function notify_turf_change();
    create trigger on_trending_change_notify_revalidate after insert or update or delete on public.trending_turfs
      for each row execute function notify_turf_change();`);
  await db.exec(read("20261020_cache_queue.sql"));
  await db.exec(read("20261025_turf_claimed.sql"));
  if (queue) for (const f of QUEUE) await db.exec(read(f));
  if (view) {
    await db.exec(CENTROIDS);
    await db.exec(`grant all on public.city_turf_counts to anon, authenticated, service_role;`);
  }
  return db;
}
const refuses = async (db, re, what) => {
  await assert.rejects(db.exec(NEW), (e) => re.test(String(e.message)), what);
  eq((await db.query(`select to_regclass('private.city_counts')::text as t`)).rows[0].t, null, `${what}: and nothing was made`);
  passed++;
};

// ── 2. The guard. ──
{
  const noQueue = await base({ queue: false });
  await noQueue.exec(`alter table private.cache_dirty rename to cache_dirty_x`).catch(() => {});
  await refuses(noQueue, /city counts: apply 20261020_cache_queue\.sql/, "without private.cache_list_dirty it refuses");
  await refuses(await base({ view: false }), /city counts: apply 20261020_cache_queue\.sql/, "without the view it refuses");
  const noCron = await base();
  await noCron.exec(`alter function cron.schedule(text, text, text) rename to schedule_x`);
  await refuses(noCron, /with pg_cron on/, "without cron.schedule(text,text,text) it refuses");
  const off = await base();
  await off.exec(`alter table public.turfs disable trigger turfs_mark_cache_dirty`);
  await refuses(off, /turfs_mark_cache_dirty on public\.turfs is missing or switched off/, "with the marking trigger switched off it refuses");
  const other = await base({ view: false });
  await other.exec(`create view public.city_turf_counts as select city, count(*)::integer as n, null::double precision as lat, null::double precision as lng from public.turfs where is_active group by city`);
  await refuses(other, /is not the definition this file starts from .* its md5 is [0-9a-f]{32}/, "on another definition of the view it refuses");
  const narrow = await base({ view: false });
  await narrow.exec(`create view public.city_turf_counts as select city, count(*)::integer as n from public.turfs where is_active group by city`);
  await refuses(narrow, /does not have the columns city, n, lat, lng/, "on the view from before 20261028 it refuses");
  const opts = await base();
  await opts.exec(`alter view public.city_turf_counts set (security_invoker = true)`);
  await refuses(opts, /has options set/, "on a view with options it refuses");
}

// ── 3. Applied, twice, whatever the session's search path. ──
const db = await base();
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
await db.exec(OLD_VIEW);
eq((await one(`select md5(pg_get_viewdef('public.city_turf_counts'::regclass, true)) as m`)).m, VIEW_MD5, "the view this starts from has production's md5");

const cols = () => q(`
  select a.attname as name, format_type(a.atttypid, a.atttypmod) as type
    from pg_attribute a where a.attrelid = 'public.city_turf_counts'::regclass and a.attnum > 0 and not a.attisdropped order by a.attnum`);
const meta = () => one(`
  select c.reloptions, pg_get_userbyid(c.relowner) as owner, c.relkind::text as kind,
         has_table_privilege('anon', c.oid, 'select') as anon_sel,
         has_table_privilege('authenticated', c.oid, 'select') as auth_sel,
         has_table_privilege('service_role', c.oid, 'select') as svc_sel,
         c.relacl::text as acl
    from pg_class c where c.oid = 'public.city_turf_counts'::regclass`);
const colsBefore = await cols();
const metaBefore = await meta();
const SHAPE = [
  { name: "city", type: "text" },
  { name: "n", type: "integer" },
  { name: "lat", type: "double precision" },
  { name: "lng", type: "double precision" },
];
eq(colsBefore, SHAPE, "the shape before");

// Exactly as Postgres holds them: every value as text (a double prints its shortest exact form).
const ROWS = (rel) => `select city, n::text as n, lat::text as lat, lng::text as lng from ${rel} order by city`;
const fast = () => q(ROWS("public.city_turf_counts"));
const old = () => q(ROWS("public.city_turf_counts_old"));
const before = await old();
eq(before.map((r) => r.city), ["edge", "kottayam", "nowhere", "pune", "solo", "testpur"], "the fixture's live cities");
eq(before.find((r) => r.city === "pune"), { city: "pune", n: "6", lat: "18.554000000000002", lng: "73.819" }, "a median that is not a round number");

await db.exec(`set search_path = ''`);
await db.exec(NEW);
eq((await one(`select current_setting('search_path') as p`)).p, `""`, "the guard puts the session's search path back");
await db.exec(`reset search_path`);
await db.exec(NEW); // safe to run again

eq(await cols(), SHAPE, "the same columns, order and types");
eq(await meta(), metaBefore, "owner, grants and options unchanged");
eq(metaBefore.reloptions, null, "no options (no security_invoker)");
ok(metaBefore.anon_sel && metaBefore.auth_sel && metaBefore.svc_sel, "anon, authenticated and service_role still read it");
eq(await q(`select jobname, schedule, command from cron.job where jobname = 'city-counts'`),
  [{ jobname: "city-counts", schedule: "* * * * *", command: "set statement_timeout = '10s'; select private.city_counts_refresh()" }], "one job, every minute, with its own statement limit");
eq((await one(`select count(*)::int as n from cron.job where jobname like 'city%'`)).n, 1, "a second run makes no second job");
{
  const f = await one(`
    select p.prosecdef, p.proconfig, md5(p.prosrc) as md5, p.provolatile::text as vol,
           has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth,
           has_function_privilege('public', p.oid, 'execute') as pub
      from pg_proc p where p.oid = 'private.city_counts_refresh(boolean)'::regprocedure`);
  eq([f.prosecdef, f.proconfig, f.anon, f.auth, f.pub], [true, ["search_path=\"\"", "lock_timeout=5s"], false, false, false], "the function: definer, empty search_path, nobody else runs it");
  ok(NEW.includes(`md5(prosrc)\n--   ${f.md5}`), `md5(prosrc) in the database is the header's (${f.md5})`);
  for (const t of ["private.city_counts", "private.city_counts_state", "private.city_counts_live", "private.city_counts_check"]) {
    const p = await one(`select has_table_privilege('anon', $1, 'select') as a, has_table_privilege('authenticated', $1, 'select') as b`, [t]);
    eq([p.a, p.b], [false, false], `${t}: neither anon nor authenticated reads it`);
  }
  eq((await one(`select has_schema_privilege('anon', 'private', 'usage') as u`)).u, false, "anon has nothing in schema private");
  // Nothing new on public.turfs.
  eq((await q(`select tgname from pg_trigger where tgrelid = 'public.turfs'::regclass and not tgisinternal order by 1`)).map((r) => r.tgname),
    ["on_turfs_change_notify_revalidate", "turfs_mark_cache_dirty"], "public.turfs has the triggers it had");
}

// Which arm ran, from the plan.
const plan = async () => (await q(`explain (analyze, timing off, summary off, buffers off) select city, n, lat, lng from public.city_turf_counts`)).map((r) => r["QUERY PLAN"]).join("\n");
const arm = async () => {
  const p = await plan();
  ok(/One-Time Filter/.test(p), "the view picks its arm with a one-time filter");
  passed--;
  const turfs = p.split("\n").filter((l) => /\bon turfs\b/.test(l));
  const kept = p.split("\n").filter((l) => /\bon city_counts k\b/.test(l));
  assert.ok(turfs.length >= 1 && kept.length === 1, `the plan names both arms:\n${p}`);
  const never = (ls) => ls.every((l) => /never executed/.test(l));
  const ran = (ls) => ls.every((l) => !/never executed/.test(l));
  if (never(turfs) && ran(kept)) return "kept";
  if (never(kept) && ran(turfs)) return "table";
  assert.fail(`both arms ran, or neither:\n${p}`);
};
const isOk = async () => (await one(`select ok from private.city_counts_check`)).ok;
const refresh = async (force = false) => (await one(`select private.city_counts_refresh($1) as r`, [force])).r;
/** A minute passes: the job. */
const tick = () => refresh(false);
/** The stored build time, `min` minutes ago. */
const later = (min) => q(`update private.city_counts_state set built_at = built_at - $1::interval where id`, [`${min} minutes`]);

/** The view is the old view, row for row; `want`: which arm must have answered. */
let compared = 0;
async function same(what, want) {
  const [a, b] = [await fast(), await old()];
  assert.deepEqual(a, b, `${what}: the view is the old view, row for row`);
  compared++;
  if (want) {
    eq(await arm(), want, `${what}: answered from ${want === "kept" ? "the kept table" : "public.turfs"}`);
    eq(await isOk(), want === "kept", `${what}: ok is ${want === "kept"}`);
  }
}
/** A write the trigger sees: right after it the table answers; after the job, the kept copy; equal both times. */
async function write(what, sql) {
  await db.exec(sql);
  await same(`${what}, before the job`, "table");
  eq(await tick(), true, `${what}: the job builds`);
  await same(`${what}, after the job`, "kept");
}

// ── 4. Right after applying. ──
await same("applied", "kept");
eq(await fast(), before, "the same rows as before the file");
eq(await tick(), false, "a quiet minute: the job does nothing");
{
  // A quiet minute writes nothing at all.
  const x = async () => q(`select 's' as t, xmin::text as x, ctid::text as c from private.city_counts_state union all select city, xmin::text, ctid::text from private.city_counts order by 1`);
  const was = await x();
  await tick(); await tick();
  eq(await x(), was, "two more quiet minutes: no row is written");
}
// As anon (PostgREST's role): the same rows, and nothing of schema private.
await db.exec(`set role anon`);
eq(await fast(), before, "anon reads the same rows");
eq(await arm(), "kept", "anon is answered from the kept table");
await assert.rejects(db.query(`select * from private.city_counts`), /permission denied/, "anon cannot read the kept table itself");
await assert.rejects(db.query(`select private.city_counts_refresh(true)`), /permission denied/, "anon cannot run the refresh");
passed += 2;
// PostgREST's own statement shape.
eq((await one(`WITH pgrst_source AS ( SELECT "public"."city_turf_counts"."city", "public"."city_turf_counts"."n", "public"."city_turf_counts"."lat", "public"."city_turf_counts"."lng" FROM "public"."city_turf_counts" LIMIT 1000 OFFSET 0 )
  SELECT pg_catalog.count(_postgrest_t)::int AS page_total FROM ( SELECT * FROM pgrst_source ) _postgrest_t`)).page_total, before.length, "PostgREST's statement reads every city");
eq(await q(`select city, n from public.city_turf_counts where city = 'pune'`), [{ city: "pune", n: 6 }], "the older read (city, n) still works");
await db.exec(`reset role`);

// ── 5. Writes, each compared with the old view before and after the job. ──
await write("a turf added to a city (odd to even: the median moves)", `insert into public.turfs (slug, name, city, lat, lng) values ('p8', 'P8', 'pune', 18.7, 73.7)`);
await write("a turf added in a new city", `insert into public.turfs (slug, name, city, lat, lng) values ('a1', 'A1', 'alwar', 27.55, 76.6)`);
await write("several added in one statement", `insert into public.turfs (slug, name, city, lat, lng) select 'b' || g, 'B' || g, 'bhopal', 23.2 + g / 100.0, 77.4 + g / 1000.0 from generate_series(1, 7) g`);
await write("a point moved", `update public.turfs set lat = 18.9, lng = 73.2 where slug = 'p2'`);
await write("a point moved out of India's box", `update public.turfs set lat = 0, lng = 0 where slug = 'p1'`);
await write("a point taken away", `update public.turfs set lat = null, lng = null where slug = 't1'`);
await write("a turf moved to another city", `update public.turfs set city = 'testpur' where slug = 'p3'`);
await write("a turf moved to a city nobody had", `update public.turfs set city = 'latur' where slug = 'p8'`);
await write("a turf switched off", `update public.turfs set is_active = false where slug = 'k2'`);
await write("a turf switched on", `update public.turfs set is_active = true where slug = 'g1'`);
await write("a turf taken out", `delete from public.turfs where slug = 'b3'`);
await write("a city given no name", `update public.turfs set city = null where slug = 'b4'`);
await write("an empty city name", `update public.turfs set city = '' where slug = 'b5'`);
await write("a turf with no flag", `update public.turfs set is_active = null where slug = 'b6'`);
// A city emptied: its last turf switched off, then another's last turf taken out.
await write("a city emptied (its only turf switched off)", `update public.turfs set is_active = false where slug = 's1'`);
ok(!(await fast()).some((r) => r.city === "solo"), "the emptied city is gone from the view");
eq(await q(`select n, lat, lng from private.city_counts where city = 'solo'`), [{ n: 0, lat: null, lng: null }], "its kept row stays, with n = 0 and no point");
await write("a city emptied (its only turf taken out)", `delete from public.turfs where slug = 'a1'`);
ok(!(await fast()).some((r) => r.city === "alwar"), "that city is gone from the view too");
await write("an emptied city filled again", `update public.turfs set is_active = true where slug = 's1'`);
eq((await fast()).find((r) => r.city === "solo"), { city: "solo", n: "1", lat: "12.97", lng: "77.59" }, "and it is back, with its point");
await write("every turf of a city switched off at once", `update public.turfs set is_active = false where city = 'bhopal'`);
await write("and on again", `update public.turfs set is_active = true where city = 'bhopal'`);

// A change no count depends on: the lists' mark still moves (a card changed), the answer does not.
{
  const was = await fast();
  await db.exec(`update public.turfs set name = 'Renamed' where slug = 'p4'`);
  await same("a renamed turf, before the job", "table");
  eq(await fast(), was, "a rename changes no count");
  const rows = async () => q(`select city, xmin::text as x from private.city_counts order by city`);
  const keptRows = await rows();
  eq(await tick(), true, "the job builds (the marks moved)");
  eq(await rows(), keptRows, "and rewrites no row: nothing differed");
  await same("a renamed turf, after the job", "kept");
  // Only the row that differs is rewritten.
  await db.exec(`insert into public.turfs (slug, name, city, lat, lng) values ('k3', 'K3', 'kottayam', 9.61, 76.5)`);
  await tick();
  const now = await rows();
  eq(now.filter((r, i) => r.x !== keptRows[i].x).map((r) => r.city), ["kottayam"], "a turf added in one city rewrites that city's row only");
  await same("after that", "kept");
  // A column the queue ignores (no mark): the copy stays current.
  await db.exec(`update public.turfs set listing_review = '{"a":1}' where slug = 'p4'`);
  await same("a change of an ignored column", "kept");
  // An inactive turf's point: on no list, no mark, no count.
  await db.exec(`update public.turfs set lat = 11, lng = 77 where slug = 'p7'`);
  await same("an inactive turf's point moved", "kept");
}

// ── 6. What does and does not make the copy stale. ──
{
  // A list post: flush_lists builds and stamps posted_at only.
  await db.exec(`update public.turfs set lat = 18.51 where slug = 'p6'`);
  await tick();
  await same("before the list post", "kept");
  // The waiting keys, old enough to be posted: the test moves last_at itself, which is a mark, so one job run takes that in.
  await q(`update private.cache_list_dirty set first_at = first_at - interval '10 minutes', last_at = last_at - interval '10 minutes' where posted_at is null`);
  eq(await isOk(), false, "(a moved last_at is a moved mark)");
  await tick();
  await same("the keys about to be posted", "kept");
  const waiting = (await one(`select count(*)::int as n from private.cache_list_dirty where posted_at is null`)).n;
  const sent = Number((await one(`select count(*) as n from net.sent`)).n);
  const mark = (await one(`select mark from private.city_counts_check`)).mark;
  await db.exec(`select private.flush_lists()`);
  eq(Number((await one(`select count(*) as n from net.sent`)).n), sent + 1, "flush_lists posted the waiting list keys");
  ok(waiting > 0 && (await one(`select count(*)::int as n from private.cache_list_dirty where posted_at is null`)).n === 0, "and stamped them posted");
  eq((await one(`select mark from private.city_counts_check`)).mark, mark, "a post leaves the marks as they were");
  await same("right after a list post", "kept");
  // The session's time zone and date style are not part of the marks.
  await db.exec(`set timezone = 'Asia/Kolkata'; set datestyle = 'German, DMY'; set intervalstyle = 'sql_standard'; set extra_float_digits = 0`);
  await same("in another time zone and date style", "kept");
  await db.exec(`reset timezone; reset datestyle; reset intervalstyle; reset extra_float_digits`);
  // A transaction that began early and commits late: its mark carries an early time (not the newest), and still counts.
  await db.exec(`update private.cache_list_dirty set last_at = last_at - interval '3 hours', marked_xid = pg_current_xact_id() where key = (select min(key) from private.cache_list_dirty)`);
  eq(await isOk(), false, "a mark with an early time still makes the copy stale");
  await tick();
  // The same time, another transaction.
  await db.exec(`update private.cache_list_dirty set marked_xid = pg_current_xact_id() where key = (select max(key) from private.cache_list_dirty)`);
  eq(await isOk(), false, "so does the same time from another transaction");
  await tick();
  await same("after the job", "kept");
  // A trending pick marks the city's list too: one spare build, the same answer.
  await db.exec(`insert into public.trending_turfs (city, turf_id, starts_at, ends_at) select 'pune', id, now(), now() + interval '1 day' from public.turfs where slug = 'p4'`);
  await same("a trending pick, before the job", "table");
  await tick();
  await same("a trending pick, after the job", "kept");
}

// ── 7. A write the trigger does not see, the 5 and 10 minutes, the switch. ──
{
  await db.exec(`alter table public.turfs disable trigger turfs_mark_cache_dirty`);
  await db.exec(`insert into public.turfs (slug, name, city, lat, lng) values ('u1', 'U1', 'unseen', 15.1, 75.1); update public.turfs set is_active = false where slug = 'e1'`);
  await db.exec(`alter table public.turfs enable trigger turfs_mark_cache_dirty`);
  eq(await arm(), "kept", "a write with the trigger off leaves the copy trusted");
  const lag = await fast();
  ok(!lag.some((r) => r.city === "unseen") && lag.find((r) => r.city === "edge").n === "2", "so the view is behind (the stated lag)");
  eq(await tick(), false, "within 5 minutes of the last build the job has no reason to build");
  await later(4);
  eq(await tick(), false, "nor at 4 minutes");
  await later(1.1);
  eq(await tick(), true, "past 5 minutes it builds anyway");
  await same("after the 5 minute build", "kept");
  ok((await fast()).some((r) => r.city === "unseen"), "and the unseen write is in");

  // The job stopped: the copy is used for 10 minutes, no longer.
  await db.exec(`alter table public.turfs disable trigger turfs_mark_cache_dirty`);
  await db.exec(`insert into public.turfs (slug, name, city, lat, lng) values ('u2', 'U2', 'unseen', 15.3, 75.3)`);
  await db.exec(`alter table public.turfs enable trigger turfs_mark_cache_dirty`);
  await later(9.5);
  eq(await arm(), "kept", "9.5 minutes after the last build the copy still answers");
  await later(0.6);
  await same("past 10 minutes with no build", "table");
  eq(await tick(), true, "the job, back, builds");
  await same("after it", "kept");

  // The lists' hourly build finds a write no trigger saw and queues its keys: from then the table answers.
  await db.exec(`alter table public.turfs disable trigger turfs_mark_cache_dirty`);
  await db.exec(`insert into public.turfs (slug, name, city, lat, lng) values ('u3', 'U3', 'unseen', 15.5, 75.5)`);
  await db.exec(`alter table public.turfs enable trigger turfs_mark_cache_dirty`);
  eq(await arm(), "kept", "an unseen write again: the copy is trusted");
  await db.exec(`update private.turf_list_state set built_at = built_at - interval '2 hours'; select private.flush_lists()`);
  await same("after the lists' hourly build found it", "table");
  eq(await tick(), true, "the job builds");
  await same("and after the job", "kept");

  // A kept copy with no city in it (rows set to n = 0 by hand) is never the answer.
  await db.exec(`create temp table kept_was as select * from private.city_counts; update private.city_counts set n = 0`);
  await same("an emptied kept table", "table");
  ok((await fast()).length > 0, "the view still names every city");
  await db.exec(`update private.city_counts k set n = w.n from kept_was w where w.city = k.city`);
  await same("the kept rows back", "kept");

  // The switch.
  await db.exec(`update private.city_counts_state set off = true where id`);
  await same("switched off", "table");
  eq(await refresh(true), false, "switched off, the job does nothing, even asked to");
  await db.exec(`insert into public.turfs (slug, name, city, lat, lng) values ('o1', 'O1', 'offcity', 16, 76)`);
  await same("a write while switched off", "table");
  await db.exec(NEW);
  eq((await one(`select off from private.city_counts_state`)).off, true, "running the file again leaves the switch as it was set");
  await same("the file run again while switched off", "table");
  await db.exec(`update private.city_counts_state set off = false where id`);
  await same("switched on, before the job", "table");
  eq(await tick(), true, "the job builds");
  await same("switched on, after the job", "kept");
  ok((await fast()).some((r) => r.city === "offcity"), "with the city added meanwhile");
}

// ── 8. 400 random writes, compared after each one and after each job run. ──
{
  let s = 20261201;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  const CITY = ["pune", "mumbai", "nashik", "agra", "kochi", "leh", "ooty", "solo", "bhopal", "unseen"];
  const coord = (lo, hi) => (rnd() < 0.1 ? "null" : rnd() < 0.1 ? String(pick([0, -5, 120, 51.5])) : (lo + rnd() * (hi - lo)).toFixed(Math.floor(rnd() * 13)));
  const cityOf = () => (rnd() < 0.04 ? "null" : rnd() < 0.03 ? "''" : `'${pick(CITY)}'`);
  let n = 0;
  let viaTable = 0;
  for (let i = 0; i < 400; i++) {
    const r = rnd();
    const some = `(select id from public.turfs order by md5(id::text || '${i}') limit 1)`;
    if (r < 0.3) await db.exec(`insert into public.turfs (slug, name, city, is_active, lat, lng) values ('r${i}', 'R${i}', ${cityOf()}, ${rnd() < 0.85}, ${coord(6, 37)}, ${coord(68, 98)})`);
    else if (r < 0.5) await db.exec(`update public.turfs set lat = ${coord(6, 37)}, lng = ${coord(68, 98)} where id = ${some}`);
    else if (r < 0.65) await db.exec(`update public.turfs set city = ${cityOf()} where id = ${some}`);
    else if (r < 0.8) await db.exec(`update public.turfs set is_active = not coalesce(is_active, false) where id = ${some}`);
    else if (r < 0.9) await db.exec(`delete from public.turfs where id = ${some}`);
    else if (r < 0.95) await db.exec(`update public.turfs set is_active = false where city = ${cityOf()}`);
    else await db.exec(`update public.turfs set rating = ${(rnd() * 5).toFixed(1)} where id = ${some}`);
    await same(`random write ${i}`);
    if (!(await isOk())) viaTable++;
    if (rnd() < 0.4) {
      await tick();
      await same(`random write ${i}, after the job`, "kept");
      n++;
    }
  }
  await tick();
  await same("after the last random write", "kept");
  ok(n > 100 && viaTable > 100, `the random run compared both arms (${n} job runs, ${viaTable} reads from the table)`);
  // The kept table itself: every city the old view has, the same values; the rest at n = 0.
  eq(await q(ROWS("(select * from private.city_counts where n > 0) k")), await old(), "the kept table's live rows are the old view's");
  ok((await one(`select count(*)::int as n from private.city_counts where n = 0`)).n > 0, "cities emptied on the way kept their row at n = 0");
  eq((await one(`select count(*)::int as n from private.city_counts where n = 0 and (lat is not null or lng is not null)`)).n, 0, "with no point");
}

// ── 9. What a read touches. ──
{
  const buffers = async (sql) => {
    const p = (await q(`explain (analyze, buffers, timing off, summary off) ${sql}`)).map((r) => r["QUERY PLAN"]);
    const m = /Buffers: shared hit=(\d+)(?: read=(\d+))?/.exec(p.find((l) => /Buffers:/.test(l)) ?? "");
    return m ? Number(m[1]) + Number(m[2] ?? 0) : 0;
  };
  await db.exec(`insert into public.turfs (slug, name, city, lat, lng) select 'big' || g, 'Big ' || g, 'city' || (g % 230), 8 + (g % 29), 69 + (g % 28) from generate_series(1, 4200) g`);
  await db.exec(`analyze public.turfs`);
  await same("4,200 turfs in 230 cities, before the job", "table");
  const slow = await buffers(`select city, n, lat, lng from public.city_turf_counts`);
  await tick();
  await db.exec(`analyze private.city_counts`);
  await same("4,200 turfs in 230 cities, after the job", "kept");
  const quick = await buffers(`select city, n, lat, lng from public.city_turf_counts`);
  const idle = await buffers(`select private.city_counts_refresh()`);
  ok(quick > 0 && quick * 4 < slow, `a read of the kept copy touches far fewer pages than the table's own answer (${quick} against ${slow} buffer hits here)`);
  console.log(`city_counts_fast: buffers per read here: kept ${quick}, from public.turfs ${slow}; a quiet job run ${idle}`);
}

console.log(`city_counts_fast: ${passed} checks passed, ${compared} row-for-row comparisons with the old view`);
