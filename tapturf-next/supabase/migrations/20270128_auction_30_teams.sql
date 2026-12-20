-- Up to 30 teams in an auction, and a 500-row import (the site owner, 19 Dec 2026: "Allow 30 teams to be in an auction asap
-- On every platform", "Atleast 500 players should be able to add", and his yes to replacing the one table check below).
--
-- What changes, and nothing else:
--   private.auction_teams: its id check goes from 1 to 16 to 1 to 30 (taken off and put back in one statement).
--   public.auction_create: an auction is made with 2 to 30 teams (was 16).
--   public.auction_act: a team added on the desk makes at most 30 (was 16); one players_add takes up to 500 rows (was
--     400). An auction still holds 500 players in all, waiting registrations among them, as before.
--   public.auction_team_tag, public.auction_team_owner_plays: a team number 1 to 30 (was 16).
-- Each function is the body production has (md5 below, read 19 Dec 2026 and equal to the file it last came from) with
-- only those numbers changed; the guard refuses any other body. No row is written, no table, index or job is added.
-- Safe to run again. To go back to 16: apply the four bodies from their own files again, and the check with 16 once no
-- auction has a team above 16.
-- Test: scripts/sql-tests/auction_30_teams.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
declare
  f record;
begin
  if to_regclass('private.auction_teams') is null or to_regprocedure('public.auction_owner_plays(text, text)') is null then
    raise exception 'auction 30 teams: apply 20261216_auctions.sql, 20261222_auction_owner_tags.sql, 20261224_auction_owner_plays.sql and 20261231_auction_monthly.sql first';
  end if;
  for f in
    select p.proname, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname in ('auction_create', 'auction_act', 'auction_team_tag', 'auction_team_owner_plays')
  loop
    if not (
      (f.proname = 'auction_create' and f.h in ('955bc86a89084b77730898857761ced3', 'b215fc6b32a978c2af8cbff17e78219d')) or
      (f.proname = 'auction_act' and f.h in ('d0ec181d15bbd4da640753f48aaa56f4', '2c9040ffd6e953893fdc3e706e1a2fab')) or
      (f.proname = 'auction_team_tag' and f.h in ('b449873c08eb1c8bfb3cc4e39992e3d8', '9b10ab4e68d83350848a59fd9120a97a')) or
      (f.proname = 'auction_team_owner_plays' and f.h in ('6d94b5b1e272ef965df2aa53c60a28af', 'e73a24cc69d7d18aca24ef886ccf4dd9'))
    ) then
      raise exception 'auction 30 teams: % is not the body this file was written against (md5 %)', f.proname, f.h;
    end if;
  end loop;
end;
$$;

alter table private.auction_teams
  drop constraint if exists auction_teams_id_check,
  add constraint auction_teams_id_check check (id between 1 and 30);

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
  if v_teams < 2 or v_teams > 30 or not private.auction_settings_ok(p_data -> 'settings') then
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

create or replace function public.auction_act(p_key text, p_code text, p_secret text, p_op text, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.auctions;
  p private.auction_players;
  t private.auction_teams;
  v_why text := 'ok';
  v_id integer;
  v_team smallint;
  v_n integer;
  v_amount bigint;
  v_rev bigint;
  v_ids integer[];
  v_moved boolean := false;
  v_squad integer;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_op is null then
    return jsonb_build_object('r', 'bad');
  end if;
  p_data := coalesce(p_data, '{}'::jsonb);
  if jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 200000 then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into a from private.auctions where code = p_code for update;
  if a.code is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not private.auction_secret_ok(a.secret_hashes, p_secret) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  -- At the cap an auction can still be brought to its end: the lot closed, a step back, the finish.
  if a.writes >= 40000 and p_op not in ('sold', 'unsold', 'undo', 'pause', 'finish', 'link', 'remove') then
    return jsonb_build_object('r', 'limit');
  end if;
  -- What the clock owes comes first, so the desk always acts on the true state. When it closed or
  -- opened a lot here, the rev goes up whatever becomes of the desk's own change (below).
  v_moved := private.auction_settle_locked(p_code);
  if v_moved then
    select * into a from private.auctions where code = p_code for update;
  end if;

  begin
    case p_op
    when 'settings' then
      if a.status = 'done' or not private.auction_settings_ok(p_data -> 'settings') or jsonb_typeof(p_data -> 'name') is distinct from 'string' then
        v_why := 'bad';
      -- No squad already held is over the new maximum (a leading bid is a place taken).
      elsif exists (select 1 from private.auction_teams x where x.code = p_code and not x.removed
                     and private.auction_squad(p_code, x.id) + case when private.auction_held(p_code, x.id) > 0 then 1 else 0 end
                         > (p_data -> 'settings' ->> 'maxSquad')::integer) then
        v_why := 'squad';
      -- No purse goes under what its team has spent, its leading bid counted.
      elsif coalesce((p_data ->> 'purseAll')::boolean, false)
            and exists (select 1 from private.auction_teams x where x.code = p_code and not x.removed
                         and (p_data -> 'settings' ->> 'purse')::bigint < x.purse - private.auction_left(p_code, x.id) + private.auction_held(p_code, x.id)) then
        v_why := 'purse';
      else
        update private.auctions set name = p_data ->> 'name', settings = p_data -> 'settings' where code = p_code;
        if coalesce((p_data ->> 'purseAll')::boolean, false) then
          update private.auction_teams set purse = (p_data -> 'settings' ->> 'purse')::bigint where code = p_code and not removed;
        end if;
        -- A clock that no longer closes lots owes nothing.
        if (p_data -> 'settings' ->> 'autoNext') = 'off' then
          update private.auctions set next_at = null where code = p_code;
        end if;
        -- A clock that starts closing lots gives the one on the block a full count first, so a lot
        -- that sat past its time in the room is not sold the moment the setting is saved.
        if (p_data -> 'settings' ->> 'autoSell')::boolean and not (a.settings ->> 'autoSell')::boolean
           and a.lot_player is not null and a.lot_ends_at is not null then
          update private.auctions
             set lot_ends_at = greatest(lot_ends_at, now() + make_interval(secs => (p_data -> 'settings' ->> 'bidTimer')::integer))
           where code = p_code;
        end if;
      end if;

    -- Which tournament the auction is for, set at any time (a tournament made from a finished auction's teams).
    when 'link' then
      if p_data -> 'tournament' is null or jsonb_typeof(p_data -> 'tournament') = 'null' then
        update private.auctions set settings = jsonb_set(settings, '{tournament}', 'null'::jsonb) where code = p_code;
      elsif jsonb_typeof(p_data -> 'tournament') = 'string' and (p_data ->> 'tournament') ~ '^[a-z0-9]{12}$' then
        update private.auctions set settings = jsonb_set(settings, '{tournament}', p_data -> 'tournament') where code = p_code;
      else
        v_why := 'bad';
      end if;

    when 'team_add' then
      if a.status = 'done' then
        v_why := 'closed';
      elsif exists (select 1 from private.auction_teams x where x.code = p_code and not x.removed and lower(x.name) = lower(p_data ->> 'name')) then
        v_why := 'taken';
      else
        -- A place a removed team left is used again before a new one, but never one the trail names:
        -- a bid stays the bid of the team that made it.
        select x.id into v_team from private.auction_teams x
         where x.code = p_code and x.removed
           and not exists (select 1 from private.auction_events e where e.code = p_code and e.team = x.id)
         order by x.id limit 1;
        if v_team is not null then
          perform private.auction_image_blank(p_code, 't', v_team);
          update private.auction_teams
             set name = p_data ->> 'name', short = nullif(p_data ->> 'short', ''), color = coalesce(nullif(p_data ->> 'color', ''), '#00a699'),
                 owner = nullif(p_data ->> 'owner', ''), purse = coalesce((p_data ->> 'purse')::bigint, (a.settings ->> 'purse')::bigint),
                 token = replace(gen_random_uuid()::text, '-', ''), removed = false, logo_v = -abs(logo_v)
           where code = p_code and id = v_team;
        else
          select coalesce(max(x.id), 0) + 1 into v_n from private.auction_teams x where x.code = p_code;
          if v_n > 30 then
            v_why := 'limit';
          else
            insert into private.auction_teams (code, id, name, short, color, owner, purse, token)
            values (p_code, v_n::smallint, p_data ->> 'name', nullif(p_data ->> 'short', ''), coalesce(nullif(p_data ->> 'color', ''), '#00a699'),
                    nullif(p_data ->> 'owner', ''), coalesce((p_data ->> 'purse')::bigint, (a.settings ->> 'purse')::bigint), replace(gen_random_uuid()::text, '-', ''));
          end if;
        end if;
      end if;

    when 'team_edit' then
      v_team := (p_data ->> 'id')::smallint;
      select * into t from private.auction_teams where code = p_code and id = v_team and not removed;
      if t.id is null then
        v_why := 'bad';
      elsif exists (select 1 from private.auction_teams x where x.code = p_code and not x.removed and x.id <> v_team and lower(x.name) = lower(p_data ->> 'name')) then
        v_why := 'taken';
      -- Not under what the team has spent, its leading bid on the open lot counted.
      elsif (p_data ->> 'purse')::bigint < t.purse - private.auction_left(p_code, v_team) + private.auction_held(p_code, v_team) then
        v_why := 'purse';
      else
        update private.auction_teams
           set name = p_data ->> 'name', short = nullif(p_data ->> 'short', ''), color = coalesce(nullif(p_data ->> 'color', ''), color),
               owner = nullif(p_data ->> 'owner', ''), purse = (p_data ->> 'purse')::bigint
         where code = p_code and id = v_team;
      end if;

    when 'team_remove' then
      v_team := (p_data ->> 'id')::smallint;
      if not exists (select 1 from private.auction_teams x where x.code = p_code and x.id = v_team and not x.removed) then
        v_why := 'bad';
      -- Not a team with a bid standing on the open lot: a step back could make it the leader again.
      elsif a.lot_team = v_team or private.auction_squad(p_code, v_team) > 0
            or (a.lot_player is not null and exists (select 1 from private.auction_events e
                 where e.code = p_code and e.lot = a.lot_no and e.k = 'bid' and not e.undone and e.team = v_team))
            or (select count(*) from private.auction_teams x where x.code = p_code and not x.removed) <= 2 then
        v_why := 'busy';
      else
        perform private.auction_image_blank(p_code, 't', v_team);
        update private.auction_teams set removed = true, token = replace(gen_random_uuid()::text, '-', ''), logo_v = -abs(logo_v) where code = p_code and id = v_team;
      end if;

    when 'team_token' then
      update private.auction_teams set token = replace(gen_random_uuid()::text, '-', '') where code = p_code and id = (p_data ->> 'id')::smallint and not removed;
      if not found then
        v_why := 'bad';
      end if;

    when 'player_add', 'players_add' then
      if a.status = 'done' then
        v_why := 'closed';
      else
        if p_op = 'player_add' then
          p_data := jsonb_build_object('players', jsonb_build_array(p_data));
        end if;
        if jsonb_typeof(p_data -> 'players') is distinct from 'array' or jsonb_array_length(p_data -> 'players') < 1 or jsonb_array_length(p_data -> 'players') > 500 then
          v_why := 'bad';
        else
          select count(*) into v_n from private.auction_players x where x.code = p_code and x.status in ('upcoming', 'sold', 'unsold', 'pending');
          select coalesce(max(x.id), 0) into v_id from private.auction_players x where x.code = p_code;
          if v_n + jsonb_array_length(p_data -> 'players') > 500 or v_id + jsonb_array_length(p_data -> 'players') > 5000 then
            v_why := 'limit';
          else
            insert into private.auction_players (code, id, name, role, set_name, base, stats, username, source)
            select p_code, v_id + x.n::integer, x.j ->> 'name', nullif(x.j ->> 'role', ''), nullif(x.j ->> 'set', ''),
                   coalesce((x.j ->> 'base')::bigint, (a.settings ->> 'basePrice')::bigint),
                   coalesce(case when jsonb_typeof(x.j -> 'stats') = 'object' then x.j -> 'stats' end, '{}'::jsonb),
                   nullif(x.j ->> 'username', ''), case when p_op = 'players_add' then 'import' else 'organiser' end
              from jsonb_array_elements(p_data -> 'players') with ordinality as x (j, n);
          end if;
        end if;
      end if;

    when 'player_edit' then
      v_id := (p_data ->> 'id')::integer;
      select * into p from private.auction_players where code = p_code and id = v_id;
      if p.id is null or p.status in ('rejected', 'removed') then
        v_why := 'bad';
      else
        update private.auction_players
           set name = p_data ->> 'name', role = nullif(p_data ->> 'role', ''), set_name = nullif(p_data ->> 'set', ''),
               -- A base price is fixed once the player is on the block or sold.
               base = case when status = 'sold' or a.lot_player = v_id then base else coalesce((p_data ->> 'base')::bigint, base) end,
               stats = coalesce(case when jsonb_typeof(p_data -> 'stats') = 'object' then p_data -> 'stats' end, '{}'::jsonb),
               username = nullif(p_data ->> 'username', '')
         where code = p_code and id = v_id;
      end if;

    when 'player_remove' then
      v_id := (p_data ->> 'id')::integer;
      if a.lot_player = v_id then
        v_why := 'busy';
      else
        update private.auction_players set status = 'removed', ip_hash = null, photo_v = -abs(photo_v) where code = p_code and id = v_id and status in ('upcoming', 'unsold', 'pending');
        if not found then
          v_why := 'bad';
        else
          perform private.auction_image_blank(p_code, 'p', v_id);
        end if;
      end if;

    when 'approve', 'reject' then
      if jsonb_typeof(p_data -> 'ids') is distinct from 'array' or jsonb_array_length(p_data -> 'ids') < 1 or jsonb_array_length(p_data -> 'ids') > 500 then
        v_why := 'bad';
      else
        select array_agg((x.v #>> '{}')::integer) into v_ids from jsonb_array_elements(p_data -> 'ids') as x (v);
        update private.auction_players
           set status = case when p_op = 'approve' then 'upcoming' else 'rejected' end, ip_hash = null
         where code = p_code and id = any (v_ids) and status = 'pending';
        -- A photo sent with a registration that was turned away is not kept.
        if p_op = 'reject' then
          update private.auction_images set data = decode(repeat('00', 16), 'hex')
           where code = p_code and kind = 'p'
             and id in (select x.id from private.auction_players x where x.code = p_code and x.id = any (v_ids) and x.status = 'rejected');
        end if;
      end if;

    when 'retain' then
      v_id := (p_data ->> 'id')::integer;
      v_team := (p_data ->> 'team')::smallint;
      v_amount := (p_data ->> 'price')::bigint;
      select * into p from private.auction_players where code = p_code and id = v_id;
      -- The team's leading bid on the open lot is a place taken and money as good as spent.
      v_squad := private.auction_squad(p_code, v_team) + case when a.lot_team = v_team then 1 else 0 end;
      if a.status = 'done' then
        v_why := 'closed';
      elsif p.id is null or p.status not in ('upcoming', 'unsold') or a.lot_player = v_id or v_amount is null or v_amount < 0
         or not exists (select 1 from private.auction_teams x where x.code = p_code and x.id = v_team and not x.removed) then
        v_why := 'bad';
      elsif v_squad >= (a.settings ->> 'maxSquad')::integer then
        v_why := 'squad';
      -- As a bid: enough is kept back to fill the minimum squad at the base price.
      elsif v_amount > private.auction_left(p_code, v_team) - private.auction_held(p_code, v_team)
                       - greatest(0, (a.settings ->> 'minSquad')::integer - v_squad - 1) * (a.settings ->> 'basePrice')::bigint then
        v_why := 'purse';
      else
        update private.auction_players set status = 'sold', team = v_team, price = v_amount, retained = true, decided_at = now() where code = p_code and id = v_id;
        perform private.auction_note(p_code, 'retain', null, v_id, v_team, v_amount, 'auctioneer');
      end if;

    when 'release' then
      v_id := (p_data ->> 'id')::integer;
      select * into p from private.auction_players where code = p_code and id = v_id;
      if a.status = 'done' then
        v_why := 'closed';
      elsif p.id is null or p.status <> 'sold' then
        v_why := 'bad';
      else
        update private.auction_players set status = 'upcoming', team = null, price = null, retained = false, decided_at = null where code = p_code and id = v_id;
        -- Its sale no longer stands, so a later undo passes over it.
        update private.auction_events set undone = true where code = p_code and player = v_id and k in ('sold', 'retain') and not undone;
        perform private.auction_note(p_code, 'release', null, v_id, p.team, p.price, 'auctioneer');
      end if;

    when 'photo' then
      v_id := (p_data ->> 'id')::integer;
      if (p_data ->> 'kind') = 'p' and exists (select 1 from private.auction_players x where x.code = p_code and x.id = v_id and x.status not in ('rejected', 'removed')) then
        insert into private.auction_images (code, kind, id, mime, data) values (p_code, 'p', v_id, p_data ->> 'mime', decode(p_data ->> 'data', 'base64'))
        on conflict (code, kind, id) do update set mime = excluded.mime, data = excluded.data;
        -- A version is never used twice (a cleared one is kept as a negative), so no old address serves a new picture.
        update private.auction_players set photo_v = abs(photo_v) + 1 where code = p_code and id = v_id;
      elsif (p_data ->> 'kind') = 't' and exists (select 1 from private.auction_teams x where x.code = p_code and x.id = v_id and not x.removed) then
        insert into private.auction_images (code, kind, id, mime, data) values (p_code, 't', v_id, p_data ->> 'mime', decode(p_data ->> 'data', 'base64'))
        on conflict (code, kind, id) do update set mime = excluded.mime, data = excluded.data;
        update private.auction_teams set logo_v = abs(logo_v) + 1 where code = p_code and id = v_id::smallint;
      else
        v_why := 'bad';
      end if;

    when 'photo_clear' then
      v_id := (p_data ->> 'id')::integer;
      if (p_data ->> 'kind') = 'p' then
        update private.auction_players set photo_v = -abs(photo_v) where code = p_code and id = v_id;
        perform private.auction_image_blank(p_code, 'p', v_id);
      elsif (p_data ->> 'kind') = 't' then
        update private.auction_teams set logo_v = -abs(logo_v) where code = p_code and id = v_id::smallint;
        perform private.auction_image_blank(p_code, 't', v_id);
      else
        v_why := 'bad';
      end if;

    when 'start' then
      if a.status <> 'setup' then
        v_why := 'bad';
      elsif (select count(*) from private.auction_teams x where x.code = p_code and not x.removed) < 2
            or not exists (select 1 from private.auction_players x where x.code = p_code and x.status = 'upcoming') then
        v_why := 'none';
      else
        update private.auctions set status = 'live', paused = false where code = p_code;
        perform private.auction_note(p_code, 'start', null, null, null, null, 'auctioneer');
      end if;

    when 'finish' then
      if a.status <> 'live' then
        v_why := 'bad';
      elsif a.lot_player is not null then
        v_why := 'busy';
      else
        update private.auctions set status = 'done', paused = false, next_at = null where code = p_code;
        perform private.auction_note(p_code, 'finish', null, null, null, null, 'auctioneer');
      end if;

    when 'again' then
      if a.status <> 'done' then
        v_why := 'bad';
      else
        update private.auctions set status = 'live', paused = false where code = p_code;
        perform private.auction_note(p_code, 'again', null, null, null, null, 'auctioneer');
      end if;

    when 'remove' then
      update private.auctions
         set status = 'removed', paused = false, lot_no = null, lot_player = null, lot_bid = null, lot_team = null,
             lot_ends_at = null, lot_left_ms = null, lot_opened_at = null, next_at = null
       where code = p_code;
      -- Taken down: its pictures are not kept.
      update private.auction_images set data = decode(repeat('00', 16), 'hex') where code = p_code;

    when 'open' then
      v_why := private.auction_open(p_code, (p_data ->> 'player')::integer, 'auctioneer');

    when 'draw' then
      if a.status <> 'live' then
        v_why := 'closed';
      elsif a.lot_player is not null then
        v_why := 'busy';
      else
        select x.id into v_id from private.auction_players x
         where x.code = p_code and x.status = 'upcoming'
           and (nullif(p_data ->> 'set', '') is null or x.set_name = (p_data ->> 'set'))
         order by random() limit 1;
        if v_id is null then
          v_why := 'none';
        else
          v_why := private.auction_open(p_code, v_id, 'auctioneer');
        end if;
      end if;

    when 'bid' then
      if a.lot_player is null or a.lot_player is distinct from (p_data ->> 'player')::integer then
        v_why := 'closed';
      else
        v_why := private.auction_bid_put(p_code, (p_data ->> 'team')::smallint, (p_data ->> 'amount')::bigint, 'auctioneer');
      end if;

    when 'sold' then
      if a.lot_player is null or a.lot_player is distinct from (p_data ->> 'player')::integer then
        v_why := 'closed';
      elsif a.lot_team is null then
        v_why := 'none';
      else
        v_why := private.auction_close(p_code, 'auctioneer');
      end if;

    when 'unsold' then
      if a.lot_player is null or a.lot_player is distinct from (p_data ->> 'player')::integer then
        v_why := 'closed';
      elsif a.lot_team is not null then
        v_why := 'leader';
      else
        v_why := private.auction_close(p_code, 'auctioneer');
      end if;

    when 'pause' then
      if a.status <> 'live' or a.paused then
        v_why := 'bad';
      else
        update private.auctions
           set paused = true, next_at = null,
               lot_left_ms = case when lot_player is null then null
                                  else greatest(0, (extract(epoch from (coalesce(lot_ends_at, now()) - now())) * 1000)::integer) end,
               lot_ends_at = null
         where code = p_code;
        perform private.auction_note(p_code, 'pause', a.lot_no, a.lot_player, null, null, 'auctioneer');
      end if;

    when 'resume' then
      if a.status <> 'live' or not a.paused then
        v_why := 'bad';
      else
        update private.auctions
           set paused = false,
               lot_ends_at = case when lot_player is null then null else now() + make_interval(secs => greatest(coalesce(lot_left_ms, 0), 3000) / 1000.0) end,
               lot_left_ms = null,
               next_at = case when lot_player is null and (settings ->> 'autoNext') <> 'off'
                                   and exists (select 1 from private.auction_players x where x.code = p_code and x.status = 'upcoming')
                              then now() + interval '5 seconds' else null end
         where code = p_code;
        perform private.auction_note(p_code, 'resume', a.lot_no, a.lot_player, null, null, 'auctioneer');
      end if;

    when 'extend' then
      v_n := (p_data ->> 'seconds')::integer;
      if a.status <> 'live' or a.lot_player is null or v_n is null or v_n < 1 or v_n > 300 then
        v_why := 'bad';
      else
        update private.auctions
           set lot_ends_at = case when paused then null else greatest(coalesce(lot_ends_at, now()), now()) + make_interval(secs => v_n) end,
               lot_left_ms = case when paused then least(coalesce(lot_left_ms, 0) + v_n * 1000, 3600000) else null end
         where code = p_code;
        perform private.auction_note(p_code, 'extend', a.lot_no, a.lot_player, null, v_n, 'auctioneer');
      end if;

    when 'undo' then
      v_why := private.auction_undo_at(p_code, case when (p_data ->> 'expect') ~ '^[0-9]{1,18}$' then (p_data ->> 'expect')::bigint end);

    when 'back' then
      if a.status = 'done' then
        v_why := 'closed';
      else
        update private.auction_events set undone = true
         where code = p_code and k = 'unsold' and not undone
           and player in (select x.id from private.auction_players x where x.code = p_code and x.status = 'unsold' and x.id is distinct from a.lot_player);
        update private.auction_players set status = 'upcoming', decided_at = null where code = p_code and status = 'unsold' and id is distinct from a.lot_player;
        if not found then
          v_why := 'none';
        else
          perform private.auction_note(p_code, 'back', null, null, null, null, 'auctioneer');
        end if;
      end if;

    else
      v_why := 'bad';
    end case;
  exception when unique_violation then
    v_why := 'taken';
  when others then
    v_why := 'bad';
  end;

  if v_why <> 'ok' then
    -- Refused, but the auction may have moved all the same: the clock closed or opened a lot on the way
    -- in, or an undo marked an outcome that no longer stood. Then the rev goes up, so every page reads it.
    if v_moved or v_why = 'moved' then
      return jsonb_build_object('r', v_why, 'rev', private.auction_touch(p_code));
    end if;
    return jsonb_build_object('r', v_why, 'rev', (select x.rev from private.auctions x where x.code = p_code));
  end if;
  v_rev := private.auction_touch(p_code);
  return jsonb_build_object('r', 'ok', 'rev', v_rev);
end;
$$;

create or replace function public.auction_team_tag(p_key text, p_code text, p_secret text, p_team integer, p_username text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.auctions;
  v_name text := nullif(p_username, '');
  v_now text;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_team is null or p_team < 1 or p_team > 30
     or (v_name is not null and v_name !~ '^[a-z0-9_]{3,20}$') then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into a from private.auctions where code = p_code for update;
  if a.code is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not private.auction_secret_ok(a.secret_hashes, p_secret) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  if not exists (select 1 from private.auction_teams t where t.code = p_code and t.id = p_team and not t.removed) then
    return jsonb_build_object('r', 'bad', 'rev', a.rev);
  end if;
  select t.owner_username into v_now from private.auction_teams t where t.code = p_code and t.id = p_team;
  if v_now is not distinct from v_name then
    return jsonb_build_object('r', 'ok', 'rev', a.rev);
  end if;
  if a.writes >= 40000 then
    return jsonb_build_object('r', 'limit', 'rev', a.rev);
  end if;
  if v_name is not null then
    -- Only a profile whose person lets others find and tag them, asked now.
    if not exists (select 1 from public.usernames n where n.username = v_name and n.taggable) then
      return jsonb_build_object('r', 'bad', 'rev', a.rev);
    end if;
    if exists (select 1 from private.auction_teams t
                where t.code = p_code and t.id <> p_team and not t.removed and t.owner_username = v_name) then
      return jsonb_build_object('r', 'taken', 'rev', a.rev);
    end if;
  end if;
  update private.auction_teams set owner_username = v_name where code = p_code and id = p_team;
  return jsonb_build_object('r', 'ok', 'rev', private.auction_touch(p_code));
end;
$$;

create or replace function public.auction_team_owner_plays(p_key text, p_code text, p_secret text, p_team integer, p_plays boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.auctions;
  v_now boolean;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_team is null or p_team < 1 or p_team > 30 or p_plays is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into a from private.auctions where code = p_code for update;
  if a.code is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not private.auction_secret_ok(a.secret_hashes, p_secret) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  select t.owner_plays into v_now from private.auction_teams t where t.code = p_code and t.id = p_team and not t.removed;
  if v_now is null then
    return jsonb_build_object('r', 'bad', 'rev', a.rev);
  end if;
  if v_now = p_plays then
    return jsonb_build_object('r', 'ok', 'rev', a.rev);
  end if;
  if a.writes >= 40000 then
    return jsonb_build_object('r', 'limit', 'rev', a.rev);
  end if;
  update private.auction_teams set owner_plays = p_plays where code = p_code and id = p_team;
  return jsonb_build_object('r', 'ok', 'rev', private.auction_touch(p_code));
end;
$$;
