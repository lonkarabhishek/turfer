// The database the Ready to Play checks run against (ready_players.check.mjs,
// game_invites.check.mjs, game_squads.check.mjs), in PGlite: built as
// game_remove.check.mjs builds its own (games_lockdown.db.mjs, both games lockdown
// files, repeats, the other venue, web push, emails, usernames, played-with,
// confirmed people, shown tags, updates and game_remove), with made-up people and
// turfs in two cities. Never a real database.
import fs from "node:fs";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { KEY, makeDb } from "./games_lockdown.db.mjs";

export { KEY };
export const md5 = (s) => crypto.createHash("md5").update(s).digest("hex");

const CRON = `create schema if not exists cron;
create table cron.jobs (name text primary key, schedule text, command text);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as
  $$ insert into cron.jobs values (job_name, schedule, command) on conflict (name) do update set schedule = excluded.schedule, command = excluded.command returning 1::bigint $$;`;
const NET = `create schema if not exists net;
create table net.posts (id bigserial primary key, url text, headers jsonb, body jsonb, timeout integer, at timestamptz default clock_timestamp());
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
  returns bigint language sql as $$ insert into net.posts (url, headers, body, timeout) values (url, headers, body, timeout_milliseconds) returning id $$;`;
const PROVEN = `create table private.test_proven (user_id uuid primary key);
create function private.email_proven(p_user_id uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from private.test_proven t where t.user_id = p_user_id) $$;
create function private.phone_proven(p_user_id uuid) returns boolean language sql stable security definer set search_path = '' as $$ select true $$;`;
const USERNAMES = `create table public.usernames (user_id uuid primary key references public.users(id), username text not null unique check (username ~ '^[a-z][a-z0-9_]{2,19}$'),
  taggable boolean not null default true, created_at timestamptz not null default now());
alter table public.usernames enable row level security;
revoke all on public.usernames from public, anon, authenticated;`;

export const U = (i) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, "0")}`;
export const T = (i) => `bbbbbbbb-bbbb-4bbb-8bbb-${String(i).padStart(12, "0")}`;
/** India's calendar day d days from today. */
export const ist = (d) => new Date(Date.now() + d * 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export const HOST = U(1), RAVI = U(2), PRIYA = U(3), KIRAN = U(4), OMAR = U(5), MEERA = U(6), NEHA = U(7), HOST2 = U(8), ZOYA = U(9), DEV = U(10), FARAH = U(11), GOPI = U(12);
export const PEOPLE = [[HOST, "Asha Rao", "asha"], [RAVI, "Ravi Kumar", "ravi_k"], [PRIYA, "Priya Sharma", "priya23"], [KIRAN, "Kiran Patil", "kiran"],
  [OMAR, "Omar Shaikh", "omar_s"], [MEERA, "Meera Iyer", "meera_i"], [NEHA, "Neha Joshi", "neha_j"], [HOST2, "Vikram Rao", "vikram"], [ZOYA, "Zoya Khan", "zoya"],
  [DEV, "Dev", null], [FARAH, "Farah Ali Khan", null], [GOPI, "Gopi Nair", "gopi"]];
export const NAMES = Object.fromEntries(PEOPLE.map(([id, name]) => [id, name]));
export const GAME = { turf_id: T(1), sport: "Football", skill_level: "all", max_players: 10, date: ist(2), start_time: "19:00", end_time: "20:00", price_per_player: 150 };

/**
 * A database with every games file applied, then `files` (texts, each run twice
 * when `twice`). People: twelve accounts (two with no username). Turfs: three in
 * pune (Baner, Aundh, Kothrud) and one in nashik (Panchavati), one of pune's
 * switched off (Wakad).
 */
export async function setUp(M, files = [], { twice = true } = {}) {
  const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
  const read = (f) => fs.readFileSync(`${M}/${f}`, "utf8");
  const fnFrom = (text, name) => {
    const m = [...text.matchAll(new RegExp(`create or replace function ${name.replace(/\./g, "\\.")}\\([^]*?\\n\\$\\$;`, "g"))].at(-1);
    assert.ok(m, `${name} is in the file`);
    return m[0];
  };
  const MYTT = read("20261019_mytapturf.sql");
  const PW = read("20261101_played_with.sql");
  const OWNER = `${fnFrom(MYTT, "public._phone10")}
${fnFrom(MYTT, "public._is_admin_key")}
create or replace function public._caller_key(p_token text) returns text language sql stable as $$ select null::text $$;`;
  const PLAYED = `create table private.whatsapp_shares (user_id uuid primary key references public.users(id), share boolean not null default false, updated_at timestamptz not null default now());
create table private.game_start_moves (game_id uuid primary key, moved_at timestamptz not null default now());
create table private.review_saves (user_id uuid, turf_id uuid, action text, saved_at timestamptz default now());
create table public.reviews (id uuid primary key default gen_random_uuid(), user_id uuid, turf_id uuid, source text, created_at timestamptz default now());
${fnFrom(PW, "private.game_over_at")}
${fnFrom(PW, "private.played_game_ids")}
${fnFrom(PW, "private.whatsapp_mates")}
${fnFrom(PW, "public.played_with_extras")}
${fnFrom(read("20261102_reviews_trust.sql"), "private.review_played_here")}
${fnFrom(read("20261027_game_reports.sql"), "private.review_verified_via")}
${fnFrom(read("20261101_reviews_policy.sql"), "private.review_daily")}`;
  const BEFORE = ["20261030_games_lockdown.sql", "20261030_games_lockdown_step2.sql", "20261102_game_series.sql", "20261103_game_other_venue.sql", "20261102_web_push.sql", "20261110_email.sql"].map(read);
  const LATER = ["20261117_game_confirmed.sql", "20261118_game_tags_shown.sql", "20261118_game_updates.sql", "20261122_game_remove.sql"].map(read);

  const db = await makeDb(PGlite);
  await db.exec(CRON + NET + PROVEN + fnFrom(PW, "private.game_start_at") + OWNER + `\ninsert into private.app_secrets values ('revalidate', 'reval-secret');`);
  for (const f of BEFORE) await db.exec(f);
  await db.exec(USERNAMES);
  await db.exec(PLAYED);
  for (const [id, name, u] of PEOPLE) {
    await db.query(`insert into public.users (id, name, phone, email, profile_image_url, created_at) values ($1, $2, null, $3, $4, now() - interval '30 days')`,
      [id, name, `${id.slice(-6)}.standin@example.com`, `https://img.example/${id.slice(-2)}.jpg`]);
    if (u) await db.query(`insert into public.usernames (user_id, username) values ($1, $2)`, [id, u]);
  }
  await db.exec(`insert into private.test_proven select id from public.users;
    update private.email_settings set value = 'on' where name = 'mode';
    insert into public.turfs (id, name, slug, city, area, is_active, sports) values
    ('${T(1)}', 'Kings Turf', 'kings-turf', 'pune', 'Baner', true, '["Football"]'),
    ('${T(2)}', 'Dribble Den', 'dribble-den', 'pune', ' Aundh ', true, '["Football"]'),
    ('${T(3)}', 'Net Zone', 'net-zone', 'pune', 'Kothrud', true, '["Cricket"]'),
    ('${T(4)}', 'Old Yard', 'old-yard', 'pune', 'Wakad', false, '["Football"]'),
    ('${T(5)}', 'Godavari Arena', 'godavari-arena', 'nashik', 'Panchavati', true, '["Football", "Cricket"]'),
    ('${T(6)}', 'Baner Box', 'baner-box', 'pune', 'Baner', true, '["Cricket"]');`);
  for (const f of LATER) await db.exec(f);
  // As on Supabase: a new function in public starts with EXECUTE for the API roles.
  await db.exec(`alter default privileges in schema public grant execute on functions to anon, authenticated, service_role`);
  for (const f of files) {
    await db.exec(f);
    if (twice) await db.exec(f);
  }
  return db;
}

