-- A tournament's league matches are numbered in the order they are played (the site owner, 10 Dec 2026, of a
-- Matches list that had Match 6 under "Round 1" and Match 1 under "Round 2": "Remove the round system and
-- based on the time when the match was played it should be 1,2,3 etc accordingly").
--
-- "Match 3" has always been a league match's place in the tournament's order (seq, then id), counted the same
-- way by the page and by every read here (public.live_tournament, public.turf_events_now, public.live_browse).
-- That order was the organiser's plan, so a tournament played out of plan showed numbers that were not the
-- order of play. This file keeps the order the order of play, so every reader agrees with no reader changed.
--   private.tournament_fixture_played_order(): trigger function
--   trigger tournament_fixtures_played_order, after an update of private.tournament_fixtures, for a league
--     match (not taken out) that has just begun: it has a live scorecard or a result now and had neither
--     before. That match moves to right behind the league matches that had already begun; the ones still to
--     play keep their own order after it. Only seq is written, and every match of the tournament gets a seq
--     of its own (its place, counted from 0, as the organiser's own reordering writes it); playoffs and
--     matches taken out stay in the places they held. A match whose scorecard is taken off and put on again,
--     or whose result is cleared and typed again, begins again and goes behind the others that have begun.
--     The organiser can still move matches by hand afterwards. It never fails the change it follows: an
--     error is a warning and the match stays where it was.
--   Once, the first time this file runs: tournaments that are on are put in the order their league matches
--     were played, by when each match's scorecard was first written. Only a tournament where every league
--     match that has begun has such a scorecard is touched (so the order is known, never guessed); the
--     others stay exactly as they are and follow the rule above from their next match on.
--
-- Nothing else changes: no table, column, policy, index, job or grant, and no function from before is made
-- again. The rounds a fixture was made in stay in the round column; nothing a person reads says them any
-- more (that is the app's change). Written without the three SQL keywords that take rows or objects away and
-- without a backslash. Safe to run again: the trigger and its function are made again as they are, and the
-- one-time ordering is skipped once the trigger is there.
-- Test: scripts/sql-tests/tournament_played_order.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
begin
  if to_regclass('private.tournaments') is null or to_regclass('private.tournament_fixtures') is null
     or to_regclass('public.live_matches') is null then
    raise exception 'tournament_played_order needs 20261102_live_tournaments.sql first';
  end if;
end;
$$;

-- A league match has just begun: put it behind the ones that had begun before it.
create or replace function private.tournament_fixture_played_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    with every as (
      -- Every match of the tournament with the place it holds now.
      select f.id,
             row_number() over (order by f.seq, f.id) as pos,
             (f.stage = 'league' and f.status <> 'removed') as league,
             (f.live_code is not null or f.result is not null or f.live_result is not null) as begun
        from private.tournament_fixtures f
       where f.code = new.code
    ), places as (
      -- The places the league matches hold, first to last.
      select e.pos, row_number() over (order by e.pos) as k from every e where e.league
    ), wanted as (
      -- The league matches in the order wanted: begun before this one, this one, then the rest, each lot as it stood.
      select e.id,
             row_number() over (order by (case when e.id = new.id then 1 when e.begun then 0 else 2 end), e.pos) as k
        from every e
       where e.league
    ), final as (
      select e.id, coalesce(p.pos, e.pos) as pos
        from every e
        left join wanted w on w.id = e.id
        left join places p on p.k = w.k
    )
    update private.tournament_fixtures f
       set seq = (x.pos - 1)::smallint
      from final x
     where f.code = new.code
       and f.id = x.id
       and f.seq is distinct from (x.pos - 1);
  exception when others then
    raise warning 'tournament played order: match not moved: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function private.tournament_fixture_played_order() from public, anon, authenticated;

-- Once: tournaments that are on, in the order their league matches were played. Skipped once the trigger is there.
do $$
begin
  if exists (select 1 from pg_trigger g
              where g.tgrelid = 'private.tournament_fixtures'::regclass
                and g.tgname = 'tournament_fixtures_played_order'
                and not g.tgisinternal) then
    return;
  end if;
  with every as (
    select f.code, f.id,
           row_number() over (partition by f.code order by f.seq, f.id) as pos,
           (f.stage = 'league' and f.status <> 'removed') as league,
           (f.live_code is not null or f.result is not null or f.live_result is not null) as begun,
           -- When its scorecard was first written: the one time of play the database has.
           (select m.created_at from public.live_matches m where m.code = f.live_code) as began_at
      from private.tournament_fixtures f
      join private.tournaments t on t.code = f.code and t.status = 'on'
  ), sure as (
    -- Only where the order is known: a league match has begun, and every one that has says when.
    select e.code
      from every e
     where e.league
     group by e.code
    having bool_or(e.begun) and bool_and(not e.begun or e.began_at is not null)
  ), places as (
    select e.code, e.pos, row_number() over (partition by e.code order by e.pos) as k
      from every e join sure s on s.code = e.code
     where e.league
  ), wanted as (
    select e.code, e.id,
           row_number() over (partition by e.code order by (not e.begun), e.began_at, e.pos) as k
      from every e join sure s on s.code = e.code
     where e.league
  ), final as (
    select e.code, e.id, coalesce(p.pos, e.pos) as pos
      from every e join sure s on s.code = e.code
      left join wanted w on w.code = e.code and w.id = e.id
      left join places p on p.code = w.code and p.k = w.k
  )
  update private.tournament_fixtures f
     set seq = (x.pos - 1)::smallint
    from final x
   where f.code = x.code
     and f.id = x.id
     and f.seq is distinct from (x.pos - 1);
end;
$$;

create or replace trigger tournament_fixtures_played_order
  after update on private.tournament_fixtures
  for each row
  when (new.stage = 'league' and new.status <> 'removed'
        and (new.live_code is not null or new.result is not null or new.live_result is not null)
        and old.live_code is null and old.result is null and old.live_result is null)
  execute function private.tournament_fixture_played_order();

comment on function private.tournament_fixture_played_order() is 'After a league match begins (a live scorecard or a result where it had neither): moves it behind the league matches that had already begun, so the order, and with it Match 1, 2, 3, is the order of play. Writes seq only; never fails the change it follows.';
