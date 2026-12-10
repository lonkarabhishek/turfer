-- A live scorecard can be taken off TapTurf from its own page by the account that started it (the site
-- owner, 10 Dec 2026: "Give an option to [take away] live scoring cards for the organiser easily in the
-- scorecard itself").
--
-- Until now only the browser that made a live link could turn it off: public.live_match_stop wants the
-- link's secret, which lives on the phone that scored. The same person on another phone, signed in to the
-- account the link was started with, could see it in their Me tab and do nothing about it. This file adds
-- one function for that account and changes nothing else.
--   public.live_match_stop_mine(p_key, p_code, p_user_id, p_apply): jsonb
--     The account key, else {r: unavailable}. A code that is not twelve lower-case letters and digits, or no
--     account: {r: bad}. Only the account that started the link (its row in private.live_link_starts) is
--     answered {mine: true}; anyone else, and a link nobody is recorded as starting, gets {r: ok, mine:
--     false} and nothing happens.
--     p_apply not true: only asks. {r: ok, mine: true, can}: can is whether the link still shows a score
--     (status live or done), which is what there is to take away.
--     p_apply true: does exactly what public.live_match_stop does to a link that shows a score: the match is
--     cleared, the status becomes stopped, rev moves on so open pages notice, updated_at is now. {r: ok,
--     mine: true, stopped}: stopped false when there was nothing left to stop. The scorer's phone, if it is
--     still sending, is answered gone by public.live_match_put, as after any stop, and keeps its own copy of
--     the match. The row stays (a stopped link is cleared by the jobs that already clear them).
--
-- Nothing else changes: no table, column, policy, index, job or trigger, and no function from before is
-- made again. Written without the three SQL keywords that take rows or objects away and without a
-- backslash. Safe to run again. The app works before this file: the scorecard's own phone can still turn
-- its link off with its secret, and another phone is told the option is not there yet.
-- Test: scripts/sql-tests/live_stop_mine.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
begin
  if to_regclass('public.live_matches') is null or to_regclass('private.live_link_starts') is null
     or to_regprocedure('private.account_key_ok(text)') is null
     or to_regprocedure('public.live_match_stop(text, text, text)') is null then
    raise exception 'live_stop_mine needs 20261029_live_link_starts.sql first';
  end if;
end;
$$;

create or replace function public.live_match_stop_mine(p_key text, p_code text, p_user_id uuid, p_apply boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_code is null or p_code !~ '^[a-z0-9]{12}$' then
    return jsonb_build_object('r', 'bad');
  end if;
  -- Only the account that started the link. Nobody recorded: nobody's.
  if not exists (select 1 from private.live_link_starts s where s.code = p_code and s.user_id = p_user_id) then
    return jsonb_build_object('r', 'ok', 'mine', false);
  end if;
  if p_apply is not true then
    select m.status into v_status from public.live_matches m where m.code = p_code;
    return jsonb_build_object('r', 'ok', 'mine', true, 'can', coalesce(v_status in ('live', 'done'), false));
  end if;
  -- The same change public.live_match_stop makes to a link that shows a score.
  update public.live_matches m
     set match = null, status = 'stopped', rev = m.rev + 1, updated_at = now()
   where m.code = p_code
     and m.status in ('live', 'done');
  return jsonb_build_object('r', 'ok', 'mine', true, 'stopped', found);
end;
$$;

revoke all on function public.live_match_stop_mine(text, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.live_match_stop_mine(text, text, uuid, boolean) to anon, authenticated;
comment on function public.live_match_stop_mine(text, text, uuid, boolean) is 'Account key only: the account that started a live link turns it off from any phone, exactly as public.live_match_stop does with the link''s secret (match cleared, status stopped, rev moved on). p_apply false only asks whether the link is theirs and still shows a score. Anyone else is answered mine false and nothing happens.';
