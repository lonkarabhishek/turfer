// Applies 20270112_user_blocks.sql (twice) to an in-memory Postgres (PGlite) over stand-ins for the tables and
// helpers it uses, with private.game_tags_add as 20261118_game_tags_shown.sql has it, and checks: the file's rules;
// that it refuses to run over a tags body it does not know; block, unblock and the list; that a block stops a join
// request and a tag both ways and nothing else; reports, their daily limit, the notice to the site owner only, and
// the admin read. Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/user_blocks.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: user_blocks.check.mjs <supabase/migrations>");
const FILE = fs.readFileSync(`${M}/20270112_user_blocks.sql`, "utf8");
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

assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive words");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
assert.match(FILE, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
eq(
  [...FILE.matchAll(/create or replace function ([a-z_.]+)/g)].map((m) => m[1]),
  ["private.user_blocked", "private.user_target", "public.user_block_set", "public.user_blocks_mine", "public.user_block_check", "public.user_report_add", "public.admin_user_reports", "private.game_requests_blocked", "private.game_tags_add"],
  "the functions it makes, and the one it makes again",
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
const ID = (n) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`;
const OWNER = "00000000-0000-0000-0000-00000000000a";
const [ASHA, RAVI, MEERA, GAME] = [ID(1), ID(2), ID(3), ID(50)];
await q(`insert into public.users (id, name, email) values ($1, 'Asha Rao', 'a@example.com'), ($2, 'Ravi K', 'r@example.com'), ($3, 'Meera S', 'm@example.com'), ($4, 'Owner', 'o@example.com')`, [ASHA, RAVI, MEERA, OWNER]);
await q(`insert into public.usernames values ($1, 'asha', true), ($2, 'ravi', true), ($3, 'meera', false)`, [ASHA, RAVI, MEERA]);
await q(`insert into public.games (id, creator_id, date, start_time, sport, host_name) values ($1, $2, current_date + 1, '19:00', 'football', 'Asha Rao')`, [GAME, ASHA]);

// A tags body the file does not know: it stops.
await db.exec(`create function private.game_tags_add(p_game_id uuid, p_host_id uuid, p_usernames text[]) returns integer language sql as $$ select 0 $$;`);
await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /not the body this file expects/, "over a body it doesn't know it stops");
await db.exec("rollback");
passed++;
await db.exec(grab(TAGS, "create or replace function private.game_tags_add"));
await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`); // safe to run again
passed++;

const call = async (sql, params) => (await q(sql, params))[0].r;
const block = (by, target, u, on) => call(`select public.user_block_set('k', $1, $2, $3, $4) as r`, [by, target, u, on]);

// Nothing blocked yet: a request and a tag go through.
await q(`insert into public.game_requests (game_id, user_id) values ($1, $2)`, [GAME, RAVI]);
eq((await q(`select private.game_tags_add($1, $2, array['ravi']) as n`, [GAME, ASHA]))[0].n, 1, "no block: the tag is made");
eq((await call(`select public.user_block_check('k', $1, $2) as r`, [RAVI, GAME])).blocked, false, "no block: the check says so");

// Block and its answers.
eq((await block(ASHA, null, null, true)).r, "missing", "nobody named");
eq((await block(ASHA, ASHA, null, true)).r, "self", "not yourself");
eq((await call(`select public.user_block_set('x', $1, $2, null, true) as r`, [ASHA, MEERA])).r, "unavailable", "the wrong key: nothing");
eq((await block(ASHA, null, "Meera", true)).r, "ok", "by username, even a private one");
eq((await block(ASHA, MEERA, null, true)).r, "ok", "blocking twice is fine");
const mine = (await call(`select public.user_blocks_mine('k', $1) as r`, [ASHA])).blocks;
eq(mine.map((b) => [b.id, b.name, b.u]), [[MEERA, "Meera S", null]], "the list: a private username is not shown");

// Enforced both ways: requests.
eq((await call(`select public.user_block_check('k', $1, $2) as r`, [MEERA, GAME])).blocked, true, "the blocked person can't ask to join");
await assert.rejects(q(`insert into public.game_requests (game_id, user_id) values ($1, $2)`, [GAME, MEERA]), /blocked/, "the trigger refuses the row");
passed++;
const MEERA_GAME = ID(51);
await q(`insert into public.games (id, creator_id, date, start_time, sport, host_name) values ($1, $2, current_date + 1, '18:00', 'cricket', 'Meera S')`, [MEERA_GAME, MEERA]);
await assert.rejects(q(`insert into public.game_requests (game_id, user_id) values ($1, $2)`, [MEERA_GAME, ASHA]), /blocked/, "the blocker can't ask to join theirs either");
passed++;
await q(`insert into public.game_requests (game_id, user_id) values ($1, $2)`, [MEERA_GAME, RAVI]);
passed++; // anyone else still can

// Enforced both ways: tags (Meera's username is private, so make it taggable to prove the block is what stops it).
await q(`update public.usernames set taggable = true where user_id = $1`, [MEERA]);
const before = (await q(`select count(*)::int as n from public.notifications where user_id = $1`, [MEERA]))[0].n;
eq((await q(`select private.game_tags_add($1, $2, array['meera']) as n`, [GAME, ASHA]))[0].n, 0, "the host can't tag someone they blocked");
eq((await q(`select private.game_tags_add($1, $2, array['asha', 'ravi']) as n`, [MEERA_GAME, MEERA]))[0].n, 1, "someone blocked can't tag the blocker; others still");
eq((await q(`select count(*)::int as n from public.notifications where user_id = $1`, [MEERA]))[0].n, before, "and the blocked one was told nothing");
eq((await q(`select count(*)::int as n from public.notifications where user_id = $1 and type = 'game_tagged'`, [ASHA]))[0].n, 0, "nor the blocker");

// Unblock.
eq((await block(ASHA, MEERA, null, false)).blocked, false, "unblock");
eq((await call(`select public.user_blocks_mine('k', $1) as r`, [ASHA])).blocks, [], "the list is empty again");
eq((await call(`select public.user_block_check('k', $1, $2) as r`, [MEERA, GAME])).blocked, false, "and requests are open again");
eq((await q(`select private.game_tags_add($1, $2, array['meera']) as n`, [GAME, ASHA]))[0].n, 1, "and tags");

// Reports.
const report = (by, target, reason, note, block) => call(`select public.user_report_add('k', $1, $2, null, $3, $4, 'profile', $5) as r`, [by, target, reason, note, block]);
eq((await report(RAVI, MEERA, "rude", null, false)).r, "bad", "a reason from the list only");
eq((await report(RAVI, MEERA, "other", "x".repeat(301), false)).r, "bad", "a note of 300 at most");
eq((await report(RAVI, RAVI, "spam", null, false)).r, "self", "not yourself");
const r1 = await report(RAVI, MEERA, "abuse", "  Said   rude things  ", true);
eq([r1.r, r1.blocked], ["ok", true], "a report, and a block with it");
eq((await call(`select public.user_block_check('k', $1, $2) as r`, [RAVI, MEERA_GAME])).blocked, true, "the block is real");
const notes = await q(`select user_id, message from public.notifications where type = 'user_report_new'`);
eq(notes.map((n) => n.user_id), [OWNER], "the site owner is told, and nobody else");
eq(notes[0].message, "Meera S (@meera): abuse. Said rude things.", "what the notice says");
for (let i = 0; i < 9; i++) await report(RAVI, ASHA, "spam", null, false);
eq((await report(RAVI, ASHA, "spam", null, false)).r, "limit", "10 reports a day at most");
const list = await call(`select public.admin_user_reports('owner', 5) as r`);
eq(list.length, 5, "the admin read, newest first, as many as asked");
eq(list.find((x) => x.reported === MEERA)?.times ?? (await call(`select public.admin_user_reports('owner', 50) as r`)).find((x) => x.reported === MEERA).times, 1, "how many times an account was reported");
eq(Object.keys(list[0]).includes("reporter"), false, "the reporter is not named");
await assert.rejects(q(`select public.admin_user_reports('nobody', 5)`), /not allowed/, "the admin read: the site owner only");
passed++;

// Nobody may read the tables or call the helpers directly.
for (const [what, kind] of [
  ["private.user_blocks", "table"],
  ["private.user_reports", "table"],
]) {
  const [{ can }] = await q(`select has_table_privilege('anon', '${what}', 'select') as can`);
  eq(can, false, `${what}: no ${kind} access`);
}
for (const fn of ["private.user_blocked(uuid, uuid)", "private.user_target(uuid, text)", "private.game_tags_add(uuid, uuid, text[])"]) {
  const [{ can }] = await q(`select has_function_privilege('anon', '${fn}', 'execute') as can`);
  eq(can, false, `${fn}: not callable`);
}
console.log(`user_blocks.check: ${passed} checks passed`);
