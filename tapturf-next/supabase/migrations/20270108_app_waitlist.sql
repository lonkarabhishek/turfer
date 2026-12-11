set local lock_timeout = '5s';

-- The TapTurf app's waitlist (the site owner, 11 Dec 2026: "an exceptionally
-- beautiful, premium mobile app coming-soon page for TapTurf at /app ...
-- Make joining the waitlist ridiculously simple ... Prevent duplicate
-- registrations and abuse ... Do not send launch notifications automatically
-- until explicitly triggered by an authorised admin").
--
-- Additive and safe to run twice. Replaced: none. The app works before this
-- file: the routes find no function, the page says the list is not open yet
-- and offers the email, the announcement stays hidden and the admin section
-- says it is not set up.
--
-- Tables (schema private, RLS on, no policy, no grant to anyone; only the
-- functions below touch them; no foreign key):
--   private.app_waitlist           one row per person on the list. A guest
--     row is the name and email typed and the platform picked. An account
--     row is the account id and the platform (its name and address are read
--     from the account when needed, never copied). Each row has its own
--     referral code, the row that referred it, where it came from (the
--     placement tapped, the referrer class, utm values), when the person
--     agreed to launch emails, a token for the stop link and when they
--     stopped. No network address, no device tag.
--   private.app_waitlist_sends     one row per person per platform once a
--     launch email was claimed for them: claimed, sent, failed or skipped.
--   private.app_waitlist_settings  the admin's switches: announce (the
--     site-wide announcement), counter_min (the list's size is public only
--     from this many), founding_until (joining before it is a Founding
--     Player; null while open), send_daily_max, ios_url and android_url
--     (the store links, null until the app is out).
--   private.app_waitlist_funnel    counts per India day and step (view,
--     cta, start, share, copy, announce_click, announce_close). Counts
--     only, nothing about who.
-- On an account erasure, clear its private.app_waitlist row (user_id) and
-- that row's private.app_waitlist_sends rows by hand with its other rows.
-- A guest who asks for theirs to be removed: clear the row by its email.
--
-- 1. For everyone (server key only, private.account_key_ok, the route is
--    the only caller; granted to anon as listing_request_add is):
--      public.app_waitlist_join(p_key, p_user_id, p_name, p_email,
--        p_platform, p_ref, p_via, p_source, p_utm): {r: ok, code, founding,
--        account} for a new row and for one already there (kept once: by
--        account, or by address; an account whose confirmed address was
--        typed as a guest before takes that row over). An account's second
--        join changes its platform. {r: bad}, {r: capped} (2000 new rows an
--        India day) or {r: unavailable}.
--      public.app_waitlist_mine(p_key, p_user_id, p_code): {r: ok, joined,
--        code, platform, founding, account, referred} for the account, or
--        for a guest by the code their device kept.
--      public.app_waitlist_state(p_key): {announce, count (null under
--        counter_min), founding_open, ios_url, android_url, players, games,
--        auctions}: what the page and the announcement show. Counts only.
--      public.app_waitlist_count(p_key, p_step): one more for today's step.
--      public.app_waitlist_off(p_key, p_token, p_apply): the stop link.
--        {r: ok, off} or {r: gone}.
--      public.app_founding(p_key, p_user_id): whether that account is a
--        Founding Player (on the list, joined before founding_until).
--
-- 2. The admin's "App waitlist" (the site owner only: public._is_site_owner,
--    anything but a plain yes is refused with 42501):
--      public.admin_app_waitlist(p_firebase_token): totals, the last 30
--        India days, platforms, accounts and guests, sources, utm values,
--        placements, referrals, the funnel, launch email status, settings.
--      public.admin_app_waitlist_rows(p_firebase_token, p_q, p_limit,
--        p_offset): the people, newest first, searchable, 500 at most a call.
--      public.admin_app_waitlist_set(p_firebase_token, p_name, p_value):
--        one setting. bad or ok.
--      public.admin_app_waitlist_send_claim(p_firebase_token, p_platform,
--        p_limit, p_retry): hands the route the next people to email for
--        that platform (25 at most a call, never past send_daily_max in one
--        India day, only with that platform's store link set), marks them
--        claimed, and writes each account one in-app notice (app_launch).
--        Nothing in this file sends an email or schedules anything: an
--        email goes only when the site owner presses Send in the admin.
--      public.admin_app_waitlist_send_done(p_firebase_token, p_platform,
--        p_sent, p_failed): what became of the claimed ones.

create table if not exists private.app_waitlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  name text check (name is null or char_length(name) between 2 and 60),
  email text check (email is null or (char_length(email) between 6 and 254 and email = lower(email))),
  platform text not null check (platform in ('ios', 'android', 'both')),
  code text not null check (code ~ '^[0-9a-f]{10}$'),
  ref_by uuid,
  via text check (via is null or via ~ '^[a-z0-9_-]{1,24}$'),
  source text check (source is null or source ~ '^[a-z0-9_.-]{1,40}$'),
  utm_source text check (utm_source is null or utm_source ~ '^[a-z0-9_.-]{1,40}$'),
  utm_medium text check (utm_medium is null or utm_medium ~ '^[a-z0-9_.-]{1,40}$'),
  utm_campaign text check (utm_campaign is null or utm_campaign ~ '^[a-z0-9_.-]{1,40}$'),
  consent_at timestamptz not null default now(),
  off_token text not null check (off_token ~ '^[0-9a-f]{64}$'),
  off_at timestamptz,
  created_at timestamptz not null default now(),
  check (user_id is not null or (email is not null and name is not null))
);

