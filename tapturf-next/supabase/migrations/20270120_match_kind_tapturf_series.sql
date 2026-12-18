set local lock_timeout = '5s';

-- The TapTurf Tri-Series (code 6zu4w3m1eouc, set up 9 Dec 2026) as the site owner said it was played (16 Dec 2026:
-- "Right now the Tapturf series was played in a Turf, Box cricket, with overarm bowling"). Run after
-- 20270119_match_kind.sql, and only on his word. It sets that one tournament's kind, when it has none, and stamps the
-- stat lines of its matches (the trigger from 20270119 works the kind out from the tournament on each line it touches).
-- No other tournament or match is changed. Safe to run twice.
--
-- To take it back: update private.tournaments set settings = settings - 'kind' where code = '6zu4w3m1eouc';
-- then: update private.player_stats set n = n - 'k' where code in (select live_code from private.tournament_fixtures where code = '6zu4w3m1eouc');

do $$
begin
  if to_regprocedure('private.match_kind_of(text)') is null then
    raise exception 'match kind series: apply 20270119_match_kind.sql first';
  end if;
end;
$$;

update private.tournaments
   set settings = settings || jsonb_build_object('kind', 'box-overarm')
 where code = '6zu4w3m1eouc' and not (settings ? 'kind');

update private.player_stats s
   set n = s.n
 where s.code in (select f.live_code from private.tournament_fixtures f where f.code = '6zu4w3m1eouc' and f.live_code is not null)
   and not (s.n ? 'k');
