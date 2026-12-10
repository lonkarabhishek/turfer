-- When a listed tournament was set up and when it last changed, for the Live page's cards (the site owner,
-- 10 Dec 2026: "Can we add datetime to tournaments as well please?", and, asked which, "Created and updated
-- times": on tournament cards, "Created 9 Dec · Updated today, 7:29 am" the way auction cards say it, with a
-- sort by newest or last updated).
--
-- public.live_browse (20261206_live_takedown.sql) answers each tournament's India day of setting up and no
-- clock time, and no later file may make it again (its own check says so). So this file leaves it alone and
-- adds one small read beside it.
--   public.tournament_times(p_key, p_codes): jsonb
--     The live write key, else {r: unavailable}. {r: ok, times: {<code>: {created, updated}}} in server
--     milliseconds, for the first 40 of the codes given, and only for a tournament the Live page may list:
--     it is on, kept with an account, not private, and not one TapTurf took off its lists (the same four
--     conditions public.live_browse has). Any other code is simply not in the answer. Both times are already
--     on the tournament's own page for anyone with its link ("Started 16 Nov", "Updated 2 h ago"); nothing
--     here says who organises it, and the account is only a condition, never answered.
--
-- Nothing else changes: no table, column, policy, index, job or trigger, and no function from before is
-- made again. Nothing is written by this file. Written without the three SQL keywords that take rows or
-- objects away and without a backslash. Safe to run again. The app works before this file: the cards then
-- say no times and offer no sort.
-- Test: scripts/sql-tests/tournament_times.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
begin
  if to_regclass('private.tournaments') is null or to_regclass('private.live_hidden') is null
     or to_regprocedure('private.live_key_ok(text)') is null or to_regprocedure('public.live_browse(text)') is null then
    raise exception 'tournament_times needs 20261206_live_takedown.sql first';
  end if;
end;
$$;

create or replace function public.tournament_times(p_key text, p_codes text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  return jsonb_build_object('r', 'ok', 'times', coalesce((
    select jsonb_object_agg(t.code, jsonb_build_object(
             'created', floor(extract(epoch from t.created_at) * 1000)::bigint,
             'updated', floor(extract(epoch from t.updated_at) * 1000)::bigint))
      from private.tournaments t
     where t.code = any (coalesce(p_codes[1:40], '{}'::text[]))
       -- Only what the Live page may list, as public.live_browse picks it.
       and t.status = 'on'
       and t.user_id is not null
       and (t.settings ->> 'listed') is distinct from 'false'
       and not exists (select 1 from private.live_hidden h where h.kind = 'tournament' and h.code = t.code and h.hidden)
  ), '{}'::jsonb));
end;
$$;

revoke all on function public.tournament_times(text, text[]) from public, anon, authenticated;
grant execute on function public.tournament_times(text, text[]) to anon, authenticated;
comment on function public.tournament_times(text, text[]) is 'Live write key only: when each of up to 40 tournaments was set up and last changed, in server milliseconds, only for one the Live page may list (on, kept with an account, not private, not taken off the lists). Never who organises it.';
