// Applies 20270112_user_blocks.sql and then 20270118_user_reports_act.sql (twice) to an in-memory Postgres (PGlite)
// over stand-ins for the tables and helpers they use, and checks: the file's rules; marking a report; suspending an
// account (its profile hidden, its reports marked acted, the person told) and lifting it (the profile back only as
// it was); that a suspended account can post no game, join request, tag or review, and that nobody else is touched;
// the site owner's own accounts are never suspended; the admin calls are the site owner's only. Never touches a real
// database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/user_reports_act.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M)
  throw new Error("usage: user_reports_act.check.mjs <supabase/migrations>");
const FILE = fs.readFileSync(`${M}/20270118_user_reports_act.sql`, "utf8");
const BLOCKS = fs.readFileSync(`${M}/20270112_user_blocks.sql`, "utf8");
const TAGS = fs.readFileSync(`${M}/20261118_game_tags_shown.sql`, "utf8");
const grab = (t, head) => {
  const i = t.indexOf(head);
  return t.slice(i, t.indexOf("$$;", t.indexOf("as $$", i) + 5) + 3);
};
let passed = 0;
const eq = (a, b, what) => {
  assert.deepEqual(a, b, what);
  passed++;
};

assert.doesNotMatch(
  FILE,
  /drop|delete|truncate/i,
  "none of the destructive words",
);
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
assert.match(
  FILE,
  /^set local lock_timeout = '5s';\n/,
  "starts with the lock timeout",
);
eq(
  [...FILE.matchAll(/create or replace function ([a-z_.]+)/g)].map((m) => m[1]),
  [
    "private.account_suspended",
    "public.admin_user_report_set",
    "public.admin_account_suspend",
    "public.admin_account_suspensions",
    "private.refuse_suspended",
  ],
  "the functions it makes; none from before is made again",
);
passed += 4;

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(`
create role anon; create role authenticated;
create schema private;
create table public.users (id uuid primary key, name text, email text, phone text, profile_image_url text);
create table public.usernames (user_id uuid primary key, username text unique, taggable boolean not null default true);
create table public.games (id uuid primary key, creator_id uuid, status text default 'open', date date, start_time text, sport text, host_name text);
create table public.game_requests (id uuid primary key default gen_random_uuid(), game_id uuid, user_id uuid, note text, status text default 'pending');
create table public.game_participants (game_id uuid, user_id uuid);
create table public.reviews (id uuid primary key default gen_random_uuid(), user_id uuid, turf_id uuid, rating integer);
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid, type text, title text, message text, metadata jsonb, is_read boolean, created_at timestamptz default now());
create table private.game_tags (id uuid primary key default gen_random_uuid(), game_id uuid, user_id uuid, host_id uuid, status text default 'pending',
  notified integer default 1, notified_at timestamptz default now(), answered_at timestamptz, shown boolean, asked_at timestamptz);
create function private.account_key_ok(p text) returns boolean language sql as $$ select p = 'k' $$;
create function public._is_site_owner(p text) returns boolean language sql as $$ select p = 'owner' $$;
create function private.email_site_owner(p uuid) returns boolean language sql as $$ select p = '00000000-0000-0000-0000-00000000000a'::uuid $$;
create function private.game_start_at(d date, t text) returns timestamptz language sql as $$ select now() + interval '1 day' $$;
create function private.game_sport_text(s text) returns text language sql as $$ select s $$;
create function private.game_clock_text(t text) returns text language sql as $$ select t $$;
create function private.email_venue_name(g public.games) returns text language sql as $$ select 'Kings Turf' $$;
create function private.game_tags_pending(g uuid) returns integer language sql as $$ select count(*)::integer from private.game_tags where game_id = g and status = 'pending' $$;
create function private.game_tag_max() returns integer language sql as $$ select 20 $$;
create function private.game_tag_day_max() returns integer language sql as $$ select 50 $$;
create function private.game_tag_tell_max() returns integer language sql as $$ select 3 $$;
create function private.game_notify(u uuid, t text, ti text, m text, md jsonb) returns void language sql as $$
  insert into public.notifications (user_id, type, title, message, metadata, is_read) values (u, t, ti, m, md, false) $$;
`);
const ID = (n) =>
  `00000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`;
const OWNER = "00000000-0000-0000-0000-00000000000a";
const [ASHA, RAVI, MEERA, GAME] = [ID(1), ID(2), ID(3), ID(50)];
await q(
  `insert into public.users (id, name) values ($1, 'Asha Rao'), ($2, 'Ravi K'), ($3, 'Meera S'), ($4, 'Owner')`,
  [ASHA, RAVI, MEERA, OWNER],
);
await q(
  `insert into public.usernames values ($1, 'asha', true), ($2, 'ravi', true), ($3, 'meera', false)`,
  [ASHA, RAVI, MEERA],
);
await q(
  `insert into public.games (id, creator_id, date, start_time, sport, host_name) values ($1, $2, current_date + 1, '19:00', 'football', 'Asha Rao')`,
  [GAME, ASHA],
);
await db.exec(grab(TAGS, "create or replace function private.game_tags_add"));

