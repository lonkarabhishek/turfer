set local lock_timeout = '5s';

-- A tournament's live scorecards in one read (28 Dec 2026). The site owner, asked which of the two timeout fixes to
-- build: "Both fixes".
--
-- What was slow: a tournament's page shows a card for every match scored live, and the server read each of those
-- scorecards with its own call to public.live_match_get_k, up to 40 for one tournament, each kept 10 seconds. A
-- tournament that was being followed therefore asked the database up to 40 times every 10 seconds, and each ask is one
-- more that can time out. Read from the site's logs on 28 Dec 2026: the "live read failed" timeouts came in groups of
-- two to five scorecards within the same few milliseconds, which is one tournament's cards being read together.
--
-- New, one function:
--   public.live_matches_get_k(p_key, p_codes): jsonb
--     Gated exactly as public.live_match_get_k: the live write key (private.live_key_ok), else {r: unavailable};
--     execute for anon and authenticated, because the key is the gate and only the Next server holds it
--     (lib/tournament/server.ts getLives). Stable, security definer, search_path ''.
--     A null list, or more than 40 codes (lib/tournament/server.ts LIVE_READS; lib/tournament/live.test.ts pins the
--     two numbers to each other), answers {r: bad}. Otherwise {r: ok, rows}: rows is an object with one key per code
--     that has a row in public.live_matches, and each value is exactly what public.live_match_get_k answers for that
--     code (match, rev, status, updated_at). A code with no row, or one that is not a code, has no key.
--
-- Replaced: none. No table is altered, no index is added (the read is by public.live_matches' primary key), nothing
-- is written, and public.live_match_get_k stays as it is: every other page still reads one scorecard with it.
-- The app works before this file: without the function the server reads each scorecard on its own, as it always did,
-- and asks for the function again after a minute.
--
-- It calls one function, as production had it on 28 Dec 2026 (md5 of prosrc):
--   private.live_key_ok dc6dd849755acae1b79619d94e377586 20261021_accounts_usernames.sql
-- Its own body as this file leaves it: d73b63b9faa27570c38c88c42aecae5e. The guard refuses to touch a function of this name with any other
-- body. Safe to run again.

do $$
declare
  v_body text;
begin
  if to_regclass('public.live_matches') is null or to_regprocedure('private.live_key_ok(text)') is null
     or to_regprocedure('public.live_match_get_k(text, text)') is null then
    raise exception 'live_matches_batch needs 20261021_live_matches.sql and 20261021_accounts_usernames.sql first';
  end if;
  select p.prosrc into v_body from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'live_matches_get_k';
  if v_body is not null and md5(v_body) <> 'd73b63b9faa27570c38c88c42aecae5e' then
    raise exception 'live_matches_batch: public.live_matches_get_k is there with a body this file does not know (md5 %)', md5(v_body);
  end if;
end;
$$;

create or replace function public.live_matches_get_k(p_key text, p_codes text[])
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
  if p_codes is null or cardinality(p_codes) > 40 then
    return jsonb_build_object('r', 'bad');
  end if;
  return jsonb_build_object('r', 'ok', 'rows', coalesce((
    select jsonb_object_agg(m.code, jsonb_build_object(
             'match', m.match,
             'rev', m.rev,
             'status', m.status,
             'updated_at', m.updated_at))
      from public.live_matches m
     where m.code = any (p_codes)), '{}'::jsonb));
end;
$$;
revoke all on function public.live_matches_get_k(text, text[]) from public, anon, authenticated;
grant execute on function public.live_matches_get_k(text, text[]) to anon, authenticated;
