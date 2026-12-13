set local lock_timeout = '5s';

-- Closing an account, from the website and from the app (the site owner,
-- 13 Dec 2026, asked for people to be able to remove their own account in
-- both places, and chose: "Erase after 7 days", and for the rule below,
-- "Yes, for this only").
--
-- Until now an account was erased by hand, on an email, and every file that
-- keeps something per account said "clear its rows by hand". This file is
-- that work, written once.
--
-- How it goes:
--   1. Asking (public.account_close_request). At once: the public profile
--      goes off (the username's "find and tag me" switch, remembered so
--      Keep puts it back), the account's repeats are stopped and the games
--      it hosts that have not started are called off through
--      public.game_cancel, so their players are told as for any game called
--      off. A row in private.account_closures says it is waiting, due in 7
--      days. Nothing else changes yet.
--   2. Keeping (public.account_close_keep), any time in those 7 days: the
--      row says kept and the switch is put back. Games called off stay off.
--   3. Erasing (private.account_erase, run each hour by job account-close
--      for accounts whose 7 days are over). See its own comment.
--
-- THE ONE EXCEPTION to the house rule. No database file here holds the
-- three destructive keywords. This file holds one of them, the row removal
-- statement, and only inside the body of private.account_erase, where every
-- such statement names the one account (or a list worked out from it in
-- that same call). The site owner allowed exactly this, for this function.
-- Nowhere else in this file, not in a comment and not inside a word, does
-- any of the three appear, and the check holds the file to that.
--
-- Accounts that are never closed here (private.account_close_team): the
-- site owner's own, the account 550e8400-e29b-41d4-a716-446655440001, any
-- account a turf's listing names as its owner (public.turfs.owner_id: the
-- listing itself would go with it), and any account that carries reviews
-- brought in from elsewhere (public.reviews.source). Asking answers 'team'
-- and erasing raises.
--
-- Additive and safe to run twice. New: one table, private.account_closures,
-- and the functions below. No function from before is replaced, no table
-- from before is altered. One job is added, account-close, hourly.
--
-- The app works before this file: its routes find no function, say so
-- plainly and change nothing.

do $$
begin
  if to_regclass('public.users') is null
     or to_regclass('public.usernames') is null
     or to_regclass('public.username_history') is null
     or to_regclass('public.games') is null
     or to_regclass('public.turfs') is null
     or to_regclass('public.turf_owners') is null
     or to_regclass('public.user_photos') is null
     or to_regclass('private.app_secrets') is null
     or to_regclass('private.account_google_links') is null
     or to_regclass('private.game_series') is null
     or to_regclass('private.game_tags') is null
     or to_regclass('private.review_photos') is null
     or to_regclass('private.tournaments') is null
     or to_regclass('private.auctions') is null
     or to_regclass('private.app_waitlist') is null
     or to_regclass('private.player_stats') is null
     or to_regprocedure('private.account_key_ok(text)') is null
     or to_regprocedure('private.account_for_key(text)') is null
     or to_regprocedure('private.email_site_owner(uuid)') is null
     or to_regprocedure('private.game_start_at(date,time without time zone)') is null
     or to_regprocedure('private.game_recount(uuid)') is null
     or to_regprocedure('public.game_cancel(text,uuid,uuid)') is null
     or to_regprocedure('public.game_series_stop(text,uuid,uuid,boolean)') is null
     or to_regprocedure('public._phone10(text)') is null
     or to_regprocedure('public._is_site_owner(text)') is null then
    raise exception 'account_close: run this after 20270110_app_waitlist_contact.sql';
  end if;
end;
$$;

create table if not exists private.account_closures (
  user_id uuid primary key,
  -- waiting (asked, not yet erased), kept (the person kept the account),
  -- erased, or held (erasing failed five times: for the team to look at).
  state text not null check (state in ('waiting', 'kept', 'erased', 'held')),
  asked_at timestamptz not null default now(),
  due_at timestamptz not null,
  -- 'web' or 'app': where it was asked from.
  via text,
  -- The profile's "find and tag me" switch as it was when asked; Keep puts it back.
  was_taggable boolean,
  kept_at timestamptz,
  erased_at timestamptz,
  -- A nameless row was left in public.users, because other players were part of games this account hosted.
  shell boolean,
  -- What is still to be finished by hand, if anything: {"fb": "<the phone sign-in record's id at Firebase>",
  -- "photo": "<an old profile photo's address>", "google": true}. Emptied by the team once done.
  todo jsonb not null default '{}'::jsonb,
  tries smallint not null default 0,
  last_error text
);
comment on table private.account_closures is 'Accounts asked to be closed (20270111_account_close.sql): one row per account, kept after the account is erased as the note that it was, and when. Holds no name, number or address.';
create index if not exists account_closures_due on private.account_closures (due_at) where state = 'waiting';
alter table private.account_closures enable row level security;
revoke all on private.account_closures from public, anon, authenticated;