create unique index if not exists app_waitlist_user_idx on private.app_waitlist (user_id) where user_id is not null;
create unique index if not exists app_waitlist_email_idx on private.app_waitlist (email) where email is not null;
create unique index if not exists app_waitlist_code_idx on private.app_waitlist (code);
create unique index if not exists app_waitlist_off_idx on private.app_waitlist (off_token);
create index if not exists app_waitlist_created_idx on private.app_waitlist (created_at desc);
create index if not exists app_waitlist_ref_idx on private.app_waitlist (ref_by) where ref_by is not null;

create table if not exists private.app_waitlist_sends (
  waitlist_id uuid not null,
  platform text not null check (platform in ('ios', 'android')),
  state text not null check (state in ('claimed', 'sent', 'failed', 'skipped')),
  note text check (note is null or char_length(note) <= 40),
  at timestamptz not null default now(),
  primary key (waitlist_id, platform)
);

create index if not exists app_waitlist_sends_at_idx on private.app_waitlist_sends (at desc);

create table if not exists private.app_waitlist_settings (
  name text primary key check (name in ('announce', 'counter_min', 'founding_until', 'send_daily_max', 'ios_url', 'android_url')),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists private.app_waitlist_funnel (
  day date not null,
  step text not null check (step in ('view', 'cta', 'start', 'share', 'copy', 'announce_click', 'announce_close')),
  n bigint not null default 0 check (n >= 0),
  primary key (day, step)
);

alter table private.app_waitlist enable row level security;
alter table private.app_waitlist_sends enable row level security;
alter table private.app_waitlist_settings enable row level security;
alter table private.app_waitlist_funnel enable row level security;
revoke all on private.app_waitlist from public, anon, authenticated;
revoke all on private.app_waitlist_sends from public, anon, authenticated;
revoke all on private.app_waitlist_settings from public, anon, authenticated;
revoke all on private.app_waitlist_funnel from public, anon, authenticated;
comment on table private.app_waitlist is 'The TapTurf app''s waitlist: one row per person (an account id, or the name and email a guest typed), the platform, a referral code, where they came from, when they agreed to launch emails and when they stopped. No network address or device tag. Written only by the app_waitlist functions. 20270108_app_waitlist.sql';
comment on table private.app_waitlist_sends is 'The app''s launch emails: one row per person per platform once claimed by the site owner''s Send (claimed, sent, failed, skipped). 20270108_app_waitlist.sql';
comment on table private.app_waitlist_settings is 'The app waitlist''s switches, set by the site owner in the admin. 20270108_app_waitlist.sql';
comment on table private.app_waitlist_funnel is 'Counts per India day of steps on the app''s page and its announcement. Counts only. 20270108_app_waitlist.sql';

insert into private.app_waitlist_settings (name, value) values
  ('announce', 'true'::jsonb),
  ('counter_min', '100'::jsonb),
  ('founding_until', 'null'::jsonb),
  ('send_daily_max', '60'::jsonb),
  ('ios_url', 'null'::jsonb),
  ('android_url', 'null'::jsonb)
on conflict (name) do nothing;

-- One setting's value, or null.
create or replace function private.app_waitlist_setting(p_name text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select s.value from private.app_waitlist_settings s where s.name = p_name
$$;

revoke all on function private.app_waitlist_setting(text) from public, anon, authenticated;

-- Whether a row made at p_at is a Founding Player's: before the close, or while it is open.
create or replace function private.app_waitlist_founding(p_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case
           when jsonb_typeof(private.app_waitlist_setting('founding_until')) = 'string'
             then p_at < (private.app_waitlist_setting('founding_until') #>> '{}')::timestamptz
           else true
         end
$$;

revoke all on function private.app_waitlist_founding(timestamptz) from public, anon, authenticated;

-- A short label as the route sends it (a placement, a source, a utm value), or null.
create or replace function private.app_waitlist_label(p_text text, p_max integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_text is not null and char_length(p_text) between 1 and p_max and p_text ~ '^[a-z0-9_.-]+$' then p_text end
$$;

revoke all on function private.app_waitlist_label(text, integer) from public, anon, authenticated;

create or replace function public.app_waitlist_join(
  p_key text,
  p_user_id uuid default null,
  p_name text default null,
  p_email text default null,
  p_platform text default null,
  p_ref text default null,
  p_via text default null,
  p_source text default null,
  p_utm jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- New rows kept in one India day.
  max_day constant integer := 2000;
  v_t_today timestamptz := ((now() at time zone 'Asia/Kolkata')::date)::timestamp at time zone 'Asia/Kolkata';
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := btrim(coalesce(p_name, ''));
  v_row private.app_waitlist;
  v_ref uuid;
  v_addr text;
  v_code text;
  v_try integer := 0;
begin
  -- Anything but a plain yes is refused (a key check that answers null is no yes).
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_platform is null or p_platform not in ('ios', 'android', 'both') then
    return jsonb_build_object('r', 'bad');
  end if;

  if p_user_id is not null then
    if not exists (select 1 from public.users u where u.id = p_user_id) then
      return jsonb_build_object('r', 'bad');
    end if;
    select * into v_row from private.app_waitlist w where w.user_id = p_user_id;
    if found then
      -- Already on the list: the platform is theirs to change.
      if v_row.platform is distinct from p_platform then
        update private.app_waitlist w set platform = p_platform where w.id = v_row.id;
      end if;
      return jsonb_build_object('r', 'ok', 'code', v_row.code, 'founding', private.app_waitlist_founding(v_row.created_at), 'account', true, 'again', true);
    end if;
    -- The same person joined as a guest before, with the address their account has confirmed: that row becomes the account's.
    v_addr := lower(private.email_address(p_user_id));
    if v_addr is not null then
      select * into v_row from private.app_waitlist w where w.email = v_addr and w.user_id is null;
      if found then
        update private.app_waitlist w set user_id = p_user_id, platform = p_platform where w.id = v_row.id;
        return jsonb_build_object('r', 'ok', 'code', v_row.code, 'founding', private.app_waitlist_founding(v_row.created_at), 'account', true, 'again', true);
      end if;
    end if;
  else
    if char_length(v_name) < 2 or char_length(v_name) > 60
       or v_name ~ '[[:cntrl:][:digit:]<>@/:;"]' or position('  ' in v_name) > 0
       or char_length(v_email) < 6 or char_length(v_email) > 254
       or v_email !~ '^[^@[:space:]<>,;"]+@[^@[:space:]<>,;"]+[.][^@[:space:]<>,;"]+$' then
      return jsonb_build_object('r', 'bad');
    end if;
    select * into v_row from private.app_waitlist w where w.email = v_email;
    if found then
      -- Kept once. The answer is the one a new row gets, so nobody learns from it whether an address is on the list.
      return jsonb_build_object('r', 'ok', 'code', v_row.code, 'founding', private.app_waitlist_founding(v_row.created_at), 'account', false);
    end if;
  end if;

  if (select count(*) from private.app_waitlist w where w.created_at >= v_t_today) >= max_day then
    return jsonb_build_object('r', 'capped');
  end if;

  if p_ref is not null and p_ref ~ '^[0-9a-f]{10}$' then
    select w.id into v_ref from private.app_waitlist w where w.code = p_ref;
  end if;

  loop
    v_try := v_try + 1;
    v_code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
    exit when not exists (select 1 from private.app_waitlist w where w.code = v_code) or v_try >= 5;
  end loop;

  begin
    insert into private.app_waitlist (user_id, name, email, platform, code, ref_by, via, source, utm_source, utm_medium, utm_campaign, off_token)
    values (
      p_user_id,
      case when p_user_id is null then v_name end,
      case when p_user_id is null then v_email end,
      p_platform,
      v_code,
      v_ref,
      private.app_waitlist_label(p_via, 24),
      private.app_waitlist_label(p_source, 40),
      private.app_waitlist_label(p_utm ->> 'source', 40),
      private.app_waitlist_label(p_utm ->> 'medium', 40),
      private.app_waitlist_label(p_utm ->> 'campaign', 40),
      replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
    )
    returning * into v_row;
  exception when unique_violation then
    -- Two sends at once for the same person: the first one stands.
    select * into v_row from private.app_waitlist w
     where (p_user_id is not null and w.user_id = p_user_id) or (p_user_id is null and w.email = v_email);
    if not found then
      return jsonb_build_object('r', 'unavailable');
    end if;
  end;
  return jsonb_build_object('r', 'ok', 'code', v_row.code, 'founding', private.app_waitlist_founding(v_row.created_at), 'account', v_row.user_id is not null);
end;
$$;

revoke all on function public.app_waitlist_join(text, uuid, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
-- The route's server calls it with the app's anon key and the server key (p_key), as listing_request_add; the key is the gate.
grant execute on function public.app_waitlist_join(text, uuid, text, text, text, text, text, text, jsonb) to anon;
comment on function public.app_waitlist_join(text, uuid, text, text, text, text, text, text, jsonb) is 'Server key only: puts an account, or a guest''s name and email, on the app''s waitlist with a platform. Kept once per account or address. ok (with the row''s referral code), bad, capped (2000 new rows an India day) or unavailable. Sends nothing.';

create or replace function public.app_waitlist_mine(p_key text, p_user_id uuid default null, p_code text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_row private.app_waitlist;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is not null then
    select * into v_row from private.app_waitlist w where w.user_id = p_user_id;
  elsif p_code is not null and p_code ~ '^[0-9a-f]{10}$' then
    select * into v_row from private.app_waitlist w where w.code = p_code;
  end if;
  if v_row.id is null then
    return jsonb_build_object('r', 'ok', 'joined', false);
  end if;
  return jsonb_build_object(
    'r', 'ok', 'joined', true, 'code', v_row.code, 'platform', v_row.platform,
    'founding', private.app_waitlist_founding(v_row.created_at),
    'account', v_row.user_id is not null,
    'referred', (select count(*) from private.app_waitlist w where w.ref_by = v_row.id));
end;
$$;

revoke all on function public.app_waitlist_mine(text, uuid, text) from public, anon, authenticated;
grant execute on function public.app_waitlist_mine(text, uuid, text) to anon;
comment on function public.app_waitlist_mine(text, uuid, text) is 'Server key only: whether an account (or the holder of a referral code) is on the app''s waitlist, with its code, platform, Founding Player state and how many joined with its link. A count, never who.';

create or replace function public.app_waitlist_state(p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_min integer := 100;
  v_n bigint;
  v_until jsonb := private.app_waitlist_setting('founding_until');
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if jsonb_typeof(private.app_waitlist_setting('counter_min')) = 'number' then
    v_min := (private.app_waitlist_setting('counter_min') #>> '{}')::integer;
  end if;
  select count(*) into v_n from private.app_waitlist;
  return jsonb_build_object(
    'r', 'ok',
    'announce', private.app_waitlist_setting('announce') = 'true'::jsonb,
    -- The list's size is public only once it reaches the admin's threshold.
    'count', case when v_n >= greatest(v_min, 1) then v_n end,
    'founding_open', not (jsonb_typeof(v_until) = 'string' and (v_until #>> '{}')::timestamptz <= now()),
    'ios_url', private.app_waitlist_setting('ios_url'),
    'android_url', private.app_waitlist_setting('android_url'),
    'players', (select count(*) from public.users),
    'games', (select count(*) from public.games g where g.removed_at is null and g.status <> 'cancelled'),
    'auctions', (select count(*) from private.auctions a where a.status in ('live', 'done')));
end;
$$;

revoke all on function public.app_waitlist_state(text) from public, anon, authenticated;
grant execute on function public.app_waitlist_state(text) to anon;
comment on function public.app_waitlist_state(text) is 'Server key only: what the app''s page and its announcement show. The switches, the store links, and counts (accounts, games hosted, auctions run; the waitlist''s size only from the admin''s threshold). Counts only.';

create or replace function public.app_waitlist_count(p_key text, p_step text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- One step counted in one India day at most.
  max_day constant bigint := 500000;
  v_day date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_step is null or p_step not in ('view', 'cta', 'start', 'share', 'copy', 'announce_click', 'announce_close') then
    return jsonb_build_object('r', 'bad');
  end if;
  insert into private.app_waitlist_funnel as f (day, step, n) values (v_day, p_step, 1)
  on conflict (day, step) do update set n = f.n + 1 where f.n < max_day;
  return jsonb_build_object('r', 'ok');
end;
$$;

revoke all on function public.app_waitlist_count(text, text) from public, anon, authenticated;
grant execute on function public.app_waitlist_count(text, text) to anon;
comment on function public.app_waitlist_count(text, text) is 'Server key only: one more for today''s count of a step on the app''s page or its announcement. Counts only, nothing about who.';

create or replace function public.app_waitlist_off(p_key text, p_token text, p_apply boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.app_waitlist;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('r', 'gone');
  end if;
  select * into v_row from private.app_waitlist w where w.off_token = p_token;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  if p_apply is true and v_row.off_at is null then
    update private.app_waitlist w set off_at = now() where w.id = v_row.id;
    return jsonb_build_object('r', 'ok', 'off', true);
  end if;
  return jsonb_build_object('r', 'ok', 'off', v_row.off_at is not null);
end;
$$;

revoke all on function public.app_waitlist_off(text, text, boolean) from public, anon, authenticated;
grant execute on function public.app_waitlist_off(text, text, boolean) to anon;
comment on function public.app_waitlist_off(text, text, boolean) is 'Server key only: the stop link of an app launch email. With p_apply, that person gets no launch email from then on. ok or gone.';

create or replace function public.app_founding(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  return jsonb_build_object('r', 'ok', 'founding', coalesce((
    select private.app_waitlist_founding(w.created_at) from private.app_waitlist w where w.user_id = p_user_id), false));
end;
$$;

revoke all on function public.app_founding(text, uuid) from public, anon, authenticated;
grant execute on function public.app_founding(text, uuid) to anon;
comment on function public.app_founding(text, uuid) is 'Server key only: whether an account is a Founding Player (on the app''s waitlist, joined before the close). A yes or no.';

-- The admin's totals. Every part is a count or a label, but for the referrers' names.
create or replace function public.admin_app_waitlist(p_firebase_token text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_t_today timestamptz := ((now() at time zone 'Asia/Kolkata')::date)::timestamp at time zone 'Asia/Kolkata';
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'total', (select count(*) from private.app_waitlist),
    'today', (select count(*) from private.app_waitlist w where w.created_at >= v_t_today),
    'd7', (select count(*) from private.app_waitlist w where w.created_at >= v_t_today - interval '6 days'),
    'd30', (select count(*) from private.app_waitlist w where w.created_at >= v_t_today - interval '29 days'),
    'accounts', (select count(*) from private.app_waitlist w where w.user_id is not null),
    'guests', (select count(*) from private.app_waitlist w where w.user_id is null),
    'stopped', (select count(*) from private.app_waitlist w where w.off_at is not null),
    'founding', (select count(*) from private.app_waitlist w where w.user_id is not null and private.app_waitlist_founding(w.created_at)),
    'referred', (select count(*) from private.app_waitlist w where w.ref_by is not null),
    'platforms', (select jsonb_build_object(
        'ios', count(*) filter (where w.platform = 'ios'),
        'android', count(*) filter (where w.platform = 'android'),
        'both', count(*) filter (where w.platform = 'both')) from private.app_waitlist w),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'n', coalesce(c.n, 0), 'accounts', coalesce(c.accounts, 0)) order by d.day)
        from (select (v_today - g)::date as day from generate_series(0, 29) g) d
        left join (select (w.created_at at time zone 'Asia/Kolkata')::date as day, count(*) as n, count(*) filter (where w.user_id is not null) as accounts
                     from private.app_waitlist w where w.created_at >= v_t_today - interval '29 days' group by 1) c on c.day = d.day), '[]'::jsonb),
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object('k', x.k, 'n', x.n) order by x.n desc, x.k)
        from (select coalesce(w.source, 'unknown') as k, count(*) as n from private.app_waitlist w group by 1 order by 2 desc, 1 limit 12) x), '[]'::jsonb),
    'placements', coalesce((
      select jsonb_agg(jsonb_build_object('k', x.k, 'n', x.n) order by x.n desc, x.k)
        from (select coalesce(w.via, 'page') as k, count(*) as n from private.app_waitlist w group by 1 order by 2 desc, 1 limit 12) x), '[]'::jsonb),
    'utm', coalesce((
      select jsonb_agg(jsonb_build_object('source', x.s, 'medium', x.m, 'campaign', x.c, 'n', x.n) order by x.n desc, x.s, x.m, x.c)
        from (select w.utm_source as s, w.utm_medium as m, w.utm_campaign as c, count(*) as n from private.app_waitlist w
               where w.utm_source is not null or w.utm_medium is not null or w.utm_campaign is not null
               group by 1, 2, 3 order by 4 desc, 1, 2, 3 limit 12) x), '[]'::jsonb),
    'referrers', coalesce((
      select jsonb_agg(jsonb_build_object('code', x.code, 'name', x.name, 'n', x.n) order by x.n desc, x.code)
        from (select r.code, coalesce(r.name, (select u.name::text from public.users u where u.id = r.user_id)) as name, count(*) as n
                from private.app_waitlist w join private.app_waitlist r on r.id = w.ref_by
               group by r.id, r.code, r.name, r.user_id order by 3 desc, 1 limit 10) x), '[]'::jsonb),
    'funnel', (select jsonb_build_object(
        'd7', coalesce((select jsonb_object_agg(x.step, x.n) from (select f.step, sum(f.n) as n from private.app_waitlist_funnel f where f.day >= v_today - 6 group by 1) x), '{}'::jsonb),
        'd30', coalesce((select jsonb_object_agg(x.step, x.n) from (select f.step, sum(f.n) as n from private.app_waitlist_funnel f where f.day >= v_today - 29 group by 1) x), '{}'::jsonb),
        'all', coalesce((select jsonb_object_agg(x.step, x.n) from (select f.step, sum(f.n) as n from private.app_waitlist_funnel f group by 1) x), '{}'::jsonb))),
    'sends', (select jsonb_object_agg(p.platform, jsonb_build_object(
        'wants', (select count(*) from private.app_waitlist w where w.platform in (p.platform, 'both')),
        'waiting', (select count(*) from private.app_waitlist w where w.platform in (p.platform, 'both') and w.off_at is null
                      and not exists (select 1 from private.app_waitlist_sends s where s.waitlist_id = w.id and s.platform = p.platform)),
        'claimed', (select count(*) from private.app_waitlist_sends s where s.platform = p.platform and s.state = 'claimed'),
        'sent', (select count(*) from private.app_waitlist_sends s where s.platform = p.platform and s.state = 'sent'),
        'failed', (select count(*) from private.app_waitlist_sends s where s.platform = p.platform and s.state = 'failed'),
        'skipped', (select count(*) from private.app_waitlist_sends s where s.platform = p.platform and s.state = 'skipped'),
        'last', (select max(s.at) from private.app_waitlist_sends s where s.platform = p.platform and s.state = 'sent')))
      from (values ('ios'), ('android')) p(platform)),
    'sent_today', (select count(*) from private.app_waitlist_sends s where s.state in ('claimed', 'sent') and s.at >= v_t_today),
    'settings', (select jsonb_object_agg(s.name, s.value) from private.app_waitlist_settings s));
end;
$$;

revoke all on function public.admin_app_waitlist(text) from public, anon, authenticated;
-- As public.admin_listing_requests: callable with the app's keys; the site owner check inside is the gate.
grant execute on function public.admin_app_waitlist(text) to anon, authenticated;
comment on function public.admin_app_waitlist(text) is 'Site owner only: the app waitlist''s totals, last 30 India days, platforms, accounts and guests, sources, utm values, placements, referrals, funnel counts, launch email status and settings.';

create or replace function public.admin_app_waitlist_rows(p_firebase_token text default null, p_q text default null, p_limit integer default 50, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 500);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_q text := nullif(lower(btrim(coalesce(p_q, ''))), '');
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_q is not null then
    v_q := left(v_q, 80);
  end if;
  return (
    with people as (
      select w.id, w.created_at, w.platform, w.code, w.ref_by, w.via, w.source, w.utm_source, w.utm_medium, w.utm_campaign,
             w.off_at, w.user_id,
             coalesce(w.name, u.name::text) as name,
             coalesce(w.email, lower(btrim(u.email::text))) as email,
             (select n.username::text from public.usernames n where n.user_id = w.user_id) as username
        from private.app_waitlist w
        left join public.users u on u.id = w.user_id
    ), hits as (
      select p.* from people p
       where v_q is null
          or position(v_q in lower(coalesce(p.name, ''))) > 0
          or position(v_q in coalesce(p.email, '')) > 0
          or position(v_q in lower(coalesce(p.username, ''))) > 0
          or p.code = v_q
    )
    select jsonb_build_object(
      'total', (select count(*) from hits),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', x.id, 'at', x.created_at, 'name', x.name, 'email', x.email, 'username', x.username,
                 'account', x.user_id is not null, 'platform', x.platform, 'code', x.code,
                 'via', x.via, 'source', x.source, 'utm_source', x.utm_source, 'utm_medium', x.utm_medium, 'utm_campaign', x.utm_campaign,
                 'ref', (select r.code from private.app_waitlist r where r.id = x.ref_by),
                 'referred', (select count(*) from private.app_waitlist r where r.ref_by = x.id),
                 'founding', x.user_id is not null and private.app_waitlist_founding(x.created_at),
                 'stopped', x.off_at is not null,
                 'ios', (select s.state from private.app_waitlist_sends s where s.waitlist_id = x.id and s.platform = 'ios'),
                 'android', (select s.state from private.app_waitlist_sends s where s.waitlist_id = x.id and s.platform = 'android'))
                 order by x.created_at desc, x.id)
          from (select h.* from hits h order by h.created_at desc, h.id limit v_limit offset v_offset) x), '[]'::jsonb)));
end;
$$;

revoke all on function public.admin_app_waitlist_rows(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.admin_app_waitlist_rows(text, text, integer, integer) to anon, authenticated;
comment on function public.admin_app_waitlist_rows(text, text, integer, integer) is 'Site owner only: the people on the app''s waitlist, newest first, searchable by name, email, username or code, 500 at most a call.';

create or replace function public.admin_app_waitlist_set(p_firebase_token text, p_name text, p_value jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean := false;
  v_text text;
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_name is null or p_value is null then
    return 'bad';
  end if;
  if p_name = 'announce' then
    v_ok := jsonb_typeof(p_value) = 'boolean';
  elsif p_name = 'counter_min' then
    v_ok := jsonb_typeof(p_value) = 'number' and (p_value #>> '{}') ~ '^[0-9]{1,7}$' and (p_value #>> '{}')::integer >= 1;
  elsif p_name = 'send_daily_max' then
    v_ok := jsonb_typeof(p_value) = 'number' and (p_value #>> '{}') ~ '^[0-9]{1,2}$' and (p_value #>> '{}')::integer <= 90;
  elsif p_name = 'founding_until' then
    if jsonb_typeof(p_value) = 'null' then
      v_ok := true;
    elsif jsonb_typeof(p_value) = 'string' then
      begin
        v_ok := (p_value #>> '{}')::timestamptz is not null;
      exception when others then
        v_ok := false;
      end;
    end if;
  elsif p_name in ('ios_url', 'android_url') then
    if jsonb_typeof(p_value) = 'null' then
      v_ok := true;
    elsif jsonb_typeof(p_value) = 'string' then
      v_text := p_value #>> '{}';
      -- Only the two stores' own pages: nothing else is ever linked or emailed as "the app".
      v_ok := char_length(v_text) <= 200 and v_text !~ '[[:space:][:cntrl:]<>"]'
          and ((p_name = 'ios_url' and v_text ~ '^https://apps[.]apple[.]com/[a-zA-Z0-9/._?=&%-]+$')
            or (p_name = 'android_url' and v_text ~ '^https://play[.]google[.]com/store/apps/details[?]id=[a-zA-Z0-9._]+$'));
    end if;
  end if;
  if not v_ok then
    return 'bad';
  end if;
  insert into private.app_waitlist_settings as s (name, value, updated_at) values (p_name, p_value, now())
  on conflict (name) do update set value = excluded.value, updated_at = now();
  return 'ok';
end;
$$;

revoke all on function public.admin_app_waitlist_set(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.admin_app_waitlist_set(text, text, jsonb) to anon, authenticated;
comment on function public.admin_app_waitlist_set(text, text, jsonb) is 'Site owner only: one app waitlist setting (announce, counter_min, founding_until, send_daily_max, ios_url, android_url). bad or ok.';

create or replace function public.admin_app_waitlist_send_claim(p_firebase_token text, p_platform text, p_limit integer default 20, p_retry boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t_today timestamptz := ((now() at time zone 'Asia/Kolkata')::date)::timestamp at time zone 'Asia/Kolkata';
  v_max integer := 60;
  v_used bigint;
  v_room integer;
  v_url text;
  v_store text;
  v_out jsonb := '[]'::jsonb;
  v_addr text;
  v_name text;
  r record;
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_platform is null or p_platform not in ('ios', 'android') then
    return jsonb_build_object('r', 'bad');
  end if;
  v_url := private.app_waitlist_setting(p_platform || '_url') #>> '{}';
  if v_url is null then
    -- No store link, no launch: nothing is claimed.
    return jsonb_build_object('r', 'no_url');
  end if;
  v_store := case when p_platform = 'ios' then 'the App Store' else 'Google Play' end;
  if jsonb_typeof(private.app_waitlist_setting('send_daily_max')) = 'number' then
    v_max := (private.app_waitlist_setting('send_daily_max') #>> '{}')::integer;
  end if;
  if p_retry is true then
    -- A failed one may be tried again, and one claimed over an hour ago was never reported back.
    update private.app_waitlist_sends s set state = 'failed', note = 'never_reported'
     where s.platform = p_platform and s.state = 'claimed' and s.at < now() - interval '1 hour';
  end if;
  select count(*) into v_used from private.app_waitlist_sends s where s.state in ('claimed', 'sent') and s.at >= v_t_today;
  v_room := least(greatest(coalesce(p_limit, 20), 1), 25, greatest(v_max - v_used, 0)::integer);
  if v_room <= 0 then
    return jsonb_build_object('r', 'capped', 'url', v_url, 'list', v_out);
  end if;
  for r in
    select w.id, w.user_id, w.name, w.email, w.off_token, s.state as was
      from private.app_waitlist w
      left join private.app_waitlist_sends s on s.waitlist_id = w.id and s.platform = p_platform
     where w.platform in (p_platform, 'both')
       and w.off_at is null
       and (s.waitlist_id is null or (p_retry is true and s.state = 'failed'))
     order by w.created_at, w.id
     limit v_room * 4
  loop
    exit when jsonb_array_length(v_out) >= v_room;
    if r.user_id is not null then
      v_addr := lower(private.email_address(r.user_id));
      select u.name::text into v_name from public.users u where u.id = r.user_id;
      if not exists (select 1 from public.users u where u.id = r.user_id) then
        v_addr := null;
      elsif exists (select 1 from private.email_prefs p where p.user_id = r.user_id and p.unsubscribed_all_at is not null) then
        v_addr := null;
      end if;
      -- The account hears of it in the app either way, once.
      if r.was is null and exists (select 1 from public.users u where u.id = r.user_id) then
        begin
          insert into public.notifications (user_id, type, title, message, metadata, is_read)
          values (r.user_id, 'app_launch', 'The TapTurf app is here',
                  'You asked us to tell you. TapTurf is now on ' || v_store || '.',
                  jsonb_build_object('kind', 'app_launch', 'platform', p_platform), false);
        exception when others then
          raise warning 'admin_app_waitlist_send_claim: the notice was not written (%)', sqlstate;
        end;
      end if;
    else
      v_addr := r.email;
      v_name := r.name;
    end if;
    if v_addr is null or private.email_suppressed(v_addr) is true then
      insert into private.app_waitlist_sends as s (waitlist_id, platform, state, note, at)
      values (r.id, p_platform, 'skipped', case when v_addr is null then 'no_address' else 'suppressed' end, now())
      on conflict (waitlist_id, platform) do update set state = excluded.state, note = excluded.note, at = now();
    else
      insert into private.app_waitlist_sends as s (waitlist_id, platform, state, note, at)
      values (r.id, p_platform, 'claimed', null, now())
      on conflict (waitlist_id, platform) do update set state = excluded.state, note = null, at = now();
      v_out := v_out || jsonb_build_object('id', r.id, 'to', v_addr, 'name', v_name, 'token', r.off_token);
    end if;
  end loop;
  return jsonb_build_object('r', 'ok', 'url', v_url, 'list', v_out);
end;
$$;

revoke all on function public.admin_app_waitlist_send_claim(text, text, integer, boolean) from public, anon, authenticated;
grant execute on function public.admin_app_waitlist_send_claim(text, text, integer, boolean) to anon, authenticated;
comment on function public.admin_app_waitlist_send_claim(text, text, integer, boolean) is 'Site owner only: the next people to email that the app is out on one platform (25 at most a call, never past send_daily_max an India day, only with the store link set), marked claimed; each account gets one in-app notice. Sends no email itself.';

create or replace function public.admin_app_waitlist_send_done(p_firebase_token text, p_platform text, p_sent uuid[], p_failed uuid[])
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_platform is null or p_platform not in ('ios', 'android') then
    return 'bad';
  end if;
  update private.app_waitlist_sends s set state = 'sent', note = null, at = now()
   where s.platform = p_platform and s.state = 'claimed' and s.waitlist_id = any(coalesce(p_sent, '{}'::uuid[]));
  update private.app_waitlist_sends s set state = 'failed', note = 'send_failed', at = now()
   where s.platform = p_platform and s.state = 'claimed' and s.waitlist_id = any(coalesce(p_failed, '{}'::uuid[]));
  return 'ok';
end;
$$;

revoke all on function public.admin_app_waitlist_send_done(text, text, uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.admin_app_waitlist_send_done(text, text, uuid[], uuid[]) to anon, authenticated;
comment on function public.admin_app_waitlist_send_done(text, text, uuid[], uuid[]) is 'Site owner only: marks claimed launch emails as sent or failed. bad or ok.';
