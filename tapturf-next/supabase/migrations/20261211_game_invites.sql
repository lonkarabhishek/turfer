set local lock_timeout = '5s';

-- Invitations to a game (the site owner, 1 Dec 2026: "Existing game hosts can
-- discover available players and invite them to fill vacant spots. Players
-- can accept or decline invitations ... Protect player privacy and prevent
-- invitation spam", and for repeats "previous participant invitations").
-- Run after 20261210_ready_players.sql.
--
-- The host of a game that is open, has not started and has a spot free can
-- see two lists, and nobody else can:
--   the players who said they are ready to play in the game's city and
--     sport (private.ready_players), the ones whose days and time of day
--     take in the game first;
--   the players who were in an earlier game of this host in the last 180
--     days, the ones of the same repeat first.
-- A ready player is shown as a first name and last initial with their
-- localities, days and parts of the day, and nothing else: no photo (a
-- photo's address is on the player's public row, so it would name the
-- account), no number, no address, no account id, no username. Their handle
-- is the ready row's own rid. An earlier player was in that host's own
-- public lineup already, so their row also has the photo, and its handle is
-- the id of their row in that lineup.
--
-- An invitation holds no spot: it is one row here and one in-app
-- notification (game_invite; no email, no SMS). "I'm in" makes the player a
-- player of the game at once if a spot is still free (a game_participants
-- row, as an accepted request makes; the count is written by
-- private.game_recount, unchanged); "Can't make it" ends it. The host is
-- told either answer in the app. An invitation nobody answered simply stops
-- being read when the game starts or is called off: no job.
--
-- Against spam, all here:
--   one invitation a player a game, ever (answered or not), and never
--     someone who took themselves off that game's list when tagged;
--   10 of the host's own waiting on one game;
--   20 sent by one host in 24 hours;
--   3 reaching one player in 24 hours, from everyone together;
--   from one host to one player: one waiting at a time, and 2 in 7 days;
--   a player who said no to a host is not shown to, or invited by, that
--     host again for 14 days;
--   never someone already in the game, waiting on a request of their own,
--     or tagged by the host.
--
-- Additive and safe to run twice. Replaced: none. No table of an earlier
-- file is altered and no grant or policy changes. Before this file the
-- routes find no function: the host's card and the player's card are
-- simply absent.
--
-- Table (schema private, RLS on, no policy, no grant; no foreign key to
-- public.users, so when an account is erased clear its rows here by hand,
-- user_id or host_id; a row whose account is gone is skipped by every read):
--   private.game_invites   id, game_id, user_id, host_id, source (ready,
--     past, squad), status (pending, yes, no), created_at, answered_at,
--     reminded_at.
--
-- Functions (server key; p_user_id is the caller the route verified):
--   public.ready_players_for(p_key, p_user_id, p_game_id)       the host's list of ready players
--   public.game_past_players_for(p_key, p_user_id, p_game_id)   the host's list of earlier players
--   public.game_invite_send(p_key, p_user_id, p_game_id, p_kind, p_ref)
--   public.game_invite_answer(p_key, p_user_id, p_game_id, p_yes)
--   public.game_invites_for(p_key, p_user_id, p_game_id)        the host: everyone invited; anyone else: their own, while it waits
--
-- The limits are the same in lib/ready/invites.ts.

do $$
begin
  if to_regclass('private.ready_players') is null
     or to_regprocedure('private.ready_sport_of(text)') is null
     or to_regprocedure('private.game_in(uuid)') is null
     or to_regprocedure('private.game_recount(uuid)') is null
     or to_regprocedure('private.game_start_at(date, time)') is null
     or to_regprocedure('private.game_notify(uuid, text, text, text, jsonb)') is null
     or to_regprocedure('private.game_sport_text(text)') is null
     or to_regprocedure('private.game_clock_text(time)') is null
     or to_regprocedure('private.email_venue_name(public.games)') is null
     or to_regclass('private.game_tags') is null then
    raise exception 'game_invites: run this after 20261210_ready_players.sql and the games files';
  end if;
end
$$;

create table if not exists private.game_invites (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null,
  user_id uuid not null,
  host_id uuid not null,
  source text not null check (source in ('ready', 'past', 'squad')),
  status text not null default 'pending' check (status in ('pending', 'yes', 'no')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  reminded_at timestamptz,
  unique (game_id, user_id)
);
create index if not exists game_invites_host_idx on private.game_invites (host_id, created_at);
create index if not exists game_invites_user_idx on private.game_invites (user_id, created_at);

alter table private.game_invites enable row level security;
revoke all on private.game_invites from public, anon, authenticated;
comment on table private.game_invites is 'Invitations to a game from its host: one a player a game. Holds no spot. Written only by public.game_invite_send and public.game_invite_answer (and the squad job of 20261212_game_squads.sql).';

-- The limits (lib/ready/invites.ts has the same).
create or replace function private.invite_wait_max()
returns integer language sql immutable set search_path = '' as $$ select 10 $$;
create or replace function private.invite_host_day_max()
returns integer language sql immutable set search_path = '' as $$ select 20 $$;
create or replace function private.invite_player_day_max()
returns integer language sql immutable set search_path = '' as $$ select 3 $$;
create or replace function private.invite_cool_days()
returns integer language sql immutable set search_path = '' as $$ select 14 $$;
create or replace function private.invite_past_days()
returns integer language sql immutable set search_path = '' as $$ select 180 $$;
revoke all on function private.invite_wait_max() from public, anon, authenticated;
revoke all on function private.invite_host_day_max() from public, anon, authenticated;
revoke all on function private.invite_player_day_max() from public, anon, authenticated;
revoke all on function private.invite_cool_days() from public, anon, authenticated;
revoke all on function private.invite_past_days() from public, anon, authenticated;

-- A first name and last initial ("Asha R."): what a host's list says of someone. A first word that is not a
-- plain name (a digit, a dot, an underscore or an @ in it: a number, or the front of an email address an account
-- was named after) says "Player".
create or replace function private.invite_short_name(p_name text)
returns text language sql immutable set search_path = '' as $$
  select case
    when w.n = 0 or w.first ~ '[0-9._@]' then 'Player'
    when w.n = 1 or w.last !~ '^[[:alpha:]]' then left(w.first, 20)
    else left(w.first, 20) || ' ' || upper(left(w.last, 1)) || '.'
  end
  from (select coalesce(array_length(x.a, 1), 0) as n, x.a[1] as first, x.a[array_length(x.a, 1)] as last
          from (select string_to_array(btrim(regexp_replace(coalesce(p_name, ''), '[[:space:]]+', ' ', 'g')), ' ') as a) x) w
$$;
revoke all on function private.invite_short_name(text) from public, anon, authenticated;

-- A first name for a sentence ("Asha is in for your game"): the first word when it is a plain name, else the words given.
create or replace function private.invite_first_name(p_name text, p_else text)
returns text language sql immutable set search_path = '' as $$
  select case when w.first is null or w.first = '' or w.first ~ '[0-9._@]' then p_else else left(w.first, 20) end
    from (select split_part(btrim(regexp_replace(coalesce(p_name, ''), '[[:space:]]+', ' ', 'g')), ' ', 1) as first) w
$$;
revoke all on function private.invite_first_name(text, text) from public, anon, authenticated;

-- The city a game is in: its turf's, or a typed venue's when that is a city id.
create or replace function private.invite_game_city(p_game public.games)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select t.city from public.turfs t where t.id = p_game.turf_id),
                  case when p_game.venue_city ~ '^[a-z][a-z0-9-]{1,39}$' then p_game.venue_city end)
