set local lock_timeout = '5s';

-- Emails to a turf's people about booking requests (7 Dec 2026).
--
-- The site owner: "Can we add bookings email to turf owners once they
-- have any".
--
-- A turf that takes booking requests on TapTurf (20261106_booking_requests.sql)
-- tells its owners and managers in the app when a player sends one, and
-- when a player cancels one the turf had confirmed. Now the same two
-- moments also send an email, built on the emails that are there
-- (20261110_email.sql: the outbox, the mode, suppressions, the 6 a day
-- cap, the Google-confirmed address, the send route), never beside them.
--   * To whom: exactly the accounts the notification went to
--     (private.booking_owners: every active owner or manager claim on the
--     turf, never staff). A new trigger on public.notifications sees the
--     two notices as they are written (types booking_request and
--     booking_cancelled_by_player, with the turf and the request in their
--     metadata) and queues one email for each.
--   * When: a new request's email is due 2 minutes later, so one the
--     owner answers at once from the app sends nothing; a cancelled one's
--     is due at once.
--   * What it says is read when it is sent (private.booking_email_job):
--     the turf's name, the hours asked for in the request list's own
--     words (private.booking_when) and how many other requests wait at
--     that turf. Never the player's name, number or note: those stay on
--     myTapturf, as the notification never had them. Skipped with why:
--     off (the switch), late (queued over 12 hours ago), gone (no such
--     request), not_yours (the account runs that turf no more), answered
--     (a new request that is confirmed, declined, cancelled or past its
--     start by then), past (a cancelled one whose hours have gone).
--   * As every email: only to an address Google confirmed, never one that
--     bounced or complained, within the 6 a day cap (every kind counted;
--     the app still lists every request), and by the mode when it comes
--     due.
--   * Its own switch: private.email_prefs.bookings (new column, default
--     on), on the Me tab and with the link in the email
--     (public.booking_email_pref_set). "All TapTurf emails" off turns it
--     off too.
--
-- What is stored: one boolean per account that ever changed an email
-- switch, and one private.email_outbox row per email, as for every
-- email: the account, when, what became of it, and refs {"about":
-- "booking", "what": "new" or "cancelled", "request_id", "turf_id"}. Ids
-- only. No new table. On an account erasure its private.email_outbox and
-- private.email_prefs rows are cleared by hand, as before.
--
-- The outbox row's kind: as a slot reminder (20261129_slot_reminders.sql),
-- the row is kind 'reminder', here with refs ->> 'about' = 'booking' and a
-- key that starts 'booking_owner:'. Everything a person or the app sees
-- calls it booking_owner, with its own group, 'bookings'.
--
-- Constants (their twins are in lib/email/bookingEmail.ts, compared by
-- scripts/sql-tests/booking_emails.check.mjs):
--   private.booking_email_delay_minutes() 2   NEW_DELAY_MIN
--   private.booking_email_late_hours()    12  LATE_HOURS
--
-- Two functions are made again, each its body from
-- 20261129_slot_reminders.sql with one block more and nothing else
-- changed (md5 of each, equal to production on 7 Dec 2026):
--   private.email_job(private.email_outbox)
--     started from  cbb5e19cae817c2ca3d04a683b858f0e
--     becomes       858ff922c174f9b2a63d80937456db89
--     plus 4 lines after the slot reminder's own: a row about a booking is
--     answered by private.booking_email_job.
--   private.email_prefs_all_off()
--     started from  bacf35c06383d51a60e1b4662b969d1c
--     becomes       8e002948db91dd94f219f3e2f732a68d
--     plus one line: "all off" turns the new switch off as well.
-- The guard below refuses to run on any other body of either.
-- Not replaced: private.booking_notify, public.booking_request_send,
-- public.booking_request_cancel, private.email_on_notification and every
-- other booking and email function are as they were.
--
-- To stop it by hand, either:
--   alter table public.notifications disable trigger notifications_booking_email;
--   or the admin's Emails card, Off (stops every email).
--
-- Additive: one column, one trigger, functions, the two made again above.
-- Written without the destructive SQL keywords and without the escape
-- character. Safe to run again. The app works before this file: no switch
-- shows and nothing is queued. Check:
-- scripts/sql-tests/booking_emails.check.mjs.

do $$
declare
  v_md5 text;