-- Accounts that are never closed here.
create or replace function private.account_close_team(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id = '550e8400-e29b-41d4-a716-446655440001'::uuid
      or coalesce(private.email_site_owner(p_user_id), false)
      or exists (select 1 from public.turfs t where t.owner_id = p_user_id)
      or exists (select 1 from public.reviews r where r.user_id = p_user_id and r.source is not null);
$$;
revoke all on function private.account_close_team(uuid) from public, anon, authenticated;

-- The myTapturf sign-in keys ('p:<10 digits>', 'e:<address>') that open this account and no other.
create or replace function private.account_close_keys(p_user_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct c.k), '{}'::text[])
    from (
      select 'p:' || public._phone10(u.phone::text) as k
        from public.users u
       where u.id = p_user_id and public._phone10(u.phone::text) is not null
      union all
      select 'e:' || lower(btrim(u.email::text))
        from public.users u
       where u.id = p_user_id and nullif(btrim(u.email::text), '') is not null
      union all
      select 'e:' || lower(btrim(l.email))
        from private.account_google_links l
       where l.user_id = p_user_id and nullif(btrim(l.email), '') is not null
      union all
      select 'e:' || lower(btrim(a.email::text))
        from auth.users a
       where a.id = p_user_id and nullif(btrim(a.email::text), '') is not null
    ) c
   where private.account_for_key(c.k) = p_user_id;
$$;
revoke all on function private.account_close_keys(uuid) from public, anon, authenticated;

-- What closing this account would do, in numbers, for the page that asks "are you sure".
create or replace function private.account_close_plan(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select g.id
      from public.games g
     where g.creator_id = p_user_id
       and g.removed_at is null
       and coalesce(g.status, 'open') in ('open', 'full')
       and private.game_start_at(g.date, g.start_time) > now()
  ), keys as (
    select private.account_close_keys(p_user_id) as k
  )
  select jsonb_build_object(
    'games', (select count(*) from mine),
    'told', (select count(distinct t.user_id) from (
               select p.user_id from public.game_participants p join mine m on m.id = p.game_id
               union all
               select r.user_id from public.game_requests r join mine m on m.id = r.game_id where r.status = 'pending'
             ) t where t.user_id is distinct from p_user_id),
    'repeats', (select count(*) from private.game_series s where s.host_id = p_user_id and s.active),
    'joined', (select count(*) from public.game_participants p join public.games g on g.id = p.game_id
                where p.user_id = p_user_id and g.creator_id is distinct from p_user_id and g.removed_at is null
                  and coalesce(g.status, 'open') in ('open', 'full')
                  and private.game_start_at(g.date, g.start_time) > now()),
    'turfs', (select count(*) from public.turf_owners o, keys
               where o.status = 'active'
                 and (o.user_id = p_user_id or (o.user_id is null and o.user_key = any(keys.k)))),
    'tournaments', (select count(*) from private.tournaments t where t.user_id = p_user_id and t.status = 'on'),
    'auctions', (select count(*) from private.auctions a where a.user_id = p_user_id and a.status in ('setup', 'live', 'done')));
$$;
revoke all on function private.account_close_plan(uuid) from public, anon, authenticated;

