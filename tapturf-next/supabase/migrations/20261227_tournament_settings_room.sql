-- More room in a live tournament's settings (the site owner, 7 Dec 2026:
-- "add an Award for MVP for a tournament ... Also, Awards section should be
-- customisable meaning we should be able rename it, make changes etc.
-- Also, an option in the awards where we dont repeat players in awards").
--
-- A tournament's awards live in its own settings (lib/tournament/awards.ts:
-- settings.awards), which the database stores whole and whose check,
-- private.tournament_settings_ok, passes any key it does not name. So the
-- MVP award, an award's own name, the section's own name, awards of the
-- organiser's own and the one-award-a-player choice need no table, column
-- or function. What they need is room: the check holds the whole settings
-- to 2000 bytes, and with every award renamed at full length, five awards
-- of the organiser's own, every winner named, a venue and each team's
-- owner, the settings can come to about 3100. This file makes the limit
-- 4000 bytes and changes nothing else.
--
-- Everything else in the check is word for word what
-- 20261215_tournament_fixture_choices.sql has. The check only gets wider:
-- every settings value that passed before still passes, so no stored
-- tournament is affected. The other limits stay as they are and still hold
-- it in: a change's own data is 8000 bytes at most (public.tournament_update)
-- and a create's 120000 (public.tournament_create), and the app keeps every
-- typed name to 30 or 40 characters and the organiser's own awards to five
-- (readAwards).
--
-- One function is made again, private.tournament_settings_ok(jsonb). Its
-- body before this file has md5 ca5b42bfadfefd7b21805e56363f514b (equal to
-- production on 7 Dec 2026); after it, 530b776d5b249c73e9d90adc09af6404.
-- The guard below refuses any other body, so this file can only be run on
-- the function it was written against, or again on itself.
--
-- Additive: written without the three SQL keywords that take rows or
-- objects away and without a backslash. No table, index, trigger or job.
-- Safe to run again. The app works before this file: awards as they were
-- (and most customised ones) fit in 2000 bytes; a save that comes to more
-- is refused by the database as bad settings until the file is applied.
-- Nothing here is about a person, so nothing more to clear on an account
-- erasure.
-- Test: scripts/sql-tests/tournament_settings_room.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
declare
  v_md5 text;
begin
  if to_regprocedure('private.tournament_settings_ok(jsonb)') is null
     or to_regclass('private.tournaments') is null then
    raise exception 'tournament_settings_room needs 20261102_live_tournaments.sql and 20261215_tournament_fixture_choices.sql first';
  end if;
  select md5(p.prosrc) into v_md5 from pg_catalog.pg_proc p where p.oid = to_regprocedure('private.tournament_settings_ok(jsonb)');
  if v_md5 not in ('ca5b42bfadfefd7b21805e56363f514b', '530b776d5b249c73e9d90adc09af6404') then
    raise exception 'tournament_settings_room: private.tournament_settings_ok is not the body this file was written against (md5 %)', v_md5;
  end if;
end;
$$;

-- The settings: format, legs, series length, playoffs, overs, points, venue and dates, each within limits; 4000 bytes in all.
create or replace function private.tournament_settings_ok(j jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(j) = 'object' and octet_length(j::text) <= 4000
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