// Before 20270112 the file stops.
await assert.rejects(
  db.exec(`begin; ${FILE}; commit;`),
  /apply 20270112_user_blocks.sql first/,
  "needs the blocks file first",
);
await db.exec("rollback");
passed++;
await db.exec(`begin; ${BLOCKS}; commit;`);
await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`); // safe to run again
passed++;

const call = async (sql, params) => (await q(sql, params))[0].r;
await call(
  `select public.user_report_add('k', $1, $2, null, 'abuse', 'rude', 'profile', false) as r`,
  [ASHA, RAVI],
);
await call(
  `select public.user_report_add('k', $1, $2, null, 'spam', null, 'request', false) as r`,
  [MEERA, RAVI],
);
const [rep1] = await q(
  `select id from private.user_reports order by created_at limit 1`,
);

// Marking a report.
eq(
  await call(`select public.admin_user_report_set('owner', $1, 'seen') as r`, [
    rep1.id,
  ]),
  "ok",
  "mark seen",
);
eq(
  (
    await q(`select status from private.user_reports where id = $1`, [rep1.id])
  )[0].status,
  "seen",
  "it is seen",
);
eq(
  await call(`select public.admin_user_report_set('owner', $1, 'gone') as r`, [
    rep1.id,
  ]),
  "bad",
  "a status from the list only",
);
eq(
  await call(`select public.admin_user_report_set('owner', $1, 'acted') as r`, [
    ID(99),
  ]),
  "gone",
  "no such report",
);
await assert.rejects(
  q(`select public.admin_user_report_set('nobody', $1, 'acted')`, [rep1.id]),
  /not allowed/,
  "the site owner only",
);
passed++;

// Nobody suspended: everything goes through.
const suspend = (who, on, note = null) =>
  call(`select public.admin_account_suspend('owner', $1, $2, $3, null) as r`, [
    who,
    on,
    note,
  ]);
eq(
  (await suspend(OWNER, true)).r,
  "self",
  "the site owner's own account is never suspended",
);
eq((await suspend(ID(77), true)).r, "missing", "no such account");
eq(
  (await suspend(RAVI, true, "x".repeat(301))).r,
  "bad",
  "a note of 300 at most",
);
await assert.rejects(
  q(`select public.admin_account_suspend('nobody', $1, true, null, null)`, [
    RAVI,
  ]),
  /not allowed/,
  "the site owner only",
);
passed++;

// Suspend Ravi.
eq(
  await suspend(RAVI, true, "Abuse in requests"),
  { r: "ok", suspended: true },
  "suspended",
);
eq(await suspend(RAVI, true), { r: "ok", suspended: true }, "twice is fine");
eq(
  (
    await q(`select taggable from public.usernames where user_id = $1`, [RAVI])
  )[0].taggable,
  false,
  "the profile is hidden",
);
eq(
  (
    await q(
      `select distinct status from private.user_reports where reported = $1`,
      [RAVI],
    )
  ).map((r) => r.status),
  ["acted"],
  "every report about him is acted",
);
eq(
  (
    await q(
      `select count(*)::int as n from public.notifications where user_id = $1 and type = 'account_suspended'`,
      [RAVI],
    )
  )[0].n,
  1,
  "he is told once",
);
eq(
  (await call(`select public.admin_account_suspensions('owner') as r`)).map(
    (s) => [s.id, s.note],
  ),
  [[RAVI, "Abuse in requests"]],
  "the admin list",
);

// Nothing new from him; everyone else as before.
const refused = async (sql, params, what) => {
  await assert.rejects(q(sql, params), /account_suspended/, what);
  passed++;
};
await refused(
  `insert into public.games (id, creator_id) values ($1, $2)`,
  [ID(60), RAVI],
  "no game",
);
await refused(
  `insert into public.game_requests (game_id, user_id) values ($1, $2)`,
  [GAME, RAVI],
  "no join request",
);
await refused(
  `insert into public.reviews (user_id, rating) values ($1, 5)`,
  [RAVI],
  "no review",
);
await refused(
  `insert into private.game_tags (game_id, user_id, host_id) values ($1, $2, $3)`,
  [GAME, ASHA, RAVI],
  "no tag from him",
);
await q(`insert into public.game_requests (game_id, user_id) values ($1, $2)`, [
  GAME,
  MEERA,
]);
await q(`insert into public.reviews (user_id, rating) values ($1, 4)`, [ASHA]);
await q(`insert into public.reviews (user_id, rating) values (null, 4)`);
passed += 3; // others, and a review with no account, still go through

// Lift it: public again, as it was.
eq(await suspend(RAVI, false), { r: "ok", suspended: false }, "lifted");
eq(
  (
    await q(`select taggable from public.usernames where user_id = $1`, [RAVI])
  )[0].taggable,
  true,
  "his profile is public again",
);
eq(
  (
    await q(
      `select count(*)::int as n from public.notifications where user_id = $1 and type = 'account_restored'`,
      [RAVI],
    )
  )[0].n,
  1,
  "he is told",
);
await q(`insert into public.game_requests (game_id, user_id) values ($1, $2)`, [
  GAME,
  RAVI,
]);
passed++; // he can ask again
eq(
  await call(`select public.admin_account_suspensions('owner') as r`),
  [],
  "nobody suspended now",
);
eq(
  await suspend(RAVI, false),
  { r: "ok", suspended: false },
  "lifting again changes nothing",
);

// A private profile stays private after a lift.
eq(
  (await suspend(MEERA, true)).r,
  "ok",
  "suspend someone whose profile was private",
);
await suspend(MEERA, false);
eq(
  (
    await q(`select taggable from public.usernames where user_id = $1`, [MEERA])
  )[0].taggable,
  false,
  "still private: it was before",
);

console.log(`user_reports_act: ${passed} checks passed`);
