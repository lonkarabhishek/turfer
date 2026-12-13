// 20270111_account_close.sql against a production-shaped stand-in, in PGlite.
//
// The tables are the ones the file touches, with their real names, the
// columns it reads or writes, and the real foreign keys to public.users,
// public.games and public.reviews with their real "on delete" actions (read
// from production on 13 Dec 2026: every column the file names was checked
// against that read). The functions it calls from earlier files are small
// stand-ins that do what the real ones are documented to do (game_cancel
// tells the players; game_series_stop stops and calls off; game_recount
// counts again). Made-up people only.
//
// What it proves:
//   - the file keeps the house rules, with its one allowed exception held
//     to the body of private.account_erase, every row removal naming the
//     one account;
//   - asking, keeping and asking again do what they say and nothing else;
//   - erasing removes everything of the one account, cuts loose what is
//     shared, keeps games other people are part of with nothing of the host
//     on them, and changes NOTHING that belongs to anybody else;
//   - a team account is never closed: not asked, not erased, and a turf's
//     listing never goes with an account.
//
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/account_close.check.mjs supabase/migrations

const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: account_close.check.mjs <supabase/migrations>");
const NAME = "20270111_account_close.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

// ── 0. The file. ──
const code = NEW.replace(/^\s*--.*$/gm, "");
const eraseAt = NEW.indexOf("create or replace function private.account_erase(");
const bodyFrom = NEW.indexOf("as $$", eraseAt) + 5;
const bodyTo = NEW.indexOf("$$;", bodyFrom);
const ERASE = NEW.slice(bodyFrom, bodyTo);
const REST = NEW.slice(0, bodyFrom) + NEW.slice(bodyTo);
ok(eraseAt > 0 && bodyTo > bodyFrom, "the erase function is there");
assert.doesNotMatch(REST, /drop|delete|truncate/i, "outside the erase function: none of the destructive keywords, not in a comment, not inside a word");
assert.doesNotMatch(ERASE, /drop|truncate/i, "inside it: only the row removal statement, never the other two");
assert.doesNotMatch(ERASE.replace(/delete from /g, ""), /delete/i, "and that keyword only as a row removal statement");
assert.ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(NEW, /[—–]/, "no em or en dashes");
assert.match(NEW, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /\bpolicy\b|\btrigger\b|references\s|net\.http|http_post|http_get/i, "no policy, trigger, foreign key or outbound call");
passed += 7;
ok(code.indexOf("do $$") < code.indexOf("create table") && code.indexOf("do $$") < code.indexOf("create or replace function"), "the guard comes before anything is made");
// Every row removal names the one account, or a list worked out from it in the same call.
const removals = [...ERASE.matchAll(/delete from ([\w.]+) (\w+)\s+where ([^;]+);/g)];
eq(removals.length, (ERASE.match(/delete from/g) ?? []).length, "every row removal has a where");
for (const [, table, , where] of removals) ok(/p_user_id|v_keys|v_uids/.test(where), `${table}: its where names the account`);
ok(removals.length >= 55, `row removals: ${removals.length}`);
ok(/if to_regclass\('private\.expo_push_tokens'\) is not null then\s+delete from private\.expo_push_sends s where s\.user_id = p_user_id;\s+delete from private\.expo_push_tokens t where t\.user_id = p_user_id;\s+end if;/.test(ERASE), "the phone app's push rows go too, only where that file has run");
// The list is worked out from the account: each v_ list is assigned from p_user_id.
for (const v of ["v_keys", "v_names", "v_uids", "v_kept", "v_kept_series", "v_touched"]) ok(new RegExp(`${v} := [^;]*(p_user_id|v_kept)`).test(ERASE), `${v} comes from the account`);
const MADE = [...NEW.matchAll(/create or replace function (\w+)\.(\w+)\(/gi)].map((m) => `${m[1]}.${m[2]}`);
eq([...MADE].sort(), [
  "private.account_close_keys", "private.account_close_plan", "private.account_close_run", "private.account_close_team", "private.account_erase",
  "public.account_close_check", "public.account_close_keep", "public.account_close_note", "public.account_close_request", "public.account_close_state",
  "public.admin_account_closure_done", "public.admin_account_closures",
], "exactly these functions");
eq((code.match(/set search_path = ''/g) ?? []).length, MADE.length, "each function has an empty search_path");
eq((code.match(/revoke all on function [\w.]+\([^)]*\) from public, anon, authenticated;/g) ?? []).length, MADE.length, "each revoked from public, anon and authenticated");
eq((code.match(/grant execute on function public\.account_close_\w+\([^)]*\) to anon;/g) ?? []).length, 5, "the five server-key functions go to anon only");
eq((code.match(/create table/g) ?? []).length, 1, "one table");
ok(/alter table private\.account_closures enable row level security;/.test(code) && /revoke all on private\.account_closures from public, anon, authenticated;/.test(code), "locked: row level security on, no grant");
eq((code.match(/perform cron\.schedule\(/g) ?? []).length, 1, "one job, made only when there is none of its name");

// ── 1. A database to run it on. ──
const U = (n) => `22222222-2222-4222-8222-${String(n).padStart(12, "0")}`;
const T = (n) => `33333333-3333-4333-8333-${String(n).padStart(12, "0")}`;
const G = (n) => `44444444-4444-4444-8444-${String(n).padStart(12, "0")}`;
const X = (n) => `55555555-5555-4555-8555-${String(n).padStart(12, "0")}`;
const A = U(1), B = U(2), C = U(3), OWNER = U(4), TEAM = U(5), IMP = U(6), SOLO = U(7), LINK = U(8), GONLY = U(9);
const TEST = "550e8400-e29b-41d4-a716-446655440001";
const AUTH_A = X(1), AUTH_OTHER = X(2);
const KEY = "k";

const STAND_INS = `
  create role anon; create role authenticated;
  create schema private; create schema auth; create schema cron;
  create table cron.job (jobname text primary key, schedule text, command text);
  create function cron.schedule(a text, b text, c text) returns bigint language sql as $f$ insert into cron.job values (a, b, c); select 1::bigint $f$;
  create table private.app_secrets (name text primary key, value text not null);
  insert into private.app_secrets values ('account', '${KEY}');
  create function private.account_key_ok(p_key text) returns boolean language sql stable as $f$ select p_key = (select value from private.app_secrets where name = 'account') $f$;
  create function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as $f$ select p_firebase_token = 'owner' $f$;
  create function public._phone10(p text) returns text language sql immutable as $f$
    select case when length(d) >= 10 and right(d, 10) ~ '^[6-9]' then right(d, 10) end from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x $f$;
  create table auth.users (id uuid primary key, email text, raw_app_meta_data jsonb);

  create table public.users (id uuid primary key default gen_random_uuid(), email varchar, password varchar, name varchar not null, phone varchar,
    role varchar default 'user', is_verified boolean default false, created_at timestamptz default now(), updated_at timestamptz default now(),
    profile_image_url text, firebase_uid text, pin varchar, pin_attempts integer default 0, pin_locked_until timestamptz, signup_context jsonb);
  create table private.users_phone_changes (id bigint generated by default as identity primary key, user_id uuid not null, at timestamptz not null default now(), old_hash text, new_hash text);
  create function private.log_phone_change() returns trigger language plpgsql as $f$
  begin
    if old.phone is distinct from new.phone then
      insert into private.users_phone_changes (user_id, old_hash, new_hash) values (new.id, md5(coalesce(old.phone, '')), md5(coalesce(new.phone, '')));
    end if;
    return new;
  end $f$;
  create trigger users_phone_change_audit after update of phone on public.users for each row execute function private.log_phone_change();
  create table private.site_owners (user_id uuid primary key);
  create function private.email_site_owner(p_user_id uuid) returns boolean language sql stable as $f$ select exists (select 1 from private.site_owners s where s.user_id = p_user_id) $f$;

  create table public.turfs (id uuid primary key, name text, owner_id uuid not null references public.users (id) on delete cascade, claimed boolean not null default false);
  create table public.usernames (user_id uuid primary key references public.users (id), username text not null unique, taggable boolean not null default true, updated_at timestamptz not null default now());
  create table public.username_history (username text primary key, user_id uuid not null references public.users (id));
  create table private.username_assigned (user_id uuid primary key, username text not null);
  create table private.username_changes (user_id uuid not null, at timestamptz not null default now());

  create table public.games (id uuid primary key default gen_random_uuid(), creator_id uuid references public.users (id) on delete cascade, turf_id uuid,
    sport text, status text default 'open', date date not null, start_time time not null, current_players integer default 1, confirmed_tagged smallint not null default 0,
    host_name text, host_phone text, host_profile_image_url text, description text, updates jsonb not null default '[]', series_id uuid,
    removed_at timestamptz, updated_at timestamptz default now());
  create table public.game_participants (id uuid primary key default gen_random_uuid(), game_id uuid references public.games (id) on delete cascade, user_id uuid references public.users (id) on delete cascade);
  create table public.game_requests (id uuid primary key default gen_random_uuid(), game_id uuid references public.games (id), user_id uuid references public.users (id) on delete cascade, status text default 'pending', requester_name varchar);
  create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid references public.users (id) on delete cascade, type text not null, title text not null, message text not null, metadata jsonb default '{}');
  create table private.game_series (id uuid primary key default gen_random_uuid(), host_id uuid not null, host_phone text not null default '', active boolean not null default true, ended text, stopped_at timestamptz);
  create table private.game_series_dates (series_id uuid not null references private.game_series (id), day date not null, game_id uuid not null, primary key (series_id, day));
  create table private.game_tags (id uuid primary key default gen_random_uuid(), game_id uuid not null, user_id uuid not null, host_id uuid not null, status text not null default 'pending');
  create table private.game_invites (id uuid primary key default gen_random_uuid(), game_id uuid not null, user_id uuid not null, host_id uuid not null, status text not null default 'pending');
  create table private.game_squads (series_id uuid not null, user_id uuid not null, host_id uuid not null, primary key (series_id, user_id));
  create table private.game_fill_nudges (game_id uuid primary key, host_id uuid not null);
  create table private.game_alerts (key text primary key, user_id uuid not null, game_id uuid not null);
  create table private.ready_players (user_id uuid primary key, city text);

  create function private.game_start_at(p_date date, p_start time) returns timestamptz language sql stable as $f$ select (p_date + coalesce(p_start, time '00:00')) at time zone 'Asia/Kolkata' $f$;
  create function private.game_recount(p_game_id uuid) returns integer language plpgsql as $f$
  declare n integer; t integer;
  begin
    t := (select count(*) from private.game_tags x where x.game_id = p_game_id and x.status = 'pending');
    n := (select count(*) from public.game_participants p where p.game_id = p_game_id) + t;
    update public.games set current_players = n, confirmed_tagged = t where id = p_game_id;
    return n;
  end $f$;
  create function public.game_cancel(p_key text, p_user_id uuid, p_game_id uuid) returns jsonb language plpgsql as $f$
  declare g public.games;
  begin
    if not private.account_key_ok(p_key) then return jsonb_build_object('r', 'unavailable'); end if;
    select * into g from public.games x where x.id = p_game_id for update;
    if not found then return jsonb_build_object('r', 'gone'); end if;
    if g.creator_id is distinct from p_user_id then return jsonb_build_object('r', 'not_host'); end if;
    if g.status = 'cancelled' then return jsonb_build_object('r', 'ok'); end if;
    if coalesce(g.status, 'open') not in ('open', 'full') then return jsonb_build_object('r', 'closed'); end if;
    update public.games set status = 'cancelled', updated_at = now() where id = p_game_id;
    insert into public.notifications (user_id, type, title, message, metadata)
    select distinct t.user_id, 'game_cancelled', 'Game cancelled', 'Your host cancelled the game', jsonb_build_object('gameId', p_game_id)
      from (select user_id from public.game_participants where game_id = p_game_id
            union all select user_id from public.game_requests where game_id = p_game_id and status = 'pending') t
     where t.user_id is distinct from g.creator_id;
    return jsonb_build_object('r', 'ok');
  end $f$;
  create function public.game_series_stop(p_key text, p_user_id uuid, p_series_id uuid, p_cancel boolean default false) returns jsonb language plpgsql as $f$
  declare s private.game_series; n integer := 0; v uuid;
  begin
    if not private.account_key_ok(p_key) then return jsonb_build_object('r', 'unavailable'); end if;
    select * into s from private.game_series x where x.id = p_series_id;
    if not found then return jsonb_build_object('r', 'gone'); end if;
    if s.host_id is distinct from p_user_id then return jsonb_build_object('r', 'not_host'); end if;
    update private.game_series set active = false, ended = 'stopped', stopped_at = now() where id = p_series_id;
    if p_cancel then
      for v in select g.id from public.games g where g.series_id = p_series_id and g.creator_id = p_user_id and coalesce(g.status, 'open') in ('open', 'full')
                 and private.game_start_at(g.date, g.start_time) > now() loop
        perform public.game_cancel(p_key, p_user_id, v); n := n + 1;
      end loop;
    end if;
    return jsonb_build_object('r', 'ok', 'series', p_series_id, 'cancelled', n);
  end $f$;

  create table public.reviews (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.users (id) on delete cascade, turf_id uuid not null, rating integer not null, source text, author_name text, status text not null default 'live');
  create table public.review_votes (id uuid primary key default gen_random_uuid(), review_id uuid not null references public.reviews (id) on delete cascade, user_id uuid not null references public.users (id) on delete cascade);
  create table private.review_notes (review_id uuid primary key references public.reviews (id) on delete cascade, turf_id uuid not null, user_id uuid not null, body text);
  create table private.review_flags (id uuid primary key default gen_random_uuid(), review_id uuid not null, turf_id uuid not null, user_id uuid not null, reason text not null);
  create table private.review_saves (id bigint generated by default as identity primary key, review_id uuid not null, user_id uuid not null, turf_id uuid not null, action text not null);
  create table private.review_photos (id uuid primary key default gen_random_uuid(), user_id uuid not null, turf_id uuid not null, review_id uuid, name text not null, status text not null default 'uploading', verdict jsonb, ended_at timestamptz, files_gone_at timestamptz);
  create table private.review_removal_requests (id uuid primary key default gen_random_uuid(), review_id uuid not null, turf_id uuid not null, asked_key text not null, asked_account uuid, reason text not null);

  create table public.turf_owners (turf_id uuid not null, user_key text not null, status text not null check (status in ('active','pending','rejected','revoked')), via text not null default 'admin',
    name text, decided_at timestamptz, role text, user_id uuid, verified_phone text, primary key (turf_id, user_key));
  create table public.turf_owner_photos (id uuid primary key default gen_random_uuid(), turf_id uuid not null, user_key text not null, name text not null, status text not null default 'live', removed_by text);
  create function private.sync_turf_claimed() returns trigger language plpgsql as $f$
  declare v uuid := coalesce(new.turf_id, old.turf_id);
  begin
    update public.turfs t set claimed = exists (select 1 from public.turf_owners o where o.turf_id = t.id and o.status = 'active') where t.id = v;
    return null;
  end $f$;
  create trigger turf_owners_sync_claimed after insert or update or delete on public.turf_owners for each row execute function private.sync_turf_claimed();
  create function private.owner_photos_on_unclaim() returns trigger language plpgsql as $f$
  begin
    if old.status = 'active' and new.status <> 'active' then
      update public.turf_owner_photos p set status = 'held' where p.turf_id = new.turf_id and p.user_key = new.user_key and p.status in ('live', 'checking');
    end if;
    return null;
  end $f$;
  create trigger turf_owners_hold_photos after update of status on public.turf_owners for each row execute function private.owner_photos_on_unclaim();
  create table public.turf_edit_log (id bigint generated by default as identity primary key, turf_id uuid not null, user_key text not null, before jsonb not null default '{}', after jsonb not null default '{}');
  create table private.turf_owner_events (id bigint generated by default as identity primary key, turf_id uuid not null, user_key text not null, user_id uuid, to_status text not null);
  create table private.claim_phone_checks (user_key text not null, turf_id uuid, phone text);
  create table public.turf_suggestions (id uuid primary key default gen_random_uuid(), turf_id uuid not null, user_id uuid references public.users (id) on delete set null, submitter_name text, notes text);
  create table public.turf_contact_clicks (id bigint generated by default as identity primary key, turf_id uuid not null, kind text not null, user_id uuid);
  create table private.booking_requests (id uuid primary key default gen_random_uuid(), turf_id uuid not null, user_id uuid not null, player_name text not null, player_phone text not null);
  create table public.bookings (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.users (id) on delete cascade, turf_id uuid not null);

  create table private.tournaments (code text primary key, name text not null, status text not null default 'on', user_id uuid);
  create table private.tournament_helpers (code text not null references private.tournaments (code), user_id uuid not null, role text not null, primary key (code, user_id));
  create table private.auctions (code text primary key, name text not null, status text not null default 'setup', user_id uuid);
  create table private.auction_teams (code text not null references private.auctions (code), id smallint not null, name text not null, owner_username text, primary key (code, id));
  create table private.auction_players (code text not null references private.auctions (code), id integer not null, name text not null, username text, user_id uuid, primary key (code, id));
  create table private.auction_allowances (user_id uuid primary key, monthly integer);
  create table private.live_link_starts (code text primary key, user_id uuid not null);
  create table private.saved_matches (user_id uuid not null, match_id text not null, primary key (user_id, match_id));
  create table private.player_stats (code text not null, match_id text not null, user_id uuid not null, primary key (code, match_id, user_id));
  create table private.player_imports (user_id uuid primary key, n jsonb not null default '{}');
  create table private.player_import_reads (user_id uuid not null, day date not null, primary key (user_id, day));
  create table private.player_badges (user_id uuid primary key, medal text);

  create table private.push_sends (id uuid primary key default gen_random_uuid(), user_id uuid not null, kind text not null default 'n');
  create table private.push_subscriptions (id uuid primary key default gen_random_uuid(), user_id uuid not null, endpoint text not null);
  create table private.email_outbox (id uuid primary key default gen_random_uuid(), user_id uuid not null, kind text not null);
  create table private.email_prefs (user_id uuid primary key);
  create table private.tool_use_log (id bigint generated by default as identity primary key, tool text not null, user_id uuid);
  create table private.map_account_days (user_id uuid not null, day date not null, primary key (user_id, day));
  create table private.whatsapp_shares (user_id uuid primary key references public.users (id), share boolean not null default false);
  create table public.ask_queries (id bigint generated by default as identity primary key, query text not null, user_id uuid);
  create table private.app_waitlist (id uuid primary key default gen_random_uuid(), user_id uuid, email text, ref_by uuid);
  create table private.app_waitlist_sends (waitlist_id uuid not null, platform text not null, primary key (waitlist_id, platform));
  create table public.user_logins (id bigint generated by default as identity primary key, user_id uuid not null, method text not null);
  create table public.user_signup_context (user_id uuid primary key, ctx jsonb not null default '{}');
  create table private.user_cities (user_id uuid primary key, city text);
  create table private.user_contact_emails (user_id uuid primary key, email text);
  create table public.user_photos (id uuid primary key default gen_random_uuid(), user_id uuid not null, name text not null, status text not null default 'uploading', url text, verdict jsonb, ended_at timestamptz, files_gone_at timestamptz);

  create table private.account_google_links (id bigint generated by default as identity primary key, auth_uid uuid not null, user_id uuid not null, email text, ended_at timestamptz);
  create table private.account_link_intents (id bigint generated by default as identity primary key, user_id uuid not null);
  create table private.account_link_legs (id bigint generated by default as identity primary key, intent_id bigint not null, auth_uid uuid);
  create table private.google_own_row_asked (id bigint generated by default as identity primary key, auth_uid uuid not null);
  create table private.legacy_email_rows (user_id uuid primary key);
  create table private.otp_proofs (proof_key text primary key, user_id uuid not null);
  create table private.phone_links (id bigint generated by default as identity primary key, user_id uuid not null, phone_hash text not null);
  create table private.phone_verified (user_id uuid primary key, phone_hash text not null);
  -- What a myTapturf sign-in key opens: the phone's account, or the account a Google address is joined to (else its own row).
  create function private.account_for_key(p_key text) returns uuid language sql stable as $f$
    select case left(coalesce(p_key, ''), 2)
      when 'p:' then (select u.id from public.users u where public._phone10(u.phone::text) = substr(p_key, 3) order by u.created_at limit 1)
      when 'e:' then coalesce(
        (select l.user_id from private.account_google_links l where lower(l.email) = substr(p_key, 3) and l.ended_at is null limit 1),
        (select u.id from public.users u join auth.users a on a.id = u.id where lower(a.email) = substr(p_key, 3) limit 1),
        (select u.id from public.users u where lower(u.email) = substr(p_key, 3) limit 1))
    end $f$;
`;

// The guard: nothing of TapTurf there yet.
{
  const bare = new PGlite();
  await bare.exec(`create role anon; create role authenticated; create schema private;`);
  await assert.rejects(() => bare.exec(NEW), /run this after 20270110_app_waitlist_contact/, "refused on a database without the earlier files");
  passed++;
  await bare.close();
}

const db = new PGlite();
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const one = async (sql, params = []) => (await rows(sql, params))[0];
const val = async (sql, params = []) => Object.values((await one(sql, params)) ?? { x: undefined })[0];
const rpc = async (fn, ...args) => val(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")}) j`, args);
await db.exec(STAND_INS);
await db.exec(NEW);
await db.exec(NEW);
passed++; // safe to run twice
eq(await rows(`select jobname, schedule, command from cron.job`), [{ jobname: "account-close", schedule: "43 * * * *", command: "select private.account_close_run()" }], "one hourly job, made once");
for (const f of ["account_close_state(text, uuid)", "account_close_check(text, uuid)", "account_close_request(text, uuid, text)", "account_close_keep(text, uuid)", "account_close_note(text, uuid, text)"]) {
  eq([await val(`select has_function_privilege('anon', 'public.${f}', 'execute')`), await val(`select has_function_privilege('authenticated', 'public.${f}', 'execute')`)], [true, false], `${f}: anon (the server) only`);
}
for (const f of ["account_erase(uuid)", "account_close_run(timestamptz)", "account_close_team(uuid)", "account_close_keys(uuid)", "account_close_plan(uuid)"]) {
  eq(await val(`select has_function_privilege('anon', 'private.${f}', 'execute')`), false, `private.${f}: nobody from outside`);
}
eq(await val(`select has_table_privilege('anon', 'private.account_closures', 'select')`), false, "the table is closed to the browser");

// ── 2. People and what they have. ──
const TOMORROW = `((now() at time zone 'Asia/Kolkata')::date + 1)`;
const LAST_WEEK = `((now() at time zone 'Asia/Kolkata')::date - 7)`;
const UP_KEPT = G(1), UP_SOLO = G(2), PAST_KEPT = G(3), PAST_SOLO = G(4), B_GAME = G(5), B_GAME_TAG = G(6), SERIES_GAME = G(7), INVITED = G(8), C_GAME = G(9);
const SER_KEPT = T(91), SER_SOLO = T(92);
await db.exec(`
  insert into public.users (id, name, email, phone, profile_image_url, firebase_uid, password, signup_context) values
    ('${A}', 'Asha Rao', 'asha@example.com', '+919800000001', 'https://x.supabase.co/storage/v1/object/public/profile-photos/old-asha.jpg', 'fb-asha', 'x', '{"a":1}'),
    ('${B}', 'Bala Iyer', null, '+919800000002', null, null, null, null),
    ('${C}', 'Chitra Das', 'chitra@example.com', null, null, null, null, null),
    ('${OWNER}', 'Site Owner', 'owner@example.com', null, null, null, null, null),
    ('${TEAM}', 'Data Team', null, '+919800000005', null, null, null, null),
    ('${IMP}', 'Imports', null, '+919800000006', null, null, null, null),
    ('${TEST}', 'Test Owner', null, null, null, null, null, null),
    ('${SOLO}', 'Solo Sam', null, '+919800000007', null, null, null, null),
    ('${LINK}', 'Linked Lata', null, '+919800000008', null, null, null, null),
    ('${GONLY}', 'Google Gita', 'gita@example.com', null, null, null, null, null),
    ('${AUTH_OTHER}', 'Lata Own Row', 'lata@example.com', null, null, null, null, null);
  insert into private.site_owners values ('${OWNER}');
  insert into auth.users (id, email) values ('${AUTH_A}', 'asha.g@example.com'), ('${AUTH_OTHER}', 'lata@example.com'), ('${GONLY}', 'gita@example.com');
  insert into private.account_google_links (auth_uid, user_id, email) values ('${AUTH_A}', '${A}', 'asha.g@example.com'), ('${AUTH_OTHER}', '${LINK}', 'lata@example.com');
  insert into private.account_google_links (auth_uid, user_id, email, ended_at) values ('${X(9)}', '${A}', 'old@example.com', now());
  insert into private.account_link_intents (user_id) values ('${A}'), ('${B}');
  insert into private.account_link_legs (intent_id, auth_uid) values (1, '${AUTH_A}'), (2, null);
  insert into private.google_own_row_asked (auth_uid) values ('${AUTH_A}'), ('${AUTH_OTHER}');
  insert into private.legacy_email_rows values ('${A}'), ('${C}');
  insert into private.otp_proofs values ('pa', '${A}'), ('pb', '${B}');
  insert into private.phone_links (user_id, phone_hash) values ('${A}', 'h'), ('${B}', 'h');
  insert into private.phone_verified values ('${A}', 'h'), ('${B}', 'h');

  insert into public.turfs (id, name, owner_id) values ('${T(1)}', 'Kings Turf', '${TEAM}'), ('${T(2)}', 'Queens Turf', '${TEST}'), ('${T(3)}', 'Third Turf', '${TEAM}');
  insert into public.usernames (user_id, username) values ('${A}', 'asha_rao'), ('${B}', 'bala'), ('${C}', 'chitra'), ('${GONLY}', 'gita');
  insert into public.username_history values ('asha_old', '${A}'), ('bala_old', '${B}');
  insert into private.username_assigned values ('${A}', 'asha_given'), ('${B}', 'bala_given');
  insert into private.username_changes (user_id) values ('${A}'), ('${B}');

  insert into private.game_series (id, host_id, host_phone) values ('${SER_KEPT}', '${A}', '+919800000001'), ('${SER_SOLO}', '${A}', '+919800000001'), ('${T(93)}', '${B}', '+919800000002');
  insert into public.games (id, creator_id, sport, status, date, start_time, host_name, host_phone, host_profile_image_url, description, updates, series_id) values
    ('${UP_KEPT}', '${A}', 'football', 'open', ${TOMORROW}, '19:00', 'Asha Rao', '+919800000001', 'p.jpg', 'Bring bibs', '[{"id":"1","text":"Turf paid"}]', null),
    ('${UP_SOLO}', '${A}', 'cricket', 'open', ${TOMORROW}, '20:00', 'Asha Rao', '+919800000001', 'p.jpg', 'Solo', '[]', '${SER_SOLO}'),
    ('${PAST_KEPT}', '${A}', 'football', 'completed', ${LAST_WEEK}, '19:00', 'Asha Rao', '+919800000001', 'p.jpg', 'Last week', '[]', '${SER_KEPT}'),
    ('${PAST_SOLO}', '${A}', 'football', 'completed', ${LAST_WEEK}, '21:00', 'Asha Rao', '', null, null, '[]', null),
    ('${SERIES_GAME}', '${A}', 'football', 'open', ${TOMORROW}, '21:00', 'Asha Rao', '', null, null, '[]', '${SER_KEPT}'),
    ('${INVITED}', '${A}', 'football', 'completed', ${LAST_WEEK}, '06:00', 'Asha Rao', '', null, 'Invite only', '[]', null),
    ('${B_GAME}', '${B}', 'football', 'open', ${TOMORROW}, '18:00', 'Bala Iyer', '+919800000002', null, 'Bala note', '[]', null),
    ('${B_GAME_TAG}', '${B}', 'football', 'open', ${TOMORROW}, '17:00', 'Bala Iyer', '', null, null, '[]', null),
    ('${C_GAME}', '${C}', 'football', 'open', ${TOMORROW}, '16:00', 'Chitra Das', '', null, null, '[]', null);
  insert into private.game_series_dates values ('${SER_KEPT}', ${LAST_WEEK}, '${PAST_KEPT}'), ('${SER_KEPT}', ${TOMORROW}, '${SERIES_GAME}'), ('${SER_SOLO}', ${TOMORROW}, '${UP_SOLO}');
  insert into public.game_participants (game_id, user_id) values
    ('${UP_KEPT}', '${A}'), ('${UP_KEPT}', '${B}'), ('${UP_SOLO}', '${A}'), ('${PAST_KEPT}', '${A}'), ('${PAST_KEPT}', '${B}'), ('${PAST_KEPT}', '${C}'),
    ('${PAST_SOLO}', '${A}'), ('${SERIES_GAME}', '${A}'), ('${INVITED}', '${A}'),
    ('${B_GAME}', '${B}'), ('${B_GAME}', '${A}'), ('${B_GAME}', '${C}'), ('${B_GAME_TAG}', '${B}'), ('${C_GAME}', '${C}'), ('${C_GAME}', '${B}');
  insert into public.game_requests (game_id, user_id, status, requester_name) values ('${UP_KEPT}', '${C}', 'pending', 'Chitra Das'), ('${C_GAME}', '${A}', 'pending', 'Asha Rao'), ('${C_GAME}', '${B}', 'accepted', 'Bala Iyer');
  insert into private.game_tags (game_id, user_id, host_id) values ('${B_GAME_TAG}', '${A}', '${B}'), ('${PAST_KEPT}', '${C}', '${A}'), ('${UP_SOLO}', '${A}', '${A}'), ('${C_GAME}', '${B}', '${C}');
  insert into private.game_invites (game_id, user_id, host_id) values ('${INVITED}', '${B}', '${A}'), ('${B_GAME}', '${A}', '${B}'), ('${C_GAME}', '${B}', '${C}');
  insert into private.game_squads values ('${SER_KEPT}', '${B}', '${A}'), ('${SER_SOLO}', '${C}', '${A}'), ('${T(93)}', '${A}', '${B}'), ('${T(93)}', '${C}', '${B}');
  insert into private.game_fill_nudges values ('${UP_KEPT}', '${A}'), ('${UP_SOLO}', '${A}'), ('${B_GAME}', '${B}');
  insert into private.game_alerts values ('a1', '${A}', '${B_GAME}'), ('b1', '${B}', '${UP_KEPT}');
  insert into private.ready_players values ('${A}', 'Nashik'), ('${B}', 'Pune');
  update public.games set current_players = 9 where id in ('${B_GAME}', '${B_GAME_TAG}');

  insert into public.reviews (id, user_id, turf_id, rating, source, author_name) values
    ('${T(11)}', '${A}', '${T(1)}', 5, null, 'Asha Rao'), ('${T(12)}', '${B}', '${T(1)}', 4, null, 'Bala Iyer'), ('${T(13)}', '${IMP}', '${T(1)}', 5, 'google', 'A Google reviewer');
  insert into public.review_votes (review_id, user_id) values ('${T(11)}', '${B}'), ('${T(12)}', '${A}'), ('${T(12)}', '${C}');
  insert into private.review_notes values ('${T(11)}', '${T(1)}', '${A}', 'for the owner'), ('${T(12)}', '${T(1)}', '${B}', 'hello');
  insert into private.review_flags (review_id, turf_id, user_id, reason) values ('${T(12)}', '${T(1)}', '${A}', 'spam'), ('${T(11)}', '${T(1)}', '${C}', 'rude');
  insert into private.review_saves (review_id, user_id, turf_id, action) values ('${T(11)}', '${A}', '${T(1)}', 'post'), ('${T(12)}', '${B}', '${T(1)}', 'post');
  insert into private.review_photos (user_id, turf_id, review_id, name, status, verdict, files_gone_at) values
    ('${A}', '${T(1)}', '${T(11)}', 'aa1', 'live', '{"ok":true}', null), ('${A}', '${T(1)}', null, 'aa2', 'uploading', null, null),
    ('${A}', '${T(1)}', null, 'aa3', 'removed', '{"ok":true}', now()), ('${B}', '${T(1)}', '${T(12)}', 'bb1', 'live', '{"ok":true}', null);
  insert into private.review_removal_requests (review_id, turf_id, asked_key, asked_account, reason) values
    ('${T(12)}', '${T(1)}', 'p:9800000001', '${A}', 'wrong'), ('${T(11)}', '${T(1)}', 'p:9800000002', '${B}', 'wrong');

  insert into public.turf_owners (turf_id, user_key, status, user_id, name, verified_phone) values
    ('${T(1)}', 'p:9800000001', 'active', '${A}', 'Asha Rao', '9800000001'), ('${T(2)}', 'e:asha.g@example.com', 'pending', null, 'Asha Rao', null),
    ('${T(3)}', 'p:9800000002', 'active', '${B}', 'Bala Iyer', '9800000002');
  insert into public.turf_owner_photos (turf_id, user_key, name, status, removed_by) values
    ('${T(1)}', 'p:9800000001', 'ph1', 'live', null), ('${T(3)}', 'p:9800000002', 'ph2', 'live', 'p:9800000001'), ('${T(3)}', 'p:9800000002', 'ph3', 'live', null);
  insert into public.turf_edit_log (turf_id, user_key) values ('${T(1)}', 'p:9800000001'), ('${T(3)}', 'p:9800000002');
  insert into private.turf_owner_events (turf_id, user_key, user_id, to_status) values ('${T(1)}', 'p:9800000001', '${A}', 'active'), ('${T(3)}', 'p:9800000002', '${B}', 'active');
  insert into private.claim_phone_checks values ('p:9800000001', '${T(1)}', '9811111111'), ('p:9800000002', '${T(3)}', '9822222222');
  insert into public.turf_suggestions (turf_id, user_id, submitter_name, notes) values ('${T(1)}', '${A}', 'Asha Rao', 'new price'), ('${T(1)}', '${B}', 'Bala Iyer', 'lights');
  insert into public.turf_contact_clicks (turf_id, kind, user_id) values ('${T(1)}', 'call', '${A}'), ('${T(1)}', 'call', '${B}'), ('${T(1)}', 'whatsapp', null);
  insert into private.booking_requests (turf_id, user_id, player_name, player_phone) values ('${T(1)}', '${A}', 'Asha Rao', '+919800000001'), ('${T(1)}', '${B}', 'Bala Iyer', '+919800000002');
  insert into public.bookings (user_id, turf_id) values ('${A}', '${T(1)}'), ('${B}', '${T(1)}');

  insert into private.tournaments (code, name, user_id) values ('TA', 'Asha Cup', '${A}'), ('TB', 'Bala Cup', '${B}');
  insert into private.tournament_helpers values ('TB', '${A}', 'scorer'), ('TA', '${B}', 'manager');
  insert into private.auctions (code, name, user_id) values ('AA', 'Asha Auction', '${A}'), ('AB', 'Bala Auction', '${B}');
  insert into private.auction_teams values ('AB', 1, 'Reds', 'asha_rao'), ('AB', 2, 'Blues', 'chitra'), ('AA', 1, 'Greens', 'bala');
  insert into private.auction_players values ('AB', 1, 'Asha', 'asha_old', '${A}'), ('AB', 2, 'Asha again', 'asha_rao', null), ('AB', 3, 'Chitra', 'chitra', '${C}'), ('AA', 1, 'Bala', 'bala', '${B}');
  insert into private.auction_allowances values ('${A}', 5), ('${B}', 3);
  insert into private.live_link_starts values ('LA', '${A}'), ('LB', '${B}');
  insert into private.saved_matches values ('${A}', 'm1'), ('${B}', 'm1');
  insert into private.player_stats values ('LB', 'm1', '${A}'), ('LB', 'm1', '${B}');
  insert into private.player_imports (user_id) values ('${A}'), ('${B}');
  insert into private.player_import_reads values ('${A}', current_date), ('${B}', current_date);
  insert into private.player_badges values ('${A}', 'first-game'), ('${B}', 'first-game');

  insert into public.notifications (user_id, type, title, message) values ('${A}', 'x', 't', 'm'), ('${B}', 'x', 't', 'Asha added you');
  insert into private.push_sends (user_id) values ('${A}'), ('${B}');
  insert into private.push_subscriptions (user_id, endpoint) values ('${A}', 'e1'), ('${B}', 'e2');
  insert into private.email_outbox (user_id, kind) values ('${A}', 'welcome'), ('${B}', 'welcome');
  insert into private.email_prefs values ('${A}'), ('${B}');
  insert into private.tool_use_log (tool, user_id) values ('toss', '${A}'), ('toss', '${B}'), ('toss', null);
  insert into private.map_account_days values ('${A}', current_date), ('${B}', current_date);
  insert into private.whatsapp_shares values ('${A}', true), ('${B}', true);
  insert into public.ask_queries (query, user_id) values ('turfs near me', '${A}'), ('turfs near me', '${B}'), ('x', null);
  insert into private.app_waitlist (id, user_id, email, ref_by) values ('${T(21)}', '${A}', null, null), ('${T(22)}', '${B}', null, '${A}'), ('${T(23)}', null, 'guest@example.com', '${B}');
  insert into private.app_waitlist_sends values ('${T(21)}', 'ios'), ('${T(22)}', 'ios');
  insert into public.user_logins (user_id, method) values ('${A}', 'phone'), ('${B}', 'phone');
  insert into public.user_signup_context (user_id) values ('${A}'), ('${B}');
  insert into private.user_cities values ('${A}', 'Nashik'), ('${B}', 'Pune');
  insert into private.user_contact_emails values ('${A}', 'asha@example.com'), ('${B}', 'bala@example.com');
  insert into public.user_photos (user_id, name, status, url, verdict, files_gone_at) values
    ('${A}', 'a1', 'live', 'u1', '{"ok":true}', null), ('${A}', 'a2', 'replaced', 'u2', null, now()), ('${A}', 'a3', 'uploading', null, null, null),
    ('${A}', 'a4', 'refused', null, '{"ok":false}', null), ('${B}', 'b1', 'live', 'u3', '{"ok":true}', null);
`);

// Every table there is, as text, so "nothing else changed" can be said of all of it at once.
const TABLES = (await rows(`select n.nspname || '.' || c.relname t from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and n.nspname in ('public', 'private', 'auth') and c.relname not in ('app_secrets', 'site_owners') order by 1`)).map((r) => r.t);
const snapshot = async () => {
  const out = {};
  for (const t of TABLES) out[t] = (await rows(`select to_jsonb(x)::text j from ${t} x order by 1`)).map((r) => r.j);
  return out;
};
/** The tables whose rows differ between two snapshots. */
const changed = (a, b) => TABLES.filter((t) => JSON.stringify(a[t]) !== JSON.stringify(b[t]));
/** A snapshot with every row that mentions one of these words left out, and those columns' own changes aside. */
const without = (snap, words) => Object.fromEntries(Object.entries(snap).map(([t, list]) => [t, list.filter((j) => !words.some((w) => j.includes(w)))]));

// ── 3. The key, and who can never be closed. ──
for (const [fn, args] of [["account_close_state", [A]], ["account_close_check", [A]], ["account_close_request", [A, "web"]], ["account_close_keep", [A]], ["account_close_note", [A, "abcdef"]]]) {
  eq(await rpc(`public.${fn}`, "wrong", ...args), { r: "unavailable" }, `${fn}: a wrong key is told nothing`);
  eq(await rpc(`public.${fn}`, null, ...args), { r: "unavailable" }, `${fn}: no key either`);
}
const before0 = await snapshot();
for (const [who, id] of [["the site owner", OWNER], ["an account a turf's listing names", TEAM], ["the account imported reviews are on", IMP], ["Test Owner", TEST]]) {
  eq(await rpc("public.account_close_check", KEY, id), { r: "ok", can: false, why: "team", state: "none" }, `${who}: cannot be closed here`);
  eq(await rpc("public.account_close_request", KEY, id, "web"), { r: "team" }, `${who}: asking is refused`);
}
eq(await rpc("public.account_close_request", KEY, U(404), "web"), { r: "bad" }, "no such account");
eq(await rpc("public.account_close_request", KEY, null, "web"), { r: "bad" }, "no account at all");
eq(changed(before0, await snapshot()), [], "none of that changed a row anywhere");

// ── 4. What closing would do, said before it is asked. ──
eq(await rpc("public.account_close_check", KEY, A), {
  r: "ok", can: true, state: "none", due: null,
  plan: { games: 3, told: 2, repeats: 2, joined: 1, turfs: 2 - 1, tournaments: 1, auctions: 1 },
}, "the plan: 3 games to call off, 2 people to tell, 2 repeats, 1 game joined, 1 turf run, a tournament and an auction");
eq(await rpc("public.account_close_state", KEY, A), { r: "ok", state: "none" }, "not closing yet");

// ── 5. Asking. ──
const beforeAsk = await snapshot();
const asked = await rpc("public.account_close_request", KEY, A, "app");
eq([asked.r, asked.state, asked.off], ["ok", "waiting", 3], "asked: waiting, three games called off");
const dueIn = await val(`select round(extract(epoch from (due_at - now())) / 86400)::int d from private.account_closures where user_id = $1`, [A]);
eq(dueIn, 7, "due in 7 days");
eq(await one(`select state, via, was_taggable, tries, todo from private.account_closures where user_id = $1`, [A]), { state: "waiting", via: "app", was_taggable: true, tries: 0, todo: {} }, "the row");
eq(await val(`select taggable from public.usernames where user_id = $1`, [A]), false, "the public profile is off at once");
eq((await rows(`select id, status from public.games where creator_id = $1 order by id`, [A])).map((g) => g.status), ["cancelled", "cancelled", "completed", "completed", "cancelled", "completed"], "the games not yet played are called off; the played ones are as they were");
eq(await rows(`select active, ended from private.game_series where host_id = $1`, [A]), [{ active: false, ended: "stopped" }, { active: false, ended: "stopped" }], "its repeats are stopped");
eq((await rows(`select user_id, type from public.notifications where type = 'game_cancelled' order by user_id`)).map((n) => n.user_id), [B, C], "the player in a game and the one waiting to join are told, once each; nobody else");
{
  const after = await snapshot();
  eq(changed(beforeAsk, after), ["private.account_closures", "private.game_series", "public.games", "public.notifications", "public.usernames"], "asking touched these tables and no other");
  // In those, nothing of anybody else's but the two notices.
  const mine = [A, "asha"];
  const a = without(beforeAsk, mine), b = without(after, mine);
  b["public.notifications"] = b["public.notifications"].filter((j) => !j.includes("game_cancelled"));
  eq(changed(a, b), [], "and of other people's rows, only the two notices are new");
}
const again = await rpc("public.account_close_request", KEY, A, "web");
eq([again.r, again.state, again.again, again.due], ["ok", "waiting", true, asked.due], "asking again answers the same date and changes nothing");
eq(await val(`select via from private.account_closures where user_id = $1`, [A]), "app", "(not even where it was asked from)");
{
  const s = await rpc("public.account_close_state", KEY, A);
  eq([s.r, s.state, s.due], ["ok", "waiting", asked.due], "the sign-in is told it is waiting, and until when");
  const c = await rpc("public.account_close_check", KEY, A);
  eq([c.can, c.state, c.due, c.plan.games], [true, "waiting", asked.due, 0], "the page too; nothing is left to call off");
}
eq(await rpc("public.account_close_note", KEY, A, "bad id!"), { r: "bad" }, "a note that is no id is refused");
eq(await rpc("public.account_close_note", KEY, A, "fbUid123"), { r: "ok" }, "the route notes a Firebase record it could not remove");
eq(await val(`select todo from private.account_closures where user_id = $1`, [A]), { fb: "fbUid123" }, "kept for the team");
eq(await rpc("public.account_close_note", KEY, A, null), { r: "ok" }, "and clears it when it could after all");
eq(await val(`select todo from private.account_closures where user_id = $1`, [A]), {}, "cleared");

// ── 6. Not yet due: nothing is erased. ──
{
  const b = await snapshot();
  eq(await val(`select private.account_erase($1) j`, [A]), { r: "none" }, "erase before the 7 days are over does nothing");
  eq(await val(`select private.account_close_run() j`), { r: "ok", erased: 0, failed: 0 }, "the job finds nobody due");
  eq(await val(`select private.account_close_run(now() + interval '6 days 23 hours') j`), { r: "ok", erased: 0, failed: 0 }, "nor an hour before the end");
  eq(changed(b, await snapshot()), [], "and no row changed");
}

// ── 7. Keeping, then asking again. ──
eq(await rpc("public.account_close_keep", KEY, A), { r: "ok", state: "none", was: true }, "kept");
eq(await one(`select state, kept_at is not null k from private.account_closures where user_id = $1`, [A]), { state: "kept", k: true }, "the row says kept");
eq(await val(`select taggable from public.usernames where user_id = $1`, [A]), true, "the profile switch is back as it was");
eq(await rpc("public.account_close_state", KEY, A), { r: "ok", state: "none" }, "the sign-in is told nothing is waiting");
eq(await val(`select count(*)::int n from public.games where creator_id = $1 and status = 'cancelled'`, [A]), 3, "games called off stay off");
eq(await rpc("public.account_close_keep", KEY, A), { r: "ok", state: "none", was: false }, "keeping again is nothing");
eq(await rpc("public.account_close_keep", KEY, B), { r: "ok", state: "none", was: false }, "keeping an account that never asked is nothing");
await db.exec(`update public.usernames set taggable = false where user_id = '${C}'`);
eq((await rpc("public.account_close_request", KEY, C, "web")).state, "waiting", "(someone whose profile was already off asks)");
eq(await rpc("public.account_close_keep", KEY, C), { r: "ok", state: "none", was: true }, "(and keeps)");
eq(await val(`select taggable from public.usernames where user_id = $1`, [C]), false, "a switch that was off is left off");
await db.exec(`update public.usernames set taggable = true where user_id = '${C}'; update private.account_closures set state = 'kept' where user_id = '${C}';`);
{
  const r = await rpc("public.account_close_request", KEY, A, "web");
  eq([r.r, r.state, r.off, r.again ?? false], ["ok", "waiting", 0, false], "asking again after keeping starts a new 7 days");
  eq(await one(`select state, via, kept_at, was_taggable from private.account_closures where user_id = $1`, [A]), { state: "waiting", via: "web", kept_at: null, was_taggable: true }, "one row per account, waiting again");
}

// ── 8. Erasing. ──
// A game made since asking (another device still signed in) is called off at the end too.
const LATE = G(20);
await db.exec(`insert into public.games (id, creator_id, sport, status, date, start_time, host_name) values ('${LATE}', '${A}', 'football', 'open', ${TOMORROW}, '22:00', 'Asha Rao');
  insert into public.game_participants (game_id, user_id) values ('${LATE}', '${A}'), ('${LATE}', '${C}');
  update private.account_closures set due_at = now() - interval '1 minute' where user_id = '${A}';`);
const beforeErase = await snapshot();
const TEAM_TURFS = await rows(`select to_jsonb(t)::text j from public.turfs t order by 1`);
eq(await val(`select private.account_close_run() j`), { r: "ok", erased: 1, failed: 0 }, "the job erases the one account that is due");
const afterErase = await snapshot();

// 8a. Nothing of the account is left, anywhere, but what is said below.
{
  const left = {};
  for (const t of TABLES) {
    const n = afterErase[t].filter((j) => j.includes(A)).length;
    if (n) left[t] = n;
  }
  eq(left, {
    "private.account_closures": 1,  // the note that it was erased, and when
    "private.game_series": 1,       // the repeat of a game other people played in
    "private.game_squads": 1,       // Bala's place in that repeat's regulars: his row
    "private.game_tags": 1,         // Chitra's tag on a kept game: her row
    "private.game_invites": 1,      // Bala's invite to a kept game: his row
    "private.review_photos": 3,     // marked for the photo job, which removes the files
    "public.game_participants": 4,  // the host's own place in the four kept games
    "public.games": 4,              // the four games other people are part of
    "public.user_photos": 4,        // marked for the photo job
    "public.users": 1,              // the nameless row those games point at
  }, "the account's id is left only where it is meant to be");
}
ok(!afterErase["private.game_series_dates"].some((j) => j.includes(UP_SOLO)), "(the solo repeat's dates went with it)");
for (const w of ["Asha", "asha", "9800000001", "fb-asha", "old-asha"]) {
  const where = TABLES.filter((t) => afterErase[t].some((j) => j.includes(w)));
  const allowed = w === "Asha" ? ["private.auction_players", "private.auctions", "private.tournaments", "public.notifications"] : w === "asha" ? ["private.account_closures"] : w === "old-asha" ? ["private.account_closures"] : [];
  eq(where.filter((t) => !allowed.includes(t)), [], `"${w}" is nowhere it should not be`);
}
// "Asha" stays only as a name an organiser typed for a player, in the name it gave the tournament and the auction it started
// (they stay up, and the name is theirs now), and in a notice somebody else was sent.
eq(await rows(`select id, name, username, user_id from private.auction_players where code = 'AB' order by id`), [
  { id: 1, name: "Asha", username: null, user_id: null }, { id: 2, name: "Asha again", username: null, user_id: null }, { id: 3, name: "Chitra", username: "chitra", user_id: C },
], "a player it was tagged as in somebody's auction: the tag goes (by its username and by one it had before), the typed name stays; other players untouched");
eq(await rows(`select id, owner_username from private.auction_teams where code = 'AB' order by id`), [{ id: 1, owner_username: null }, { id: 2, owner_username: "chitra" }], "a team it was tagged as owning: untagged");

// 8b. The profile row and the note.
eq(await one(`select name, email, phone, firebase_uid, password, pin, profile_image_url, signup_context, role, is_verified from public.users where id = $1`, [A]),
  { name: "Former player", email: null, phone: null, firebase_uid: null, password: null, pin: null, profile_image_url: null, signup_context: null, role: "user", is_verified: false }, "the row that stays has a stand-in name and nothing else");
eq(await one(`select state, shell, erased_at is not null e, was_taggable, todo, tries, last_error from private.account_closures where user_id = $1`, [A]),
  { state: "erased", shell: true, e: true, was_taggable: null, todo: { photo: "https://x.supabase.co/storage/v1/object/public/profile-photos/old-asha.jpg" }, tries: 0, last_error: null }, "the note: erased, a row kept, and one old photo for the team to remove by hand");
eq(await rpc("public.account_close_state", KEY, A), { r: "ok", state: "none" }, "nothing waits any more");
eq(await rpc("public.account_close_request", KEY, A, "web"), { r: "bad" }, "an erased account cannot ask again");

// 8c. Games.
eq(await rows(`select id, status, host_name, host_phone, host_profile_image_url, description, updates from public.games where creator_id = $1 order by id`, [A]), [
  { id: UP_KEPT, status: "cancelled", host_name: "Former player", host_phone: "", host_profile_image_url: null, description: null, updates: [] },
  { id: PAST_KEPT, status: "completed", host_name: "Former player", host_phone: "", host_profile_image_url: null, description: null, updates: [] },
  { id: INVITED, status: "completed", host_name: "Former player", host_phone: "", host_profile_image_url: null, description: null, updates: [] },
  { id: LATE, status: "cancelled", host_name: "Former player", host_phone: "", host_profile_image_url: null, description: null, updates: [] },
], "games other people joined, asked to join, were tagged on or invited to stay, with nothing of the host on them; the ones nobody else was part of are gone");
eq((await rows(`select user_id from public.notifications where type = 'game_cancelled' and metadata ->> 'gameId' = $1`, [LATE])).map((n) => n.user_id), [C], "the game made since asking was called off first, and its player told");
eq(await rows(`select game_id, user_id from public.game_participants where game_id = any($1) order by 1, 2`, [[UP_KEPT, PAST_KEPT]]),
  [{ game_id: UP_KEPT, user_id: A }, { game_id: UP_KEPT, user_id: B }, { game_id: PAST_KEPT, user_id: A }, { game_id: PAST_KEPT, user_id: B }, { game_id: PAST_KEPT, user_id: C }], "their lineups are whole");
eq(await rows(`select id, host_phone, active from private.game_series where host_id = $1`, [A]), [{ id: SER_KEPT, host_phone: "", active: false }], "the repeat of a kept game stays, without the number; the other repeat is gone");
eq(await rows(`select id, current_players, confirmed_tagged from public.games where id = any($1) order by id`, [[B_GAME, B_GAME_TAG]]),
  [{ id: B_GAME, current_players: 2, confirmed_tagged: 0 }, { id: B_GAME_TAG, current_players: 1, confirmed_tagged: 0 }], "other hosts' games it was in or tagged on: it is out, and the count is worked out again");
eq(await val(`select count(*)::int n from public.game_requests where game_id = $1`, [C_GAME]), 1, "its own request to join another game is gone; the other player's stays");

// 8d. Reviews and photos.
eq((await rows(`select id from public.reviews order by id`)).map((r) => r.id), [T(12), T(13)], "its review is gone; the others stay (the imported one too)");
eq((await rows(`select user_id from public.review_votes order by user_id`)).map((r) => r.user_id), [C], "its vote on another review is gone, and the votes on its own went with it");
eq(await rows(`select name, status, verdict, ended_at is not null e from private.review_photos order by name`), [
  { name: "aa1", status: "removed", verdict: null, e: true }, { name: "aa2", status: "expired", verdict: null, e: true },
  { name: "aa3", status: "removed", verdict: null, e: false }, { name: "bb1", status: "live", verdict: { ok: true }, e: false },
], "its review photos are marked for the photo job (shown ones removed, a half-made one expired); another person's is untouched");
eq(await rows(`select name, status, verdict, ended_at is not null e from public.user_photos order by name`), [
  { name: "a1", status: "removed", verdict: null, e: true }, { name: "a2", status: "replaced", verdict: null, e: false },
  { name: "a3", status: "expired", verdict: null, e: true }, { name: "a4", status: "refused", verdict: null, e: false }, { name: "b1", status: "live", verdict: { ok: true }, e: false },
], "its profile photos the same");
eq(await rows(`select asked_key, asked_account from private.review_removal_requests order by asked_key`), [{ asked_key: "p:9800000002", asked_account: B }, { asked_key: "x:erased", asked_account: null }], "a request it made about a review keeps its reason and loses who asked");

// 8e. Turfs.
eq(await rows(`select turf_id, user_key, status from public.turf_owners order by 1`), [{ turf_id: T(3), user_key: "p:9800000002", status: "active" }], "its claims are gone (the one by account and the one by its Google address); another owner's stays");
eq(await rows(`select id, claimed from public.turfs order by id`), [{ id: T(1), claimed: false }, { id: T(2), claimed: false }, { id: T(3), claimed: true }], "its turf is unclaimed again; every turf is still listed");
eq(TEAM_TURFS.length, (await rows(`select 1 from public.turfs`)).length, "(no listing went anywhere)");
eq(await rows(`select name, user_key, status, removed_by from public.turf_owner_photos order by name`), [
  { name: "ph1", user_key: "x:erased", status: "held", removed_by: null }, { name: "ph2", user_key: "p:9800000002", status: "live", removed_by: "x:erased" }, { name: "ph3", user_key: "p:9800000002", status: "live", removed_by: null },
], "the photos it put on a turf's page are held back, as when a claim is taken away, and no longer say whose they were");
eq((await rows(`select user_key from public.turf_edit_log order by id`)).map((r) => r.user_key), ["x:erased", "p:9800000002"], "its edits to a listing stay as edits, with no name on them");
eq(await rows(`select user_key, user_id from private.turf_owner_events order by id`), [{ user_key: "x:erased", user_id: null }, { user_key: "p:9800000002", user_id: B }], "the claim's history likewise");
eq(await rows(`select user_id, submitter_name, notes from public.turf_suggestions order by notes`), [{ user_id: B, submitter_name: "Bala Iyer", notes: "lights" }, { user_id: null, submitter_name: null, notes: "new price" }], "a change it suggested stays, with nobody on it");
eq((await rows(`select user_id from public.turf_contact_clicks order by id`)).map((r) => r.user_id), [null, B, null], "its taps on Call still count, with no account");

// 8f. What it started, and its sign-ins.
eq(await rows(`select code, user_id from private.tournaments order by code`), [{ code: "TA", user_id: null }, { code: "TB", user_id: B }], "its tournament stays, with no account on it");
eq(await rows(`select code, user_id from private.auctions order by code`), [{ code: "AA", user_id: null }, { code: "AB", user_id: B }], "its auction too");
eq(await rows(`select code, user_id from private.tournament_helpers order by code`), [{ code: "TA", user_id: B }], "it helps with nobody's tournament any more; its own tournament's helper stays");
eq((await rows(`select id from auth.users order by id`)).map((r) => r.id), [GONLY, AUTH_OTHER].sort(), "its Google sign-in record is gone; other people's stay");
eq(await rows(`select auth_uid, user_id from private.account_google_links order by id`), [{ auth_uid: AUTH_OTHER, user_id: LINK }], "its links (the open one and the ended one) are gone");
eq(await rows(`select ref_by from private.app_waitlist order by id`), [{ ref_by: null }, { ref_by: B }], "its waitlist place is gone, and whoever it referred keeps theirs");

// 8g. And NOTHING of anybody else's changed, but what is said here.
// Every row that was there before and was not the account's own (did not carry its id, its names, its number, or the id of
// something that was its own: its sign-in, its repeats, its games, its waitlist place) is still there, letter for letter.
{
  const mine = [A, "asha", "Asha", "9800000001", "fb-asha", AUTH_A, X(9), SER_KEPT, SER_SOLO, UP_KEPT, UP_SOLO, PAST_KEPT, PAST_SOLO, SERIES_GAME, INVITED, LATE, T(21), '"intent_id": 1,'];
  const norm = (s) => {
    s = { ...s };
    // Said above: the two counts worked out again; a vote that went with the review it was on; a photo that no longer says who took
    // another one off; the turf that is unclaimed again.
    s["public.games"] = s["public.games"].map((j) => j.replace(/"current_players": \d+/, '"current_players": 0').replace(/"confirmed_tagged": \d+/, '"confirmed_tagged": 0').replace(/"updated_at": "[^"]+"/, '"updated_at": ""'));
    s["public.review_votes"] = s["public.review_votes"].filter((j) => !j.includes(T(11)));
    s["public.turf_owner_photos"] = s["public.turf_owner_photos"].filter((j) => !j.includes("ph2"));
    s["public.turfs"] = s["public.turfs"].filter((j) => !j.includes(T(1)));
    return s;
  };
  const was = norm(without(beforeErase, mine)), is = norm(afterErase);
  eq(TABLES.filter((t) => was[t].some((j) => !is[t].includes(j))), [], "every row that was somebody else's is exactly as it was, in every table");
  // And nothing new appeared for anybody but the one notice of the game called off.
  eq(TABLES.filter((t) => afterErase[t].length > beforeErase[t].length), [], "no table grew (one notice in for the game called off, the account's own notice out)");
  eq(afterErase["public.notifications"].filter((j) => j.includes(LATE)).length, 1, "(that one notice)");
}
eq(await rows(`select user_id from private.review_flags`), [{ user_id: C }], "(a flag it raised is gone; one somebody else raised on its review stays as their record)");

// ── 9. An account nobody else is part of goes whole. ──
await db.exec(`insert into public.games (creator_id, sport, status, date, start_time, host_name) values ('${SOLO}', 'football', 'completed', ${LAST_WEEK}, '19:00', 'Solo Sam');
  insert into public.game_participants (game_id, user_id) select id, creator_id from public.games where creator_id = '${SOLO}';`);
for (const id of [SOLO, GONLY, LINK]) eq((await rpc("public.account_close_request", KEY, id, "web")).state, "waiting", "asked");
await db.exec(`update private.account_closures set due_at = now() - interval '1 second' where state = 'waiting'`);
// Until here the phone app's push tables were not there (20270111_expo_push.sql not applied) and the erase above ran all the
// same. From here they are, shaped as that file makes them, and an erased account's rows leave both.
await db.exec(`
  create table private.expo_push_tokens (id uuid primary key default gen_random_uuid(), user_id uuid not null, token text not null unique, platform text not null, status text not null default 'active');
  create table private.expo_push_sends (id uuid primary key default gen_random_uuid(), notification_id uuid not null, user_id uuid not null, targets integer not null default 0);
  insert into private.expo_push_tokens (user_id, token, platform) values ('${SOLO}', 'ExponentPushToken[solo-phone-1]', 'ios'), ('${SOLO}', 'ExponentPushToken[solo-phone-2]', 'android'), ('${B}', 'ExponentPushToken[b-phone-1]', 'ios');
  insert into private.expo_push_sends (notification_id, user_id, targets) values (gen_random_uuid(), '${SOLO}', 2), (gen_random_uuid(), '${B}', 1);
`);
{
  const b = await snapshot();
  eq(await val(`select private.account_close_run() j`), { r: "ok", erased: 3, failed: 0 }, "three more are due and erased");
  const a = await snapshot();
  eq(await rows(`select user_id, token from private.expo_push_tokens`), [{ user_id: B, token: "ExponentPushToken[b-phone-1]" }], "its phones' push tokens are gone; somebody else's phone stays");
  eq(await rows(`select user_id, targets from private.expo_push_sends`), [{ user_id: B, targets: 1 }], "and what was sent to its phones; somebody else's stays");
  eq((await rows(`select id from public.users where id = any($1)`, [[SOLO, GONLY, LINK]])).length, 0, "their profile rows are gone");
  eq(await val(`select count(*)::int n from public.games where host_name = 'Solo Sam'`), 0, "a game only its host was in went with the host");
  eq(await rows(`select user_id, state, shell, todo from private.account_closures where user_id = any($1) order by user_id`, [[SOLO, GONLY, LINK]]), [
    { user_id: SOLO, state: "erased", shell: false, todo: {} },
    { user_id: LINK, state: "erased", shell: false, todo: { google: true } },
    { user_id: GONLY, state: "erased", shell: false, todo: {} },
  ], "no row kept for any of them; one has a Google sign-in left for the team to look at");
  eq((await rows(`select id from auth.users order by id`)).map((r) => r.id), [AUTH_OTHER], "an account that is its own Google sign-in loses the record; a sign-in that has a profile row of its own elsewhere keeps it");
  eq(await val(`select name from public.users where id = $1`, [AUTH_OTHER]), "Lata Own Row", "(that other profile row is untouched)");
  const words = [SOLO, GONLY, LINK, "Solo Sam", "Gita", "gita", "Linked Lata", "9800000007", "9800000008"];
  const left = TABLES.filter((t) => a[t].some((j) => words.some((w) => j.includes(w))));
  eq(left, ["private.account_closures"], "nothing of the three is left but the notes that they were erased");
  const x = without(b, [...words, AUTH_OTHER]), y = without(a, [...words, AUTH_OTHER]);
  eq(changed(x, y), [], "and nobody else's row changed");
}

// ── 10. A team account is never erased, whatever a row says, and one failure does not stop the others. ──
await db.exec(`
  insert into private.account_closures (user_id, state, due_at) values ('${TEAM}', 'waiting', now() - interval '2 hours'), ('${B}', 'waiting', now() - interval '1 hour');
`);
{
  const turfs = await rows(`select id from public.turfs order by id`);
  eq(await val(`select private.account_close_run() j`), { r: "ok", erased: 1, failed: 1 }, "the team account fails; the account after it is still erased");
  eq(await one(`select state, tries, last_error from private.account_closures where user_id = $1`, [TEAM]), { state: "waiting", tries: 1, last_error: "account_erase: a team account is never erased" }, "the failure is noted, the row waits");
  eq(await val(`select name from public.users where id = $1`, [TEAM]), "Data Team", "the account is untouched");
  eq(await rows(`select id from public.turfs order by id`), turfs, "and every turf is still listed");
  for (let i = 2; i <= 5; i++) await db.exec(`select private.account_close_run()`);
  eq(await one(`select state, tries from private.account_closures where user_id = $1`, [TEAM]), { state: "held", tries: 5 }, "after five tries it is held for the team");
  eq(await val(`select private.account_close_run() j`), { r: "ok", erased: 0, failed: 0 }, "and no longer tried");
  eq((await rpc("public.account_close_state", KEY, TEAM)).state, "waiting", "(its sign-in still sees it as waiting, so Keep is offered)");
  eq(await rpc("public.account_close_keep", KEY, TEAM), { r: "ok", state: "none", was: true }, "(and Keep clears it)");
  eq(await val(`select name from public.users where id = $1`, [B]), "Former player", "Bala hosted games others were in: a nameless row stays for them");
}
// The last stop: even past the team test, a turf's listing never goes with an account.
ok(/if exists \(select 1 from public\.turfs t where t\.owner_id = p_user_id\) then\s+raise exception/.test(ERASE), "the profile row is not removed while a turf names it");

// ── 11. The admin's read. ──
await assert.rejects(() => db.query(`select public.admin_account_closures('nobody')`), /not allowed/, "the admin read is the site owner's alone");
await assert.rejects(() => db.query(`select public.admin_account_closure_done('nobody', $1)`, [A]), /not allowed/, "so is marking one done");
passed += 2;
{
  const r = await rpc("public.admin_account_closures", "owner");
  eq([r.waiting, r.held, r.kept, r.erased], [0, 0, 2, 5], "the counts");
  const a = r.rows.find((x) => x.id === A);
  eq([a.state, a.shell, a.todo, a.name], ["erased", true, { photo: "https://x.supabase.co/storage/v1/object/public/profile-photos/old-asha.jpg" }, null], "an erased account: what is left to do, and no name");
  eq(await rpc("public.admin_account_closure_done", "owner", A), { ok: true }, "the team marks it done");
  eq(await val(`select todo from private.account_closures where user_id = $1`, [A]), {}, "nothing is left on it");
  eq(await rpc("public.admin_account_closure_done", "owner", U(404)), { ok: false }, "no such row");
}

await db.close();
console.log(`account_close.check: ${passed} checks passed`);
