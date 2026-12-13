-- Push to the TapTurf phone app (the site owner, 13 Dec 2026: yes to push
-- notifications for the Expo app, "Website part now"). Browsers already get
-- Web Push (20261102_web_push.sql). The phone app (Expo, iOS and Android)
-- cannot use Web Push: it gets an Expo push token from the phone, and the
-- server sends through Expo's push service (exp.host), which hands the
-- message to Apple or Google.
--
-- 1. private.expo_push_tokens: one row per Expo push token, the account
--    signed in on that phone when it was saved, the platform (ios or
--    android, nothing else about the phone), when it last worked and how
--    many sends failed in a row. 10 active tokens an account at most (an
--    11th replaces the one seen least lately). Never removed: a token that
--    ends becomes status gone (off: signed out or turned off on the phone;
--    expired: Expo said DeviceNotRegistered; failing: 8 failures in a row;
--    replaced: the 11th). The same token saved by another account (another
--    sign-in on that phone) moves to it.
-- 2. private.expo_push_sends: one row per notification sent to phones
--    through Expo (claimed once, so the same notification never goes out
--    twice), with what became of it.
-- 3. Server-key functions (private.account_key_ok; the account the route
--    verified, never one the app names): expo_push_register,
--    expo_push_unregister, expo_push_targets (for one notification: its
--    account's active tokens and the title, message and page, with
--    private.push_url, the web's own), expo_push_report.
-- 4. notifications_expo_push, after insert on public.notifications: when
--    the account has an active token, pg_net posts {id} to
--    https://www.tapturf.in/api/push/expo/dispatch with the revalidate
--    secret, exactly as notifications_push does for the web. Never blocks
--    or fails the insert.
--
-- Kept off phones as on the web: a notification that the transaction
-- making it already claimed in private.push_sends with no targets (the
-- username notices do this, 20261128 and 20261220) is not sent here either
-- (expo_push_targets answers 'held').
--
-- No function from before is replaced. Additive: two tables, functions, one
-- trigger. Safe to run again. Apply only after the deploy that has
-- /api/push/expo/** is READY (before that the trigger's post would 404,
-- harmlessly), and never while a production build is running.

set local lock_timeout = '5s';

-- ── 1. Tables (closed to the API roles) ───────────────────

create table if not exists private.expo_push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  token text not null unique check (token ~ '^(ExponentPushToken|ExpoPushToken)[[][A-Za-z0-9_-]{10,200}[]]$'),
  platform text not null check (platform in ('ios', 'android')),
  status text not null default 'active' check (status in ('active', 'gone')),
  gone_reason text check (gone_reason in ('off', 'expired', 'failing', 'replaced')),
  fail_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_ok_at timestamptz,
  last_fail_at timestamptz,
  gone_at timestamptz
);
create index if not exists expo_push_tokens_user_idx on private.expo_push_tokens (user_id, status, updated_at desc);
revoke all on private.expo_push_tokens from public, anon, authenticated;
comment on table private.expo_push_tokens is
  'Phone app push: one Expo push token per row, the account signed in on that phone, ios or android. No foreign key: when an account is erased, private.account_erase (20270111_account_close.sql) takes its rows from here and from private.expo_push_sends.';

create table if not exists private.expo_push_sends (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null,
  user_id uuid not null,
  targets integer not null default 0,
  sent integer,
  gone integer,
  failed integer,
  created_at timestamptz not null default now(),
  reported_at timestamptz
);
create unique index if not exists expo_push_sends_notification_uidx on private.expo_push_sends (notification_id);
revoke all on private.expo_push_sends from public, anon, authenticated;
comment on table private.expo_push_sends is
  'Phone app push: each notification sent through Expo (once), with how many were sent, gone and failed.';

-- ── 2. The caller''s own ───────────────────────────────────

-- Save this phone's token for the caller. {r: ok, devices} or r: unavailable, bad.
create or replace function public.expo_push_register(p_key text, p_user_id uuid, p_token text, p_platform text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_devices integer;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_token is null or p_platform not in ('ios', 'android')
     or p_token !~ '^(ExponentPushToken|ExpoPushToken)[[][A-Za-z0-9_-]{10,200}[]]$' then
    return jsonb_build_object('r', 'bad');
  end if;
  insert into private.expo_push_tokens (user_id, token, platform)
  values (p_user_id, p_token, p_platform)
  on conflict (token) do update
     set user_id = excluded.user_id, platform = excluded.platform, status = 'active', gone_reason = null,
         gone_at = null, fail_count = 0, updated_at = now();
  -- 10 at most: the ones seen least lately go.
  update private.expo_push_tokens t
     set status = 'gone', gone_reason = 'replaced', gone_at = now()
   where t.id in (select x.id from private.expo_push_tokens x
                   where x.user_id = p_user_id and x.status = 'active'
                   order by x.updated_at desc
                   offset 10);
  select count(*) into v_devices from private.expo_push_tokens x where x.user_id = p_user_id and x.status = 'active';
  return jsonb_build_object('r', 'ok', 'devices', v_devices);
end;
$$;
revoke all on function public.expo_push_register(text, uuid, text, text) from public;
grant execute on function public.expo_push_register(text, uuid, text, text) to anon, authenticated;

-- Stop sending to this phone (signed out there, or turned off). Only the caller's own token. {r: ok, devices}.
create or replace function public.expo_push_unregister(p_key text, p_user_id uuid, p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_devices integer;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_token is null then
    return jsonb_build_object('r', 'bad');
  end if;
  update private.expo_push_tokens t
     set status = 'gone', gone_reason = 'off', gone_at = now()
   where t.user_id = p_user_id and t.token = p_token and t.status = 'active';
  select count(*) into v_devices from private.expo_push_tokens x where x.user_id = p_user_id and x.status = 'active';
  return jsonb_build_object('r', 'ok', 'devices', v_devices);
end;
$$;
revoke all on function public.expo_push_unregister(text, uuid, text) from public;
grant execute on function public.expo_push_unregister(text, uuid, text) to anon, authenticated;

-- ── 3. For one notification ───────────────────────────────

-- {r: ok, send_id, notification {id, type, title, message, url}, targets [{id, token}]},
-- or r: unavailable, bad, gone, old (over a day), held (kept off phones by
-- the transaction that made it), none, sent (already sent).
create or replace function public.expo_push_targets(p_key text, p_notification_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n public.notifications;
  v_targets jsonb;
  v_send uuid;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_notification_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into v_n from public.notifications n where n.id = p_notification_id;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  if v_n.created_at < now() - interval '1 day' then
    return jsonb_build_object('r', 'old');
  end if;
  -- A claim with no targets made in the same transaction as the notification: kept off phones on purpose.
  if exists (select 1 from private.push_sends s
              where s.notification_id = v_n.id and s.targets = 0 and s.created_at = v_n.created_at) then
    return jsonb_build_object('r', 'held');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'token', t.token) order by t.updated_at desc), '[]'::jsonb)
    into v_targets
    from (select x.id, x.token, x.updated_at from private.expo_push_tokens x
           where x.user_id = v_n.user_id and x.status = 'active'
           order by x.updated_at desc limit 10) t;
  if v_n.user_id is null or jsonb_array_length(v_targets) = 0 then
    return jsonb_build_object('r', 'none');
  end if;
  insert into private.expo_push_sends (notification_id, user_id, targets)
  values (v_n.id, v_n.user_id, jsonb_array_length(v_targets))
  on conflict (notification_id) do nothing
  returning id into v_send;
  if v_send is null then
    return jsonb_build_object('r', 'sent');
  end if;
  return jsonb_build_object('r', 'ok', 'send_id', v_send,
    'notification', jsonb_build_object('id', v_n.id, 'type', v_n.type, 'title', left(v_n.title, 120), 'message', left(v_n.message, 400),
                                       'url', private.push_url(v_n.type, v_n.metadata)),
    'targets', v_targets);
end;
$$;
revoke all on function public.expo_push_targets(text, uuid) from public;
grant execute on function public.expo_push_targets(text, uuid) to anon, authenticated;

-- What a send came to, per token: ok, gone (DeviceNotRegistered), failed
-- (the 8th in a row: gone, failing). Only that send's account's tokens;
-- reported once. {r: ok, sent, gone, failed}, or r: unavailable, bad, done.
create or replace function public.expo_push_report(p_key text, p_send_id uuid, p_results jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_send private.expo_push_sends;
  v_ok integer := 0;
  v_gone integer := 0;
  v_failed integer := 0;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_send_id is null or p_results is null or jsonb_typeof(p_results) <> 'array' or jsonb_array_length(p_results) > 50 then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into v_send from private.expo_push_sends x where x.id = p_send_id for update;
  if not found then
    return jsonb_build_object('r', 'bad');
  end if;
  if v_send.reported_at is not null then
    return jsonb_build_object('r', 'done');
  end if;
  with res as (
    select distinct on (t.id) t.id, e.value ->> 'result' as result
      from jsonb_array_elements(p_results) e
      join private.expo_push_tokens t
        on t.id = case when jsonb_typeof(e.value) = 'object' and (e.value ->> 'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                       then (e.value ->> 'id')::uuid end
     where t.user_id = v_send.user_id and e.value ->> 'result' in ('ok', 'gone', 'failed')
  ), done as (
    update private.expo_push_tokens t
       set last_ok_at = case when r.result = 'ok' then now() else t.last_ok_at end,
           fail_count = case when r.result = 'ok' then 0 when r.result = 'failed' then t.fail_count + 1 else t.fail_count end,
           last_fail_at = case when r.result = 'failed' then now() else t.last_fail_at end,
           status = case when t.status = 'active' and (r.result = 'gone' or (r.result = 'failed' and t.fail_count + 1 >= 8)) then 'gone' else t.status end,
           gone_reason = case when t.status = 'active' and r.result = 'gone' then 'expired'
                              when t.status = 'active' and r.result = 'failed' and t.fail_count + 1 >= 8 then 'failing'
                              else t.gone_reason end,
           gone_at = case when t.status = 'active' and (r.result = 'gone' or (r.result = 'failed' and t.fail_count + 1 >= 8)) then now() else t.gone_at end
      from res r
     where t.id = r.id
    returning r.result
  )
  select count(*) filter (where d.result = 'ok'), count(*) filter (where d.result = 'gone'), count(*) filter (where d.result = 'failed')
    into v_ok, v_gone, v_failed
    from done d;
  update private.expo_push_sends x set sent = v_ok, gone = v_gone, failed = v_failed, reported_at = now() where x.id = p_send_id;
  return jsonb_build_object('r', 'ok', 'sent', v_ok, 'gone', v_gone, 'failed', v_failed);
end;
$$;
revoke all on function public.expo_push_report(text, uuid, jsonb) from public;
grant execute on function public.expo_push_report(text, uuid, jsonb) to anon, authenticated;

-- ── 4. Every new notification: ask the app to send it to phones ──

create or replace function private.expo_push_on_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url constant text := 'https://www.tapturf.in/api/push/expo/dispatch';
  v_secret text;
begin
  begin
    if new.user_id is null
       or not exists (select 1 from private.expo_push_tokens t where t.user_id = new.user_id and t.status = 'active') then
      return null;
    end if;
    v_secret := (select s.value from private.app_secrets s where s.name = 'revalidate');
    if v_secret is null then
      return null;
    end if;
    perform net.http_post(
      url := v_url,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-revalidate-secret', v_secret),
      body := jsonb_build_object('id', new.id),
      timeout_milliseconds := 15000
    );
  exception when others then
    raise warning 'expo push: notification % not sent to phones: %', new.id, sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function private.expo_push_on_notification() from public, anon, authenticated;

create or replace trigger notifications_expo_push
  after insert on public.notifications
  for each row
  execute function private.expo_push_on_notification();