begin
  if to_regclass('private.email_outbox') is null
     or to_regclass('private.email_prefs') is null
     or to_regclass('private.booking_requests') is null
     or to_regclass('public.notifications') is null
     or to_regprocedure('private.email_job(private.email_outbox)') is null
     or to_regprocedure('private.email_prefs_all_off()') is null
     or to_regprocedure('private.slot_reminder_job(private.email_outbox, text)') is null
     or to_regprocedure('private.email_address(uuid)') is null
     or to_regprocedure('private.email_uuid(text)') is null
     or to_regprocedure('private.email_daily_cap()') is null
     or to_regprocedure('private.account_key_ok(text)') is null
     or to_regprocedure('private.account_for_key(text)') is null
     or to_regprocedure('private.booking_owners(uuid)') is null
     or to_regprocedure('private.booking_when(timestamptz, integer)') is null
     or to_regprocedure('private.booking_state(text, timestamptz, timestamptz)') is null then
    raise exception 'booking emails: apply 20261106_booking_requests.sql, 20261110_email.sql and 20261129_slot_reminders.sql first';
  end if;
  select md5(p.prosrc) into v_md5 from pg_catalog.pg_proc p where p.oid = to_regprocedure('private.email_job(private.email_outbox)');
  if v_md5 not in ('cbb5e19cae817c2ca3d04a683b858f0e', '858ff922c174f9b2a63d80937456db89') then
    raise exception 'booking emails: private.email_job is not the body this file starts from (20261129_slot_reminders.sql), its md5 is %', v_md5;
  end if;
  select md5(p.prosrc) into v_md5 from pg_catalog.pg_proc p where p.oid = to_regprocedure('private.email_prefs_all_off()');
  if v_md5 not in ('bacf35c06383d51a60e1b4662b969d1c', '8e002948db91dd94f219f3e2f732a68d') then
    raise exception 'booking emails: private.email_prefs_all_off is not the body this file starts from (20261129_slot_reminders.sql), its md5 is %', v_md5;
  end if;
end;
$$;

-- ── 1. The switch ──────────────────────────────────────────

alter table private.email_prefs add column if not exists bookings boolean not null default true;
comment on column private.email_prefs.bookings is
  'Emails: booking requests at a turf the account runs (Me tab, or the link in the email). On until turned off. 20261226_booking_emails.sql';

-- An account that already turned every TapTurf email off: this one is off too (once; a later run finds none).
update private.email_prefs p
   set bookings = false
 where p.unsubscribed_all_at is not null
   and p.bookings;

-- As 20261129_slot_reminders.sql has it, plus the one line for the new switch.
create or replace function private.email_prefs_all_off()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.unsubscribed_all_at is not null and (tg_op = 'INSERT' or old.unsubscribed_all_at is null) then
    new.slots := false;
    new.bookings := false;
  end if;
  return new;
end;
$$;
revoke all on function private.email_prefs_all_off() from public, anon, authenticated;

-- The account's switch: on unless it turned these emails off, or every TapTurf email.
create or replace function private.booking_email_on(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.bookings and p.unsubscribed_all_at is null
                     from private.email_prefs p where p.user_id = p_user_id), true)
$$;
revoke all on function private.booking_email_on(uuid) from public, anon, authenticated;

-- ── 2. Constants (lib/email/bookingEmail.ts has the same) ──

-- NEW_DELAY_MIN: a new request's email waits this long, so one answered at once from the app sends nothing.
create or replace function private.booking_email_delay_minutes()
returns integer language sql immutable set search_path = '' as $$ select 2 $$;
-- LATE_HOURS: an email queued longer ago than this is never sent.
create or replace function private.booking_email_late_hours()
returns integer language sql immutable set search_path = '' as $$ select 12 $$;
revoke all on function private.booking_email_delay_minutes() from public, anon, authenticated;
revoke all on function private.booking_email_late_hours() from public, anon, authenticated;

-- ── 3. Queueing: the two notices a turf's people get ───────

-- After one of the two notices is written: its email, if the account wants them and has an address. Never blocks
-- or fails the insert: any error is a warning and the notification is made as before.
create or replace function private.booking_email_on_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m jsonb;
  v_req uuid;
  v_turf uuid;
  v_what text;
