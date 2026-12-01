set local lock_timeout = '5s';

-- Regulars of a repeat game, their reminders, and a host's pointer to
-- players who are ready (the site owner, 1 Dec 2026: "We already have
-- recurring games through the repeat option. Let's enhance that with
-- previous participant invitations, regular squads, reminders and
-- replacement player discovery through Ready to Play").
-- Run after 20261211_game_invites.sql.
--
-- A repeat's host keeps a list of regulars (30 at most), picked from the
-- people who played in their earlier games. A regular is told once when
-- added and can leave at any time; someone who left the regulars of any of
-- a host's repeats cannot be added to any of that host's repeats again, and
-- neither can someone who said no to that host's own invitation in the
-- last 14 days. A host adds 40 regulars in 24 hours at the most. Nothing
-- about a squad is on any public page.
--
-- One job, every hour, working only between 8 in the morning and 10 at
-- night in India (so nothing reaches a phone at night), does three things,
-- each an in-app notification and never an email or SMS:
--   1. Asks the regulars. For the next game of a repeat (only the soonest
--      one, so a daily repeat asks about one game at a time), when it is
--      open, starts in the next 72 hours and has a spot free, every regular
--      not already in it, waiting on it or invited to it gets one invitation
--      (private.game_invites, source squad), answered like any invitation:
--      "I'm in" or "Can't make it". It holds no spot.
--   2. Reminds once. A regular (still one) who has not answered 12 hours
--      on, with the game inside 24 hours and a spot still free, is asked
--      once more. Leaving the regulars, or being taken off, ends the
--      invitations still waiting.
--   3. Points the host at ready players. A game (a repeat's or not) that is
--      open, starts in 2 to 24 hours and has a spot free, while at least
--      one player the host could invite is ready in its city and sport:
--      the host is told how many spots and how many players, once a game
--      and twice in 24 hours at the most. The numbers are the real ones.
--
-- Additive and safe to run twice. Replaced: none. No table of an earlier
-- file is altered and no grant or policy changes. Before this file the
-- routes find no function and the Regulars card is simply absent. To stop
-- the job: select cron.alter_job((select jobid from cron.job where jobname
-- = 'game-squads'), active := false).
--
-- Tables (schema private, RLS on, no policy, no grant; no foreign key to
-- public.users, so when an account is erased clear its rows here by hand,
-- user_id or host_id):
--   private.game_squads        series_id, user_id, host_id, ref (the handle
--     a host's list carries), status (on, left, removed), added_at, changed_at.
--   private.game_fill_nudges   game_id, host_id, at: that a host was pointed
--     at ready players for a game, so it happens once.
--
-- Functions (server key; p_user_id is the caller the route verified):
--   public.game_squad_for(p_key, p_user_id, p_series_id)
--   public.game_squad_add(p_key, p_user_id, p_series_id, p_ref)
--   public.game_squad_remove(p_key, p_user_id, p_series_id, p_ref)
--   public.game_squad_leave(p_key, p_user_id, p_series_id)
--   private.game_squads_run(p_now)   the job

do $$
begin
  if to_regclass('private.game_invites') is null
     or to_regclass('private.game_series') is null
     or to_regprocedure('private.invite_blocked(uuid, uuid, uuid)') is null
     or to_regprocedure('private.invite_game_open(public.games)') is null
     or to_regprocedure('private.invite_short_name(text)') is null
     or to_regprocedure('private.invite_first_name(text, text)') is null
     or to_regprocedure('private.invite_cool_days()') is null
     or to_regprocedure('private.ready_on(private.ready_players)') is null then
    raise exception 'game_squads: run this after 20261211_game_invites.sql and the repeats file';
  end if;
end
$$;

create table if not exists private.game_squads (
  series_id uuid not null,
  user_id uuid not null,
  host_id uuid not null,
  ref uuid not null default gen_random_uuid(),
  status text not null default 'on' check (status in ('on', 'left', 'removed')),
  added_at timestamptz not null default now(),
  changed_at timestamptz,
  primary key (series_id, user_id)
);
create unique index if not exists game_squads_ref_idx on private.game_squads (ref);
alter table private.game_squads enable row level security;
revoke all on private.game_squads from public, anon, authenticated;
comment on table private.game_squads is 'The regulars of a repeat game, kept by its host: asked before each game by the squad job. A regular can leave; someone who left is not added again.';

create table if not exists private.game_fill_nudges (
  game_id uuid primary key,
  host_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists game_fill_nudges_host_idx on private.game_fill_nudges (host_id, at);
alter table private.game_fill_nudges enable row level security;
revoke all on private.game_fill_nudges from public, anon, authenticated;
comment on table private.game_fill_nudges is 'That a game''s host was told once that spots are open and players are ready to play.';

create or replace function private.squad_max()
returns integer language sql immutable set search_path = '' as $$ select 30 $$;
revoke all on function private.squad_max() from public, anon, authenticated;

-- Regulars one host may add in 24 hours, over all their repeats.
create or replace function private.squad_add_day_max()
returns integer language sql immutable set search_path = '' as $$ select 40 $$;
revoke all on function private.squad_add_day_max() from public, anon, authenticated;

-- The invitations the squad job sent someone for a repeat's games that still wait are ended (nobody is told):
-- when they leave the regulars, or the host takes them off.
create or replace function private.squad_end_invites(p_series_id uuid, p_user_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_n integer;
begin
  update private.game_invites i set status = 'no', answered_at = now()
   where i.user_id = p_user_id and i.source = 'squad' and i.status = 'pending'
     and i.game_id in (select g.id from public.games g where g.series_id = p_series_id);
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function private.squad_end_invites(uuid, uuid) from public, anon, authenticated;

-- "today", "tomorrow" or "on Sat 5 Dec", by India's calendar.
create or replace function private.squad_day_words(p_day date)
returns text language sql stable set search_path = '' as $$
  select case when p_day = (now() at time zone 'Asia/Kolkata')::date then 'today'
              when p_day = (now() at time zone 'Asia/Kolkata')::date + 1 then 'tomorrow'
              else 'on ' || to_char(p_day, 'Dy FMDD Mon') end
$$;
revoke all on function private.squad_day_words(date) from public, anon, authenticated;

-- "1 spot is open." / "3 spots are open."
create or replace function private.squad_spots_words(p_spots integer)
returns text language sql immutable set search_path = '' as $$
  select case when p_spots = 1 then '1 spot is open.' else p_spots::text || ' spots are open.' end
$$;
revoke all on function private.squad_spots_words(integer) from public, anon, authenticated;

-- The player behind a handle from the host's own earlier lineups (as an invitation's "past" kind reads it).
create or replace function private.squad_past_player(p_host_id uuid, p_ref uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select p.user_id
    from public.game_participants p
    join public.games g on g.id = p.game_id
   where p.id = p_ref and g.creator_id = p_host_id
     and coalesce(g.status, 'open') <> 'cancelled'
     and private.game_start_at(g.date, g.start_time) <= now()
     and g.date >= (now() at time zone 'Asia/Kolkata')::date - private.invite_past_days()
$$;
revoke all on function private.squad_past_player(uuid, uuid) from public, anon, authenticated;

-- A repeat's regulars. The host: {r: ok, host: true, active, max, squad: [{ref, name, photo}], can: [{ref, name,
-- photo, games, series}]}: can is who could be added (people from the host's earlier games in the last 180 days
-- who are not regulars, did not leave the regulars of any of this host's repeats and did not say no to this host's
-- own invitation in the last 14 days), those who played this repeat first. These people were in the host's own
-- public lineups, so a row has their photo, and its handle is the id of their row in that lineup. Anyone else: {r: ok, host: false,
-- mine: true when they are a regular}. r: unavailable, bad, gone.
create or replace function public.game_squad_for(p_key text, p_user_id uuid, p_series_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_series private.game_series;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_series_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into v_series from private.game_series s where s.id = p_series_id;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  if v_series.host_id is distinct from p_user_id then
    return jsonb_build_object('r', 'ok', 'host', false, 'mine',
      exists (select 1 from private.game_squads q where q.series_id = p_series_id and q.user_id = p_user_id and q.status = 'on'));
  end if;
  return jsonb_build_object('r', 'ok', 'host', true, 'active', v_series.active, 'max', private.squad_max(),
    'squad', coalesce((
      select jsonb_agg(jsonb_build_object('ref', q.ref, 'name', private.invite_short_name(u.name::text), 'photo', u.profile_image_url)
                       order by q.added_at, q.ref)
        from private.game_squads q
        join public.users u on u.id = q.user_id
       where q.series_id = p_series_id and q.status = 'on'), '[]'::jsonb),
    'can', coalesce((
      select jsonb_agg(jsonb_build_object('ref', x.ref, 'name', private.invite_short_name(x.name), 'photo', x.photo, 'games', x.games, 'series', x.series)
                       order by x.series desc, x.games desc, x.last_day desc, x.ref)
        from (select (array_agg(p.id order by g.date desc, p.id))[1] as ref,
                     max(u.name::text) as name, max(u.profile_image_url) as photo,
                     count(*)::integer as games, max(g.date) as last_day,
                     bool_or(coalesce(g.series_id = p_series_id, false)) as series
                from public.games g
                join public.game_participants p on p.game_id = g.id
                join public.users u on u.id = p.user_id
               where g.creator_id = p_user_id and p.user_id <> p_user_id
                 and coalesce(g.status, 'open') <> 'cancelled'
                 and private.game_start_at(g.date, g.start_time) <= now()
                 and g.date >= (now() at time zone 'Asia/Kolkata')::date - private.invite_past_days()
                 and not exists (select 1 from private.game_squads q
                                  where q.user_id = p.user_id
                                    and ((q.series_id = p_series_id and q.status = 'on') or (q.host_id = p_user_id and q.status = 'left')))
                 and not exists (select 1 from private.game_invites i
                                  where i.host_id = p_user_id and i.user_id = p.user_id and i.status = 'no' and i.source <> 'squad'
                                    and i.answered_at > now() - make_interval(days => private.invite_cool_days()))
               group by p.user_id
               order by series desc, games desc, last_day desc
               limit 30) x), '[]'::jsonb));
end;
$$;

revoke all on function public.game_squad_for(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.game_squad_for(text, uuid, uuid) to anon;
comment on function public.game_squad_for(text, uuid, uuid) is 'Server key only: a repeat''s host reads its regulars and who could be added (a first name and last initial, a photo); anyone else reads only whether they are one.';

-- The host adds a regular by a handle from game_squad_for's can list. Told once, the first time. Answers
-- {r: ok} or r: unavailable, bad, gone (the repeat), not_host, closed (the repeat has stopped), away (not
-- someone from the host's earlier games), no with why own, left (they left the regulars of one of this
-- host's repeats, so this host cannot add them again) or cool (they said no to this host's own invitation in
-- the last 14 days), many (30 regulars), limit (40 added by this host in 24 hours).
create or replace function public.game_squad_add(p_key text, p_user_id uuid, p_series_id uuid, p_ref uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_series private.game_series;
  v_target uuid;
  v_row private.game_squads;
  v_next uuid;
  v_place text;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_series_id is null or p_ref is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into v_series from private.game_series s where s.id = p_series_id for update;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  if v_series.host_id is distinct from p_user_id then
    return jsonb_build_object('r', 'not_host');
  end if;
  if v_series.active is not true then
    return jsonb_build_object('r', 'closed');
  end if;
  v_target := private.squad_past_player(p_user_id, p_ref);
  if v_target is null or not exists (select 1 from public.users u where u.id = v_target) then
    return jsonb_build_object('r', 'away');
  end if;
  if v_target = p_user_id then
    return jsonb_build_object('r', 'no', 'why', 'own');
  end if;
  -- Leaving is for good, and for every repeat of this host.
  if exists (select 1 from private.game_squads q where q.host_id = p_user_id and q.user_id = v_target and q.status = 'left') then
    return jsonb_build_object('r', 'no', 'why', 'left');
  end if;
  select * into v_row from private.game_squads q where q.series_id = p_series_id and q.user_id = v_target for update;
  if found and v_row.status = 'on' then
    return jsonb_build_object('r', 'ok');
  end if;
  -- Someone who just said no to this host is not made a regular to be asked again.
  if exists (select 1 from private.game_invites i
              where i.host_id = p_user_id and i.user_id = v_target and i.status = 'no' and i.source <> 'squad'
                and i.answered_at > now() - make_interval(days => private.invite_cool_days())) then
    return jsonb_build_object('r', 'no', 'why', 'cool');
  end if;
  if (select count(*) from private.game_squads q where q.series_id = p_series_id and q.status = 'on') >= private.squad_max() then
    return jsonb_build_object('r', 'many');
  end if;
  if v_row.user_id is not null then
    -- Taken off by the host before, and added again: back on, and not told a second time.
    update private.game_squads q set status = 'on', changed_at = now() where q.series_id = p_series_id and q.user_id = v_target;
    return jsonb_build_object('r', 'ok');
  end if;
  if (select count(*) from private.game_squads q where q.host_id = p_user_id and q.added_at > now() - interval '1 day') >= private.squad_add_day_max() then
    return jsonb_build_object('r', 'limit');
  end if;
  insert into private.game_squads (series_id, user_id, host_id) values (p_series_id, v_target, p_user_id);
  select g.id into v_next from public.games g
   where g.series_id = p_series_id and coalesce(g.status, 'open') in ('open', 'full')
     and private.game_start_at(g.date, g.start_time) > now()
   order by g.date, g.start_time limit 1;
  v_place := left(coalesce(nullif(btrim((select t.name::text from public.turfs t where t.id = v_series.turf_id)), ''),
                           nullif(btrim(v_series.venue_name), ''), 'the venue'), 60);
  perform private.game_notify(v_target, 'game_squad_added', 'You''re a regular',
    private.invite_first_name((select u.name::text from public.users u where u.id = p_user_id), 'A host')
      || ' added you to the regulars of their repeat ' || coalesce(private.game_sport_text(v_series.sport), 'game')
      || ' at ' || v_place || '. You''ll be asked before each game, and you can leave the regulars any time.',
    jsonb_strip_nulls(jsonb_build_object('seriesId', p_series_id, 'gameId', v_next)));
  return jsonb_build_object('r', 'ok');
end;
$$;

revoke all on function public.game_squad_add(text, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.game_squad_add(text, uuid, uuid, uuid) to anon;
comment on function public.game_squad_add(text, uuid, uuid, uuid) is 'Server key only: a repeat''s host adds a regular from the people of their earlier games. 30 a repeat and 40 a host in 24 hours; told once; never someone who left the regulars of any of this host''s repeats, or said no to this host in the last 14 days.';

-- The host takes a regular off, by the handle of game_squad_for's squad list. Nobody is told. ok or gone.
create or replace function public.game_squad_remove(p_key text, p_user_id uuid, p_series_id uuid, p_ref uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_series_id is null or p_ref is null then
    return jsonb_build_object('r', 'bad');
  end if;
  if not exists (select 1 from private.game_series s where s.id = p_series_id and s.host_id = p_user_id) then
    return jsonb_build_object('r', 'not_host');
  end if;
  update private.game_squads q set status = 'removed', changed_at = now()
   where q.series_id = p_series_id and q.ref = p_ref and q.status = 'on'
  returning q.user_id into v_user;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  perform private.squad_end_invites(p_series_id, v_user);
  return jsonb_build_object('r', 'ok');
end;
$$;

revoke all on function public.game_squad_remove(text, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.game_squad_remove(text, uuid, uuid, uuid) to anon;
comment on function public.game_squad_remove(text, uuid, uuid, uuid) is 'Server key only: a repeat''s host takes a regular off. Nobody is told.';

-- A regular leaves. The host is told once, in the app. ok, or gone when they were not one.
create or replace function public.game_squad_leave(p_key text, p_user_id uuid, p_series_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_host uuid;
  v_sport text;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_series_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  update private.game_squads q set status = 'left', changed_at = now()
   where q.series_id = p_series_id and q.user_id = p_user_id and q.status = 'on'
  returning q.host_id into v_host;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  perform private.squad_end_invites(p_series_id, p_user_id);
  select private.game_sport_text(s.sport) into v_sport from private.game_series s where s.id = p_series_id;
  perform private.game_notify(v_host, 'game_squad_left', 'A regular left',
    private.invite_first_name((select u.name::text from public.users u where u.id = p_user_id), 'A player')
      || ' left the regulars of your repeat ' || coalesce(v_sport, 'game') || '.',
    jsonb_build_object('seriesId', p_series_id));
  return jsonb_build_object('r', 'ok');
end;
$$;

revoke all on function public.game_squad_leave(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.game_squad_leave(text, uuid, uuid) to anon;
comment on function public.game_squad_leave(text, uuid, uuid) is 'Server key only: a regular leaves a repeat''s regulars; the invitations still waiting end, the host is told once, and that host cannot add them to any repeat again.';

-- The hourly job. p_now only decides whether it is day in India (8 am to 10 pm): at night it does nothing.
-- Answers {invited, reminded, nudged}. An error on one game or one person is a warning and the rest goes on.
create or replace function private.game_squads_run(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  ask_hours constant integer := 72;
  remind_hours constant integer := 24;
  remind_after_hours constant integer := 12;
  nudge_from_hours constant integer := 2;
  nudge_host_day_max constant integer := 2;
  v_hour integer := extract(hour from (p_now at time zone 'Asia/Kolkata'))::integer;
  v_invited integer := 0;
  v_reminded integer := 0;
  v_nudged integer := 0;
  g public.games;
  m record;
  v_spots integer;
  v_why text;
  v_invite uuid;
  v_ready integer;
  v_city text;
  v_sport text;
begin
  if v_hour < 8 or v_hour >= 22 then
    return jsonb_build_object('invited', 0, 'reminded', 0, 'nudged', 0, 'quiet', true);
  end if;

  -- 1. Ask the regulars about the next game of each repeat (the soonest one only), inside 72 hours, with a spot free.
  --    One game or one regular that fails is a warning, and the rest goes on.
  for g in
    select * from public.games x
     where x.series_id is not null and private.invite_game_open(x)
       and private.game_start_at(x.date, x.start_time) <= now() + make_interval(hours => ask_hours)
       and exists (select 1 from private.game_squads q where q.series_id = x.series_id and q.status = 'on')
       and not exists (select 1 from public.games y
                        where y.series_id = x.series_id and y.id <> x.id and private.invite_game_open(y)
                          and (private.game_start_at(y.date, y.start_time), y.id) < (private.game_start_at(x.date, x.start_time), x.id))
     order by x.date, x.start_time, x.id
     limit 200
  loop
    begin
      v_spots := g.max_players - private.game_in(g.id);
      continue when v_spots <= 0;
      for m in
        select q.user_id from private.game_squads q
         where q.series_id = g.series_id and q.status = 'on' and q.host_id = g.creator_id
         order by q.added_at, q.user_id
      loop
        v_why := private.invite_blocked(g.id, g.creator_id, m.user_id);
        -- A regular is asked whatever the host's own limits say (cool, waiting, often, busy); never when in the
        -- game, waiting on their own request, tagged, off the game's list by their own choice, invited or gone.
        continue when v_why is not null and v_why not in ('cool', 'waiting', 'often', 'busy');
        v_invite := null;
        insert into private.game_invites (game_id, user_id, host_id, source)
        values (g.id, m.user_id, g.creator_id, 'squad')
        on conflict (game_id, user_id) do nothing
        returning id into v_invite;
        continue when v_invite is null;
        perform private.game_notify(m.user_id, 'game_squad_invite', 'Your regular game',
          coalesce(private.game_sport_text(g.sport), 'Your game') || ' ' || private.squad_day_words(g.date) || ', '
            || private.game_clock_text(g.start_time) || ' at ' || private.email_venue_name(g) || '. Are you in? '
            || private.squad_spots_words(v_spots),
          jsonb_build_object('gameId', g.id, 'inviteId', v_invite, 'source', 'squad', 'seriesId', g.series_id));
        v_invited := v_invited + 1;
      end loop;
    exception when others then
      raise warning 'game_squads_run: asking the regulars of one game failed (%)', sqlstate;
    end;
  end loop;

  -- 2. One reminder to a regular (still one) who has not answered, with the game inside 24 hours.
  for m in
    select i.id, i.user_id, i.game_id
      from private.game_invites i
      join public.games x on x.id = i.game_id
     where i.source = 'squad' and i.status = 'pending' and i.reminded_at is null
       and i.created_at <= now() - make_interval(hours => remind_after_hours)
       and private.invite_game_open(x)
       and private.game_start_at(x.date, x.start_time) <= now() + make_interval(hours => remind_hours)
       and exists (select 1 from public.users u where u.id = i.user_id)
       and exists (select 1 from private.game_squads q where q.series_id = x.series_id and q.user_id = i.user_id and q.status = 'on')
       and not exists (select 1 from public.game_participants p where p.game_id = i.game_id and p.user_id = i.user_id)
     order by i.created_at, i.id
     limit 500
  loop
    begin
      select * into g from public.games x where x.id = m.game_id;
      v_spots := g.max_players - private.game_in(g.id);
      continue when v_spots <= 0;
      update private.game_invites i set reminded_at = now() where i.id = m.id and i.reminded_at is null;
      continue when not found;
      perform private.game_notify(m.user_id, 'game_squad_reminder', 'Still in?',
        coalesce(private.game_sport_text(g.sport), 'Your game') || ' is ' || private.squad_day_words(g.date) || ' at '
          || private.game_clock_text(g.start_time) || ', ' || private.email_venue_name(g) || ', and you haven''t answered. '
          || private.squad_spots_words(v_spots),
        jsonb_build_object('gameId', g.id, 'inviteId', m.id, 'source', 'squad', 'seriesId', g.series_id));
      v_reminded := v_reminded + 1;
    exception when others then
      raise warning 'game_squads_run: one reminder failed (%)', sqlstate;
    end;
  end loop;

  -- 3. Point a host at ready players: a game 2 to 24 hours away with a spot free and someone ready to invite.
  for g in
    select * from public.games x
     where private.invite_game_open(x)
       and private.game_start_at(x.date, x.start_time) > now() + make_interval(hours => nudge_from_hours)
       and private.game_start_at(x.date, x.start_time) <= now() + make_interval(hours => remind_hours)
       and not exists (select 1 from private.game_fill_nudges n where n.game_id = x.id)
     order by x.date, x.start_time, x.id
     limit 200
  loop
    begin
      v_spots := g.max_players - private.game_in(g.id);
      continue when v_spots <= 0;
      v_city := private.invite_game_city(g);
      v_sport := private.ready_sport_of(g.sport);
      continue when v_city is null or v_sport is null;
      continue when (select count(*) from private.game_fill_nudges n where n.host_id = g.creator_id and n.at > now() - interval '1 day') >= nudge_host_day_max;
      select count(*)::integer into v_ready
        from private.ready_players r
        join public.users u on u.id = r.user_id
       where r.city = v_city and v_sport = any (r.sports) and private.ready_on(r)
         and private.invite_blocked(g.id, g.creator_id, r.user_id) is null;
      continue when v_ready < 1;
      insert into private.game_fill_nudges (game_id, host_id) values (g.id, g.creator_id) on conflict (game_id) do nothing;
      continue when not found;
      perform private.game_notify(g.creator_id, 'game_fill_nudge', 'Players are ready',
        case when v_spots = 1 then '1 spot is open' else v_spots::text || ' spots are open' end
          || ' for your ' || coalesce(private.game_sport_text(g.sport), 'game') || ' ' || private.squad_day_words(g.date) || ' at '
          || private.game_clock_text(g.start_time) || '. '
          || case when v_ready = 1 then '1 player is' else v_ready::text || ' players are' end
          || ' ready to play in ' || initcap(replace(v_city, '-', ' ')) || ': invite them from the game''s page.',
        jsonb_build_object('gameId', g.id));
      v_nudged := v_nudged + 1;
    exception when others then
      raise warning 'game_squads_run: pointing one host at ready players failed (%)', sqlstate;
    end;
  end loop;

  return jsonb_build_object('invited', v_invited, 'reminded', v_reminded, 'nudged', v_nudged);
end;
$$;

revoke all on function private.game_squads_run(timestamptz) from public, anon, authenticated;

select cron.schedule('game-squads', '7 * * * *', 'select private.game_squads_run()');
