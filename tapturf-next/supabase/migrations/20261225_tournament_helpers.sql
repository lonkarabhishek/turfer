set local lock_timeout = '5s';

-- Live tournaments: managers and scorers (7 Dec 2026).
--
-- The site owner: "Can we add a feature where we can add people to manage
-- a tournament? Like host is there, but if they want to give another
-- player access to manage the tournament, there should be an option. ...
-- i am playing the tournament i am hosting ... So scorer wont be me since
-- i am a player. So i should be able to assign the umpires we are hiring
-- to do that for us".
--
-- Until now a tournament was changed only with a secret of its
-- organiser's own phones (private.tournaments.secret_hashes). Now the
-- organiser can add other TapTurf accounts to it, each as one of two
-- roles:
--   manager   everything the organiser can change, except taking the
--             tournament down and choosing who helps;
--   scorer    a match's result and its live scorecard only (the ops
--             result, live_link and live_unlink of
--             public.tournament_update).
-- A helper is picked by their public username. Their own phone then gets
-- a secret of its own, kept on the helper's row (three phones at most),
-- so taking a helper off ends what their phones can do at once and never
-- touches the organiser's own ten secrets.
--
-- New:
--   private.tournament_helpers: code, user_id, n (the helper's number in
--   this tournament, which is all the organiser's page is told: never an
--   account id), role, secret_hashes, added_at, updated_at, removed_at
--   (taken off: the row stays, with no secrets), told_at.
--   private.tournament_helper_role(code, hash): the role of the helper
--   that secret is of, or null.
--   private.tournament_helper_may(role, op): whether that role may make
--   that change.
--   public.tournament_helper_add(p_key, p_code, p_secret, p_username, p_role)
--     the organiser adds a public profile, or changes the role of one
--     already added. {r, n}: ok, known (already that), none (no public
--     profile of that name), self (the organiser's own account), limit (8
--     helpers at a time, 40 ever), forbidden (not an organiser's secret:
--     a helper's is refused), gone, bad, unavailable. The person is told
--     once in the app (tournament_helper_added), a day apart at the least.
--   public.tournament_helper_set(p_key, p_code, p_secret, p_n, p_role)
--     the organiser changes a helper's role, or takes them off (role
--     'none'). {r}: ok, bad, forbidden, gone, unavailable.
--   public.tournament_helpers(p_key, p_code, p_secret)
--     the organiser's list: {r, max, list: [{n, role, name, u, photo, on}]}
--     (u and photo only while that profile is public; on: a phone of
--     theirs has taken its access).
--   public.tournament_helper_device(p_key, p_code, p_user_id, p_secret)
--     a helper's own phone takes its secret (the route verified the
--     sign-in; the account key). {r, role}: ok, known, forbidden (not a
--     helper of it), gone, bad, unavailable.
--   public.tournament_helping(p_key, p_user_id)
--     the tournaments an account helps with, for the Me tab: what
--     public.tournament_mine answers for each, and the role.
--
-- One function is made again: public.tournament_update. Its body is the
-- one in 20261102_live_tournaments.sql (md5
-- 25f87272a5744bc3ca29ac129debcb17, equal to production on 7 Dec 2026)
-- with one variable more and one check widened: a secret that is not the
-- organiser's is taken when it is a helper's and the role may make that
-- change. Nothing else in it changed. After this file its md5 is
-- c639d7b89e693a43044026cac51d555f. The guard below refuses any other body.
--
-- No foreign key to public.users: on an account erasure, clear its
-- private.tournament_helpers rows by hand with its other rows (a helper
-- whose account is gone stays on the organiser's list, without a name, to
-- be taken off).
--
-- Written without the destructive SQL keywords and without the escape
-- character. Safe to run again. The app works before this file is
-- applied: the routes find no function, the organiser's page offers no
-- helpers, and every change goes as it always did. Check:
-- scripts/sql-tests/tournament_helpers.check.mjs.

do $$
declare
  v_md5 text;
