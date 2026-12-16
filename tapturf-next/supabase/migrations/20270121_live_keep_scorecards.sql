set local lock_timeout = '5s';

-- Live scorecards are kept (the site owner, 16 Dec 2026, asked whether a linked scorecard should stay online longer
-- than 30 days: "Keep forever"; and "If we remove then how will the user understands his stats"). Until now the
-- hourly job live-matches-expire cleared a live link's match 30 days after its last update (20261021_live_matches.sql)
-- and also cleared network hashes at 47 hours. This schedules the same job again (cron.schedule replaces a job of the
-- same name) with the network hash step only, so a scorecard stays until its scorer turns its link off (or the
-- scorer asks us to remove it). Links already expired stay expired: their data was cleared then and is not here to
-- bring back. Nothing else changes: no function is replaced and no row is written by this file.
--
-- To go back: schedule the job again with the 30 day step, as 20261021_live_matches.sql has it.

do $$
begin
  if to_regclass('public.live_matches') is null then
    raise exception 'keep scorecards: apply 20261021_live_matches.sql first';
  end if;
end;
$$;

select cron.schedule(
  'live-matches-expire',
  '17 * * * *',
  $$update public.live_matches
       set ip_hash = null
     where ip_hash is not null and created_at < now() - interval '47 hours'$$
);
