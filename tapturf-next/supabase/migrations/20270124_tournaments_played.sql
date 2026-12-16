set local lock_timeout = '5s';

-- Tournaments a player played in (the site owner, 16 Dec 2026, "Do both": his Tournaments list should also show the
-- ones he only played in). A player played in a tournament when a match of it, scored live, counted on their stats:
-- a row of private.player_stats (not hidden) whose live link is one of the tournament's fixtures. The read is
-- public.tournaments_played_mine(p_key, p_user_id), keyed and shaped as public.tournament_mine (20261102), with the
-- team the player was on and how many of its matches they played. Tournaments they run are left out (tournament_mine
-- has those), as are taken-down ones. Read only: no table, no index, nothing replaced, nothing written.

do $$
begin
  if to_regprocedure('private.account_key_ok(text)') is null or to_regclass('private.player_stats') is null
     or to_regclass('private.tournament_fixtures') is null then
    raise exception 'tournaments played: apply 20261102_live_tournaments.sql and 20261229_player_stats.sql first';
  end if;
end;
$$;

create or replace function public.tournaments_played_mine(p_key text, p_user_id uuid)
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
               p.matches, p.team, t.created_at, t.updated_at
          from (select f.code, count(distinct s.code)::integer as matches,
                       (array_agg(s.team order by s.played_on desc))[1] as team
                  from private.player_stats s
                  join private.tournament_fixtures f on f.live_code = s.code and f.status <> 'removed'
                 where s.user_id = p_user_id and s.hidden_at is null
                 group by f.code) p
          join private.tournaments t on t.code = p.code
         where t.status = 'on' and t.user_id is distinct from p_user_id
         order by t.updated_at desc
         limit 50) x), '[]'::jsonb));
end;
$$;

revoke all on function public.tournaments_played_mine(text, uuid) from public;
grant execute on function public.tournaments_played_mine(text, uuid) to anon, authenticated;
