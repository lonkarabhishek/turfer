-- More fixture choices for a live tournament (the site owner, 3 Dec 2026:
-- "add a function in tournament to make fixtures automatically ... If tri
-- series is selected ... ask how many total matches to be played and
-- based on that make fixtures. For tournaments make semis, playoffs like
-- ipl etc based on the user preference. For tri series, make one final
-- for the top 2 teams").
--
-- The fixtures themselves are made in the app (lib/tournament/fixtures.ts)
-- and sent with the create, as before. What this file changes is the one
-- check a tournament's settings pass on their way in,
-- private.tournament_settings_ok, which until now knew two things it must
-- now take more of:
--
--   legs      '1', '2'                  now also '3', '4': a tri-series can
--                                       go round up to four times (3, 6, 9
--                                       or 12 league matches). The app
--                                       offers three and four only to a
--                                       tri-series (payload.ts readSettings).
--   playoffs  'none', 'final', 'semis'  now also 'ipl': the top four the
--                                       way the IPL plays them. Qualifier 1
--                                       (1st v 2nd) and the Eliminator
--                                       (3rd v 4th) are the fixtures with
--                                       slot s1 and s2; Qualifier 2 is a
--                                       fixture of stage semi with no slot,
--                                       which private.tournament_fixtures
--                                       has always taken; the final is slot
--                                       f. So no table is touched.
--
-- Everything else in the check is word for word what
-- 20261102_live_tournaments.sql has. The check only gets wider: every
-- settings value that passed before still passes, so no stored tournament
-- is affected, and no other function reads these two values to decide
-- anything (the turf page's and the Live page's reads hand them to the
-- app as they are; the activity log notes them as they are).
--
-- One function is made again, private.tournament_settings_ok(jsonb). Its
-- body before this file has md5 f186f09b37881d892605b3f7304910fe (equal to
-- production on 3 Dec 2026); after it, ca5b42bfadfefd7b21805e56363f514b.
-- The guard below refuses any other body, so this file can only be run on
-- the function it was written against, or again on itself.
--
-- Additive: written without the three SQL keywords that take rows or
-- objects away and without a backslash. No table, index, trigger or job.
-- Safe to run again. The app works before this file: the create screen
-- offers the new choices, and a create that uses one is refused by the
-- database as bad settings until the file is applied (the choices from
-- before are unaffected).
-- Nothing here is about a person, so nothing more to clear on an account
-- erasure.
-- Test: scripts/sql-tests/tournament_fixture_choices.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
declare
  v_md5 text;
begin
  if to_regprocedure('private.tournament_settings_ok(jsonb)') is null
     or to_regclass('private.tournaments') is null then
    raise exception 'tournament_fixture_choices needs 20261102_live_tournaments.sql first';
  end if;
  select md5(p.prosrc) into v_md5 from pg_catalog.pg_proc p where p.oid = to_regprocedure('private.tournament_settings_ok(jsonb)');
  if v_md5 not in ('f186f09b37881d892605b3f7304910fe', 'ca5b42bfadfefd7b21805e56363f514b') then
    raise exception 'tournament_fixture_choices: private.tournament_settings_ok is not the body this file was written against (md5 %)', v_md5;
  end if;
end;
$$;

-- The settings: format, legs, series length, playoffs, overs, points, venue and dates, each within limits.
create or replace function private.tournament_settings_ok(j jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(j) = 'object' and octet_length(j::text) <= 2000
    and (j ->> 'format') in ('league', 'bilateral', 'tri')
    and (j ->> 'legs') in ('1', '2', '3', '4')
    and jsonb_typeof(j -> 'matches') = 'number' and (j ->> 'matches') ~ '^[0-9]$'
    and (j ->> 'playoffs') in ('none', 'final', 'semis', 'ipl')
    and (jsonb_typeof(j -> 'overs') = 'null' or ((j ->> 'overs') ~ '^[0-9]{1,2}$' and (j ->> 'overs')::integer between 1 and 50))
    and jsonb_typeof(j -> 'points') = 'object'
    and (j -> 'points' ->> 'win') ~ '^[0-9]{1,2}$' and (j -> 'points' ->> 'tie') ~ '^[0-9]{1,2}$'
    and (j -> 'points' ->> 'nr') ~ '^[0-9]{1,2}$' and (j -> 'points' ->> 'loss') ~ '^[0-9]{1,2}$'
    and (jsonb_typeof(j -> 'venue') = 'null'
         or (jsonb_typeof(j -> 'venue') = 'object'
             and (j -> 'venue' ->> 'id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
             and char_length(coalesce(j -> 'venue' ->> 'name', '')) between 1 and 80
             and char_length(coalesce(j -> 'venue' ->> 'slug', '')) <= 120
             and char_length(coalesce(j -> 'venue' ->> 'area', '')) <= 60))
    and (jsonb_typeof(j -> 'starts') = 'null' or (j ->> 'starts') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
    and (jsonb_typeof(j -> 'ends') = 'null' or (j ->> 'ends') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
    false);
$$;

revoke all on function private.tournament_settings_ok(jsonb) from public, anon, authenticated;
