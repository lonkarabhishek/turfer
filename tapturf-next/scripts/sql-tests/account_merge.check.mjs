// Applies 20270114_account_merge.sql (twice) to an in-memory Postgres (PGlite) over stand-ins for every table that
// holds an account (read from production's catalog on 15 Dec 2026, columns cut to the ones the file uses) and checks:
// the file's rules; the preview and every refusal; a phone account keeping a Google one and a Google account keeping
// a phone one (rows moved, rows both had left on the absorbed account, name, photo and username as picked, both ways
// in opening the kept account); one merge per account per 30 days; and all or nothing. Never touches a real database.
// Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/account_merge.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: account_merge.check.mjs <supabase/migrations>");
const FILE = fs.readFileSync(`${M}/20270114_account_merge.sql`, "utf8");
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
  ["private.account_way", "private.account_merge_why", "private.account_merge_side", "public.account_merge_preview", "public.account_merge_open", "public.account_merge"],
  "the functions it makes (none from before)",
);
passed += 3;

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
await db.exec(`
create role anon; create role authenticated;
create schema private; create schema auth;
create table auth.users (id uuid primary key);
create table public.users (id uuid primary key, name text, email text unique, phone text, profile_image_url text, created_at timestamptz default now());
create unique index users_phone on public.users (phone) where phone is not null;
create table public.usernames (user_id uuid primary key, username text unique check (username ~ '^[a-z][a-z0-9_]{2,19}$'), taggable boolean not null default true);
create table public.username_history (username text primary key, user_id uuid not null, released_at timestamptz not null default now());
create table public.games (id uuid primary key, creator_id uuid);
create table public.game_requests (id serial primary key, user_id uuid);
create table public.notifications (id serial primary key, user_id uuid, type text, title text, message text, metadata jsonb, is_read boolean);
create table public.game_participants (game_id uuid, user_id uuid, unique (game_id, user_id));
create table public.review_votes (review_id uuid, user_id uuid, unique (review_id, user_id));
create table public.reviews (id serial primary key, user_id uuid, turf_id uuid, source text);
create unique index reviews_one on public.reviews (user_id, turf_id) where source is null;
create table public.turf_suggestions (turf_id uuid, user_id uuid, unique (turf_id, user_id));
create table private.user_blocks (blocker uuid, blocked uuid, active boolean not null default true, primary key (blocker, blocked), check (blocker <> blocked));
create table private.game_invites (id serial primary key, game_id uuid, user_id uuid, host_id uuid, unique (game_id, user_id));
create table private.game_squads (series_id uuid, user_id uuid, host_id uuid, primary key (series_id, user_id));
create table private.game_tags (id serial primary key, game_id uuid, user_id uuid, host_id uuid, unique (game_id, user_id));
create table private.game_waitlist (game_id uuid, user_id uuid, primary key (game_id, user_id));
create table private.auction_alert_marks (code text, user_id uuid, k text, primary key (code, user_id, k));
create table private.auction_follows (code text, user_id uuid, primary key (code, user_id));
create table private.map_account_days (user_id uuid, day date, primary key (user_id, day));
create table private.player_import_reads (user_id uuid, day date, primary key (user_id, day));
create table private.player_stats (code text, match_id text, user_id uuid, primary key (code, match_id, user_id));
create table private.saved_matches (user_id uuid, match_id text, primary key (user_id, match_id));
create table private.tournament_helpers (code text, user_id uuid, primary key (code, user_id));
create table private.review_flags (id serial primary key, review_id uuid, user_id uuid, status text);
create unique index review_flags_open on private.review_flags (review_id, user_id) where status = 'open';
create table private.app_waitlist (id serial primary key, user_id uuid, ref_by uuid);
create unique index app_waitlist_user on private.app_waitlist (user_id) where user_id is not null;
create table private.user_reports (id serial primary key, reporter uuid, reported uuid);
create table private.review_removal_requests (id serial primary key, asked_account uuid);
create table private.account_closures (user_id uuid primary key);
create table private.account_google_links (id bigint generated always as identity primary key, auth_uid uuid not null, user_id uuid not null, email text, intent_id bigint,
  linked_at timestamptz not null default now(), ended_at timestamptz, ended_reason text);
create unique index agl_user on private.account_google_links (user_id) where ended_at is null;
create unique index agl_auth on private.account_google_links (auth_uid) where ended_at is null;
create table private.users_phone_changes (id bigint generated always as identity primary key, user_id uuid not null, at timestamptz not null default now(), old_hash text, new_hash text);
create table private.phone_links (id bigint generated always as identity primary key, user_id uuid not null, phone_hash text not null, change_id bigint, proof_key text not null,
  at timestamptz not null default now(), ended_at timestamptz, ended_reason text);
create function public.log_phone_change() returns trigger language plpgsql as $$ begin
  if new.phone is distinct from old.phone then insert into private.users_phone_changes (user_id, old_hash, new_hash) values (new.id, md5(old.phone), md5(new.phone)); end if;
  return new; end $$;
create trigger users_phone_change_audit after update of phone on public.users for each row execute function public.log_phone_change();
create function private.account_key_ok(p text) returns boolean language sql as $$ select p = 'k' $$;
create function private.email_site_owner(p uuid) returns boolean language sql as $$ select p in ('00000000-0000-0000-0000-0000000000a1'::uuid, '00000000-0000-0000-0000-0000000000a2'::uuid) $$;
create function private.google_open_link(p uuid) returns uuid language sql as $$ select l.user_id from private.account_google_links l where l.auth_uid = p and l.ended_at is null $$;
create function private.google_own_row(p uuid) returns uuid language sql as $$ select u.id from public.users u where u.id = p $$;
create function private.profile_json(p uuid) returns jsonb language sql as $$
  select jsonb_build_object('id', u.id, 'name', u.name, 'photo', u.profile_image_url, 'phone', u.phone, 'username', (select n.username from public.usernames n where n.user_id = u.id)) from public.users u where u.id = p $$;
`);
const plain = (t, c = "user_id") => `create table ${t} (id serial primary key, ${c} uuid);`;
for (const [t, c] of [
  ["public.bookings"], ["public.ask_queries"], ["public.turf_contact_clicks"], ["public.turf_owners"], ["public.turfs", "owner_id"], ["public.user_logins"], ["public.user_photos"],
  ["private.auctions"], ["private.auction_players"], ["private.tournaments"], ["private.live_link_starts"], ["private.booking_requests"], ["private.email_outbox"],
  ["private.expo_push_tokens"], ["private.expo_push_sends"], ["private.push_subscriptions"], ["private.push_sends"], ["private.game_alerts"], ["private.game_fill_nudges", "host_id"],
  ["private.game_series", "host_id"], ["private.review_notes"], ["private.review_photos"], ["private.review_saves"], ["private.tool_use_log"], ["private.turf_owner_events"], ["private.username_changes"],
]) await db.exec(plain(t, c));
for (const t of ["auction_allowances", "email_prefs", "player_imports", "ready_players", "user_cities", "user_contact_emails", "whatsapp_shares"])
  await db.exec(`create table private.${t} (user_id uuid primary key, v text);`);

