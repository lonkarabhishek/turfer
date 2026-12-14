set local lock_timeout = '5s';

-- A waitlist for full games (the site owner, 14 Dec 2026: "Yes to all 3", the game waitlist among them).
-- When a game is full, a player can wait for a spot. When a spot frees up (someone leaves, the host takes
-- someone off, or the host makes the game bigger), the next people waiting are told in the app, one for each
-- free spot, in the order they joined; a person told holds that turn for 2 hours, then the next in line can be told.
-- Being told is not a place in the game: they send an ordinary join
-- request, which the host answers as always and which checks the spots again (game_request_send,
-- game_request_answer, unchanged). So the waitlist can never put more people in a game than it has spots.
--
-- Table (schema private, RLS on, no policy, no grant): private.game_waitlist, one row per (game, player):
-- status waiting, told (a spot opened and they were told) or left; created_at is their place in the line.
-- No foreign key to public.users: on an account erasure, clear its rows by hand with its other rows.
--
-- Functions (server key, private.account_key_ok; the routes pass the verified caller):
--   public.game_waitlist_join(p_key, p_user_id, p_game_id)   r ok with place and waiting, or gone, own,
--        closed, joined, pending (a request is already waiting), open (the game has a spot: ask to join instead),
--        blocked, long (50 waiting already)
--   public.game_waitlist_leave(p_key, p_user_id, p_game_id)  r ok
--   public.game_waitlist_state(p_key, p_user_id, p_game_id)  r ok with mine (waiting, told or null), place, waiting
-- A trigger on public.games tells the next people when spots free up; a trigger on public.game_requests takes
-- a player off the line once they send a request. No function from before is replaced.

do $$
begin
  if to_regprocedure('private.account_key_ok(text)') is null or to_regprocedure('private.game_in(uuid)') is null
     or to_regprocedure('private.game_notify(uuid,text,text,text,jsonb)') is null
     or to_regprocedure('private.game_over(date,time without time zone,time without time zone)') is null then
    raise exception 'game waitlist: the games files are needed first';
  end if;
  if to_regprocedure('private.user_blocked(uuid,uuid)') is null then
    raise exception 'game waitlist: apply 20270112_user_blocks.sql first';
  end if;
end;
$$;

create table if not exists private.game_waitlist (
  game_id uuid not null,
  user_id uuid not null,
  status text not null default 'waiting' check (status in ('waiting', 'told', 'left')),
  created_at timestamptz not null default now(),
  told_at timestamptz,
  primary key (game_id, user_id)
);
create index if not exists game_waitlist_line on private.game_waitlist (game_id, status, created_at);
alter table private.game_waitlist enable row level security;
revoke all on private.game_waitlist from public, anon, authenticated;

-- How many wait for a game (waiting or told), and a player's place among them.
create or replace function private.game_waitlist_line(p_game_id uuid, p_user_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'waiting', (select count(*) from private.game_waitlist w where w.game_id = p_game_id and w.status in ('waiting', 'told')),
    'mine', (select w.status from private.game_waitlist w where w.game_id = p_game_id and w.user_id = p_user_id and w.status <> 'left'),
    'place', (select count(*) from private.game_waitlist w, private.game_waitlist me
               where me.game_id = p_game_id and me.user_id = p_user_id and me.status in ('waiting', 'told')
                 and w.game_id = p_game_id and w.status in ('waiting', 'told') and w.created_at <= me.created_at))
$$;
revoke all on function private.game_waitlist_line(uuid, uuid) from public, anon, authenticated;

