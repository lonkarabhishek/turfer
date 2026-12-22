-- A finished tournament leaves Live's "next" (the site owner, 22 Dec 2026: "Second tournament nashik premier league is
-- finished still shown here for some reason", of the app's Live tab).
--
-- What was wrong: public.live_browse (the Live page, website and app) and public.turf_events_now (a turf page's "On at
-- this turf") give each tournament a next match: the first in the organiser's order with no result and no scorecard.
-- Neither looked at the final. Read from production on 22 Dec 2026: Nashik Premier League S3 has a final with a result
-- (its page says Champions: RAMSENA) and one league match nobody played or took out (Match 1, RAMSENA v V.S.N BOYS),
-- so both lists said "Next: Match 1 . RAMSENA v V.S.N BOYS" and 18 of 19 played, and the app kept it with the active
-- tournaments.
--
-- What this file changes, in both functions and nothing else: each tournament also says "finished", true once its
-- final has a result (a fixture of stage final, not taken out, with a result or a scorecard's result), and then its
-- next match is null. A tournament with no final (a league with no playoffs, a series) is as before: its next match is
-- null once every match has a result. played and total are unchanged (they stay true: 18 of 19 were played). The
-- tournament's own data is not touched.
--
-- The guard takes each body only as production had it on 22 Dec 2026 (md5 of prosrc, the bodies of
-- 20261206_live_takedown.sql: live_browse 0ce70533cc3a30e50980a0b724231f88, turf_events_now c35fe42918c53120a262abb1238a78ae) or as this file leaves
-- them (live_browse fd39b6d3be3018f752e86b09ce76533b, turf_events_now 24713786b5238f3a8a73f6826f326eea). Signatures, settings and grants
-- stay as they are. Safe to run twice. To undo: apply the two bodies from 20261206_live_takedown.sql again.

do $$
declare
  v_browse text;
  v_turf text;
begin
  select p.prosrc into v_browse from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'live_browse';
  select p.prosrc into v_turf from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'turf_events_now';
  if v_browse is null or v_turf is null then
    raise exception 'live finished: apply 20261206_live_takedown.sql first';
  end if;
  if md5(v_browse) not in ('0ce70533cc3a30e50980a0b724231f88', 'fd39b6d3be3018f752e86b09ce76533b') then
    raise exception 'live finished: public.live_browse is not the body this file expects (md5 %)', md5(v_browse);
  end if;
  if md5(v_turf) not in ('c35fe42918c53120a262abb1238a78ae', '24713786b5238f3a8a73f6826f326eea') then
    raise exception 'live finished: public.turf_events_now is not the body this file expects (md5 %)', md5(v_turf);
  end if;
end;
$$;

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
                 'finished', exists (select 1 from private.tournament_fixtures z where z.code = k.code and z.status <> 'removed' and z.stage = 'final' and (z.result is not null or z.live_result is not null)),
                 -- No next match once the final has a result (the site owner, 22 Dec 2026: a finished tournament still showed on Live).
                 'next', case when exists (select 1 from private.tournament_fixtures z where z.code = k.code and z.status <> 'removed' and z.stage = 'final' and (z.result is not null or z.live_result is not null)) then null else (select jsonb_build_object(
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
                           limit 1) end
               ) order by k.on_now desc, k.updated_at desc, k.code)
          from fresh k), '[]'::jsonb)));
end;
$$;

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
               'finished', exists (select 1 from private.tournament_fixtures z where z.code = k.code and z.status <> 'removed' and z.stage = 'final' and (z.result is not null or z.live_result is not null)),
               -- No next match once the final has a result (the site owner, 22 Dec 2026: a finished tournament still showed on Live).
               'next', case when exists (select 1 from private.tournament_fixtures z where z.code = k.code and z.status <> 'removed' and z.stage = 'final' and (z.result is not null or z.live_result is not null)) then null else (select jsonb_build_object(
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
                         limit 1) end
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
