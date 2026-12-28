set local lock_timeout = '5s';

-- A morning push to the TapTurf app for turf owners to mark the day's free hours. The site owner asked
-- (28 Dec 2026): "And also for owners, send out daily notifications through app for them to add their slots
-- availability".
--
-- Why: players see a turf's free hours only for 24 hours after its owner's last tap or All correct
-- (20261105_turf_availability.sql). The emails of 20261129_slot_reminders.sql go every 2 days at most.
--
-- What it does: one in-app notification (public.notifications, type slot_push) a day at most per account, at
-- 9:00 AM India time, which the triggers already there carry to the account's phones (20270111_expo_push.sql) and
-- browsers (20261102_web_push.sql). Nothing is sent from here and nothing about a person is stored.
--   * To whom: an account that holds an active claim made 48 hours ago or more on a turf that is listed, claimed
--     and whose page has a number (the email reminders' own test, private.slot_reminder_turfs' first lines), and
--     that has the TapTurf app with notifications on (an active row in private.expo_push_tokens): this is the
--     app's reminder, so nobody without the app gets a daily row in their Alerts.
--   * About what: each such turf not updated yet today in India (private.turf_availability.updated_at before
--     India midnight, or never).
--   * Not on a day a slot reminder email was queued for the account (one nudge a morning), not when the account
--     turned it off (private.slot_push_prefs), and it stops by itself: after 7 in a row with no update to any of
--     those turfs, none until one is next updated.
--   * Who: private.slot_push_settings.mode. owner_only (how the file starts): only the site owner's own accounts
--     (private.email_site_owner), so nobody else is reached until he says so. on: every owner above. off: nobody.
--     Change it by hand:  update private.slot_push_settings set mode = 'on', updated_at = now();
--   * The words: "Mark today's free hours" / "Kings Turf Arena: players see free hours only for 24 hours after you
--     update." (" and 2 more" for more turfs; "Players asked for a slot 4 times in the last 7 days." only when the
--     real number is above zero; the 7th says it is the last until the next update). Never "book", never a number
--     of people, never invented urgency.
--   * A test: private.slot_push_sample(<the site owner's account id>), by hand, writes one notification titled
--     "[Test] Mark today's free hours" to that account and to no other.
--
-- The switch for the app and the website: public.slot_push_pref and public.slot_push_pref_set (server key, the
-- verified caller), {r, owner, on}. On an account erasure, clear its private.slot_push_prefs row by hand.
-- To stop the job: select cron.alter_job((select jobid from cron.job where jobname = 'slot-push'), active := false)
--
-- Additive: two tables, functions, one job. No function from before is replaced. Safe to run again (a job stopped
-- by hand stays stopped; the mode is never reset).

do $$
begin
  if to_regclass('public.notifications') is null
     or to_regclass('private.expo_push_tokens') is null
     or to_regclass('private.turf_availability') is null
     or to_regclass('private.email_outbox') is null
     or to_regclass('private.slot_asks') is null
     or to_regprocedure('private.turf_page_has_number(text,jsonb,text,text)') is null
     or to_regprocedure('private.email_site_owner(uuid)') is null
     or to_regprocedure('private.account_key_ok(text)') is null
     or to_regprocedure('private.account_for_key(text)') is null
     or to_regprocedure('cron.schedule(text,text,text)') is null
     or to_regclass('cron.job') is null then
    raise exception 'slot push: apply 20261129_slot_reminders.sql and 20270111_expo_push.sql first (and pg_cron)';
  end if;
end;
$$;

-- ── 1. Who it reaches, and the switch ──────────────────────

create table if not exists private.slot_push_settings (
  id boolean primary key default true check (id),
  mode text not null default 'owner_only' check (mode in ('off', 'owner_only', 'on')),
  updated_at timestamptz not null default now()
);
insert into private.slot_push_settings (id) values (true) on conflict (id) do nothing;
alter table private.slot_push_settings enable row level security;
revoke all on private.slot_push_settings from public, anon, authenticated;

-- Each account's switch, once it was touched. No row: on.
create table if not exists private.slot_push_prefs (
  user_id uuid primary key,
  wanted boolean not null,
  updated_at timestamptz not null default now()
);
alter table private.slot_push_prefs enable row level security;
revoke all on private.slot_push_prefs from public, anon, authenticated;

create or replace function private.slot_push_hour()
returns integer language sql immutable set search_path = '' as $$ select 9 $$;

create or replace function private.slot_push_max()
returns integer language sql immutable set search_path = '' as $$ select 7 $$;

-- ── 2. The turfs an account is reminded about ─────────────

-- As private.slot_reminder_turfs, but stale means not updated yet today in India (or never). asks: players' slot
-- asks there in the last 7 India days.
create or replace function private.slot_push_turfs(p_user_id uuid, p_now timestamptz)
returns table (turf_id uuid, name text, updated_at timestamptz, asks integer)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id,
         left(coalesce(nullif(btrim(t.name::text), ''), 'Your turf'), 80),
         a.updated_at,
         (select count(*)::integer
            from private.slot_asks k
           where k.turf_id = t.id
             and k.created_at >= (((p_now at time zone 'Asia/Kolkata')::date - 6)::timestamp at time zone 'Asia/Kolkata'))
    from public.turfs t
    left join private.turf_availability a on a.turf_id = t.id
   where p_user_id is not null
     and t.claimed
     and coalesce(t.is_active, false)
     and exists (select 1 from public.turf_owners o
                  where o.turf_id = t.id
                    and o.status = 'active'
                    and coalesce(o.user_id, private.account_for_key(o.user_key)) = p_user_id
                    and coalesce(o.decided_at, o.created_at, '-infinity'::timestamptz) <= p_now - interval '48 hours')
     and private.turf_page_has_number(t.owner_phone::text, to_jsonb(t.contact_info), t.landline_phone::text, t.whatsapp_phone::text)
     and (a.updated_at is null
          or a.updated_at < (((p_now at time zone 'Asia/Kolkata')::date)::timestamp at time zone 'Asia/Kolkata'))
$$;

-- The words. p_names: the turfs by name; p_asks: slot asks over them; p_last: the 7th in a row.
create or replace function private.slot_push_words(p_names text[], p_asks integer, p_last boolean)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'title', 'Mark today''s free hours',
    'message',
      coalesce(p_names[1], 'Your turf')
      || case when coalesce(array_length(p_names, 1), 0) > 1
              then ' and ' || (array_length(p_names, 1) - 1)::text || ' more' else '' end
      || ': players see free hours only for 24 hours after you update.'
      || case when coalesce(p_asks, 0) > 0
              then ' Players asked for a slot ' || p_asks::text || case when p_asks = 1 then ' time' else ' times' end
                   || ' in the last 7 days.'
              else '' end
      || case when p_last then ' This is the last morning reminder until you next update.' else '' end)