await db.exec(FILE);
await db.exec(FILE);
passed++; // runs twice

const P = "11111111-1111-1111-1111-111111111111"; // phone account, older
const G = "22222222-2222-2222-2222-222222222222"; // Google account, newer
const G2 = "33333333-3333-3333-3333-333333333333"; // Google account (keeps a phone one in case B)
const P2 = "44444444-4444-4444-4444-444444444444"; // phone account (absorbed in case B)
const OTHER = "55555555-5555-5555-5555-555555555555";
const GAME1 = "aaaaaaaa-0000-0000-0000-000000000001", GAME2 = "aaaaaaaa-0000-0000-0000-000000000002", TURF = "bbbbbbbb-0000-0000-0000-000000000001";
await db.exec(`
insert into public.users (id, name, phone, profile_image_url, created_at) values ('${P}', 'Asha', '+919800000001', null, now() - interval '200 days');
insert into public.users (id, name, email, profile_image_url, created_at) values ('${G}', 'Asha Rao', 'asha@example.com', 'https://img/g.jpg', now() - interval '10 days');
insert into auth.users (id) values ('${G}'), ('${G2}');
insert into public.users (id, name, email, created_at) values ('${G2}', 'Ravi', 'ravi@example.com', now() - interval '300 days');
insert into public.users (id, name, phone, created_at) values ('${P2}', 'Ravi K', '+919800000002', now() - interval '20 days');
insert into public.users (id, name) values ('${OTHER}', 'Someone');
insert into private.phone_links (user_id, phone_hash, proof_key) values ('${P2}', md5('+919800000002'), 'otp');
insert into public.usernames (user_id, username) values ('${P}', 'asha'), ('${G}', 'asha_rao'), ('${P2}', 'ravi_k');
insert into public.games (id, creator_id) values (gen_random_uuid(), '${G}'), (gen_random_uuid(), '${G}');
insert into public.game_participants values ('${GAME1}', '${P}'), ('${GAME1}', '${G}'), ('${GAME2}', '${G}');
insert into public.reviews (user_id, turf_id) values ('${P}', '${TURF}'), ('${G}', '${TURF}'), ('${G}', gen_random_uuid());
insert into private.tournaments (user_id) values ('${G}');
insert into private.auctions (user_id) values ('${G}');
insert into public.notifications (user_id, type) values ('${G}', 'x');
insert into private.email_prefs values ('${P}', 'kept'), ('${G}', 'absorbed');
insert into private.ready_players values ('${G}', 'g');
insert into private.user_blocks (blocker, blocked) values ('${G}', '${OTHER}'), ('${P}', '${OTHER}'), ('${G}', '${P}');
`);