export const helpers = (db) => {
  const q = async (s, p) => (await db.query(s, p)).rows;
  const one = async (s, p) => (await q(s, p))[0];
  const rpc = async (fn, args) => (await one(`select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")}) r`, args)).r;
  const asRole = async (role, fn) => {
    await q(`set role ${role}`);
    try { return await fn(); } finally { await q("reset role"); }
  };
  /** A host's earlier games and tags pushed back, so the daily limits of the game functions start again. */
  const fresh = async (host) => {
    await q(`update public.games set created_at = created_at - interval '2 days' where creator_id = $1 and created_at > now() - interval '1 day'`, [host]);
    await q(`update private.game_tags set notified_at = notified_at - interval '2 days' where host_id = $1`, [host]);
  };
  const create = async (host, o = {}) => {
    await fresh(host);
    const r = await rpc("game_create", [KEY, host, JSON.stringify({ ...GAME, ...o })]);
    assert.equal(r.r, "ok", `a game is made (${JSON.stringify(r)})`);
    return r.game.id;
  };
  const ask = (who, id) => rpc("game_request_send", [KEY, who, id, null]);
  const join = async (who, host, id) => rpc("game_request_answer", [KEY, host, (await ask(who, id)).request.id, true]);
  const row = (id) => one(`select status, current_players, max_players, confirmed_tagged from public.games where id = $1`, [id]);
  /** The game is moved in time (a test's clock): d days from today. */
  const move = (id, d, h = "19:00", e = "20:00") => q(`update public.games set date = $2, start_time = $3, end_time = $4 where id = $1`, [id, ist(d), h, e]);
  const notices = async (user, type) => q(`select type, title, message, metadata from public.notifications where user_id = $1 and ($2::text is null or type = $2) order by created_at, id`, [user, type ?? null]);
  return { q, one, rpc, asRole, fresh, create, ask, join, row, move, notices };
};

/** The checks every Ready to Play file must pass as text. */
export function fileChecks(sql, ok) {
  ok(!/drop|delete|truncate/i.test(sql), "written without the three destructive words (not even inside a word)");
  ok(!/[—–]/.test(sql), "no em or en dashes");
  ok(!/[​-‏ ﻿]/.test(sql), "no invisible characters");
  ok(!sql.includes("\\"), "no backslash anywhere: nothing for a client to mangle");
  ok(/^set local lock_timeout = '5s';$/m.test(sql), "waits 5 s at most for a lock");
  ok(!/\b(revoke|grant)\b[^;]*\bon\s+(table\s+)?public\.(games|game_requests|game_participants|notifications|users|turfs|usernames)\b/i.test(sql), "changes no grant on a public table");
  ok(!/(create|alter)\s+policy/i.test(sql), "makes or changes no policy");
  ok([...sql.matchAll(/^create or replace function public\.[\w]+\([^]*?\n(?:as )?\$\$/gm)].every((m) => /set search_path = ''/.test(m[0]) && /security definer/.test(m[0])),
    "every public function is security definer with an empty search_path");
  ok([...sql.matchAll(/^create or replace function private\.[\w]+\([^]*?\$\$/gm)].every((m) => /set search_path = ''/.test(m[0])), "every private function has an empty search_path");
}