begin
  if to_regclass('private.tournaments') is null
     or to_regprocedure('public.tournament_update(text, text, text, text, jsonb)') is null
     or to_regprocedure('private.live_key_ok(text)') is null
     or to_regprocedure('private.account_key_ok(text)') is null then
    raise exception 'tournament helpers: apply 20261102_live_tournaments.sql first';
  end if;
  if to_regclass('public.usernames') is null or to_regclass('public.users') is null or to_regclass('public.notifications') is null then
    raise exception 'tournament helpers: public.usernames, public.users and public.notifications must be there';
  end if;
  select md5(p.prosrc) into v_md5 from pg_catalog.pg_proc p
   where p.oid = to_regprocedure('public.tournament_update(text, text, text, text, jsonb)');
  if v_md5 not in ('25f87272a5744bc3ca29ac129debcb17', 'c639d7b89e693a43044026cac51d555f') then
    raise exception 'tournament helpers: public.tournament_update is not the body this file was written against (md5 %)', v_md5;
  end if;
end;
$$;

create table if not exists private.tournament_helpers (
  code text not null references private.tournaments (code),
  user_id uuid not null,
  n smallint not null check (n between 1 and 40),
  role text not null check (role in ('manager', 'scorer')),
  -- sha256 of each secret of this helper's own phones, the three newest.
  secret_hashes bytea[] not null default '{}'::bytea[] check (cardinality(secret_hashes) <= 3),
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz,
  told_at timestamptz,
  primary key (code, user_id),
  unique (code, n)
);
alter table private.tournament_helpers enable row level security;
revoke all on private.tournament_helpers from public, anon, authenticated;
create index if not exists tournament_helpers_user_idx on private.tournament_helpers (user_id) where removed_at is null;

-- Whose secret this is, among the helpers the tournament has now.
create or replace function private.tournament_helper_role(p_code text, p_hash bytea)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select h.role
    from private.tournament_helpers h
   where h.code = p_code and h.removed_at is null and p_hash = any(h.secret_hashes)
   limit 1;
$$;
revoke all on function private.tournament_helper_role(text, bytea) from public, anon, authenticated;

