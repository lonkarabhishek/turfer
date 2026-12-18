set local lock_timeout = '5s';

-- An auction paused for a long time (the site owner, 15 Dec 2026: "if an auction is paused for a long time, like more
-- than 24 hrs, then give the organiser a warning. Else auto complete the auction", and "Yes to all 3").
--
-- The clock is the auction's own updated_at: any change from the desk (a pause, a setting, a player, Keep paused)
-- restarts it. Only auctions kept with an account are watched: there is nobody to warn on the others.
--   * paused with no change for 24 hours: the organiser gets one in-app notification (auction_pause_warning, opens the
--     desk) saying it will be marked finished in 24 hours unless they resume it or keep it paused;
--   * 24 hours after that warning, still paused and still unchanged: it is marked finished, as the desk's Finish does,
--     a player left on the block going back to the list unsold; the finish is noted (who: timer), so owners and
--     followers hear "has finished" as usual, and the organiser gets auction_auto_finished. The desk's "Run it again"
--     opens it again, as for any finished auction.
-- Keep paused (public.auction_pause_keep): the desk's button; restarts the clock (one change, so the rev moves on).
-- The desk asks public.auction_pause_state for the banner: since when it is paused, whether the organiser was warned,
-- and when it would be finished.
-- The job: private.auction_pause_watch_run, every hour at minute 17 (cron job auction-pause-watch), made only when
-- there is none of that name; to stop it: select cron.alter_job((select jobid from cron.job where jobname =
-- 'auction-pause-watch'), active := false).
-- New: table private.auction_pause_warnings (code, warned_at, since_at), RLS on, no grant; the functions above. No
-- function from before is replaced. Written without the destructive SQL keywords and without the escape character.
-- Check: scripts/sql-tests/auction_pause_watch.check.mjs.

do $$
begin
  if to_regclass('private.auctions') is null or to_regprocedure('private.auction_note(text, text, integer, integer, smallint, bigint, text, jsonb)') is null
     or to_regprocedure('private.auction_touch(text)') is null or to_regprocedure('private.auction_secret_ok(bytea[], text)') is null
     or to_regprocedure('private.live_key_ok(text)') is null or to_regprocedure('private.auction_alert(uuid, text, text, text, text)') is null then
    raise exception 'auction pause watch: the auction files are needed first';
  end if;
  if to_regprocedure('cron.schedule(text,text,text)') is null then
    raise exception 'auction pause watch: pg_cron is needed';
  end if;
end;
$$;

create table if not exists private.auction_pause_warnings (
  code text primary key,
  warned_at timestamptz not null,
  -- The auction's updated_at when it was warned: a change since then means the warning no longer stands.
  since_at timestamptz not null
);
alter table private.auction_pause_warnings enable row level security;
revoke all on private.auction_pause_warnings from public, anon, authenticated;

-- The hours, in one place.
create or replace function private.auction_pause_hours()
returns integer language sql immutable set search_path = '' as $$ select 24 $$;

-- One run: warn the ones paused for a day, finish the ones warned a day ago and still untouched. Answers what it did.
create or replace function private.auction_pause_watch_run()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  w record;
  v_gap interval := make_interval(hours => private.auction_pause_hours());
  v_warned integer := 0;
  v_finished integer := 0;
begin
  for a in select x.code, x.name, x.user_id, x.updated_at, x.lot_no, x.lot_player
             from private.auctions x
            where x.status = 'live' and x.paused and x.user_id is not null and x.updated_at < now() - v_gap
            order by x.updated_at
            limit 200
  loop
    begin
      select * into w from private.auction_pause_warnings where code = a.code;
      if w.code is null or w.since_at <> a.updated_at then
        perform private.auction_alert(a.user_id, 'auction_pause_warning', a.code,
          a.name || ' has been paused for a day',
          'Resume it, or keep it paused, from the desk. If nothing changes in 24 hours it will be marked finished.');
        insert into private.auction_pause_warnings (code, warned_at, since_at) values (a.code, now(), a.updated_at)
        on conflict (code) do update set warned_at = excluded.warned_at, since_at = excluded.since_at;
        v_warned := v_warned + 1;
      elsif w.warned_at < now() - v_gap then
        update private.auctions
           set status = 'done', paused = false, next_at = null,
               lot_no = null, lot_player = null, lot_bid = null, lot_team = null, lot_ends_at = null, lot_left_ms = null, lot_opened_at = null
         where code = a.code and status = 'live' and paused and updated_at = a.updated_at;
        if found then
          perform private.auction_note(a.code, 'finish', a.lot_no, a.lot_player, null, null, 'timer', jsonb_build_object('why', 'paused'));
          perform private.auction_touch(a.code);
          perform private.auction_alert(a.user_id, 'auction_auto_finished', a.code,
            a.name || ' was marked finished',
            'It stayed paused for two days. Players nobody bought are unsold. You can run it again from the desk.');
          update private.auction_pause_warnings set since_at = now() where code = a.code;
          v_finished := v_finished + 1;
        end if;
      end if;
    exception when others then
      raise warning 'auction pause watch %: % (%)', a.code, sqlerrm, sqlstate;
    end;
  end loop;
  return jsonb_build_object('warned', v_warned, 'finished', v_finished);
end;
$$;
revoke all on function private.auction_pause_watch_run() from public, anon, authenticated;

-- For the desk's banner: whether it is paused, since when, whether the organiser was warned, and when it would finish.
create or replace function public.auction_pause_state(p_key text, p_code text, p_secret text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a record;
  w record;
  v_gap interval := make_interval(hours => private.auction_pause_hours());
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' then
    return jsonb_build_object('r', 'bad');
  end if;
  select x.status, x.paused, x.updated_at, x.secret_hashes, x.user_id into a from private.auctions x where x.code = p_code;
  if a.status is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not private.auction_secret_ok(a.secret_hashes, p_secret) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  if a.status <> 'live' or not a.paused then
    return jsonb_build_object('r', 'ok', 'paused', false);
  end if;
  select * into w from private.auction_pause_warnings where code = p_code and since_at = a.updated_at;
  return jsonb_build_object('r', 'ok', 'paused', true, 'watched', a.user_id is not null,
    'since', a.updated_at, 'warnAt', a.updated_at + v_gap,
    'warned', w.code is not null,
    'finishAt', case when w.code is not null then w.warned_at + v_gap else a.updated_at + v_gap * 2 end);
end;
$$;
revoke all on function public.auction_pause_state(text, text, text) from public;
grant execute on function public.auction_pause_state(text, text, text) to anon, authenticated;

-- Keep paused: one change, so the clock starts again.
create or replace function public.auction_pause_keep(p_key text, p_code text, p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' then
    return jsonb_build_object('r', 'bad');
  end if;
  select x.status, x.paused, x.secret_hashes, x.rev, x.writes into a from private.auctions x where x.code = p_code for update;
  if a.status is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not private.auction_secret_ok(a.secret_hashes, p_secret) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  if a.status <> 'live' or not a.paused then
    return jsonb_build_object('r', 'bad', 'rev', a.rev);
  end if;
  if a.writes >= 40000 then
    return jsonb_build_object('r', 'limit', 'rev', a.rev);
  end if;
  return jsonb_build_object('r', 'ok', 'rev', private.auction_touch(p_code));
end;
$$;
revoke all on function public.auction_pause_keep(text, text, text) from public;
grant execute on function public.auction_pause_keep(text, text, text) to anon, authenticated;

-- Where these two notifications open is the auction's page (private.push_url already opens /auction/<code> for
-- metadata.auction); the app opens the desk for them.

do $$
begin
  if not exists (select 1 from cron.job j where j.jobname = 'auction-pause-watch') then
    perform cron.schedule('auction-pause-watch', '17 * * * *', 'select private.auction_pause_watch_run()');
  end if;
end;
$$;