begin
  begin
    if new.user_id is null then
      return null;
    end if;
    v_what := case new.type when 'booking_request' then 'new' when 'booking_cancelled_by_player' then 'cancelled' end;
    if v_what is null then
      return null;
    end if;
    v_m := case when jsonb_typeof(new.metadata) = 'object' then new.metadata else '{}'::jsonb end;
    v_req := private.email_uuid(v_m ->> 'requestId');
    v_turf := private.email_uuid(v_m ->> 'turfId');
    if v_req is null or v_turf is null then
      return null;
    end if;
    if not private.booking_email_on(new.user_id) or private.email_address(new.user_id) is null then
      return null;
    end if;
    -- The 6 a day cap, every kind counted, as private.email_queue counts it. The app still lists the request.
    if (select count(*) from private.email_outbox x
         where x.user_id = new.user_id
           and x.created_at > now() - interval '1 day'
           and x.status in ('queued', 'sending', 'sent')) >= private.email_daily_cap() then
      return null;
    end if;
    insert into private.email_outbox (user_id, kind, dedupe_key, refs, next_attempt_at, created_at)
    values (new.user_id, 'reminder', 'booking_owner:' || v_what || ':' || v_req::text || ':' || new.user_id::text,
            jsonb_build_object('about', 'booking', 'what', v_what, 'request_id', v_req, 'turf_id', v_turf),
            now() + case when v_what = 'new' then make_interval(mins => private.booking_email_delay_minutes()) else interval '0 minutes' end,
            now())
    on conflict (dedupe_key) do nothing;
  exception when others then
    raise warning 'booking email: notification % not queued: %', new.id, sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function private.booking_email_on_notification() from public, anon, authenticated;

create or replace trigger notifications_booking_email
  after insert on public.notifications
  for each row
  when (new.type in ('booking_request', 'booking_cancelled_by_player'))
  execute function private.booking_email_on_notification();

-- ── 4. What the email says, read when it is sent ───────────

