set local lock_timeout = '5s';

-- What kind of cricket a player's stat line was (the site owner, 16 Dec 2026: "ask what scoring is this for. Is it open
-- ground, turf (box cricket), gully cricket ... Then once players are scored show that difference"; and "I know it will
-- need database change and web changes so go ahead"). Run after 20261229_player_stats.sql.
--
-- The kind is chosen in the scorer's setup (the match's setup.kind) or for a whole tournament (its settings.kind); both
-- are already stored as they are (public.live_matches.match, private.tournaments.settings), so nothing there changes.
-- What changes: every stat line written by public.player_stats_put (unchanged) is stamped with its kind, as the key k
-- in the line's numbers (private.player_stats.n), by a trigger. Its tournament's kind first, else the match's own. A
-- line whose match has neither keeps no k. public.player_stats_of (unchanged) already hands n out whole, so the
-- website's totals (lib/stats/career.ts) read it with no reader replaced. No function from before is replaced; one
-- trigger is added; nothing is read or written about a person beyond the kind of a match.
--
-- The values (lib/cricket/kind.ts MATCH_KINDS): open, open-tennis, open-cork, box, box-underarm, box-overarm,
-- box-proper, gully, gully-underarm, gully-overarm, gully-proper.

do $$
begin
  if to_regclass('private.player_stats') is null or to_regclass('public.live_matches') is null then
    raise exception 'match kind: apply 20261229_player_stats.sql first';
  end if;
  if to_regclass('private.tournaments') is null or to_regclass('private.tournament_fixtures') is null then
    raise exception 'match kind: apply 20261102_live_tournaments.sql first';
  end if;
end;
$$;

create or replace function private.match_kind_ok(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is not null and p in ('open', 'open-tennis', 'open-cork', 'box', 'box-underarm', 'box-overarm', 'box-proper',
                                 'gully', 'gully-underarm', 'gully-overarm', 'gully-proper');
$$;
revoke all on function private.match_kind_ok(text) from public, anon, authenticated;

-- The kind of the match on a live link: the tournament's, when it is a fixture of one that said its kind (a whole
-- tournament is played one way, and a scorer's remembered last choice must not mislabel its matches), else its own setup's.
create or replace function private.match_kind_of(p_code text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select t.settings ->> 'kind'
       from private.tournament_fixtures f
       join private.tournaments t on t.code = f.code
      where f.live_code = p_code and t.status = 'on' and private.match_kind_ok(t.settings ->> 'kind')
      order by t.created_at desc
      limit 1),
    (select x.k from (select m.match -> 'setup' ->> 'kind' as k from public.live_matches m where m.code = p_code) x
      where private.match_kind_ok(x.k)));
$$;
revoke all on function private.match_kind_of(text) from public, anon, authenticated;

create or replace function private.player_stats_kind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
begin
  begin
    v_kind := private.match_kind_of(new.code);
    if v_kind is not null then
      new.n := new.n || jsonb_build_object('k', v_kind);
    end if;
  exception when others then
    -- A stat line is never lost for want of its kind.
    raise warning 'match kind: line % % not stamped: %', new.code, new.match_id, sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function private.player_stats_kind() from public, anon, authenticated;

create or replace trigger player_stats_kind before insert or update on private.player_stats
  for each row execute function private.player_stats_kind();