// The preview and the refusals.
const merge0 = (k, x) => q(`select public.account_merge('k', $1, $2, $1, $1, $1) r`, [k, x]).then((r) => r[0].r);
const prev = (a, b) => q(`select public.account_merge_preview('k', $1, $2) r`, [a, b]).then((r) => r[0].r);
// Closed until the site owner opens it: only his own two accounts meanwhile.
const A1 = "00000000-0000-0000-0000-0000000000a1", A2 = "00000000-0000-0000-0000-0000000000a2";
await db.exec(`insert into public.users (id, name, phone) values ('${A1}', 'Owner', '+919800000009');
insert into public.users (id, name, email) values ('${A2}', 'Owner', 'owner@example.com'); insert into auth.users (id) values ('${A2}');`);
eq((await prev(P, G)).r, "closed", "not open yet: someone else's two accounts");
eq((await prev(A1, A2)).r, "ok", "not open yet: the site owner's own two accounts");
eq((await merge0(P, G)).r, "closed", "and the merge itself refuses, not only the preview");
const openFor = (id, key = "k") => q(`select public.account_merge_open($1, $2) r`, [key, id]).then((r) => r[0].r);
eq([(await openFor(P)).open, (await openFor(A1)).open, (await openFor(P, "bad")).r], [false, true, "unavailable"], "closed: open only for the site owner; the key is checked");
await db.exec(`update private.account_merge_settings set open = true`);
eq((await openFor(P)).open, true, "open: open for everyone");
eq((await prev(P, G)).r, "ok", "a phone and a Google account: ok");
eq([(await prev(P, G)).a.way, (await prev(P, G)).b.way, (await prev(P, G)).b.played, (await prev(P, G)).b.hosted], ["phone", "google", 2, 2], "each side's way in and counts");
eq((await q(`select public.account_merge_preview('bad', $1, $2) r`, [P, G]))[0].r.r, "unavailable", "the server key is checked");
eq((await prev(P, P)).r, "same", "an account with itself");
eq((await prev(P, P2)).r, "shape", "two phone accounts");
eq((await prev(G, G2)).r, "shape", "two Google accounts");
await db.exec(`insert into private.account_closures values ('${G}')`);
eq((await prev(P, G)).r, "closing", "one waiting to be erased");
await db.exec(`update private.account_closures set user_id = '${OTHER}'`);
eq((await prev("00000000-0000-0000-0000-0000000000a1", G)).r, "owner", "a site owner's account with someone else's");
const merge = (k, x, n, p, u, key = "k") => q(`select public.account_merge($1, $2, $3, $4, $5, $6) r`, [key, k, x, n, p, u]).then((r) => r[0].r);
eq((await merge(P, G, OTHER, P, P)).r, "bad", "the picks must be one of the two");

// All or nothing: a failure part of the way leaves everything as it was.
await db.exec(`create function private.boom() returns trigger language plpgsql as $$ begin raise exception 'boom'; end $$;
create trigger boom before update on private.tournaments for each row execute function private.boom();`);
await assert.rejects(merge(P, G, G, G, G), /boom/);
eq([(await one(`select count(*)::int n from public.games where creator_id = $1`, [G])).n, (await one(`select count(*)::int n from private.account_merges`)).n], [2, 0], "nothing moved after a failure");
passed++;
await db.exec(`alter table private.tournaments disable trigger boom`);

// Case A: the phone account keeps the Google one; name and photo from Google, username the phone account's.
const a = await merge(P, G, G, G, P);
eq(a.r, "ok", "merged");
eq([a.moved.games, a.moved.played, a.moved.reviews, a.moved.tournaments, a.moved.auctions], [2, 1, 1, 1, 1], "what moved, as counted");
eq((await one(`select count(*)::int n from public.games where creator_id = $1`, [P])).n, 2, "games hosted moved");
eq((await q(`select game_id, user_id from public.game_participants order by game_id, user_id`)).map((r) => [r.game_id.slice(-1), r.user_id.slice(0, 1)]), [["1", "1"], ["1", "2"], ["2", "1"]], "a game both were in: left on the absorbed account; the other moved");
eq((await q(`select user_id, turf_id from public.reviews where turf_id = $1 order by user_id`, [TURF])).map((r) => r.user_id.slice(0, 1)), ["1", "2"], "a turf both reviewed: the kept account's review stays, the other is left");
eq((await one(`select v from private.email_prefs where user_id = $1`, [P])).v, "kept", "the kept account's own settings win");
eq((await one(`select count(*)::int n from private.ready_players where user_id = $1`, [P])).n, 1, "a setting only the absorbed one had moves");
eq((await q(`select blocker, blocked, active from private.user_blocks order by blocker, blocked`)).map((r) => [r.blocker.slice(0, 1), r.blocked.slice(0, 1), r.active]),
  [["1", "5", true], ["2", "1", false], ["2", "5", true]], "blocks: no double, none between the two");