-- Where an account stands, for the sign-in's own read (asked on every profile read, so one key lookup and no more).
create or replace function public.account_close_state(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_due timestamptz;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  select c.due_at into v_due from private.account_closures c where c.user_id = p_user_id and c.state in ('waiting', 'held');
  if not found then
    return jsonb_build_object('r', 'ok', 'state', 'none');
  end if;
  return jsonb_build_object('r', 'ok', 'state', 'waiting', 'due', v_due);
end;
$$;
-- The route's server calls these with the app's anon key and the server key (p_key); the key is the gate.
revoke all on function public.account_close_state(text, uuid) from public, anon, authenticated;
grant execute on function public.account_close_state(text, uuid) to anon;
comment on function public.account_close_state(text, uuid) is 'Server key only: whether this account is waiting to be erased, and when.';

-- What closing would do, and whether it can be asked for here at all.
create or replace function public.account_close_check(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_due timestamptz;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or not exists (select 1 from public.users u where u.id = p_user_id) then
    return jsonb_build_object('r', 'bad');
  end if;
  select c.due_at into v_due from private.account_closures c where c.user_id = p_user_id and c.state in ('waiting', 'held');
  if private.account_close_team(p_user_id) then
    return jsonb_build_object('r', 'ok', 'can', false, 'why', 'team', 'state', 'none');
  end if;
  return jsonb_build_object('r', 'ok', 'can', true,
    'state', case when v_due is null then 'none' else 'waiting' end,
    'due', v_due,
    'plan', private.account_close_plan(p_user_id));
end;
$$;
revoke all on function public.account_close_check(text, uuid) from public, anon, authenticated;
grant execute on function public.account_close_check(text, uuid) to anon;
comment on function public.account_close_check(text, uuid) is 'Server key only: what closing this account would do (games called off, people told, turfs, tournaments, auctions), or that it cannot be closed here.';

-- Asking. Safe to ask twice: the second answer is the first one's date.
create or replace function public.account_close_request(p_key text, p_user_id uuid, p_via text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.account_closures;
  v_tag boolean;
  v_id uuid;
  v_res jsonb;
  v_off integer := 0;
  v_due timestamptz;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or not exists (select 1 from public.users u where u.id = p_user_id) then
    return jsonb_build_object('r', 'bad');
  end if;
  if private.account_close_team(p_user_id) then
    return jsonb_build_object('r', 'team');
  end if;
  perform pg_advisory_xact_lock(hashtext('account_close'), hashtext(p_user_id::text));
  select * into v_row from private.account_closures c where c.user_id = p_user_id;
  if found and v_row.state in ('waiting', 'held') then
    return jsonb_build_object('r', 'ok', 'state', 'waiting', 'due', v_row.due_at, 'again', true);
  end if;
  if found and v_row.state = 'erased' then
    return jsonb_build_object('r', 'bad');
  end if;

  v_tag := (select n.taggable from public.usernames n where n.user_id = p_user_id);
  v_due := now() + interval '7 days';
  insert into private.account_closures as c (user_id, state, asked_at, due_at, via, was_taggable)
  values (p_user_id, 'waiting', now(), v_due, case when p_via in ('web', 'app') then p_via end, v_tag)
  on conflict (user_id) do update
    set state = 'waiting', asked_at = now(), due_at = excluded.due_at, via = excluded.via,
        was_taggable = excluded.was_taggable, kept_at = null, tries = 0, last_error = null, todo = '{}'::jsonb;

  -- The public profile goes off now.
  update public.usernames n set taggable = false, updated_at = now() where n.user_id = p_user_id and n.taggable;

  -- Repeats stop, and their games not yet played are called off with them.
  for v_id in select s.id from private.game_series s where s.host_id = p_user_id and s.active loop
    v_res := public.game_series_stop(p_key, p_user_id, v_id, true);
    v_off := v_off + coalesce((v_res ->> 'cancelled')::integer, 0);
  end loop;
  -- Every other game it hosts that has not started: called off, its players told.
  for v_id in
    select g.id from public.games g
     where g.creator_id = p_user_id
       and g.removed_at is null
       and coalesce(g.status, 'open') in ('open', 'full')
       and private.game_start_at(g.date, g.start_time) > now()
  loop
    v_res := public.game_cancel(p_key, p_user_id, v_id);
    if v_res ->> 'r' = 'ok' then
      v_off := v_off + 1;
    end if;
  end loop;

  return jsonb_build_object('r', 'ok', 'state', 'waiting', 'due', v_due, 'off', v_off);
end;
$$;
revoke all on function public.account_close_request(text, uuid, text) from public, anon, authenticated;
grant execute on function public.account_close_request(text, uuid, text) to anon;
comment on function public.account_close_request(text, uuid, text) is 'Server key only: this account asks to be closed. Its profile goes off and the games it hosts that have not started are called off now; it is erased 7 days on unless kept. A team account is refused (team).';

-- Keeping the account after all.
create or replace function public.account_close_keep(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.account_closures;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or not exists (select 1 from public.users u where u.id = p_user_id) then
    return jsonb_build_object('r', 'bad');
  end if;
  perform pg_advisory_xact_lock(hashtext('account_close'), hashtext(p_user_id::text));
  select * into v_row from private.account_closures c where c.user_id = p_user_id;
  if not found or v_row.state not in ('waiting', 'held') then
    return jsonb_build_object('r', 'ok', 'state', 'none', 'was', false);
  end if;
  update private.account_closures c
     set state = 'kept', kept_at = now(), tries = 0, last_error = null, todo = '{}'::jsonb
   where c.user_id = p_user_id;
  if v_row.was_taggable then
    update public.usernames n set taggable = true, updated_at = now() where n.user_id = p_user_id and not n.taggable;
  end if;
  return jsonb_build_object('r', 'ok', 'state', 'none', 'was', true);
end;
$$;
revoke all on function public.account_close_keep(text, uuid) from public, anon, authenticated;
grant execute on function public.account_close_keep(text, uuid) to anon;
comment on function public.account_close_keep(text, uuid) is 'Server key only: the account is kept after all. The profile switch goes back as it was; games called off stay off.';

-- The route's note of what it could not finish itself: the phone sign-in record at Firebase, by its id there.
create or replace function public.account_close_note(p_key text, p_user_id uuid, p_fb text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_fb is not null and p_fb !~ '^[A-Za-z0-9]{6,128}$' then
    return jsonb_build_object('r', 'bad');
  end if;
  update private.account_closures c
     set todo = case when p_fb is null then c.todo - 'fb' else c.todo || jsonb_build_object('fb', p_fb) end
   where c.user_id = p_user_id and c.state = 'waiting';
  return jsonb_build_object('r', 'ok');
end;
$$;
revoke all on function public.account_close_note(text, uuid, text) from public, anon, authenticated;
grant execute on function public.account_close_note(text, uuid, text) to anon;
comment on function public.account_close_note(text, uuid, text) is 'Server key only: notes (or clears) the id of a phone sign-in record the route could not remove at Firebase, for the team.';

-- Erasing one account. Called only by the hourly job, for an account whose
-- 7 days are over; it does nothing for any other.
--
-- What goes, all of it this account's own: its profile row, username and
-- the names it had, its sign-in links and its Google sign-in record, its
-- requests, alerts, emails waiting to go, notification settings, the
-- records of what it used (tools, map, Ask, sign-ins, city), its reviews
-- with their votes, notes and flags, its match history, cricket numbers,
-- waitlist place, auction allowance and the games it hosted that nobody
-- else was part of.
--
-- What is cut loose and stays: a tournament or an auction it started (no
-- account on it any more), a player or a team owner it was tagged as in
-- somebody's auction (the tag goes, the typed name stays), a tap on Call or
-- WhatsApp (counted, no account), a turf it suggested changes to.
--
-- What ends: its claims on turfs (the turf is unclaimed again; the photos
-- it put on the page are held back, as when a claim is taken away).
--
-- Photos: its profile and review photos are marked as no longer shown, and
-- the photo jobs that already run take the files out of storage.
--
-- Games other people are part of. A game this account hosted that another
-- account joined, asked to join, or was tagged or invited to is theirs
-- too, so it stays, with nothing of the host on it: the name reads
-- "Former player", no number, no picture, no note, no updates. Then one
-- row stays in public.users for those games to point at, with the same
-- name and nothing else (shell). With no such game, the row goes.
create or replace function private.account_erase(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v_row private.account_closures;
  v_user public.users;
  v_key text;
  v_keys text[];
  v_names text[];
  v_uids uuid[];
  v_kept uuid[];
  v_kept_series uuid[];
  v_touched uuid[];
  v_shell boolean;
  v_todo jsonb;
  v_id uuid;
begin
  if p_user_id is null then
    raise exception 'account_erase: no account';
  end if;
  perform pg_advisory_xact_lock(hashtext('account_close'), hashtext(p_user_id::text));
  select * into v_row from private.account_closures c where c.user_id = p_user_id for update;
  if not found or v_row.state <> 'waiting' or v_row.due_at > now() then
    return jsonb_build_object('r', 'none');
  end if;
  select * into v_user from public.users u where u.id = p_user_id for update;
  if not found then
    update private.account_closures c set state = 'erased', erased_at = now(), shell = false where c.user_id = p_user_id;
    return jsonb_build_object('r', 'gone');
  end if;
  if private.account_close_team(p_user_id) then
    raise exception 'account_erase: a team account is never erased';
  end if;
  v_key := (select s.value from private.app_secrets s where s.name = 'account');
  if v_key is null then
    raise exception 'account_erase: no account key';
  end if;
  v_todo := coalesce(v_row.todo, '{}'::jsonb);
  v_keys := private.account_close_keys(p_user_id);
  v_names := array(
    select n.username from public.usernames n where n.user_id = p_user_id
    union
    select h.username from public.username_history h where h.user_id = p_user_id
    union
    select a.username from private.username_assigned a where a.user_id = p_user_id);

  -- 1. Games it hosts that have not started (any made since it asked): called off, their players told.
  for v_id in select s.id from private.game_series s where s.host_id = p_user_id and s.active loop
    perform public.game_series_stop(v_key, p_user_id, v_id, true);
  end loop;
  for v_id in
    select g.id from public.games g
     where g.creator_id = p_user_id
       and coalesce(g.status, 'open') in ('open', 'full')
       and private.game_start_at(g.date, g.start_time) > now()
  loop
    perform public.game_cancel(v_key, p_user_id, v_id);
  end loop;

  -- 2. The hosted games other people are part of stay; the others go with the account.
  v_kept := array(
    select g.id from public.games g
     where g.creator_id = p_user_id
       and (exists (select 1 from public.game_participants p where p.game_id = g.id and p.user_id is distinct from p_user_id)
         or exists (select 1 from public.game_requests r where r.game_id = g.id and r.user_id is distinct from p_user_id)
         or exists (select 1 from private.game_tags t where t.game_id = g.id and t.user_id <> p_user_id)
         or exists (select 1 from private.game_invites i where i.game_id = g.id and i.user_id <> p_user_id)));
  v_kept_series := array(
    select distinct g.series_id from public.games g where g.id = any(v_kept) and g.series_id is not null);
  -- Other hosts' games this account is in, or tagged on: their counts are worked out again once it is out.
  v_touched := array(
    select p.game_id from public.game_participants p join public.games g on g.id = p.game_id
     where p.user_id = p_user_id and g.creator_id is distinct from p_user_id
    union
    select t.game_id from private.game_tags t join public.games g on g.id = t.game_id
     where t.user_id = p_user_id and g.creator_id is distinct from p_user_id);

  delete from public.game_participants p where p.user_id = p_user_id and not (p.game_id = any(v_kept));
  delete from public.game_requests r where r.user_id = p_user_id;
  delete from private.game_tags t where t.user_id = p_user_id;
  delete from private.game_tags t where t.host_id = p_user_id and not (t.game_id = any(v_kept));
  delete from private.game_invites i where i.user_id = p_user_id;
  delete from private.game_invites i where i.host_id = p_user_id and not (i.game_id = any(v_kept));
  delete from private.game_squads q where q.user_id = p_user_id;
  delete from private.game_squads q where q.host_id = p_user_id and not (q.series_id = any(v_kept_series));
  delete from private.game_fill_nudges f where f.host_id = p_user_id;
  delete from private.game_alerts a where a.user_id = p_user_id;
  delete from private.ready_players y where y.user_id = p_user_id;
  delete from private.game_series_dates d
   where d.series_id in (select s.id from private.game_series s where s.host_id = p_user_id)
     and (not (d.series_id = any(v_kept_series)) or not (d.game_id = any(v_kept)));
  delete from private.game_series s where s.host_id = p_user_id and not (s.id = any(v_kept_series));
  update private.game_series s set host_phone = '', active = false where s.host_id = p_user_id;
  delete from public.games g where g.creator_id = p_user_id and not (g.id = any(v_kept));
  update public.games g
     set host_name = 'Former player', host_phone = '', host_profile_image_url = null,
         description = null, updates = '[]'::jsonb, updated_at = now()
   where g.creator_id = p_user_id and g.id = any(v_kept);
  foreach v_id in array v_touched loop
    perform private.game_recount(v_id);
  end loop;

  -- 3. Reviews: the photos are marked as no longer shown (the photo job takes the files out), then the rest goes.
  update private.review_photos p
     set status = case when p.status = 'uploading' then 'expired' else 'removed' end,
         ended_at = coalesce(p.ended_at, now())
   where p.user_id = p_user_id and p.files_gone_at is null and p.status not in ('removed', 'hidden', 'expired');
  update private.review_photos p set verdict = null where p.user_id = p_user_id and p.verdict is not null;
  delete from private.review_notes n where n.user_id = p_user_id;
  delete from private.review_flags f where f.user_id = p_user_id;
  delete from private.review_saves s where s.user_id = p_user_id;
  delete from public.review_votes v where v.user_id = p_user_id;
  delete from public.reviews r where r.user_id = p_user_id and r.source is null;
  update private.review_removal_requests q
     set asked_account = null, asked_key = 'x:erased'
   where q.asked_account = p_user_id or q.asked_key = any(v_keys);

  -- 4. Turfs: its claims end (as when a claim is taken away, so the photos it added are held back), then go.
  update public.turf_owners o
     set status = 'revoked', decided_at = now()
   where (o.user_id = p_user_id or (o.user_id is null and o.user_key = any(v_keys)))
     and o.status = 'active';
  delete from public.turf_owners o where o.user_id = p_user_id or (o.user_id is null and o.user_key = any(v_keys));
  update public.turf_owner_photos p set user_key = 'x:erased' where p.user_key = any(v_keys);
  update public.turf_owner_photos p set removed_by = 'x:erased' where p.removed_by = any(v_keys);
  update public.turf_edit_log l set user_key = 'x:erased' where l.user_key = any(v_keys);
  update private.turf_owner_events e
     set user_key = 'x:erased', user_id = null
   where e.user_id = p_user_id or e.user_key = any(v_keys);
  delete from private.claim_phone_checks k where k.user_key = any(v_keys);
  update public.turf_suggestions s set user_id = null, submitter_name = null where s.user_id = p_user_id;
  update public.turf_contact_clicks k set user_id = null where k.user_id = p_user_id;
  delete from private.booking_requests b where b.user_id = p_user_id;
  delete from public.bookings b where b.user_id = p_user_id;

  -- 5. Tournaments, auctions and scoring: what it started stays, with no account on it.
  update private.tournaments t set user_id = null where t.user_id = p_user_id;
  delete from private.tournament_helpers h where h.user_id = p_user_id;
  update private.auctions a set user_id = null where a.user_id = p_user_id;
  update private.auction_players p set user_id = null where p.user_id = p_user_id;
  update private.auction_players p set username = null where p.username = any(v_names);
  update private.auction_teams t set owner_username = null where t.owner_username = any(v_names);
  delete from private.auction_allowances a where a.user_id = p_user_id;
  delete from private.live_link_starts l where l.user_id = p_user_id;
  delete from private.saved_matches m where m.user_id = p_user_id;
  delete from private.player_stats s where s.user_id = p_user_id;
  delete from private.player_imports i where i.user_id = p_user_id;
  delete from private.player_import_reads i where i.user_id = p_user_id;
  delete from private.player_badges b where b.user_id = p_user_id;

  -- 6. What it used, was sent and was asked.
  delete from public.notifications n where n.user_id = p_user_id;
  delete from private.push_sends s where s.user_id = p_user_id;
  delete from private.push_subscriptions s where s.user_id = p_user_id;
  -- The phone app's push (20270111_expo_push.sql): only once that file has run.
  if to_regclass('private.expo_push_tokens') is not null then
    delete from private.expo_push_sends s where s.user_id = p_user_id;
    delete from private.expo_push_tokens t where t.user_id = p_user_id;
  end if;
  delete from private.email_outbox o where o.user_id = p_user_id;
  delete from private.email_prefs e where e.user_id = p_user_id;
  delete from private.tool_use_log l where l.user_id = p_user_id;
  delete from private.map_account_days d where d.user_id = p_user_id;
  delete from private.whatsapp_shares w where w.user_id = p_user_id;
  delete from public.ask_queries q where q.user_id = p_user_id;
  delete from private.app_waitlist_sends s where s.waitlist_id in (select w.id from private.app_waitlist w where w.user_id = p_user_id);
  delete from private.app_waitlist w where w.user_id = p_user_id;
  update private.app_waitlist w set ref_by = null where w.ref_by = p_user_id;
  delete from public.user_logins l where l.user_id = p_user_id;
  delete from public.user_signup_context c where c.user_id = p_user_id;
  delete from private.user_cities c where c.user_id = p_user_id;
  delete from private.user_contact_emails e where e.user_id = p_user_id;

  -- 7. Its profile photos: marked as no longer shown; the photo job takes the files out of storage.
  update public.user_photos p
     set status = case when p.status = 'uploading' then 'expired' else 'removed' end,
         ended_at = coalesce(p.ended_at, now())
   where p.user_id = p_user_id and p.files_gone_at is null and p.status in ('uploading', 'live');
  update public.user_photos p set verdict = null where p.user_id = p_user_id and p.verdict is not null;
  -- A photo from before those jobs sits in an older bucket they do not reach: noted for the team.
  if v_user.profile_image_url like '%/storage/v1/object/public/profile-photos/%' then
    v_todo := v_todo || jsonb_build_object('photo', v_user.profile_image_url);
  end if;

  -- 8. Its username and the names it had.
  delete from public.usernames n where n.user_id = p_user_id;
  delete from public.username_history h where h.user_id = p_user_id;
  delete from private.username_assigned a where a.user_id = p_user_id;
  delete from private.username_changes c where c.user_id = p_user_id;

  -- 9. Its sign-ins. A Google sign-in record goes only when it opens this account and no other:
  --    never one that is joined to another account, never one that has a profile row of its own elsewhere.
  v_uids := array(
    select x.id from (
      select l.auth_uid as id from private.account_google_links l where l.user_id = p_user_id and l.ended_at is null
      union
      select a.id from auth.users a where a.id = p_user_id
    ) x
    where not exists (select 1 from private.account_google_links o
                       where o.auth_uid = x.id and o.user_id <> p_user_id and o.ended_at is null)
      and (x.id = p_user_id or not exists (select 1 from public.users o where o.id = x.id)));
  if exists (select 1 from private.account_google_links l
              where l.user_id = p_user_id and l.ended_at is null and not (l.auth_uid = any(v_uids))) then
    v_todo := v_todo || jsonb_build_object('google', true);
  end if;
  delete from private.account_link_legs g
   where g.intent_id in (select i.id from private.account_link_intents i where i.user_id = p_user_id);
  delete from private.account_link_intents i where i.user_id = p_user_id;
  delete from private.account_google_links l where l.user_id = p_user_id;
  delete from private.google_own_row_asked q where q.auth_uid = any(v_uids);
  delete from private.legacy_email_rows r where r.user_id = p_user_id;
  delete from private.otp_proofs o where o.user_id = p_user_id;
  delete from private.phone_links l where l.user_id = p_user_id;
  delete from private.phone_verified v where v.user_id = p_user_id;
  delete from auth.users a where a.id = any(v_uids);

  -- 10. The profile row itself.
  v_shell := cardinality(v_kept) > 0;
  if v_shell then
    update public.users u
       set name = 'Former player', email = null, phone = null, firebase_uid = null, password = null,
           pin = null, pin_attempts = 0, pin_locked_until = null, profile_image_url = null,
           signup_context = null, is_verified = false, role = 'user', updated_at = now()
     where u.id = p_user_id;
  else
    -- The listing of a turf would go with its owner's row: stop here if one names this account after all.
    if exists (select 1 from public.turfs t where t.owner_id = p_user_id) then
      raise exception 'account_erase: a turf names this account as its owner';
    end if;
    delete from public.users u where u.id = p_user_id;
  end if;
  -- (The profile row's own trigger notes a changed number; that note goes too.)
  delete from private.users_phone_changes c where c.user_id = p_user_id;

  update private.account_closures c
     set state = 'erased', erased_at = now(), shell = v_shell, todo = v_todo, was_taggable = null, last_error = null
   where c.user_id = p_user_id;
  return jsonb_build_object('r', 'ok', 'shell', v_shell, 'kept', cardinality(v_kept));
end;
$$;
revoke all on function private.account_erase(uuid) from public, anon, authenticated;
comment on function private.account_erase(uuid) is 'Erases one account whose 7 days are over (job account-close). The one function in these files that removes rows; every statement names the one account. Never a team account.';

-- The hourly job: erase the accounts whose 7 days are over, one at a time, each on its own (a failure in one
-- leaves that one as it was, to be tried again; after five tries it is held for the team).
create or replace function private.account_close_run(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n_ok integer := 0;
  n_bad integer := 0;
begin
  if not pg_try_advisory_xact_lock(hashtext('private.account_close_run')) then
    return jsonb_build_object('r', 'busy');
  end if;
  for r in
    select c.user_id from private.account_closures c
     where c.state = 'waiting' and c.due_at <= p_now
     order by c.due_at
     limit 20
  loop
    begin
      perform private.account_erase(r.user_id);
      n_ok := n_ok + 1;
    exception when others then
      n_bad := n_bad + 1;
      update private.account_closures c
         set tries = c.tries + 1,
             last_error = substr(sqlerrm, 1, 300),
             state = case when c.tries + 1 >= 5 then 'held' else c.state end
       where c.user_id = r.user_id;
      raise warning 'account_close_run: could not erase an account: %', sqlerrm;
    end;
  end loop;
  return jsonb_build_object('r', 'ok', 'erased', n_ok, 'failed', n_bad);
end;
$$;
revoke all on function private.account_close_run(timestamptz) from public, anon, authenticated;
comment on function private.account_close_run(timestamptz) is 'Hourly (job account-close): erases the accounts whose 7 days are over, 20 at most a run.';

do $$
begin
  if to_regclass('cron.job') is not null and to_regprocedure('cron.schedule(text,text,text)') is not null then
    if not exists (select 1 from cron.job j where j.jobname = 'account-close') then
      perform cron.schedule('account-close', '43 * * * *', 'select private.account_close_run()');
    end if;
  end if;
end;
$$;

-- For the admin page: how many are waiting, erased and held, and what is left for the team to finish.
create or replace function public.admin_account_closures(p_firebase_token text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'waiting', (select count(*) from private.account_closures c where c.state = 'waiting'),
    'held', (select count(*) from private.account_closures c where c.state = 'held'),
    'kept', (select count(*) from private.account_closures c where c.state = 'kept'),
    'erased', (select count(*) from private.account_closures c where c.state = 'erased'),
    'rows', coalesce((
      select jsonb_agg(x.j order by x.at desc)
        from (
          select greatest(c.asked_at, coalesce(c.erased_at, c.asked_at)) as at,
                 jsonb_build_object(
                   'id', c.user_id, 'state', c.state, 'asked', c.asked_at, 'due', c.due_at, 'erased', c.erased_at,
                   'via', c.via, 'shell', c.shell, 'todo', c.todo, 'tries', c.tries, 'error', c.last_error,
                   'name', (select u.name from public.users u where u.id = c.user_id and c.state in ('waiting', 'held'))) as j
            from private.account_closures c
           where c.state in ('waiting', 'held') or (c.state = 'erased' and (c.todo <> '{}'::jsonb or c.erased_at > now() - interval '30 days'))
           order by 1 desc
           limit 100
        ) x), '[]'::jsonb));
end;
$$;
revoke all on function public.admin_account_closures(text) from public, anon, authenticated;
grant execute on function public.admin_account_closures(text) to anon, authenticated;
comment on function public.admin_account_closures(text) is 'Site owner only: accounts waiting to be erased, held, and lately erased, with what is left for the team to finish by hand.';

-- The team has finished what was left for one erased account (the old photo, the Firebase record).
create or replace function public.admin_account_closure_done(p_firebase_token text, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update private.account_closures c set todo = '{}'::jsonb where c.user_id = p_user_id and c.state = 'erased';
  return jsonb_build_object('ok', found);
end;
$$;
revoke all on function public.admin_account_closure_done(text, uuid) from public, anon, authenticated;
grant execute on function public.admin_account_closure_done(text, uuid) to anon, authenticated;
comment on function public.admin_account_closure_done(text, uuid) is 'Site owner only: clears the note of what was left to finish by hand for one erased account.';
