set local lock_timeout = '5s';

-- The Live page, and Public or Private for whoever starts a match or a
-- tournament (30 Nov 2026).
--
-- Why. The site owner: "Can we have a page where we show live cricket
-- scores, tournaments etc? For anyone to just browse around? And give an
-- option to the host to chose if they want it to be public or private
-- their match, tournament etc. by default keep it public".
--
-- Until now a live scorecard and a live tournament were reachable by
-- their link alone; the one place a tournament showed without its link
-- was its turf's page (20261128_turf_events.sql). This file adds what a
-- page for everyone needs, and the host's choice.
--
-- The choice, where it is kept.
--   A tournament: in its own settings, settings.listed (true or false),
--     written by the functions that already write settings
--     (tournament_create, tournament_patch: neither is touched, and
--     private.tournament_settings_ok passes a key it does not name). The
--     app sends it with every create and with Manage, Settings.
--   A live scorecard: one row in the new table private.live_listed
--     (code, listed, set_at), written only by the new function
--     public.live_match_listed_set, for whoever holds the link's secret.
--   Public is the default for everything started from now on: the app
--     sends listed true unless the host chose Private. Nothing made
--     before this file has a choice recorded, and nothing without one is
--     on the Live page: their hosts were told they are listed nowhere,
--     and each can switch theirs on.
--
-- New.
--   private.live_listed: code (the live link), listed, set_at. Row level
--     security on, no policy, no grant. Nothing about a person.
--   public.live_match_listed_set(p_key, p_code, p_secret, p_listed): text
--     The live write key (private.live_key_ok), else unavailable. bad for
--     a malformed code, secret or a null choice. gone when the link has
--     no row or shows no score any more (turned off, expired). forbidden
--     when the secret is not the link's. Else it records the choice and
--     answers ok. It changes nothing of public.live_matches: no rev, no
--     updated_at, so a closed link can still be made private and its
--     2 hours are not restarted.
--   public.live_browse(p_key): jsonb
--     The live write key, else {r: unavailable}. {r: ok, live, results,
--     tournaments}: everything the Live page lists, in one read.
--       live: scorecards being scored now (status live, updated in the
--         last 2 hours), the one updated last first, 24 at most.
--       results: scorecards finished (status done) in the last 7 days,
--         the latest first, 24 at most.
--         Each is code, tool, status, updated_at, a board's sport, the
--         two sides and the title as typed at the start, and the code
--         and name of the tournament it is a match of. Never the whole
--         match (the score line is worked out by the server from the
--         read followers already share), never a secret, a network hash
--         or anything of the account.
--       tournaments: those that are on, 30 at most, a match being scored
--         now first, then the one changed last: changed in the last 14
--         of India's days, or with a match on now, or still to start.
--         Each is what public.turf_events_now answers for a tournament
--         (code, name, format, legs, matches, playoffs, started, starts,
--         played, total, live, next) and its venue's name and area as
--         the tournament's own page shows them. Never who organises it.
--     What is listed: only what its host made public and only what is
--     kept with an account (private.live_link_starts.user_id,
--     private.tournaments.user_id; the account is a condition, never
--     answered). A scorecard that is a tournament's match follows its
--     tournament: it is listed when that tournament is on, public and
--     kept with an account, whatever the scorecard's own choice says, and
--     never when the tournament is private or was taken off TapTurf.
--
-- Made again, one function: public.turf_events_now. Its body is the one
--   in 20261128_turf_events.sql (md5 333942b4c14216835209f87ef427b500) with one
--   condition added, so a tournament whose organiser made it private
--   (settings.listed false) is not on its turf's page either. One that
--   never chose shows there exactly as before. The guard below refuses
--   any other body. After this file its md5 is 12d91e2290216c64560e886d7fa89145.
--
-- Read and left as they are: public.live_matches (code, status,
-- updated_at, secret_hash, and four values of the match: its kind, a
-- board's sport, and the setup's two sides and title),
-- private.live_link_starts, private.tournaments,
-- private.tournament_fixtures, private.tournament_teams, public.turfs.
-- No table from before is altered. No index: the scorecards are found by
-- live_matches_updated_idx, and private.tournaments had 11 rows on
-- 30 Nov 2026.
--
-- Needs 20261021_live_matches.sql, 20261021_accounts_usernames.sql,
-- 20261029_live_link_starts.sql, 20261102_live_tournaments.sql and
-- 20261128_turf_events.sql (it refuses to run without them, changing
-- nothing). Written without the destructive SQL keywords and without a
-- backslash; nothing is removed. No trigger, no job. Safe to run again.
-- The app works before this file: the Live page's read finds no function
-- and says nothing is on, a choice is not recorded (the scorer and the
-- tournament still work), and turf pages are as they were.
-- Erasing an account: nothing here is about a person, so there is
-- nothing more to clear.
-- Test: scripts/sql-tests/live_page.check.mjs (PGlite).

do $$
declare
  v_md5 text;