$$;
revoke all on function private.invite_game_city(public.games) from public, anon, authenticated;

-- Whether a game can take invitations right now: open, not started.
create or replace function private.invite_game_open(p_game public.games)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_game.status, 'open') in ('open', 'full')
     and private.game_start_at(p_game.date, p_game.start_time) > now()
$$;
revoke all on function private.invite_game_open(public.games) from public, anon, authenticated;

-- The host's own invitations of a game still waiting (someone in the game by now no longer waits; a repeat's
-- regulars, asked by the squad job, are not the host's to count).
create or replace function private.invite_waiting(p_game_id uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer
    from private.game_invites i
    join public.users u on u.id = i.user_id
   where i.game_id = p_game_id and i.status = 'pending' and i.source <> 'squad'
     and not exists (select 1 from public.game_participants p where p.game_id = i.game_id and p.user_id = i.user_id)
$$;
revoke all on function private.invite_waiting(uuid) from public, anon, authenticated;

-- How many invitations a host has sent in the last 24 hours (the squad's own are not theirs to count).
create or replace function private.invite_host_sent(p_host_id uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from private.game_invites i
   where i.host_id = p_host_id and i.source <> 'squad' and i.created_at > now() - interval '1 day'
$$;
revoke all on function private.invite_host_sent(uuid) from public, anon, authenticated;

-- Why this host cannot invite this player to this game; null when they can.
-- own, gone (no such account), joined, asked (a request of theirs waits: answer that), tagged,
-- declined (the host tagged them on this game and they took themselves off),
-- invited (once a game, ever), cool (they said no to an invitation this host sent in the last 14 days; a regular's
-- "not this week" to the squad's own invitation is not that),
-- waiting (an invitation this host sent them for another game is still unanswered),
-- often (this host invited them twice in the last 7 days),
-- busy (3 invitations reached them in the last 24 hours).
create or replace function private.invite_blocked(p_game_id uuid, p_host_id uuid, p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_user_id is null or not exists (select 1 from public.users u where u.id = p_user_id) then 'gone'
    when p_user_id = p_host_id then 'own'
    when exists (select 1 from public.game_participants p where p.game_id = p_game_id and p.user_id = p_user_id) then 'joined'
    when exists (select 1 from public.game_requests r where r.game_id = p_game_id and r.user_id = p_user_id and r.status = 'pending') then 'asked'
    when exists (select 1 from private.game_tags t where t.game_id = p_game_id and t.user_id = p_user_id and t.status = 'pending') then 'tagged'
    when exists (select 1 from private.game_tags t where t.game_id = p_game_id and t.user_id = p_user_id and t.status = 'no') then 'declined'
    when exists (select 1 from private.game_invites i where i.game_id = p_game_id and i.user_id = p_user_id) then 'invited'
    when exists (select 1 from private.game_invites i
                  where i.host_id = p_host_id and i.user_id = p_user_id and i.status = 'no' and i.source <> 'squad'
                    and i.answered_at > now() - make_interval(days => private.invite_cool_days())) then 'cool'
    when exists (select 1 from private.game_invites i
                   join public.games g on g.id = i.game_id
                  where i.host_id = p_host_id and i.user_id = p_user_id and i.status = 'pending' and i.source <> 'squad'
                    and private.invite_game_open(g)
                    and not exists (select 1 from public.game_participants p where p.game_id = i.game_id and p.user_id = i.user_id)) then 'waiting'
    when (select count(*) from private.game_invites i
           where i.host_id = p_host_id and i.user_id = p_user_id and i.source <> 'squad'
             and i.created_at > now() - interval '7 days') >= 2 then 'often'
    when (select count(*) from private.game_invites i
           where i.user_id = p_user_id and i.source <> 'squad' and i.created_at > now() - interval '1 day') >= private.invite_player_day_max() then 'busy'
    else null end
$$;
revoke all on function private.invite_blocked(uuid, uuid, uuid) from public, anon, authenticated;

-- The host's list of players who said they are ready, for one game of theirs. Answers
-- {r: ok, open, why, spots, waiting, left, players: [{ref, name, areas, from, to, bands, fits, near}]}
-- (no photo: its address is on the player's public row, and would name the account):
-- open false with why closed (started or off), full, sport (not a sport players can be ready for) or
-- city (the game has no city TapTurf knows), and no players then. left: invitations the host may still
-- send today. At most 30 players: those whose days and time of day take in the game first, then those
-- who picked the game's locality, then the ones who set it last. r: unavailable, bad, gone, not_host.
create or replace function public.ready_players_for(p_key text, p_user_id uuid, p_game_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_game public.games;
  v_city text;
  v_sport text;
  v_area text;
  v_band text;
  v_spots integer;
  v_why text;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_game_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into v_game from public.games g where g.id = p_game_id;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  if v_game.creator_id is distinct from p_user_id then
    return jsonb_build_object('r', 'not_host');
  end if;
  v_city := private.invite_game_city(v_game);
  v_sport := private.ready_sport_of(v_game.sport);
  v_spots := greatest(v_game.max_players - private.game_in(v_game.id), 0);
  v_why := case when not private.invite_game_open(v_game) then 'closed'
                when v_spots <= 0 then 'full'
                when v_sport is null then 'sport'
                when v_city is null then 'city' end;
  if v_why is not null then
    return jsonb_build_object('r', 'ok', 'open', false, 'why', v_why, 'spots', v_spots,
                              'waiting', private.invite_waiting(v_game.id),
                              'left', greatest(private.invite_host_day_max() - private.invite_host_sent(p_user_id), 0),
                              'players', '[]'::jsonb);
  end if;
  v_area := (select btrim(t.area) from public.turfs t where t.id = v_game.turf_id);
  v_band := private.ready_band_of(v_game.start_time);
  return jsonb_build_object('r', 'ok', 'open', true, 'why', null, 'spots', v_spots,
    'waiting', private.invite_waiting(v_game.id),
    'left', greatest(private.invite_host_day_max() - private.invite_host_sent(p_user_id), 0),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('ref', x.rid, 'name', private.invite_short_name(x.name),
                                          'areas', to_jsonb(x.areas), 'from', x.from_day, 'to', x.to_day, 'bands', to_jsonb(x.bands),
                                          'fits', x.fits, 'near', x.near)
                       order by x.fits desc, x.near desc, x.set_at desc, x.rid)
        from (select r.rid, u.name::text as name, r.areas, r.from_day, r.to_day, r.bands, r.set_at,
                     (v_game.date between r.from_day and r.to_day
                      and (cardinality(r.bands) = 0 or v_band = any (r.bands))) as fits,
                     (v_area is not null and v_area = any (r.areas)) as near
                from private.ready_players r
                join public.users u on u.id = r.user_id
               where r.city = v_city and v_sport = any (r.sports) and private.ready_on(r)
                 and private.invite_blocked(v_game.id, p_user_id, r.user_id) is null
               order by fits desc, near desc, r.set_at desc, r.rid
               limit 30) x), '[]'::jsonb));
end;
$$;

revoke all on function public.ready_players_for(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.ready_players_for(text, uuid, uuid) to anon;
comment on function public.ready_players_for(text, uuid, uuid) is 'Server key only: for the host of an open game with a spot free, the players ready to play in its city and sport (a first name and last initial, localities, days, parts of the day, and a handle to invite by). Never a photo, a number, an account id or a username. 30 at most.';

-- The host's list of people who played in their earlier games (the last 180 days), for one game of
-- theirs. Answers {r: ok, open, why, spots, waiting, left, players: [{ref, name, photo, games, last, series}]}:
-- games: how many of the host's games they were in; last: the day of the latest; series: one of them
-- was a game of this game's own repeat. Those of the repeat first, then the most games, then the latest.
create or replace function public.game_past_players_for(p_key text, p_user_id uuid, p_game_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_game public.games;
  v_spots integer;
  v_why text;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_game_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into v_game from public.games g where g.id = p_game_id;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  if v_game.creator_id is distinct from p_user_id then
    return jsonb_build_object('r', 'not_host');
  end if;
  v_spots := greatest(v_game.max_players - private.game_in(v_game.id), 0);
  v_why := case when not private.invite_game_open(v_game) then 'closed' when v_spots <= 0 then 'full' end;
  if v_why is not null then
    return jsonb_build_object('r', 'ok', 'open', false, 'why', v_why, 'spots', v_spots,
                              'waiting', private.invite_waiting(v_game.id),
                              'left', greatest(private.invite_host_day_max() - private.invite_host_sent(p_user_id), 0),
                              'players', '[]'::jsonb);
  end if;
  return jsonb_build_object('r', 'ok', 'open', true, 'why', null, 'spots', v_spots,
    'waiting', private.invite_waiting(v_game.id),
    'left', greatest(private.invite_host_day_max() - private.invite_host_sent(p_user_id), 0),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('ref', x.ref, 'name', private.invite_short_name(x.name), 'photo', x.photo,
                                          'games', x.games, 'last', x.last_day, 'series', x.series)
                       order by x.series desc, x.games desc, x.last_day desc, x.ref)
        from (select (array_agg(p.id order by g.date desc, p.id))[1] as ref,
                     max(u.name::text) as name, max(u.profile_image_url) as photo,
                     count(*)::integer as games, max(g.date) as last_day,
                     bool_or(coalesce(g.series_id = v_game.series_id, false)) as series
                from public.games g
                join public.game_participants p on p.game_id = g.id
                join public.users u on u.id = p.user_id
               where g.creator_id = p_user_id and g.id <> v_game.id
                 and p.user_id <> p_user_id
                 and coalesce(g.status, 'open') <> 'cancelled'
                 and private.game_start_at(g.date, g.start_time) <= now()
                 and g.date >= (now() at time zone 'Asia/Kolkata')::date - private.invite_past_days()
                 and private.invite_blocked(v_game.id, p_user_id, p.user_id) is null
               group by p.user_id
               order by series desc, games desc, last_day desc
               limit 30) x), '[]'::jsonb));
end;
$$;

revoke all on function public.game_past_players_for(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.game_past_players_for(text, uuid, uuid) to anon;
comment on function public.game_past_players_for(text, uuid, uuid) is 'Server key only: for the host of an open game with a spot free, the people who played in their earlier games in the last 180 days (a first name and last initial, a photo, how many games, the latest day), those of the same repeat first. 30 at most.';

-- The host invites one player. p_kind ready: p_ref is the handle from ready_players_for;
-- past: the handle from game_past_players_for. Answers {r: ok, waiting, left} or r: unavailable, bad,
-- gone (the game), not_host, closed, full, away (that player is no longer on the list: not ready any
-- more, or not someone the host played with), no with why (own, gone, joined, asked, tagged, invited,
-- declined, cool, waiting, often, busy), many (10 waiting on this game), limit (20 sent in 24 hours).
create or replace function public.game_invite_send(p_key text, p_user_id uuid, p_game_id uuid, p_kind text, p_ref uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games;
  v_target uuid;
  v_why text;
  v_spots integer;
  v_invite uuid;
  v_message text;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_game_id is null or p_ref is null or p_kind is null or p_kind not in ('ready', 'past') then
    return jsonb_build_object('r', 'bad');
  end if;
  -- The game row first, as every change to who is in a game takes it.
  select * into v_game from public.games g where g.id = p_game_id for update;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  if v_game.creator_id is distinct from p_user_id then
    return jsonb_build_object('r', 'not_host');
  end if;
  if not private.invite_game_open(v_game) then
    return jsonb_build_object('r', 'closed');
  end if;
  v_spots := v_game.max_players - private.game_in(v_game.id);
  if v_spots <= 0 then
    return jsonb_build_object('r', 'full');
  end if;
  if p_kind = 'ready' then
    select r.user_id into v_target
      from private.ready_players r
     where r.rid = p_ref and private.ready_on(r)
       and r.city = private.invite_game_city(v_game)
       and private.ready_sport_of(v_game.sport) = any (r.sports);
  else
    select p.user_id into v_target
      from public.game_participants p
      join public.games g on g.id = p.game_id
     where p.id = p_ref and g.creator_id = p_user_id and g.id <> v_game.id
       and coalesce(g.status, 'open') <> 'cancelled'
       and private.game_start_at(g.date, g.start_time) <= now()
       and g.date >= (now() at time zone 'Asia/Kolkata')::date - private.invite_past_days();
  end if;
  if v_target is null then
    return jsonb_build_object('r', 'away');
  end if;
  -- One host's invitations one after the other, and one player's: the limits count every one before this.
  perform pg_advisory_xact_lock(hashtextextended('game_invite_by:' || p_user_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('game_invite_to:' || v_target::text, 0));
  v_why := private.invite_blocked(v_game.id, p_user_id, v_target);
  if v_why is not null then
    return jsonb_build_object('r', 'no', 'why', v_why);
  end if;
  if private.invite_waiting(v_game.id) >= private.invite_wait_max() then
    return jsonb_build_object('r', 'many');
  end if;
  if private.invite_host_sent(p_user_id) >= private.invite_host_day_max() then
    return jsonb_build_object('r', 'limit');
  end if;
  insert into private.game_invites (game_id, user_id, host_id, source)
  values (v_game.id, v_target, p_user_id, p_kind)
  on conflict (game_id, user_id) do nothing
  returning id into v_invite;
  if v_invite is null then
    -- The squad job asked them about this game in the same moment.
    return jsonb_build_object('r', 'no', 'why', 'invited');
  end if;
  v_message := private.invite_first_name(v_game.host_name, 'A host')
               || ' invited you to ' || coalesce(private.game_sport_text(v_game.sport), 'a game') || ', '
               || to_char(v_game.date, 'Dy FMDD Mon') || ', ' || private.game_clock_text(v_game.start_time)
               || ' at ' || private.email_venue_name(v_game) || '. '
               || case when v_spots = 1 then '1 spot is open.' else v_spots::text || ' spots are open.' end;
  perform private.game_notify(v_target, 'game_invite', 'You''re invited', v_message,
                              jsonb_build_object('gameId', v_game.id, 'inviteId', v_invite, 'source', p_kind));
  return jsonb_build_object('r', 'ok', 'waiting', private.invite_waiting(v_game.id),
                            'left', greatest(private.invite_host_day_max() - private.invite_host_sent(p_user_id), 0));
end;
$$;

revoke all on function public.game_invite_send(text, uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.game_invite_send(text, uuid, uuid, text, uuid) to anon;
comment on function public.game_invite_send(text, uuid, uuid, text, uuid) is 'Server key only: the host of an open game with a spot free invites one player from one of their two lists. One a player a game, 10 waiting a game, 20 a host and 3 a player in 24 hours, one waiting and 2 in 7 days from a host to a player, never within 14 days of that player saying no to that host. One in-app notification, no email.';

-- The invited player's answer. Yes: they are a player of the game if a spot is still free (full
-- otherwise, and the invitation keeps waiting). No: it ends. The host is told once, in the app.
-- Answers {r: ok, status: yes | no, current_players} or r: unavailable, bad, gone (no invitation
-- waiting), closed (the game started or is off), full.
create or replace function public.game_invite_answer(p_key text, p_user_id uuid, p_game_id uuid, p_yes boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games;
  v_invite private.game_invites;
  v_name text;
  v_sport text;
  v_in integer;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_game_id is null or p_yes is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into v_game from public.games g where g.id = p_game_id for update;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  select * into v_invite from private.game_invites i where i.game_id = p_game_id and i.user_id = p_user_id for update;
  if not found or v_invite.status is distinct from 'pending' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not private.invite_game_open(v_game) then
    return jsonb_build_object('r', 'closed');
  end if;
  select private.invite_first_name(u.name::text, 'A player') into v_name from public.users u where u.id = p_user_id;
  if not found then
    return jsonb_build_object('r', 'bad');
  end if;
  v_sport := coalesce(private.game_sport_text(v_game.sport), 'your') || ' game';
  if p_yes then
    if not exists (select 1 from public.game_participants p where p.game_id = p_game_id and p.user_id = p_user_id) then
      if private.game_in(p_game_id) >= v_game.max_players then
        return jsonb_build_object('r', 'full');
      end if;
      insert into public.game_participants (game_id, user_id) values (p_game_id, p_user_id)
      on conflict (game_id, user_id) do nothing;
    end if;
    update public.game_requests r set status = 'accepted', responded_at = now()
     where r.game_id = p_game_id and r.user_id = p_user_id and r.status = 'pending';
  end if;
  update private.game_invites i set status = case when p_yes then 'yes' else 'no' end, answered_at = now() where i.id = v_invite.id;
  v_in := private.game_recount(p_game_id);
  perform private.game_notify(v_game.creator_id, case when p_yes then 'game_invite_yes' else 'game_invite_no' end,
                              case when p_yes then 'Invite accepted' else 'Invite declined' end,
                              coalesce(v_name, 'A player') || case when p_yes then ' is in for your ' else ' can''t make your ' end
                                || v_sport || ' on ' || to_char(v_game.date, 'Dy FMDD Mon') || '.',
                              jsonb_build_object('gameId', p_game_id));
  return jsonb_build_object('r', 'ok', 'status', case when p_yes then 'yes' else 'no' end, 'current_players', v_in);
end;
$$;

revoke all on function public.game_invite_answer(text, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.game_invite_answer(text, uuid, uuid, boolean) to anon;
comment on function public.game_invite_answer(text, uuid, uuid, boolean) is 'Server key only: the invited player says I''m in (a player of the game at once, if a spot is still free) or can''t make it. The host is told once, in the app.';

-- Who is invited to a game. The host: {r: ok, host: true, waiting, left, invites: [{name, photo, status,
-- source, at}]}, the newest first, 40 at most (a ready player's photo only once they are in: the lineup shows it then). Anyone else: {r: ok, host: false, mine}: their own
-- invitation while it waits and the game can still be joined ({source, by: the host's first name}), else null.
create or replace function public.game_invites_for(p_key text, p_user_id uuid, p_game_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_game public.games;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_game_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into v_game from public.games g where g.id = p_game_id;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  if v_game.creator_id = p_user_id then
    return jsonb_build_object('r', 'ok', 'host', true,
      'waiting', private.invite_waiting(v_game.id),
      'left', greatest(private.invite_host_day_max() - private.invite_host_sent(p_user_id), 0),
      'invites', coalesce((
        select jsonb_agg(jsonb_build_object('name', private.invite_short_name(x.name),
                                            'photo', case when x.source <> 'ready' or x.status = 'yes' then x.photo end,
                                            'status', x.status, 'source', x.source, 'at', x.created_at)
                         order by x.created_at desc, x.id)
          from (select i.id, i.created_at, i.source, u.name::text as name, u.profile_image_url as photo,
                       case when i.status = 'pending'
                                 and exists (select 1 from public.game_participants p where p.game_id = i.game_id and p.user_id = i.user_id)
                            then 'yes' else i.status end as status
                  from private.game_invites i
                  join public.users u on u.id = i.user_id
                 where i.game_id = v_game.id
                 order by i.created_at desc, i.id
                 limit 40) x), '[]'::jsonb));
  end if;
  return jsonb_build_object('r', 'ok', 'host', false, 'mine', (
    select jsonb_build_object('source', i.source,
                              'by', private.invite_first_name(v_game.host_name, 'The host'))
      from private.game_invites i
     where i.game_id = v_game.id and i.user_id = p_user_id and i.status = 'pending'
       and private.invite_game_open(v_game)
       and not exists (select 1 from public.game_participants p where p.game_id = i.game_id and p.user_id = i.user_id)));
end;
$$;

revoke all on function public.game_invites_for(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.game_invites_for(text, uuid, uuid) to anon;
comment on function public.game_invites_for(text, uuid, uuid) is 'Server key only: the host reads everyone invited to their game (a first name and last initial, a photo, the answer); anyone else reads only their own invitation while it waits.';