eq(await one(`select name, profile_image_url p from public.users where id = $1`, [P]), { name: "Asha Rao", p: "https://img/g.jpg" }, "name and photo as picked");
eq((await one(`select username from public.usernames where user_id = $1`, [P])).username, "asha", "the kept username");
eq((await one(`select user_id from public.username_history where username = 'asha_rao'`)).user_id, P, "the absorbed username now points to the kept account");
assert.match((await one(`select username from public.usernames where user_id = $1`, [G])).username, /^m[0-9a-f]{19}$/);
passed++;
eq((await one(`select private.google_open_link($1) v`, [G])).v, P, "the Google sign-in now opens the phone account");
eq((await one(`select count(*)::int n from public.notifications where user_id = $1 and type = 'account_merged'`, [P])).n, 1, "told in the app");
eq((await prev(P, G2)).r, "recent", "the kept account again within 30 days");
eq((await prev(G, P2)).r, "merged", "an account merged away");
eq((await merge(P, G, P, P, P)).r, "merged", "and the merge itself refuses it too");

// Case B: the Google account keeps the phone one; the username comes from the phone account.
const b = await merge(G2, P2, G2, P2, P2);
eq(b.r, "ok", "merged the other way");
eq(await one(`select phone from public.users where id = $1`, [G2]), { phone: "+919800000002" }, "the number moved to the kept account");
eq(await one(`select phone from public.users where id = $1`, [P2]), { phone: null }, "and off the absorbed one");
eq(
  (await one(`select exists (select 1 from private.phone_links pl where pl.user_id = $1 and pl.ended_at is null and pl.phone_hash = md5('+919800000002')
    and pl.change_id is not distinct from (select max(c.id) from private.users_phone_changes c where c.user_id = $1)) ok`, [G2])).ok,
  true,
  "a proven number on the kept account (as private.phone_link_ok reads it)",
);
eq((await one(`select count(*)::int n from private.phone_links where user_id = $1 and ended_at is null`, [P2])).n, 0, "the absorbed account's number link ended");
eq((await one(`select username from public.usernames where user_id = $1`, [G2])).username, "ravi_k", "the absorbed account's username, as picked");
eq((await one(`select count(*)::int n from private.account_merges`)).n, 2, "both merges kept");

// 20270115_account_merge_testers.sql: two accounts on the testers list may be merged while linking is closed.
const FILE2 = fs.readFileSync(`${M}/20270115_account_merge_testers.sql`, "utf8");
assert.ok(!FILE2.includes(String.fromCharCode(92)), "testers file: no backslash");
assert.doesNotMatch(FILE2, /[\u2014\u2013]/, "testers file: no em or en dashes");
assert.doesNotMatch(FILE2.toLowerCase(), /\b(drop|delete|truncate)\b/, "testers file: nothing destructive");
await db.exec(FILE2);
await db.exec(FILE2);
passed++; // runs twice
await db.exec(`update private.account_merge_settings set open = false`);
const T1 = "66666666-6666-6666-6666-666666666666", T2 = "77777777-7777-7777-7777-777777777777", T3 = "88888888-8888-8888-8888-888888888888";
await db.exec(`insert into public.users (id, name, phone, created_at) values ('${T1}', 'Tester phone', '+919800000077', now() - interval '5 days');
insert into public.users (id, name, email, created_at) values ('${T2}', 'Tester google', 't2@example.com', now() - interval '1 day'), ('${T3}', 'Not a tester', 't3@example.com', now());
insert into auth.users (id) values ('${T2}'), ('${T3}');`);
eq((await prev(T1, T2)).r, "closed", "closed: two accounts not on the list");
eq([(await openFor(T1)).open, (await openFor(T2)).open], [false, false], "closed: not open for them either");
await db.exec(`insert into private.account_merge_testers (user_id) values ('${T1}')`);
eq((await prev(T1, T2)).r, "closed", "closed: only one of the two on the list");
eq((await openFor(T1)).open, true, "a tester's account is open");
await db.exec(`insert into private.account_merge_testers (user_id) values ('${T2}')`);
eq((await prev(T1, T2)).r, "ok", "closed: two testers may be merged");
eq((await prev(T1, T3)).r, "closed", "a tester with someone not on the list: still closed");
eq((await merge(T1, T2, T1, T2, T1)).r, "ok", "two testers merged");
eq((await prev(A1, A2)).r, "ok", "the site owner's own two accounts, as before");

console.log(`account_merge: ${passed} checks passed`);
