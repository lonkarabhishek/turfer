set local lock_timeout = '5s';

-- The Live page lists what was started before it too, and the site owner
-- can take a match or a tournament off TapTurf's lists (30 Nov 2026).
--
-- Why. Asked "Should old matches and tournaments be listed on the Live
-- page too? Right now only new ones are public by default.", "Should
-- Google index /live?" and "Do you want an admin take-down button for
-- public matches and tournaments?", the site owner answered: "Yes to all
-- three". The second is the app's alone; this file is the first and third.
--
-- What changes in who is listed.
--   20261203_live_page.sql listed only what had a choice of Public
--   recorded, so nothing started before it showed. From this file a live
--   scorecard or a tournament with no choice recorded is public, exactly
--   as one whose host chose Public. Private (the host's choice) is kept as
--   it is, and so is every other condition: kept with an account, a score
--   to show, the 2 hours and 7 days of a scorecard, the 14 India days of a
--   tournament, the caps. The app tells signed-in people once (the privacy
--   notice) and each host can pick Private at any time.
--
-- New.
--   private.live_hidden: kind (match or tournament), code, hidden, set_at.
--     One row for each match or tournament the site owner ever took off
--     the lists; hidden false once it is put back. Row level security on,
--     no policy, no grant. Nothing about a person.
--   public.admin_live_hide(p_firebase_token, p_kind, p_code, p_hidden): text
--     For the site owner only (public._is_site_owner, anything but a plain
--     yes is refused with 42501). bad for a kind, code or choice that is
--     not one; gone when no such scorecard or tournament exists; else it
--     records the choice and answers ok. It changes nothing of the
--     scorecard or the tournament: each still opens by its link, its host
--     can still score it, and the host's own Public or Private is kept.
--   public.admin_live_visibility(p_firebase_token)
--     For the site owner only. One row for each scorecard or tournament
--     with a choice recorded or a row in private.live_hidden: kind, code,
--     listed (the host's choice: true, false, or null for none), hidden,
--     hidden_at. For the admin's lists. Never who anyone is.
--
-- Made again, two functions.
--   public.live_browse: the body in 20261203_live_page.sql with no choice
--     read as public (is distinct from false, three places) and with
--     what is in private.live_hidden left out: a hidden scorecard is not
--     listed and not linked from its tournament's card; a hidden
--     tournament is not listed, and neither are its matches.
--   public.turf_events_now: the body in 20261203_live_page.sql (md5
--     12d91e2290216c64560e886d7fa89145) with two conditions added, so a hidden
--     tournament is not on its turf's page and a hidden match is not
--     linked from there. The guard below refuses any other body. After
--     this file its md5 is c35fe42918c53120a262abb1238a78ae.
--
-- Read and left as they are: public.live_matches, private.live_listed,
-- private.live_link_starts, private.tournaments,
-- private.tournament_fixtures, private.tournament_teams, public.turfs.
-- No table from before is altered. No index: private.live_hidden is read
-- by its primary key.
--
-- Needs 20261203_live_page.sql and 20261025_claims_account.sql (it refuses
-- to run without them, changing nothing). Written without the destructive
-- SQL keywords and without a backslash; nothing is removed. No trigger, no
-- job. Safe to run again. The app works before this file: the admin's
-- button says the database is not set up, and the lists are as
-- 20261203_live_page.sql makes them.
-- Erasing an account: nothing here is about a person, so there is
-- nothing more to clear.
-- Test: scripts/sql-tests/live_takedown.check.mjs (PGlite).

do $$
declare
  v_md5 text;
begin
  if to_regprocedure('private.live_key_ok(text)') is null
     or to_regprocedure('public._is_site_owner(text)') is null
     or to_regclass('private.live_listed') is null
     or to_regprocedure('public.live_browse(text)') is null
     or to_regprocedure('public.turf_events_now(text)') is null then
    raise exception 'live_takedown needs 20261203_live_page.sql and 20261025_claims_account.sql first';
  end if;
  select md5(p.prosrc) into v_md5 from pg_catalog.pg_proc p where p.oid = to_regprocedure('public.turf_events_now(text)');
  if v_md5 not in ('12d91e2290216c64560e886d7fa89145', 'c35fe42918c53120a262abb1238a78ae') then
    raise exception 'live_takedown: public.turf_events_now is not the body this file was written against (md5 %)', v_md5;
  end if;
end;
$$;

create table if not exists private.live_hidden (
  kind text not null check (kind in ('match', 'tournament')),
  code text not null check (code ~ '^[a-z0-9]{12}$'),
  -- true: off TapTurf's lists (the Live page, a turf's page). false: put back.
  hidden boolean not null,
  set_at timestamptz not null default now(),
  primary key (kind, code)
);
alter table private.live_hidden enable row level security;
revoke all on private.live_hidden from public, anon, authenticated;
comment on table private.live_hidden is 'A live scorecard (kind match) or a tournament the site owner took off TapTurf''s lists (hidden true) or put back (false). It still opens by its link. Written only by public.admin_live_hide.';

create or replace function public.admin_live_hide(p_firebase_token text, p_kind text, p_code text, p_hidden boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('match', 'tournament')
     or p_code is null or p_code !~ '^[a-z0-9]{12}$'
     or p_hidden is null then
    return 'bad';
  end if;
  if p_kind = 'match' and not exists (select 1 from public.live_matches m where m.code = p_code) then
    return 'gone';
  end if;
  if p_kind = 'tournament' and not exists (select 1 from private.tournaments t where t.code = p_code) then
    return 'gone';
  end if;
  insert into private.live_hidden as h (kind, code, hidden)
  values (p_kind, p_code, p_hidden)
  on conflict (kind, code) do update set hidden = excluded.hidden, set_at = now()
   where h.hidden is distinct from excluded.hidden;
  return 'ok';
end;
$$;

revoke all on function public.admin_live_hide(text, text, text, boolean) from public, anon, authenticated;
-- As public.admin_tournaments: callable with the app's keys; the site owner check inside is the gate.
grant execute on function public.admin_live_hide(text, text, text, boolean) to anon, authenticated;
comment on function public.admin_live_hide(text, text, text, boolean) is 'Site owner only: takes a live scorecard or a tournament off TapTurf''s lists (the Live page, a turf''s page), or puts it back. bad, gone or ok. It still opens by its link and nothing of it is changed.';

create or replace function public.admin_live_visibility(p_firebase_token text default null)
returns table (
  kind text,
  code text,
  listed boolean,
  hidden boolean,
  hidden_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select x.kind, x.code, x.listed, x.hidden, x.hidden_at
    from (
      select 'match'::text as kind,
             coalesce(c.code, h.code) as code,
             c.listed,
             coalesce(h.hidden, false) as hidden,
             case when h.hidden then h.set_at end as hidden_at
        from private.live_listed c
        full join (select g.code, g.hidden, g.set_at from private.live_hidden g where g.kind = 'match') h on h.code = c.code
      union all
      select 'tournament'::text,
             t.code,
             case t.settings ->> 'listed' when 'true' then true when 'false' then false end,
             coalesce(h.hidden, false),
             case when h.hidden then h.set_at end
        from private.tournaments t
        left join private.live_hidden h on h.kind = 'tournament' and h.code = t.code
       where (t.settings -> 'listed') is not null or h.code is not null
    ) x
   order by x.kind, x.code;
end;
$$;

revoke all on function public.admin_live_visibility(text) from public, anon, authenticated;
-- As public.admin_tournaments: callable with the app's keys; the site owner check inside is the gate.
grant execute on function public.admin_live_visibility(text) to anon, authenticated;
comment on function public.admin_live_visibility(text) is 'Site owner only: each live scorecard or tournament with a choice recorded or taken off the lists: kind, code, listed (its host''s choice, null for none), hidden (taken off by TapTurf), hidden_at. Never who anyone is.';

create or replace function public.live_browse(p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  return (
    with shown as (
      -- Every scorecard that may be listed: it shows a score, was updated in the last 7 days, is kept with an account,
      -- and is not private (its own choice, or its tournament's when it is a tournament's match).
      select m.code,
             s.tool,
             m.status,
             m.updated_at,
             -- Only these four values of the match are read: what it is and the two sides.
             case when m.match ->> 'kind' = 'board' then left(m.match ->> 'sport', 24) end as sport,
             left(m.match -> 'setup' ->> 'teamA', 40) as team_a,
             left(m.match -> 'setup' ->> 'teamB', 40) as team_b,
             left(m.match -> 'setup' ->> 'title', 60) as title,
             case when t.ok then t.code end as tournament,
             case when t.ok then t.name end as tournament_name
        from public.live_matches m
        join private.live_link_starts s on s.code = m.code
        left join private.live_listed c on c.code = m.code
        -- The tournament this link is a match of, whatever became of that tournament: one that is on first, then the
        -- match still without a result, then the one changed last.
        left join lateral (
          select y.code, y.name,
                 (y.status = 'on' and y.user_id is not null and (y.settings ->> 'listed') is distinct from 'false'
                  and not exists (select 1 from private.live_hidden h where h.kind = 'tournament' and h.code = y.code and h.hidden)) as ok
            from private.tournament_fixtures f
            join private.tournaments y on y.code = f.code
           where f.live_code = m.code
             and f.status <> 'removed'
           order by (y.status = 'on') desc, (f.result is null and f.live_result is null) desc, f.updated_at desc, f.code, f.id
           limit 1) t on true
       where m.status in ('live', 'done')
         and jsonb_typeof(m.match) = 'object'
         and m.updated_at > now() - interval '7 days'
         -- Public unless its host chose Private (no choice recorded: public), and never one TapTurf took off its lists.
         and case when t.code is null then c.listed is distinct from false else t.ok end
         and not exists (select 1 from private.live_hidden h where h.kind = 'match' and h.code = m.code and h.hidden)
    ), held as (
      -- Every tournament that is on, kept with an account and not private, with its matches being scored right now.
      select t.code, t.name, t.format, t.settings, t.created_at, t.updated_at, l.live
        from private.tournaments t
       cross join lateral (
              select coalesce(jsonb_agg(jsonb_build_object('code', x.live_code, 'home', x.home, 'away', x.away) order by x.seq, x.id), '[]'::jsonb) as live
                from (select f.live_code, f.seq, f.id,
                             (select m.name from private.tournament_teams m where m.code = f.code and m.id = f.home) as home,
                             (select m.name from private.tournament_teams m where m.code = f.code and m.id = f.away) as away
                        from private.tournament_fixtures f
                        join public.live_matches c on c.code = f.live_code
                       where f.code = t.code
                         and f.status <> 'removed'
                         -- A link kept for the next match is on two fixtures: only the one still without a result is on now.
                         and f.result is null and f.live_result is null
                         and c.status = 'live' and c.updated_at > now() - interval '2 hours'
                         and not exists (select 1 from private.live_hidden h where h.kind = 'match' and h.code = f.live_code and h.hidden)
                       order by f.seq, f.id
                       limit 3) x) l
       where t.status = 'on'
         and t.user_id is not null
         and (t.settings ->> 'listed') is distinct from 'false'
         and not exists (select 1 from private.live_hidden h where h.kind = 'tournament' and h.code = t.code and h.hidden)
    ), fresh as (
      -- Not stale: changed in the last 14 of India's days, a match on now, or still to start. A match on now first.
      select h.*, jsonb_array_length(h.live) > 0 as on_now
        from held h
       where v_today - (h.updated_at at time zone 'Asia/Kolkata')::date <= 14
          or jsonb_array_length(h.live) > 0
          or (h.settings ->> 'starts') >= to_char(v_today, 'YYYY-MM-DD')
       order by (jsonb_array_length(h.live) > 0) desc, h.updated_at desc, h.code
       limit 30
    )
    select jsonb_build_object(
      'r', 'ok',
      'live', coalesce((
        select jsonb_agg(row_to_json(x)::jsonb order by x.updated_at desc, x.code)
          from (select * from shown s
                 where s.status = 'live' and s.updated_at > now() - interval '2 hours'
                 order by s.updated_at desc, s.code
                 limit 24) x), '[]'::jsonb),
      'results', coalesce((
        select jsonb_agg(row_to_json(x)::jsonb order by x.updated_at desc, x.code)
          from (select * from shown s
                 where s.status = 'done'
                 order by s.updated_at desc, s.code
                 limit 24) x), '[]'::jsonb),
      'tournaments', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'code', k.code,
                 'name', k.name,
                 'format', k.format,
                 'legs', k.settings -> 'legs',
                 'matches', k.settings -> 'matches',
                 'playoffs', k.settings -> 'playoffs',
                 'started', to_char(k.created_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'),
                 'starts', k.settings -> 'starts',
                 'venue', case when jsonb_typeof(k.settings -> 'venue') = 'object' then
                            jsonb_build_object('name', left(k.settings -> 'venue' ->> 'name', 80), 'area', left(k.settings -> 'venue' ->> 'area', 60)) end,
                 'played', (select count(*) from private.tournament_fixtures f
                             where f.code = k.code and f.status <> 'removed' and (f.result is not null or f.live_result is not null)),
                 'total', (select count(*) from private.tournament_fixtures f where f.code = k.code and f.status <> 'removed'),
                 'live', k.live,
                 -- The first match in the organiser's order with no result and no scorecard yet, as public.turf_events_now picks it.
                 'next', (select jsonb_build_object(
                                   'stage', n.stage,
                                   'slot', n.slot,
                                   'n', case when n.stage = 'league' then
                                          (select count(*) from private.tournament_fixtures g
                                            where g.code = n.code and g.status <> 'removed' and g.stage = 'league'
                                              and (g.seq, g.id) <= (n.seq, n.id)) end,
                                   'home', (select m.name from private.tournament_teams m where m.code = n.code and m.id = n.home),
                                   'away', (select m.name from private.tournament_teams m where m.code = n.code and m.id = n.away),
                                   'day', n.day,
                                   'time', n.time)
                            from private.tournament_fixtures n
                           where n.code = k.code
                             and n.status <> 'removed'
                             and n.result is null and n.live_result is null and n.live_code is null
                           order by n.seq, n.id
                           limit 1)
               ) order by k.on_now desc, k.updated_at desc, k.code)
          from fresh k), '[]'::jsonb)));
end;
$$;

revoke all on function public.live_browse(text) from public, anon, authenticated;
-- As public.turf_events_now: the Next server calls it with the app's anon key and the live write key (p_key); the key is the gate.
grant execute on function public.live_browse(text) to anon, authenticated;
comment on function public.live_browse(text) is 'Live write key only: what the Live page lists. Scorecards being scored now and those finished in the last 7 days (code, tool, status, updated_at, a board''s sport, the two sides, the title, its tournament''s code and name), and the tournaments that are on (as public.turf_events_now answers one, with the venue''s name and area). Everything kept with an account that its host did not make private and TapTurf did not take off its lists; never the whole match, a secret, or who anyone is.';

create or replace function public.turf_events_now(p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  return coalesce((
    with held as (
      -- Every tournament that is on at a listed turf, with its matches being scored right now.
      select t.code, t.name, t.format, t.settings, t.created_at, t.updated_at, s.id::text as turf, l.live
        from private.tournaments t
        join public.turfs s on s.id = (t.settings -> 'venue' ->> 'id')::uuid and s.is_active
       cross join lateral (
              select coalesce(jsonb_agg(jsonb_build_object('code', x.live_code, 'home', x.home, 'away', x.away) order by x.seq, x.id), '[]'::jsonb) as live
                from (select f.live_code, f.seq, f.id,
                             (select m.name from private.tournament_teams m where m.code = f.code and m.id = f.home) as home,
                             (select m.name from private.tournament_teams m where m.code = f.code and m.id = f.away) as away
                        from private.tournament_fixtures f
                        join public.live_matches c on c.code = f.live_code
                       where f.code = t.code
                         and f.status <> 'removed'
                         -- A link kept for the next match is on two fixtures: only the one still without a result is on now.
                         and f.result is null and f.live_result is null
                         and c.status = 'live' and c.updated_at > now() - interval '2 hours'
                         -- Nor a match TapTurf took off its lists.
                         and not exists (select 1 from private.live_hidden h where h.kind = 'match' and h.code = f.live_code and h.hidden)
                       order by f.seq, f.id
                       limit 3) x) l
       where t.status = 'on'
         -- Only one kept with an account: a tournament made without signing in is on no turf's page.
         and t.user_id is not null
         and jsonb_typeof(t.settings -> 'venue') = 'object'
         -- Not one its organiser made private (settings.listed false, 20261203_live_page.sql). One that never chose shows as before.
         and (t.settings ->> 'listed') is distinct from 'false'
         -- Not one TapTurf took off its lists (private.live_hidden, 20261206_live_takedown.sql).
         and not exists (select 1 from private.live_hidden h where h.kind = 'tournament' and h.code = t.code and h.hidden)
    ), fresh as (
      -- Not stale: changed in the last 14 of India's days, or a match on now. Three a turf, a match on now first.
      select h.*,
             jsonb_array_length(h.live) > 0 as on_now,
             row_number() over (partition by h.turf order by (jsonb_array_length(h.live) > 0) desc, h.updated_at desc, h.code) as place
        from held h
       where v_today - (h.updated_at at time zone 'Asia/Kolkata')::date <= 14
          or jsonb_array_length(h.live) > 0
    ), turfs as (
      select k.turf,
             bool_or(k.on_now) as on_now,
             max(k.updated_at) as latest,
             jsonb_agg(jsonb_build_object(
               'code', k.code,
               'name', k.name,
               'format', k.format,
               'legs', k.settings -> 'legs',
               'matches', k.settings -> 'matches',
               'playoffs', k.settings -> 'playoffs',
               'started', to_char(k.created_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD'),
               'starts', k.settings -> 'starts',
               'played', (select count(*) from private.tournament_fixtures f
                           where f.code = k.code and f.status <> 'removed' and (f.result is not null or f.live_result is not null)),
               'total', (select count(*) from private.tournament_fixtures f where f.code = k.code and f.status <> 'removed'),
               'live', k.live,
               -- The first match in the organiser's order with no result and no scorecard yet, as public.live_tournament picks it.
               'next', (select jsonb_build_object(
                                 'stage', n.stage,
                                 'slot', n.slot,
                                 'n', case when n.stage = 'league' then
                                        (select count(*) from private.tournament_fixtures g
                                          where g.code = n.code and g.status <> 'removed' and g.stage = 'league'
                                            and (g.seq, g.id) <= (n.seq, n.id)) end,
                                 'home', (select m.name from private.tournament_teams m where m.code = n.code and m.id = n.home),
                                 'away', (select m.name from private.tournament_teams m where m.code = n.code and m.id = n.away),
                                 'day', n.day,
                                 'time', n.time)
                          from private.tournament_fixtures n
                         where n.code = k.code
                           and n.status <> 'removed'
                           and n.result is null and n.live_result is null and n.live_code is null
                         order by n.seq, n.id
                         limit 1)
             ) order by k.place) as list
        from fresh k
       where k.place <= 3
       group by k.turf
       order by bool_or(k.on_now) desc, max(k.updated_at) desc, k.turf
       limit 200
    )
    select jsonb_agg(jsonb_build_object('turf', u.turf, 'tournaments', u.list) order by u.on_now desc, u.latest desc, u.turf)
      from turfs u), '[]'::jsonb);
end;
$$;

revoke all on function public.turf_events_now(text) from public, anon, authenticated;
-- As public.tournament_get: the Next server calls it with the app's anon key and the live write key (p_key); the key is the gate.
grant execute on function public.turf_events_now(text) to anon, authenticated;
comment on function public.turf_events_now(text) is 'Live write key only: every listed turf with a live tournament on right now (status on, kept with an account, that turf as its venue, changed in the last 14 India days or a match being scored now), 200 turfs and 3 tournaments a turf at most: each tournament''s code, name, format, India start date, matches played and in all, its matches on a live scorecard right now with the two sides, and its next match. Nothing about who organises it.';