$$;

revoke all on function private.slot_push_hour() from public, anon, authenticated;
revoke all on function private.slot_push_max() from public, anon, authenticated;
revoke all on function private.slot_push_turfs(uuid, timestamptz) from public, anon, authenticated;
revoke all on function private.slot_push_words(text[], integer, boolean) from public, anon, authenticated;

-- ── 3. The daily job (9:00 AM India time) ──────────────────

-- {r: ok, sent, no_app, emailed, stopped} at 9 AM India time; r: not_now at any other India hour, off when the mode
-- is off, busy while another run holds the lock.
create or replace function private.slot_push_run(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v_local constant timestamp := p_now at time zone 'Asia/Kolkata';
  v_today constant date := v_local::date;
  v_midnight constant timestamptz := v_today::timestamp at time zone 'Asia/Kolkata';
  v_mode text;
  r record;
  v_ids jsonb;
  v_names text[];
  v_asks integer;
  v_last timestamptz;
  v_n integer;
  v_words jsonb;
  n_sent integer := 0;
  n_no_app integer := 0;
  n_emailed integer := 0;
  n_stopped integer := 0;
begin
  if not pg_try_advisory_xact_lock(hashtext('private.slot_push_run')) then
    return jsonb_build_object('r', 'busy');
  end if;
  if extract(hour from v_local)::int <> private.slot_push_hour() then
    return jsonb_build_object('r', 'not_now');
  end if;
  select s.mode into v_mode from private.slot_push_settings s where s.id;
  if coalesce(v_mode, 'off') = 'off' then
    return jsonb_build_object('r', 'off');
  end if;

  for r in
    select x.user_id
      from (select coalesce(o.user_id, private.account_for_key(o.user_key)) as user_id
              from public.turf_owners o
             where o.status = 'active') x
     where x.user_id is not null
     group by x.user_id
     order by x.user_id
  loop
    continue when v_mode = 'owner_only' and not private.email_site_owner(r.user_id);
    continue when exists (select 1 from private.slot_push_prefs f where f.user_id = r.user_id and not f.wanted);
    -- Once an India day.
    continue when exists (select 1 from public.notifications n
                           where n.user_id = r.user_id and n.type = 'slot_push' and n.created_at >= v_midnight);

    select jsonb_agg(s.turf_id order by s.name, s.turf_id), array_agg(s.name order by s.name, s.turf_id),
           sum(s.asks)::integer, max(s.updated_at)
      into v_ids, v_names, v_asks, v_last
      from private.slot_push_turfs(r.user_id, p_now) s;
    continue when v_ids is null;

    -- The app's reminder: only an account with the app and notifications on.
    if not exists (select 1 from private.expo_push_tokens k where k.user_id = r.user_id and k.status = 'active') then
      n_no_app := n_no_app + 1;
      continue;
    end if;
    -- One nudge a morning: not on a day the slot reminder email was queued.
    if exists (select 1 from private.email_outbox x
                where x.user_id = r.user_id and x.kind = 'reminder' and x.refs ->> 'about' = 'slots'
                  and x.created_at >= v_midnight) then
      n_emailed := n_emailed + 1;
      continue;
    end if;
    -- It stops by itself: 7 in a row since the latest update of those turfs, then none until the next one.
    select count(*)::integer into v_n
      from public.notifications n
     where n.user_id = r.user_id and n.type = 'slot_push'
       and n.created_at > coalesce(v_last, '-infinity'::timestamptz);
    if v_n >= private.slot_push_max() then
      n_stopped := n_stopped + 1;
      continue;
    end if;

    v_words := private.slot_push_words(v_names, v_asks, v_n + 1 >= private.slot_push_max());
    insert into public.notifications (user_id, type, title, message, metadata, is_read, created_at)
    values (r.user_id, 'slot_push', v_words ->> 'title', v_words ->> 'message',
            jsonb_build_object('turf_id', v_ids ->> 0, 'turf_ids', v_ids, 'day', v_today::text, 'n', v_n + 1),
            false, p_now);
    n_sent := n_sent + 1;
  end loop;

  return jsonb_build_object('r', 'ok', 'sent', n_sent, 'no_app', n_no_app, 'emailed', n_emailed, 'stopped', n_stopped);
end;
$$;
revoke all on function private.slot_push_run(timestamptz) from public, anon, authenticated;

-- One labelled sample to one of the site owner's own accounts, for a test by hand. {r: ok, id} or r: not_owner.
create or replace function private.slot_push_sample(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_words jsonb := private.slot_push_words(array['Your turf'], 0, false);
begin
  if p_user_id is null or not private.email_site_owner(p_user_id) then
    return jsonb_build_object('r', 'not_owner');
  end if;
  insert into public.notifications (user_id, type, title, message, metadata, is_read)
  values (p_user_id, 'slot_push', '[Test] ' || (v_words ->> 'title'), v_words ->> 'message',
          jsonb_build_object('sample', true), false)
  returning id into v_id;
  return jsonb_build_object('r', 'ok', 'id', v_id);
end;
$$;
revoke all on function private.slot_push_sample(uuid) from public, anon, authenticated;

-- ── 4. The switch, for the app and the website (server key; the verified caller) ──

-- {r: ok, owner, on}: owner, whether the account runs a turf (an active claim), so the switch shows only to them.
-- r: unavailable (a wrong key), bad.
create or replace function public.slot_push_pref(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or not exists (select 1 from public.users u where u.id = p_user_id) then
    return jsonb_build_object('r', 'bad');
  end if;
  return jsonb_build_object('r', 'ok',
    'owner', exists (select 1 from public.turf_owners o
                      where o.status = 'active' and coalesce(o.user_id, private.account_for_key(o.user_key)) = p_user_id),
    'on', not exists (select 1 from private.slot_push_prefs f where f.user_id = p_user_id and not f.wanted));
end;
$$;

create or replace function public.slot_push_pref_set(p_key text, p_user_id uuid, p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_on is null or not exists (select 1 from public.users u where u.id = p_user_id) then
    return jsonb_build_object('r', 'bad');
  end if;
  insert into private.slot_push_prefs as x (user_id, wanted) values (p_user_id, p_on)
  on conflict (user_id) do update set wanted = p_on, updated_at = now();
  return public.slot_push_pref(p_key, p_user_id);
end;
$$;

revoke all on function public.slot_push_pref(text, uuid) from public;
revoke all on function public.slot_push_pref_set(text, uuid, boolean) from public;
grant execute on function public.slot_push_pref(text, uuid) to anon, authenticated;
grant execute on function public.slot_push_pref_set(text, uuid, boolean) to anon, authenticated;

-- ── 5. The job ─────────────────────────────────────────────

-- 03:30 UTC is 9:00 AM in India. Made only when there is no job of that name: a second run makes no second job,
-- and one stopped by hand stays stopped.
do $$
begin
  if not exists (select 1 from cron.job j where j.jobname = 'slot-push') then
    perform cron.schedule('slot-push', '30 3 * * *', 'select private.slot_push_run()');
  end if;
end;
$$;