begin
  if to_regprocedure('private.live_key_ok(text)') is null
     or to_regclass('public.live_matches') is null
     or to_regclass('private.live_link_starts') is null
     or to_regclass('private.tournaments') is null
     or to_regclass('private.tournament_fixtures') is null
     or to_regclass('private.tournament_teams') is null
     or to_regclass('public.turfs') is null
     or to_regprocedure('public.turf_events_now(text)') is null then
    raise exception 'live_page needs 20261021_live_matches.sql, 20261021_accounts_usernames.sql, 20261029_live_link_starts.sql, 20261102_live_tournaments.sql and 20261128_turf_events.sql first';
  end if;
  select md5(p.prosrc) into v_md5 from pg_catalog.pg_proc p where p.oid = to_regprocedure('public.turf_events_now(text)');
  if v_md5 not in ('333942b4c14216835209f87ef427b500', '12d91e2290216c64560e886d7fa89145') then
    raise exception 'live_page: public.turf_events_now is not the body this file was written against (md5 %)', v_md5;
  end if;
end;
$$;

create table if not exists private.live_listed (
  code text primary key check (code ~ '^[a-z0-9]{12}$'),
  -- The host's choice: true, on the Live page; false, by its link only.
  listed boolean not null,
  set_at timestamptz not null default now()
);
alter table private.live_listed enable row level security;
revoke all on private.live_listed from public, anon, authenticated;
comment on table private.live_listed is 'Whether a live scorecard is on the Live page (true) or reachable by its link only (false), as whoever holds its secret chose. No row: never chosen, not listed. Written only by public.live_match_listed_set.';

create or replace function public.live_match_listed_set(p_key text, p_code text, p_secret text, p_listed boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash bytea;
  v_owner bytea;
  v_status text;
  v_has boolean;
begin
  if not private.live_key_ok(p_key) then
    return 'unavailable';
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$'
     or p_secret is null or p_secret !~ '^[0-9a-f]{64}$'
     or p_listed is null then
    return 'bad';
  end if;
  v_hash := sha256(convert_to(p_secret, 'UTF8'));
  select m.secret_hash, m.status, m.match is not null
    into v_owner, v_status, v_has
    from public.live_matches m
   where m.code = p_code;
  if not found or v_status not in ('live', 'done') or not v_has then
    return 'gone';
  end if;
  if v_owner is distinct from v_hash then
    return 'forbidden';
  end if;
  insert into private.live_listed as c (code, listed)
  values (p_code, p_listed)
  on conflict (code) do update set listed = excluded.listed, set_at = now()
   where c.listed is distinct from excluded.listed;
  return 'ok';
end;
$$;

revoke all on function public.live_match_listed_set(text, text, text, boolean) from public, anon, authenticated;
-- As public.live_match_stop: the Next server calls it with the app's anon key and the live write key (p_key); the key is the gate.
grant execute on function public.live_match_listed_set(text, text, text, boolean) to anon, authenticated;
comment on function public.live_match_listed_set(text, text, text, boolean) is 'Live write key only: records whether a live scorecard is on the Live page, for whoever holds its secret. unavailable, bad, gone (no row, or no score to show any more), forbidden (not its secret) or ok. Changes nothing of public.live_matches.';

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
      -- and is public (its own choice, or its tournament's when it is a tournament's match).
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
                 (y.status = 'on' and y.user_id is not null and (y.settings ->> 'listed') is not distinct from 'true') as ok
            from private.tournament_fixtures f
            join private.tournaments y on y.code = f.code
           where f.live_code = m.code
             and f.status <> 'removed'
           order by (y.status = 'on') desc, (f.result is null and f.live_result is null) desc, f.updated_at desc, f.code, f.id
           limit 1) t on true
       where m.status in ('live', 'done')
         and jsonb_typeof(m.match) = 'object'
         and m.updated_at > now() - interval '7 days'
         and case when t.code is null then c.listed is true else t.ok end
    ), held as (
      -- Every public tournament that is on and kept with an account, with its matches being scored right now.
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
                       order by f.seq, f.id
                       limit 3) x) l
       where t.status = 'on'
         and t.user_id is not null
         and (t.settings ->> 'listed') is not distinct from 'true'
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
comment on function public.live_browse(text) is 'Live write key only: what the Live page lists. Scorecards being scored now and those finished in the last 7 days (code, tool, status, updated_at, a board''s sport, the two sides, the title, its tournament''s code and name), and the tournaments that are on (as public.turf_events_now answers one, with the venue''s name and area). Only what its host made public and is kept with an account; never the whole match, a secret, or who anyone is.';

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
                       order by f.seq, f.id
                       limit 3) x) l
       where t.status = 'on'
         -- Only one kept with an account: a tournament made without signing in is on no turf's page.
         and t.user_id is not null
         and jsonb_typeof(t.settings -> 'venue') = 'object'
         -- Not one its organiser made private (settings.listed false, 20261203_live_page.sql). One that never chose shows as before.
         and (t.settings ->> 'listed') is distinct from 'false'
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