-- The job for a booking email's outbox row (private.email_job calls it once the mode, the address and the
-- suppressions have passed), or {skip: why} (the header lists them). Never the player's name, number or note.
create or replace function private.booking_email_job(p_row private.email_outbox, p_to text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r private.booking_requests;
  v_what text := p_row.refs ->> 'what';
  v_state text;
  v_turf text;
  v_name text;
  v_waiting integer;
begin
  if not private.booking_email_on(p_row.user_id) then
    return jsonb_build_object('skip', 'off');
  end if;
  if p_row.created_at < now() - make_interval(hours => private.booking_email_late_hours()) then
    return jsonb_build_object('skip', 'late');
  end if;
  select * into r from private.booking_requests b where b.id = private.email_uuid(p_row.refs ->> 'request_id');
  if not found or v_what is null or v_what not in ('new', 'cancelled') then
    return jsonb_build_object('skip', 'gone');
  end if;
  if not exists (select 1 from private.booking_owners(r.turf_id) o where o = p_row.user_id) then
    return jsonb_build_object('skip', 'not_yours');
  end if;
  v_state := private.booking_state(r.status, r.starts_at, now());
  if v_what = 'new' and v_state <> 'waiting' then
    return jsonb_build_object('skip', 'answered');
  end if;
  if v_what = 'cancelled' and (r.status <> 'cancelled' or r.changed_by is distinct from 'player' or r.starts_at <= now()) then
    return jsonb_build_object('skip', 'past');
  end if;
  select left(coalesce(nullif(btrim(t.name), ''), 'your turf'), 60) into v_turf from public.turfs t where t.id = r.turf_id;
  select count(*)::integer into v_waiting
    from private.booking_requests b
   where b.turf_id = r.turf_id and b.id <> r.id and b.status = 'waiting' and b.starts_at > now();
  select left(nullif(split_part(btrim(coalesce(u.name::text, '')), ' ', 1), ''), 40) into v_name from public.users u where u.id = p_row.user_id;
  return jsonb_build_object(
    'id', p_row.id,
    'kind', 'booking_owner',
    'group', 'bookings',
    'user_id', p_row.user_id,
    'to', p_to,
    'name', v_name,
    'path', '/my/turf/' || r.turf_id::text,
    'what', v_what,
    'turf', jsonb_build_object('id', r.turf_id, 'name', coalesce(v_turf, 'your turf')),
    'slot', private.booking_when(r.starts_at, r.hours),
    'hours', r.hours,
    'waiting', coalesce(v_waiting, 0),
    'now', now());
end;
$$;
revoke all on function private.booking_email_job(private.email_outbox, text) from public, anon, authenticated;

-- As 20261129_slot_reminders.sql has it (md5(prosrc) cbb5e19cae817c2ca3d04a683b858f0e), every line in order,
-- plus only the block marked 20261226_booking_emails.sql.
create or replace function private.email_job(p_row private.email_outbox)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_held text := private.email_mode_skip(p_row.user_id);
  v_to text;
  v_name text;
  v_game public.games;
  v_starts timestamptz;
  v_requests jsonb;
  v_turf record;
  v_players integer;
begin
  -- The mode first: emails off, or this account isn't the site owner's while only they get emails.
  if v_held is not null then
    return jsonb_build_object('skip', v_held);
  end if;
  v_to := private.email_address(p_row.user_id);
  if v_to is null then
    return jsonb_build_object('skip', 'no_address');
  end if;
  if private.email_suppressed(v_to) then
    return jsonb_build_object('skip', 'suppressed');
  end if;
  -- 20261129_slot_reminders.sql: an owner's slot reminder has its own switch and is about no game.
  if p_row.kind = 'reminder' and p_row.refs ->> 'about' = 'slots' then
    return private.slot_reminder_job(p_row, v_to);
  end if;
  -- 20261226_booking_emails.sql: a turf's people are emailed about a booking request, with a switch of its own.
  if p_row.kind = 'reminder' and p_row.refs ->> 'about' = 'booking' then
    return private.booking_email_job(p_row, v_to);
  end if;
  if not private.email_ok(p_row.user_id, p_row.kind) then
    return jsonb_build_object('skip', 'off');
  end if;
  select left(nullif(split_part(btrim(coalesce(u.name::text, '')), ' ', 1), ''), 40) into v_name from public.users u where u.id = p_row.user_id;

  if p_row.kind = 'welcome' then
    return jsonb_build_object('id', p_row.id, 'kind', p_row.kind, 'group', 'account', 'user_id', p_row.user_id,
                              'to', v_to, 'name', v_name, 'path', '/games');
  end if;

  select * into v_game from public.games x where x.id = private.email_uuid(p_row.refs ->> 'game_id');
  if not found then
    return jsonb_build_object('skip', 'gone');
  end if;
  v_starts := private.game_start_at(v_game.date, v_game.start_time);
  if p_row.kind = 'game_cancelled' then
    if v_game.status is distinct from 'cancelled' then
      return jsonb_build_object('skip', 'gone');
    end if;
  else
    if v_game.status = 'cancelled' then
      return jsonb_build_object('skip', 'cancelled');
    end if;
    if coalesce(v_game.status, 'open') not in ('open', 'full') then
      return jsonb_build_object('skip', 'closed');
    end if;
    if v_starts <= now() then
      return jsonb_build_object('skip', 'started');
    end if;
  end if;

  if p_row.kind in ('join_request', 'request_waiting') then
    -- Only the requests still waiting for the host's answer.
    select jsonb_agg(jsonb_build_object('name', left(coalesce(nullif(btrim(q.requester_name::text), ''), 'A player'), 60)) order by q.created_at)
      into v_requests
      from public.game_requests q
     where q.game_id = v_game.id
       and q.status = 'pending'
       and q.id in (select private.email_uuid(e) from jsonb_array_elements_text(coalesce(p_row.refs -> 'request_ids', '[]'::jsonb)) e);
    if v_requests is null then
      return jsonb_build_object('skip', 'answered');
    end if;
  elsif p_row.kind = 'request_accepted' then
    if not exists (select 1 from public.game_participants pp where pp.game_id = v_game.id and pp.user_id = p_row.user_id) then
      return jsonb_build_object('skip', 'not_in');
    end if;
  elsif p_row.kind = 'reminder' then
    if p_row.refs ? 'start_at' and (p_row.refs ->> 'start_at')::timestamptz is distinct from v_starts then
      return jsonb_build_object('skip', 'moved');
    end if;
    -- Sent late (a retry, a hold): "tomorrow" only while the game is tomorrow in India, "in about 3 hours" only
    -- while it is 90 minutes away or more.
    if (p_row.refs ->> 'when' = 'tomorrow' and v_game.date is distinct from (now() at time zone 'Asia/Kolkata')::date + 1)
       or (p_row.refs ->> 'when' = 'soon' and v_starts - now() < interval '90 minutes') then
      return jsonb_build_object('skip', 'late');
    end if;
  elsif p_row.kind = 'game_changed' then
    -- Only the time, and it is back to what it was: nothing changed.
    if not (p_row.refs -> 'changes' @> '["venue"]'::jsonb)
       and p_row.refs ->> 'from_date' = v_game.date::text
       and p_row.refs ->> 'from_start' = to_char(v_game.start_time, 'HH24:MI') then
      return jsonb_build_object('skip', 'no_change');
    end if;
  end if;

  select t.name::text as name, t.area::text as area, t.city::text as city, t.address::text as address, t.lat, t.lng, t.slug::text as slug
    into v_turf
    from public.turfs t
   where t.id = v_game.turf_id;
  v_players := private.game_in(v_game.id);

  return jsonb_build_object(
    'id', p_row.id,
    'kind', p_row.kind,
    'group', private.email_group(p_row.kind),
    'user_id', p_row.user_id,
    'to', v_to,
    'name', v_name,
    'you_host', v_game.creator_id is not distinct from p_row.user_id,
    'game', jsonb_build_object(
      'id', v_game.id,
      'sport', v_game.sport,
      'date', v_game.date,
      'start_time', to_char(v_game.start_time, 'HH24:MI'),
      'end_time', to_char(v_game.end_time, 'HH24:MI'),
      'price_per_player', v_game.price_per_player,
      'status', v_game.status,
      'host_first', left(nullif(split_part(btrim(coalesce(v_game.host_name, '')), ' ', 1), ''), 40),
      'players', v_players,
      'max_players', v_game.max_players,
      'venue', jsonb_build_object(
        'name', left(coalesce(nullif(btrim(v_turf.name), ''), nullif(btrim(v_game.venue_name), '')), 80),
        'area', coalesce(nullif(btrim(v_turf.area), ''), nullif(btrim(v_game.venue_area), '')),
        'city', coalesce(nullif(btrim(v_turf.city), ''), nullif(btrim(v_game.venue_city), '')),
        'address', left(coalesce(nullif(btrim(v_turf.address), ''), nullif(btrim(v_game.venue_address), '')), 200),
        'lat', v_turf.lat,
        'lng', v_turf.lng,
        'maps_url', v_game.venue_maps_url,
        'turf_slug', v_turf.slug)),
    'when', p_row.refs ->> 'when',
    'requests', coalesce(v_requests, '[]'::jsonb),
    'changes', coalesce(p_row.refs -> 'changes', '[]'::jsonb),
    'from', jsonb_strip_nulls(jsonb_build_object('date', p_row.refs ->> 'from_date', 'start_time', p_row.refs ->> 'from_start')),
    'path', '/game/' || v_game.id::text);
end;
$$;
revoke all on function private.email_job(private.email_outbox) from public, anon, authenticated;

-- ── 5. The switch, for the app (server key; the verified caller) ──

-- The Me tab's switch: whether the account runs a turf as its owner or manager (an active claim, never staff: the
-- people private.booking_owners names), and its switch. {r: ok, owner, bookings} or r: unavailable, bad.
create or replace function public.booking_email_pref(p_key text, p_user_id uuid)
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
                      where o.status = 'active' and coalesce(o.role, 'owner') <> 'staff'
                        and coalesce(o.user_id, private.account_for_key(o.user_key)) = p_user_id),
    'bookings', private.booking_email_on(p_user_id));
end;
$$;

-- Turns the switch on or off: the Me tab, and the link in the email (the app checked its signature; off only).
-- Turning it on undoes "all off", as public.slot_reminder_pref_set does. Answers as booking_email_pref.
create or replace function public.booking_email_pref_set(p_key text, p_user_id uuid, p_on boolean)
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
  insert into private.email_prefs as x (user_id, bookings)
  values (p_user_id, p_on)
  on conflict (user_id) do update
     set bookings = p_on,
         unsubscribed_all_at = case when p_on then null else x.unsubscribed_all_at end,
         updated_at = now();
  return public.booking_email_pref(p_key, p_user_id);
end;
$$;

revoke all on function public.booking_email_pref(text, uuid) from public;
revoke all on function public.booking_email_pref_set(text, uuid, boolean) from public;
grant execute on function public.booking_email_pref(text, uuid) to anon, authenticated;
grant execute on function public.booking_email_pref_set(text, uuid, boolean) to anon, authenticated;