create or replace function public.game_waitlist_join(p_key text, p_user_id uuid, p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_game_id is null or not exists (select 1 from public.users u where u.id = p_user_id) then
    return jsonb_build_object('r', 'bad');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_waitlist:' || p_game_id::text, 0));
  select * into v_game from public.games g where g.id = p_game_id;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  if v_game.creator_id = p_user_id then
    return jsonb_build_object('r', 'own');
  end if;
  if coalesce(v_game.status, 'open') not in ('open', 'full') or private.game_over(v_game.date, v_game.start_time, v_game.end_time) then
    return jsonb_build_object('r', 'closed');
  end if;
  if private.user_blocked(p_user_id, v_game.creator_id) then
    return jsonb_build_object('r', 'blocked');
  end if;
  if exists (select 1 from public.game_participants p where p.game_id = p_game_id and p.user_id = p_user_id) then
    return jsonb_build_object('r', 'joined');
  end if;
  if exists (select 1 from public.game_requests r where r.game_id = p_game_id and r.user_id = p_user_id and r.status = 'pending') then
    return jsonb_build_object('r', 'pending');
  end if;
  if v_game.status <> 'full' and private.game_in(p_game_id) < v_game.max_players then
    return jsonb_build_object('r', 'open');
  end if;
  if not exists (select 1 from private.game_waitlist w where w.game_id = p_game_id and w.user_id = p_user_id and w.status in ('waiting', 'told'))
     and (select count(*) from private.game_waitlist w where w.game_id = p_game_id and w.status in ('waiting', 'told')) >= 50 then
    return jsonb_build_object('r', 'long');
  end if;
  insert into private.game_waitlist (game_id, user_id) values (p_game_id, p_user_id)
  on conflict (game_id, user_id) do update
     set status = 'waiting', created_at = case when private.game_waitlist.status = 'left' then now() else private.game_waitlist.created_at end,
         told_at = case when private.game_waitlist.status = 'left' then null else private.game_waitlist.told_at end
   where private.game_waitlist.status = 'left';
  return jsonb_build_object('r', 'ok') || private.game_waitlist_line(p_game_id, p_user_id);
end;
$$;
revoke all on function public.game_waitlist_join(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.game_waitlist_join(text, uuid, uuid) to anon;

create or replace function public.game_waitlist_leave(p_key text, p_user_id uuid, p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  update private.game_waitlist w set status = 'left' where w.game_id = p_game_id and w.user_id = p_user_id and w.status <> 'left';
  return jsonb_build_object('r', 'ok') || private.game_waitlist_line(p_game_id, p_user_id);
end;
$$;
revoke all on function public.game_waitlist_leave(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.game_waitlist_leave(text, uuid, uuid) to anon;

create or replace function public.game_waitlist_state(p_key text, p_user_id uuid, p_game_id uuid)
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
  return jsonb_build_object('r', 'ok') || private.game_waitlist_line(p_game_id, p_user_id);
end;
$$;
revoke all on function public.game_waitlist_state(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.game_waitlist_state(text, uuid, uuid) to anon;

-- A spot opened: tell the next people still waiting, one for each free spot, oldest first. Never raises.
create or replace function private.game_waitlist_spots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_free integer;
  v_row record;
begin
  begin
    if coalesce(new.status, 'open') <> 'open' or private.game_over(new.date, new.start_time, new.end_time) then
      return null;
    end if;
    v_free := new.max_players - private.game_in(new.id)
              - (select count(*) from private.game_waitlist w where w.game_id = new.id and w.status = 'told' and w.told_at > now() - interval '2 hours');
    if v_free <= 0 then
      return null;
    end if;
    for v_row in
      select w.user_id from private.game_waitlist w
       where w.game_id = new.id and w.status = 'waiting'
         and not private.user_blocked(w.user_id, new.creator_id)
       order by w.created_at
       limit v_free
    loop
      update private.game_waitlist w set status = 'told', told_at = now() where w.game_id = new.id and w.user_id = v_row.user_id;
      perform private.game_notify(v_row.user_id, 'game_waitlist_spot', 'A spot opened',
                                  'A spot opened in the ' || coalesce(nullif(new.sport, ''), 'game')
                                  || ' you were waiting for. Ask to join now: the first requests the host says yes to get in.',
                                  jsonb_build_object('gameId', new.id));
    end loop;
  exception when others then
    raise warning 'game_waitlist_spots: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function private.game_waitlist_spots() from public, anon, authenticated;

-- A player who sends a join request (or is let in) is off the line.
create or replace function private.game_waitlist_done()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    update private.game_waitlist w set status = 'left'
     where w.game_id = new.game_id and w.user_id = new.user_id and w.status <> 'left';
  exception when others then
    raise warning 'game_waitlist_done: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function private.game_waitlist_done() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'game_waitlist_spots' and tgrelid = 'public.games'::regclass) then
    create trigger game_waitlist_spots after update of current_players, max_players, status on public.games
      for each row
      when (new.current_players is distinct from old.current_players or new.max_players is distinct from old.max_players or new.status is distinct from old.status)
      execute function private.game_waitlist_spots();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'game_waitlist_done' and tgrelid = 'public.game_requests'::regclass) then
    create trigger game_waitlist_done after insert or update of status on public.game_requests
      for each row when (new.status in ('pending', 'accepted'))
      execute function private.game_waitlist_done();
  end if;
end;
$$;