-- What each role may change (lib/tournament/helpers.ts has the same list).
create or replace function private.tournament_helper_may(p_role text, p_op text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_role
           when 'manager' then p_op is distinct from 'remove'
           when 'scorer' then coalesce(p_op in ('result', 'live_link', 'live_unlink'), false)
           else false
         end;
$$;
revoke all on function private.tournament_helper_may(text, text) from public, anon, authenticated;

-- One change, with the organiser's secret or a helper's (the header says what changed in it).
create or replace function public.tournament_update(p_key text, p_code text, p_secret text, p_op text, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t private.tournaments;
  v_hash bytea;
  v_id smallint;
  v_n integer;
  v_max integer;
  v_seq integer;
  v_rev bigint;
  v_role text;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$'
     or p_secret is null or p_secret !~ '^[0-9a-f]{64}$'
     or p_op is null or p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 8000 then
    return jsonb_build_object('r', 'bad');
  end if;
  v_hash := sha256(convert_to(p_secret, 'UTF8'));
  -- A plain read says who may; only the organiser then waits for the row.
  select * into t from private.tournaments x where x.code = p_code;
  if not found or t.status <> 'on' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not (v_hash = any(t.secret_hashes)) then
    -- Not the organiser's own: a manager or a scorer the organiser added, for what that role may do.
    v_role := private.tournament_helper_role(p_code, v_hash);
    if v_role is null or not private.tournament_helper_may(v_role, p_op) then
      return jsonb_build_object('r', 'forbidden');
    end if;
  end if;
  select * into t from private.tournaments x where x.code = p_code for update;
  if t.status <> 'on' then
    return jsonb_build_object('r', 'gone');
  end if;
  if t.writes >= 5000 then
    return jsonb_build_object('r', 'limit');
  end if;
  if p_data ? 'id' and (p_data ->> 'id') !~ '^[0-9]{1,3}$' then
    return jsonb_build_object('r', 'bad');
  end if;
  v_id := (p_data ->> 'id')::smallint;

  begin
    case p_op
      when 'settings' then
        if (p_data -> 'settings' ->> 'format') is distinct from t.format then
          return jsonb_build_object('r', 'bad');
        end if;
        update private.tournaments x set name = p_data ->> 'name', settings = p_data -> 'settings' where x.code = p_code;
      when 'team' then
        update private.tournament_teams x set name = p_data ->> 'name', short = nullif(p_data ->> 'short', '')
         where x.code = p_code and x.id = v_id;
        if not found then
          return jsonb_build_object('r', 'bad');
        end if;
      when 'fixture_add' then
        select count(*), coalesce(max(f.id), 0), coalesce(max(f.seq), -1) into v_n, v_max, v_seq
          from private.tournament_fixtures f where f.code = p_code;
        if v_n >= 300 or v_max >= 300 then
          return jsonb_build_object('r', 'limit');
        end if;
        insert into private.tournament_fixtures (code, id, stage, slot, round, seq, home, away, day, time)
        values (p_code, v_max + 1, coalesce(p_data ->> 'stage', 'league'), p_data ->> 'slot', (p_data ->> 'round')::smallint, least(v_seq + 1, 999),
                (p_data ->> 'home')::smallint, (p_data ->> 'away')::smallint, (p_data ->> 'day')::date, p_data ->> 'time');
      when 'fixture_edit' then
        update private.tournament_fixtures f
           set round = (p_data ->> 'round')::smallint, home = (p_data ->> 'home')::smallint, away = (p_data ->> 'away')::smallint,
               day = (p_data ->> 'day')::date, time = p_data ->> 'time', updated_at = now()
         where f.code = p_code and f.id = v_id and f.status <> 'removed';
        if not found then
          return jsonb_build_object('r', 'bad');
        end if;
      when 'fixture_remove' then
        update private.tournament_fixtures f set status = 'removed', updated_at = now()
         where f.code = p_code and f.id = v_id and f.status <> 'removed';
        if not found then
          return jsonb_build_object('r', 'bad');
        end if;
      when 'fixture_order' then
        if jsonb_typeof(p_data -> 'ids') is distinct from 'array' or jsonb_array_length(p_data -> 'ids') > 300 then
          return jsonb_build_object('r', 'bad');
        end if;
        update private.tournament_fixtures f set seq = o.n - 1, updated_at = now()
          from jsonb_array_elements_text(p_data -> 'ids') with ordinality as o (id, n)
         where f.code = p_code and f.id = o.id::smallint;
      when 'result' then
        update private.tournament_fixtures f
           set result = case when jsonb_typeof(p_data -> 'result') = 'object' then p_data -> 'result' end,
               home = coalesce(f.home, (p_data ->> 'home')::smallint),
               away = coalesce(f.away, (p_data ->> 'away')::smallint),
               updated_at = now()
         where f.code = p_code and f.id = v_id and f.status <> 'removed';
        if not found then
          return jsonb_build_object('r', 'bad');
        end if;
      when 'live_link' then
        if (p_data ->> 'live_code') is null or (p_data ->> 'live_code') !~ '^[a-z0-9]{12}$' then
          return jsonb_build_object('r', 'bad');
        end if;
        update private.tournament_fixtures f
           set live_code = p_data ->> 'live_code',
               live_result = case when f.live_code is distinct from p_data ->> 'live_code' then null else f.live_result end,
               live_rev = case when f.live_code is distinct from p_data ->> 'live_code' then 0 else f.live_rev end,
               home = coalesce(f.home, (p_data ->> 'home')::smallint),
               away = coalesce(f.away, (p_data ->> 'away')::smallint),
               updated_at = now()
         where f.code = p_code and f.id = v_id and f.status <> 'removed';
        if not found then
          return jsonb_build_object('r', 'bad');
        end if;
      when 'live_unlink' then
        update private.tournament_fixtures f set live_code = null, live_result = null, live_rev = 0, updated_at = now()
         where f.code = p_code and f.id = v_id and f.status <> 'removed';
        if not found then
          return jsonb_build_object('r', 'bad');
        end if;
      when 'remove' then
        update private.tournaments x set status = 'removed' where x.code = p_code;
      else
        return jsonb_build_object('r', 'bad');
    end case;
  exception
    when unique_violation then
      return jsonb_build_object('r', 'taken');
    when others then
      return jsonb_build_object('r', 'bad');
  end;
  update private.tournaments x set rev = x.rev + 1, writes = x.writes + 1, updated_at = now()
   where x.code = p_code
  returning x.rev into v_rev;
  return jsonb_build_object('r', 'ok', 'rev', v_rev);
end;
$$;
revoke all on function public.tournament_update(text, text, text, text, jsonb) from public;
grant execute on function public.tournament_update(text, text, text, text, jsonb) to anon, authenticated;

-- The organiser adds a public profile as a manager or a scorer, or changes the role of one already added.
create or replace function public.tournament_helper_add(p_key text, p_code text, p_secret text, p_username text, p_role text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t private.tournaments;
  h private.tournament_helpers;
  v_user uuid;
  v_n integer;
  v_was boolean := false;
  v_host text;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_secret is null or p_secret !~ '^[0-9a-f]{64}$'
     or p_username is null or p_username !~ '^[a-z0-9_]{3,20}$'
     or p_role is null or p_role not in ('manager', 'scorer') then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into t from private.tournaments x where x.code = p_code for update;
  if not found or t.status <> 'on' then
    return jsonb_build_object('r', 'gone');
  end if;
  -- Only the organiser's own secret: a helper never chooses who helps.
  if not (sha256(convert_to(p_secret, 'UTF8')) = any(t.secret_hashes)) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  -- Only a profile whose person lets others find and tag them, asked now.
  select n.user_id into v_user from public.usernames n where n.username = p_username and n.taggable;
  if v_user is null or not exists (select 1 from public.users u where u.id = v_user) then
    return jsonb_build_object('r', 'none');
  end if;
  if v_user = t.user_id then
    return jsonb_build_object('r', 'self');
  end if;
  select * into h from private.tournament_helpers x where x.code = p_code and x.user_id = v_user;
  v_was := found;
  if v_was and h.removed_at is null then
    if h.role = p_role then
      return jsonb_build_object('r', 'known', 'n', h.n);
    end if;
    update private.tournament_helpers x set role = p_role, updated_at = now() where x.code = p_code and x.user_id = v_user;
    return jsonb_build_object('r', 'ok', 'n', h.n);
  end if;
  if (select count(*) from private.tournament_helpers x where x.code = p_code and x.removed_at is null) >= 8 then
    return jsonb_build_object('r', 'limit');
  end if;
  if v_was then
    -- Someone taken off before: back with the role asked for, and no phone until one of theirs takes it again.
    update private.tournament_helpers x
       set role = p_role, removed_at = null, secret_hashes = '{}'::bytea[], updated_at = now()
     where x.code = p_code and x.user_id = v_user;
    v_n := h.n;
  else
    select coalesce(max(x.n), 0) + 1 into v_n from private.tournament_helpers x where x.code = p_code;
    if v_n > 40 then
      return jsonb_build_object('r', 'limit');
    end if;
    insert into private.tournament_helpers (code, user_id, n, role) values (p_code, v_user, v_n, p_role);
  end if;
  -- Told once in the app, a day apart at the least; telling never fails the change.
  if not v_was or h.told_at is null or h.told_at < now() - interval '1 day' then
    begin
      select left(btrim(u.name), 40) into v_host from public.users u where u.id = t.user_id;
      insert into public.notifications (user_id, type, title, message, metadata, is_read)
      values (v_user,
              'tournament_helper_added',
              case p_role when 'scorer' then 'You can score matches in ' else 'You can manage ' end || t.name,
              coalesce(nullif(v_host, ''), 'The organiser') || ' added you as a ' || p_role || ' of ' || t.name
                || case p_role when 'scorer' then '. Open it on your phone to score its matches.'
                               else '. Open it on your phone to run its matches, results and live scoring.' end,
              jsonb_build_object('code', p_code, 'role', p_role),
              false);
      update private.tournament_helpers x set told_at = now() where x.code = p_code and x.user_id = v_user;
    exception when others then
      raise warning 'tournament_helper_add: could not tell the helper: %', sqlerrm;
    end;
  end if;
  return jsonb_build_object('r', 'ok', 'n', v_n);
end;
$$;
revoke all on function public.tournament_helper_add(text, text, text, text, text) from public;
grant execute on function public.tournament_helper_add(text, text, text, text, text) to anon, authenticated;

-- The organiser changes a helper's role, or takes them off (p_role 'none').
create or replace function public.tournament_helper_set(p_key text, p_code text, p_secret text, p_n integer, p_role text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t private.tournaments;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_secret is null or p_secret !~ '^[0-9a-f]{64}$'
     or p_n is null or p_n < 1 or p_n > 40
     or p_role is null or p_role not in ('manager', 'scorer', 'none') then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into t from private.tournaments x where x.code = p_code for update;
  if not found or t.status <> 'on' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not (sha256(convert_to(p_secret, 'UTF8')) = any(t.secret_hashes)) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  if p_role = 'none' then
    -- Taken off: the row stays, its phones' secrets go, so they can change nothing from now.
    update private.tournament_helpers x
       set removed_at = now(), secret_hashes = '{}'::bytea[], updated_at = now()
     where x.code = p_code and x.n = p_n and x.removed_at is null;
  else
    update private.tournament_helpers x set role = p_role, updated_at = now()
     where x.code = p_code and x.n = p_n and x.removed_at is null;
  end if;
  if not found then
    return jsonb_build_object('r', 'bad');
  end if;
  return jsonb_build_object('r', 'ok');
end;
$$;
revoke all on function public.tournament_helper_set(text, text, text, integer, text) from public;
grant execute on function public.tournament_helper_set(text, text, text, integer, text) to anon, authenticated;

-- The organiser's list of who helps.
create or replace function public.tournament_helpers(p_key text, p_code text, p_secret text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t private.tournaments;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_secret is null or p_secret !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into t from private.tournaments x where x.code = p_code;
  if not found or t.status <> 'on' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not (sha256(convert_to(p_secret, 'UTF8')) = any(t.secret_hashes)) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  return jsonb_build_object(
    'r', 'ok',
    'max', 8,
    'list', coalesce((select jsonb_agg(jsonb_build_object(
                                 'n', h.n,
                                 'role', h.role,
                                 'name', left(btrim(u.name), 60),
                                 'u', case when n.taggable then n.username end,
                                 'photo', case when n.taggable then u.profile_image_url end,
                                 'on', cardinality(h.secret_hashes) > 0)
                               order by h.added_at, h.n)
                        from private.tournament_helpers h
                        left join public.users u on u.id = h.user_id
                        left join public.usernames n on n.user_id = h.user_id
                       where h.code = p_code and h.removed_at is null), '[]'::jsonb));
end;
$$;
revoke all on function public.tournament_helpers(text, text, text) from public;
grant execute on function public.tournament_helpers(text, text, text) to anon, authenticated;

-- A helper's own phone takes its secret (the three newest are kept).
create or replace function public.tournament_helper_device(p_key text, p_code text, p_user_id uuid, p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  h private.tournament_helpers;
  v_hash bytea;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_secret is null or p_secret !~ '^[0-9a-f]{64}$' or p_user_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  if not exists (select 1 from private.tournaments x where x.code = p_code and x.status = 'on') then
    return jsonb_build_object('r', 'gone');
  end if;
  select * into h from private.tournament_helpers x
   where x.code = p_code and x.user_id = p_user_id and x.removed_at is null
     for update;
  if not found then
    return jsonb_build_object('r', 'forbidden');
  end if;
  v_hash := sha256(convert_to(p_secret, 'UTF8'));
  if v_hash = any(h.secret_hashes) then
    return jsonb_build_object('r', 'known', 'role', h.role);
  end if;
  update private.tournament_helpers x
     set secret_hashes = (x.secret_hashes || v_hash)[greatest(1, cardinality(x.secret_hashes) - 1):], updated_at = now()
   where x.code = p_code and x.user_id = p_user_id;
  return jsonb_build_object('r', 'ok', 'role', h.role);
end;
$$;
revoke all on function public.tournament_helper_device(text, text, uuid, text) from public;
grant execute on function public.tournament_helper_device(text, text, uuid, text) to anon, authenticated;

-- The tournaments an account helps with that are on, the one changed last first (at most 50), for the Me tab.
create or replace function public.tournament_helping(p_key text, p_user_id uuid)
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
  if p_user_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  return jsonb_build_object('r', 'ok', 'list', coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.updated_at desc)
      from (
        select t.code, t.name, t.format, t.status,
               (select count(*) from private.tournament_teams m where m.code = t.code)::integer as teams,
               (select count(*) from private.tournament_fixtures f where f.code = t.code and f.status <> 'removed')::integer as fixtures,
               (select count(*) from private.tournament_fixtures f
                 where f.code = t.code and f.status <> 'removed' and (f.result is not null or f.live_result is not null))::integer as played,
               t.created_at, t.updated_at, h.role
          from private.tournament_helpers h
          join private.tournaments t on t.code = h.code
         where h.user_id = p_user_id and h.removed_at is null and t.status = 'on'
         order by t.updated_at desc
         limit 50) x), '[]'::jsonb));
end;
$$;
revoke all on function public.tournament_helping(text, uuid) from public;
grant execute on function public.tournament_helping(text, uuid) to anon, authenticated;
