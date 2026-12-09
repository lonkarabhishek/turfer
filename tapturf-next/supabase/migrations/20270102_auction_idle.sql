-- Auctions: a live auction nobody has touched for an hour pauses by itself (the site owner, 9 Dec 2026:
-- "tighten the auction then. For auctions which are not active for more than an hour, take it down ...
-- paused is excluded. Apply safeguards").
--
-- Why: an auction that was started and then left (the organiser closed the laptop, the night ended
-- without "Finish") stays live for days. Every page still open on it keeps asking for it, its clock
-- or its "next player" timer can still be waiting, and it counts as live for everyone who looks.
--
-- What "take it down" is here: paused, never taken away. An auction is somebody's evening of work,
-- so nothing is ended, hidden or lost: the auction is put in the same paused state the organiser's
-- own Pause button gives, and one tap on Resume carries on from where it stood. Pages on a paused,
-- quiet auction then ask for it rarely (lib/auction/quiet.ts), which is where the saving is.
--
-- The rule.
--   Only an auction that is live and not paused. One the organiser paused is left exactly as it is,
--   however long ago; one being set up, finished or taken down is never looked at.
--   Idle is 60 minutes (private.auction_idle_minutes) since its last change of any kind: a bid, a
--   sale, a lot opened, a player or team edited, a registration answered. updated_at is that time
--   (private.auction_touch sets it with every rev).
--   The pause is the organiser's pause, line for line (public.auction_act, op 'pause', in
--   20261216_auctions.sql): paused, the "next player" timer cleared, a lot on the block keeps what its
--   clock had left (0 when it had run out), its end time cleared. It is noted on the trail as a pause by
--   'timer' (the organiser's own says 'auctioneer'), and the rev goes up by one so every page learns.
--   At most 200 auctions a run, the longest idle first; a row another change holds at that moment is
--   skipped and seen again on the next run.
--
-- New.
--   private.auction_idle_minutes(): integer. 60.
--   private.auction_idle_pause(): integer. Pauses what the rule names and answers how many.
--   A job, auction-idle-pause, every 10 minutes, made where pg_cron is there and only when no job has
--   that name (one stopped by hand stays stopped). So an auction pauses between 60 and 70 minutes after
--   its last change.
--
-- Read and written: private.auctions (paused, next_at, lot_left_ms, lot_ends_at, and through
-- private.auction_touch rev, writes, updated_at) and one row in private.auction_events per pause.
-- No function, table, policy, index or job from before is changed.
--
-- To stop it: select cron.alter_job((select jobid from cron.job where jobname = 'auction-idle-pause'), active := false);
-- An auction it paused is resumed by its organiser like any paused auction.
--
-- Nothing about a person is read or kept. Additive: written without the three SQL keywords that take
-- rows or objects away and without a backslash. Safe to run again. The app works before this file:
-- nothing pauses by itself.
-- Test: scripts/sql-tests/auction_idle.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
begin
  if to_regclass('private.auctions') is null or to_regclass('private.auction_events') is null
     or to_regprocedure('private.auction_touch(text)') is null
     or to_regprocedure('private.auction_note(text, text, integer, integer, smallint, bigint, text, jsonb)') is null then
    raise exception 'auction_idle needs 20261216_auctions.sql first';
  end if;
end;
$$;

-- How long a live auction may go without any change before it is paused, in minutes.
create or replace function private.auction_idle_minutes()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 60;
$$;

-- Pauses every live, unpaused auction with no change for that long, exactly as its organiser's Pause would.
create or replace function private.auction_idle_pause()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  r record;
  v_n integer := 0;
begin
  for r in
    select a.code, a.lot_no, a.lot_player
      from private.auctions a
     where a.status = 'live'
       and not a.paused
       and a.updated_at < now() - make_interval(mins => private.auction_idle_minutes())
     order by a.updated_at
     limit 200
       for update skip locked
  loop
    update private.auctions
       set paused = true, next_at = null,
           lot_left_ms = case when lot_player is null then null
                              else greatest(0, (extract(epoch from (coalesce(lot_ends_at, now()) - now())) * 1000)::integer) end,
           lot_ends_at = null
     where code = r.code;
    perform private.auction_note(r.code, 'pause', r.lot_no, r.lot_player, null, null, 'timer');
    perform private.auction_touch(r.code);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

revoke all on function private.auction_idle_minutes() from public, anon, authenticated;
revoke all on function private.auction_idle_pause() from public, anon, authenticated;

comment on function private.auction_idle_pause() is 'Every 10 minutes (job auction-idle-pause): a live auction that is not paused and has had no change for private.auction_idle_minutes() is paused as its organiser would pause it, noted on its trail as a pause by the timer. Nothing is ended or taken away; Resume carries on.';

do $$
begin
  if to_regclass('cron.job') is not null and to_regprocedure('cron.schedule(text,text,text)') is not null then
    if not exists (select 1 from cron.job j where j.jobname = 'auction-idle-pause') then
      perform cron.schedule('auction-idle-pause', '*/10 * * * *', 'select private.auction_idle_pause()');
    end if;
  end if;
end;
$$;
