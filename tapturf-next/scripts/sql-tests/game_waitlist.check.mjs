// Applies 20270113_game_waitlist.sql (twice) to an in-memory Postgres (PGlite) over stand-ins for the games tables
// and helpers it uses, and checks: the file's rules; that only a full game takes a waitlist; places in the line;
// leaving; that a freed spot tells the next people in order, one for each free spot, and never more; that a
// request takes a player off the line; blocks; and that nobody can read the table or call the helpers directly.
// Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/game_waitlist.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: game_waitlist.check.mjs <supabase/migrations>");
const FILE = fs.readFileSync(`${M}/20270113_game_waitlist.sql`, "utf8");
let passed = 0;
const eq = (a, b, what) => {
  assert.deepEqual(a, b, what);
  passed++;
};

assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive words");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
assert.match(FILE, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(FILE, /create or replace function public\.game_request|create or replace function private\.game_in/, "no games function from before is replaced");
passed += 5;

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(`
create role anon; create role authenticated;
create schema private;
create table public.users (id uuid primary key, name text);
create table public.games (id uuid primary key, creator_id uuid, status text default 'open', date date, start_time time, end_time time,
  sport text, max_players integer, current_players integer default 1);
create table public.game_participants (game_id uuid, user_id uuid);
create table public.game_requests (id uuid primary key default gen_random_uuid(), game_id uuid, user_id uuid, status text default 'pending');
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid, type text, title text, message text, metadata jsonb, is_read boolean, created_at timestamptz default now());
create table private.blocks (a uuid, b uuid);
create function private.account_key_ok(p text) returns boolean language sql as $$ select p = 'k' $$;
create function private.game_in(g uuid) returns integer language sql as $$ select count(*)::integer from public.game_participants where game_id = g $$;
create function private.game_over(d date, s time, e time) returns boolean language sql as $$ select d < current_date $$;
create function private.game_notify(u uuid, t text, ti text, m text, md jsonb) returns void language sql as $$
  insert into public.notifications (user_id, type, title, message, metadata, is_read) values (u, t, ti, m, md, false) $$;
`);
const ID = (n) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`;
const HOST = ID(1);
const P = [ID(2), ID(3), ID(4), ID(5), ID(6), ID(7)];
const GAME = ID(50);
await q(`insert into public.users select id, 'Player ' || id from unnest($1::uuid[]) id`, [[HOST, ...P]]);
await q(`insert into public.games (id, creator_id, date, start_time, end_time, sport, max_players) values ($1, $2, current_date + 1, '19:00', '20:00', 'football', 3)`, [GAME, HOST]);
await q(`insert into public.game_participants values ($1, $2), ($1, $3)`, [GAME, HOST, P[0]]);

await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /apply 20270112_user_blocks.sql first|games files are needed/, "needs its helpers");
await db.exec("rollback");
passed++;
await db.exec(`create function private.user_blocked(x uuid, y uuid) returns boolean language sql as $$ select exists (select 1 from private.blocks where (a = x and b = y) or (a = y and b = x)) $$;`);
await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`); // safe to run again
passed++;

const join = async (u) => (await q(`select public.game_waitlist_join('k', $1, $2) as r`, [u, GAME]))[0].r;
const state = async (u) => (await q(`select public.game_waitlist_state('k', $1, $2) as r`, [u, GAME]))[0].r;
const told = async () => (await q(`select user_id from public.notifications where type = 'game_waitlist_spot' order by created_at, user_id`)).map((r) => r.user_id);
const setPlayers = async () => q(`update public.games set current_players = private.game_in(id), status = case when private.game_in(id) >= max_players then 'full' else 'open' end where id = $1`, [GAME]);

// A game with a spot: ask to join instead.
eq((await join(P[1])).r, "open", "a game with a spot takes no waitlist");
eq((await join(HOST)).r, "own", "not the host");
eq((await join(P[0])).r, "joined", "not a player already in it");
eq((await q(`select public.game_waitlist_join('x', $1, $2) as r`, [P[1], GAME]))[0].r.r, "unavailable", "the wrong key: nothing");

// Fill it.
await q(`insert into public.game_participants values ($1, $2)`, [GAME, P[1]]);
await setPlayers();
const a = await join(P[2]);
eq([a.r, a.place, a.waiting, a.mine], ["ok", 1, 1, "waiting"], "first in line");
const b = await join(P[3]);
eq([b.place, b.waiting], [2, 2], "second in line");
eq((await join(P[2])).place, 1, "joining again keeps the place");
await q(`insert into public.game_requests (game_id, user_id) values ($1, $2)`, [GAME, P[4]]);
eq((await join(P[4])).r, "pending", "a waiting request: not the waitlist too");
await q(`insert into private.blocks values ($1, $2)`, [HOST, P[5]]);
eq((await join(P[5])).r, "blocked", "someone the host blocks can't wait for the game");
eq(await told(), [], "nobody told while it is full");

// A spot frees (a player moves out of the game): the first in line is told, and only them.
await q(`update public.game_participants set game_id = $3 where game_id = $1 and user_id = $2`, [GAME, P[1], ID(99)]);
await setPlayers();
eq(await told(), [P[2]], "one free spot: the first in line is told");
eq((await state(P[2])).mine, "told", "their place says told");
eq((await state(P[3])).mine, "waiting", "the next still waits");
// The same spot does not tell a second person when the row is written again.
await q(`update public.games set current_players = current_players where id = $1`, [GAME]);
await q(`update public.games set status = 'open', max_players = 3 where id = $1`, [GAME]);
eq(await told(), [P[2]], "the told person holds the free spot: nobody else is told for it");
// The host makes the game bigger: one more spot, the next one is told.
await q(`update public.games set max_players = 4 where id = $1`, [GAME]);
eq(await told(), [P[2], P[3]], "a bigger game tells the next in line");

// Sending a request takes a player off the line.
await q(`insert into public.game_requests (game_id, user_id) values ($1, $2)`, [GAME, P[2]]);
eq((await state(P[2])).mine, null, "after their request they are off the line");
eq((await state(P[3])).place, 1, "and the next moves up");

// Leaving.
eq((await q(`select public.game_waitlist_leave('k', $1, $2) as r`, [P[3], GAME]))[0].r.mine, null, "leave");
eq((await state(P[3])).waiting, 0, "nobody waiting");

// A game that is over tells nobody and takes nobody.
await q(`update public.games set date = current_date - 1 where id = $1`, [GAME]);
eq((await join(P[3])).r, "closed", "an old game takes no waitlist");

// Nobody may read the table or call the helpers.
const [{ can }] = await q(`select has_table_privilege('anon', 'private.game_waitlist', 'select') as can`);
eq(can, false, "the table: no access");
for (const fn of ["private.game_waitlist_line(uuid, uuid)", "private.game_waitlist_spots()", "private.game_waitlist_done()"]) {
  const [{ can: c }] = await q(`select has_function_privilege('anon', '${fn}', 'execute') as can`);
  eq(c, false, `${fn}: not callable`);
}
console.log(`game_waitlist.check: ${passed} checks passed`);
