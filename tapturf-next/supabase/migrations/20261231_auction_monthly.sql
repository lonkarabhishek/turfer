-- Auctions: 2 an account a month, more by arrangement (the site owner, 8 Dec 2026: "Limit auctions to 2
-- auction per user per month. If they want more, ask them to contact us ... we can set it up with payments").
--
-- Before this file one account could start 2 auctions in any 7 days (20261217_auction_guardrails.sql).
-- From this file it is 2 in one month of India's calendar, the same for everyone, and the answer to a
-- third says so ('month', with when the next month begins and what the account's number is). An account
-- the site owner arranged more for (someone who wrote in and paid) has its own number, kept in
-- private.auction_allowances and set only by the site owner from the admin page. Nothing is charged or
-- taken here: TapTurf takes no payment online; the arrangement is made by email.
--
-- New.
--   private.auction_allowances: one row per account that was given its own number. user_id, monthly (how
--     many auctions it may start in one India month, 0 to 500; null: back to the 2 everyone has), until
--     (the last India day the number holds; null: until it is changed), note (the site owner's own, at
--     most 200 characters: what was agreed), set_at. Row level security on, no policy, no grant.
--   private.auction_month_limit(p_user_id): integer
--     That account's number for this month: its own, while it holds, else 2.
--   public.auction_quota(p_key, p_user_id): jsonb
--     The live write key (private.live_key_ok), else {r: unavailable}. {r: ok, used, limit, next}: how
--     many auctions that account started this India month (one taken down still counts), its number, and
--     when the next month begins (server ms); {r: ok, own: true} for the site owner's own accounts, which
--     are not counted; {r: bad} for no account. The create page asks it, so nobody fills the form in to
--     be turned away at the end.
--   public.admin_auction_allowance(p_token, p_who): jsonb
--     The site owner only (public._caller_key, public._is_admin_key), else {error: forbidden}. p_who is
--     an auction's code (its organiser's account is meant) or a username. {r: ok, name, username, used,
--     limit, monthly, until, note}: the account's name and username, what it started this month, the
--     number that holds now, and its own number, last day and note when it has them. {r: none} when
--     p_who names nobody. Never an account id, a phone number or an email.
--   public.admin_auction_allowance_set(p_token, p_who, p_monthly, p_until, p_note): jsonb
--     The site owner only. Gives that account its own number (0 to 500; null: back to the 2 everyone
--     has), until a day (null: until changed), with a note. {r: ok}, {r: none}, {r: bad}.
--
-- Made again, one function: public.auction_create. Its body is the one in 20261217_auction_guardrails.sql
--   (md5 67e642e88f8637c0ce77f8a353796ced, equal to production on 8 Dec 2026) with the 7 days block
--   taken out and the month block put in its place, and the two names that block declares. Every other
--   line, limit and answer is as it was. The guard below refuses any other body. After this file its md5 is
--   955bc86a89084b77730898857761ced3.
--
-- Read and left as they are: private.auctions (user_id, created_at, code), public.usernames,
-- public.users (the name, for the admin's answer), private.auction_site_owner, private.auction_ms.
--
-- Read from production on 8 Dec 2026 before writing this: 7 auctions by 7 accounts, nobody with 2 in the
-- month, so nobody is turned away by the change the day it is applied.
--
-- No foreign key to public.users: on an account erasure, clear that account's private.auction_allowances
-- row by hand with its other rows.
--
-- To go back to 2 in 7 days: apply the auction_create of 20261217_auction_guardrails.sql again.
--
-- Additive: written without the three SQL keywords that take rows or objects away and without a
-- backslash. Safe to run again. The app works before this file: the create page finds no quota function
-- and says nothing of a number, and a third auction in 7 days is answered as before.
-- Test: scripts/sql-tests/auction_monthly.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
declare
  v_md5 text;
begin
  if to_regclass('private.auctions') is null or to_regprocedure('private.auction_site_owner(uuid)') is null
     or to_regprocedure('private.auction_ms(timestamptz)') is null
     or to_regprocedure('public.auction_create(text, text, text, uuid, jsonb, text)') is null then
    raise exception 'auction_monthly needs 20261216_auctions.sql and 20261217_auction_guardrails.sql first';
  end if;
  if to_regprocedure('public._caller_key(text)') is null or to_regprocedure('public._is_admin_key(text)') is null then
    raise exception 'auction_monthly: the admin key functions are not here';
  end if;
  select md5(p.prosrc) into v_md5 from pg_proc p
   where p.oid = 'public.auction_create(text, text, text, uuid, jsonb, text)'::regprocedure;
  if v_md5 not in ('67e642e88f8637c0ce77f8a353796ced', '955bc86a89084b77730898857761ced3') then
    raise exception 'auction_monthly: public.auction_create is not the body this file was written from (md5 %)', v_md5;
  end if;
end;
$$;

-- ── 1. An account's own number ─────────────────────────────

create table if not exists private.auction_allowances (
  user_id uuid primary key,
  monthly integer check (monthly is null or monthly between 0 and 500),
  until date,
  note text check (note is null or char_length(note) <= 200),
  set_at timestamptz not null default now()
);
alter table private.auction_allowances enable row level security;
revoke all on private.auction_allowances from public, anon, authenticated;
comment on table private.auction_allowances is 'How many auctions an account may start in one India month, for the accounts the site owner arranged more (or fewer) for. No row, a null monthly or a day past until: the 2 everyone has. Written only by public.admin_auction_allowance_set. No foreign key: clear an account''s row by hand on an erasure.';

create or replace function private.auction_month_limit(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select x.monthly from private.auction_allowances x
     where x.user_id = p_user_id and x.monthly is not null
       and (x.until is null or x.until >= (now() at time zone 'Asia/Kolkata')::date)), 2);
$$;
revoke all on function private.auction_month_limit(uuid) from public, anon, authenticated;

-- ── 2. Starting an auction ─────────────────────────────────

-- p_data: { name, settings, teams: [{name, short, color, owner, purse}] } as the route read it
-- (lib/auction/payload.ts readCreate). {r}: ok, taken (the code is in use: mint another),
-- month (this account started its number of auctions this India month; `next` is when the next month
-- begins, server ms, and `limit` is its number), limit (this network made too many), busy (site-wide),
-- bad, unavailable (a wrong key).
create or replace function public.auction_create(p_key text, p_code text, p_secret text, p_user_id uuid, p_data jsonb, p_ip_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_teams integer;
  v_month timestamp;
  v_limit integer;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$'
     or p_secret is null or p_secret !~ '^[0-9a-f]{64}$'
     or p_user_id is null
     or p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{32}$'
     or p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 20000
     or jsonb_typeof(p_data -> 'name') is distinct from 'string'
     or jsonb_typeof(p_data -> 'settings') is distinct from 'object'
     or jsonb_typeof(p_data -> 'teams') is distinct from 'array' then
    return jsonb_build_object('r', 'bad');
  end if;
  v_teams := jsonb_array_length(p_data -> 'teams');
  if v_teams < 2 or v_teams > 16 or not private.auction_settings_ok(p_data -> 'settings') then
    return jsonb_build_object('r', 'bad');
  end if;
  if exists (select 1 from private.auctions a where a.code = p_code) then
    return jsonb_build_object('r', 'taken');
  end if;

  -- One account starts at most 2 auctions in one month of India's calendar (private.auction_month_limit: more
  -- for an account the site owner arranged it for); one taken down still counts. The next may be started
  -- when the next month begins. The site owner's own accounts are not counted.
  if not private.auction_site_owner(p_user_id) then
    v_month := date_trunc('month', now() at time zone 'Asia/Kolkata');
    v_limit := private.auction_month_limit(p_user_id);
    if (select count(*) from private.auctions a
         where a.user_id = p_user_id and a.created_at >= (v_month at time zone 'Asia/Kolkata')) >= v_limit then
      return jsonb_build_object('r', 'month', 'next', private.auction_ms((v_month + interval '1 month') at time zone 'Asia/Kolkata'), 'limit', v_limit);
    end if;
  end if;

  -- The network hashes are for these limits only: older ones are cleared here too.
  perform private.auction_hashes_clear();
  if (select count(*) from (select 1 from private.auctions a where a.ip_hash = p_ip_hash and a.created_at > now() - interval '24 hours' limit 20) x) >= 20
     or (select count(*) from (select 1 from private.auctions a where a.ip_hash = p_ip_hash and a.created_at > now() - interval '1 hour' limit 5) x) >= 5 then
    return jsonb_build_object('r', 'limit');
  end if;
  if (select count(*) from (select 1 from private.auctions a where a.created_at > now() - interval '1 hour' limit 60) x) >= 60 then
    return jsonb_build_object('r', 'busy');
  end if;

  begin
    insert into private.auctions (code, secret_hashes, name, settings, user_id, ip_hash)
    values (p_code, array[sha256(convert_to(p_secret, 'UTF8'))], p_data ->> 'name', p_data -> 'settings', p_user_id, p_ip_hash);
    insert into private.auction_teams (code, id, name, short, color, owner, purse, token)
    select p_code, x.n::smallint, x.t ->> 'name', nullif(x.t ->> 'short', ''), coalesce(nullif(x.t ->> 'color', ''), '#00a699'), nullif(x.t ->> 'owner', ''),
           coalesce((x.t ->> 'purse')::bigint, (p_data -> 'settings' ->> 'purse')::bigint), replace(gen_random_uuid()::text, '-', '')
      from jsonb_array_elements(p_data -> 'teams') with ordinality as x (t, n);
  exception when others then
    return jsonb_build_object('r', 'bad');
  end;
  return jsonb_build_object('r', 'ok', 'rev', 1);
end;
$$;
revoke all on function public.auction_create(text, text, text, uuid, jsonb, text) from public;
grant execute on function public.auction_create(text, text, text, uuid, jsonb, text) to anon, authenticated;

-- ── 3. What an account has left ────────────────────────────

create or replace function public.auction_quota(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month timestamp := date_trunc('month', now() at time zone 'Asia/Kolkata');
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  if private.auction_site_owner(p_user_id) then
    return jsonb_build_object('r', 'ok', 'own', true);
  end if;
  return jsonb_build_object(
    'r', 'ok',
    'used', (select count(*) from private.auctions a where a.user_id = p_user_id and a.created_at >= (v_month at time zone 'Asia/Kolkata')),
    'limit', private.auction_month_limit(p_user_id),
    'next', private.auction_ms((v_month + interval '1 month') at time zone 'Asia/Kolkata'));
end;
$$;
revoke all on function public.auction_quota(text, uuid) from public, anon, authenticated;
grant execute on function public.auction_quota(text, uuid) to anon;
comment on function public.auction_quota(text, uuid) is 'Server key only (the live write key): how many auctions an account started this India month, how many it may, and when the next month begins. The site owner''s own accounts are not counted.';

-- ── 4. The site owner sets an account's number ─────────────

-- The account p_who means: an auction's organiser (by the auction's code) or a username's account.
create or replace function private.auction_allowance_who(p_who text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_who ~ '^[a-z0-9]{12}$' and exists (select 1 from private.auctions a where a.code = p_who)
      then (select a.user_id from private.auctions a where a.code = p_who)
    else (select n.user_id from public.usernames n where n.username = lower(ltrim(btrim(coalesce(p_who, '')), '@')))
  end;
$$;
revoke all on function private.auction_allowance_who(text) from public, anon, authenticated;

create or replace function public.admin_auction_allowance(p_token text, p_who text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  k text := public._caller_key(p_token);
  v_user uuid;
  v_month timestamp := date_trunc('month', now() at time zone 'Asia/Kolkata');
  x private.auction_allowances;
begin
  if k is null or not coalesce(public._is_admin_key(k), false) then
    return jsonb_build_object('error', 'forbidden');
  end if;
  v_user := private.auction_allowance_who(p_who);
  if v_user is null then
    return jsonb_build_object('r', 'none');
  end if;
  select * into x from private.auction_allowances y where y.user_id = v_user;
  return jsonb_build_object(
    'r', 'ok',
    'name', (select left(coalesce(u.name, ''), 60) from public.users u where u.id = v_user),
    'username', (select n.username from public.usernames n where n.user_id = v_user),
    'used', (select count(*) from private.auctions a where a.user_id = v_user and a.created_at >= (v_month at time zone 'Asia/Kolkata')),
    'limit', private.auction_month_limit(v_user),
    'own', private.auction_site_owner(v_user),
    'monthly', x.monthly,
    'until', to_char(x.until, 'YYYY-MM-DD'),
    'note', x.note);
end;
$$;
revoke all on function public.admin_auction_allowance(text, text) from public;
grant execute on function public.admin_auction_allowance(text, text) to anon, authenticated;
comment on function public.admin_auction_allowance(text, text) is 'The site owner only: how many auctions an account (an auction''s organiser by its code, or a username) started this India month and how many it may, with its own number, last day and note when it has them. Never an account id, a number or an email.';

create or replace function public.admin_auction_allowance_set(p_token text, p_who text, p_monthly integer, p_until date, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text := public._caller_key(p_token);
  v_user uuid;
begin
  if k is null or not coalesce(public._is_admin_key(k), false) then
    return jsonb_build_object('error', 'forbidden');
  end if;
  if (p_monthly is not null and (p_monthly < 0 or p_monthly > 500)) or (p_note is not null and char_length(p_note) > 200) then
    return jsonb_build_object('r', 'bad');
  end if;
  v_user := private.auction_allowance_who(p_who);
  if v_user is null then
    return jsonb_build_object('r', 'none');
  end if;
  insert into private.auction_allowances as x (user_id, monthly, until, note, set_at)
  values (v_user, p_monthly, case when p_monthly is null then null else p_until end, nullif(btrim(coalesce(p_note, '')), ''), now())
  on conflict (user_id) do update
    set monthly = excluded.monthly, until = excluded.until, note = excluded.note, set_at = now();
  return jsonb_build_object('r', 'ok');
end;
$$;
revoke all on function public.admin_auction_allowance_set(text, text, integer, date, text) from public;
grant execute on function public.admin_auction_allowance_set(text, text, integer, date, text) to anon, authenticated;
comment on function public.admin_auction_allowance_set(text, text, integer, date, text) is 'The site owner only: gives an account its own number of auctions a month (0 to 500; null: back to the 2 everyone has), until a day or until changed, with a note of what was agreed.';
