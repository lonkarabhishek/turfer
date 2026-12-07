// The database the owners' email checks share (slot_reminders.check.mjs, booking_emails.check.mjs): an in-memory
// Postgres built as game_confirmed.check.mjs builds its own (games_lockdown.db.mjs, then the games, repeats, other
// venue, web push, email and game confirmed files), then the owners' side: public.turf_owners as
// 20261019_mytapturf.sql and the two files after it shape it, public.turfs' contact columns, the real
// 20261025_turf_claimed.sql, 20261105_turf_availability.sql and 20261118_slot_asks.sql, the real public._can_manage
// and private.call_phone10, and stand-ins for pg_cron, pg_net, private.email_proven (a test list),
// public._caller_key and private.account_for_key. Moved here word for word from slot_reminders.check.mjs.
import assert from "node:assert/strict";
import fs from "node:fs";
import { makeDb } from "./games_lockdown.db.mjs";

/** build(upTo): "games", "confirmed" or "all" (the owners' side too). The site owner's keys are read, never printed. */
export function ownersEmailDb(PGlite, M) {
const read = (f) => fs.readFileSync(`${M}/${f}`, "utf8");
// A function's body as Postgres keeps it (prosrc): the text between its dollar quotes.
const bodyOf = (text, name) => {
  const i = text.lastIndexOf(`create or replace function ${name}(`);
  if (i < 0) return null;
  const tag = /\$(\w*)\$/.exec(text.slice(i));
  const a = i + tag.index + tag[0].length;
  return text.slice(a, text.indexOf(tag[0], a));
};

/* ---------------- the databases ---------------- */
// pg_cron as it is shaped: cron.job (jobid, jobname, schedule, command, active), cron.schedule, cron.alter_job. One
// thing is harsher here than in pg_cron: scheduling a name that is there turns that job back on, so the check
// proves the file never schedules a job it finds (one stopped by hand stays stopped whatever pg_cron does).
const CRON = `create schema if not exists cron;
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text not null, command text not null, active boolean not null default true);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as
  $$ insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
     on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command, active = true returning jobid $$;
-- pg_cron has a second cron.schedule (schedule, command), so a guard that looks the name up bare finds none (the
-- file's guard did, on production, 28 Nov 2026: it names the arguments now).
create function cron.schedule(schedule text, command text) returns bigint language sql as
  $$ select cron.schedule('job-' || md5(command), schedule, command) $$;
create function cron.alter_job(job_id bigint, schedule text default null, command text default null, database text default null, username text default null, active boolean default null)
  returns void language sql as
  $$ update cron.job j set schedule = coalesce(alter_job.schedule, j.schedule), command = coalesce(alter_job.command, j.command), active = coalesce(alter_job.active, j.active) where j.jobid = job_id $$;`;
const NET = `create schema if not exists net;
create table net.posts (id bigserial primary key, url text, headers jsonb, body jsonb, timeout integer, at timestamptz default clock_timestamp());
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
  returns bigint language sql as $$ insert into net.posts (url, headers, body, timeout) values (url, headers, body, timeout_milliseconds) returning id $$;`;
const PROVEN = `create table private.test_proven (user_id uuid primary key);
create function private.email_proven(p_user_id uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from private.test_proven t where t.user_id = p_user_id) $$;
create function private.phone_proven(p_user_id uuid) returns boolean language sql stable security definer set search_path = '' as $$ select false $$;`;
const fnFrom = (text, name) => {
  const m = [...text.matchAll(new RegExp(`create or replace function ${name.replace(/\./g, "\\.")}\\([^]*?\\n\\$\\$;`, "g"))].at(-1);
  assert.ok(m, `${name} is in the file`);
  return m[0];
};
const MYTT = read("20261019_mytapturf.sql");
// The site owner's two keys as 20261019_mytapturf.sql has them: read, used, never written or printed here.
const ADMIN_KEYS = [...bodyOf(MYTT, "public._is_admin_key").matchAll(/'([ep]:[^']+)'/g)].map((m) => m[1]);
const ADMIN_EMAIL = ADMIN_KEYS.find((k) => k.startsWith("e:"))?.slice(2) ?? "";
assert.ok(ADMIN_KEYS.length === 2 && ADMIN_EMAIL.includes("@"), "the site owner's keys (read from the file)");
// _caller_key: a Google session, or a "phone:<10 digits>" token (Firebase can't be reached here), as email.check.mjs.
const OWNER = `${fnFrom(MYTT, "public._phone10")}
${fnFrom(MYTT, "public._is_admin_key")}
create or replace function public._caller_key(p_token text) returns text language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if v_email <> ''
     and coalesce(auth.jwt() -> 'app_metadata' -> 'providers', '[]'::jsonb) @> '["google"]'::jsonb
     and coalesce(auth.jwt() -> 'amr', '[]'::jsonb) @> '[{"method": "oauth"}]'::jsonb then
    return 'e:' || v_email;
  end if;
  return case when p_token ~ '^phone:[6-9][0-9]{9}$' then 'p:' || substr(p_token, 7) end;
end;
$$;`;
const START_AT = fnFrom(read("20261101_played_with.sql"), "private.game_start_at");
const USERNAMES = `create table public.usernames (user_id uuid primary key references public.users(id), username text not null unique check (username ~ '^[a-z][a-z0-9_]{2,19}$'),
  taggable boolean not null default true, created_at timestamptz not null default now());
alter table public.usernames enable row level security;
revoke all on public.usernames from public, anon, authenticated;`;
const GAMES = ["20261030_games_lockdown.sql", "20261030_games_lockdown_step2.sql", "20261102_game_series.sql", "20261103_game_other_venue.sql", "20261102_web_push.sql", "20261110_email.sql"].map(read);
const CONFIRMED = read("20261117_game_confirmed.sql");
// The owners' side. public.turf_owners: the table 20261019_mytapturf.sql makes, with the columns the next two files add.
const OWNERS_TABLE = /create table if not exists public\.turf_owners \([^;]*\);/.exec(MYTT)[0];
const ROLE = /alter table public\.turf_owners add column if not exists role text[^;]*;/.exec(read("20261019_mytapturf_claims.sql"))[0];
const OWNERS = `${OWNERS_TABLE}
${ROLE}
alter table public.turf_owners add column if not exists user_id uuid;
alter table public.turf_owners add column if not exists verified_phone text;
alter table public.turfs add column contact_info jsonb, add column owner_phone text, add column whatsapp_phone text, add column landline_phone text,
  add column opening_hours jsonb, add column start_time time, add column end_time time, add column is_24x7 boolean, add column closed_days text, add column number_of_grounds int;
-- The account a key opens: the one with that number, or that address (the real rule is 20261025_claims_account.sql).
create function private.account_for_key(p_key text) returns uuid language sql stable security definer set search_path = '' as $$
  select case left(coalesce(p_key, ''), 2)
    when 'e:' then (select u.id from public.users u where lower(u.email) = substr(p_key, 3) order by u.created_at limit 1)
    when 'p:' then (select u.id from public.users u where u.phone = '+91' || substr(p_key, 3) order by u.created_at limit 1) end $$;
create function private.list_key(p_city text) returns text language sql immutable as $$ select 'list:' || coalesce(p_city, 'all') $$;
${fnFrom(read("20261026_account_links_reads.sql"), "public._can_manage")}
${fnFrom(read("20261028_owner_call_number.sql"), "private.call_phone10")}`;
const OWNER_FILES = ["20261025_turf_claimed.sql", "20261105_turf_availability.sql", "20261118_slot_asks.sql"].map(read);

async function build(upTo) {
  const db = await makeDb(PGlite);
  await db.exec(CRON + NET + PROVEN + START_AT + OWNER + `\ninsert into private.app_secrets values ('revalidate', 'reval-secret');`);
  for (const f of GAMES) await db.exec(f);
  await db.exec(USERNAMES);
  if (upTo === "games") return db;
  await db.exec(CONFIRMED);
  if (upTo === "confirmed") return db;
  await db.exec(OWNERS);
  for (const f of OWNER_FILES) await db.exec(f);
  return db;
}

return { build, fnFrom, bodyOf, read, ADMIN_KEYS, ADMIN_EMAIL, CONFIRMED };
}
