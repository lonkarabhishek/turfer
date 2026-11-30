set local lock_timeout = '5s';

-- One notice to each account whose match or tournament the Live page now
-- lists though its host never chose (30 Nov 2026).
--
-- Why. 20261203_live_page.sql listed only what its host had made public,
-- and told hosts so; the privacy page until then said a live link and a
-- tournament were listed nowhere on TapTurf (a tournament only on its
-- turf's page). Asked whether what was started before the Live page
-- should be listed too, the site owner answered yes, and
-- 20261206_live_takedown.sql lists it. So each host it reaches is told
-- once, and how to make theirs private, as the organisers whose
-- tournaments started showing on a turf's page were
-- (20261128_turf_events_notice.sql).
--
-- So this file writes one in-app notification (type live_now_public) to
-- each account that has something public.live_browse lists with no choice
-- recorded:
--   a tournament that is on, kept with that account, with no
--     settings.listed, not taken off by TapTurf, and changed in the last
--     14 of India's days, or still to start, or with a match being scored
--     right now;
--   a live scorecard that shows a score (live or finished), was updated in
--     the last 7 days, was started by that account
--     (private.live_link_starts), has no row in private.live_listed, was
--     not taken off by TapTurf, and is not a tournament's match (that one
--     goes by its tournament).
-- One per account, not per match: a tournament first, then whichever
-- changed last. It names that one, and its metadata carries its kind, its
-- code and, for a scorecard, the tool that scored it. The app links a
-- tournament to its page, where Manage, Settings has the choice, and a
-- match to its scorer, where sharing has it (lib/my/claimNotice.ts
-- notificationLink).
--
-- Run again, it finds its own notice and adds nothing. No email goes with
-- it (private.email_kind_of knows no such type, so the email trigger
-- returns at once) and it names no game; a phone with web push on gets it
-- as any notification.
-- Nothing else is written, no function, table, policy or grant changes.
-- Written without the destructive SQL keywords and without a backslash.
-- Apply after 20261206_live_takedown.sql, with the deploy that lists them.
-- Test: scripts/sql-tests/live_takedown.check.mjs (PGlite).

do $$
begin
  if to_regclass('private.live_hidden') is null
     or to_regclass('private.live_listed') is null
     or to_regclass('private.live_link_starts') is null
     or to_regclass('private.tournaments') is null
     or to_regclass('private.tournament_fixtures') is null
     or to_regclass('public.live_matches') is null
     or to_regclass('public.users') is null
     or to_regclass('public.notifications') is null then
    raise exception 'live_public_notice needs 20261206_live_takedown.sql first';
  end if;
end;
$$;

insert into public.notifications (user_id, type, title, message, metadata, is_read)
select x.user_id,
       'live_now_public',
       case when x.kind = 'tournament' then 'Your tournament now shows on TapTurf''s Live page' else 'Your match now shows on TapTurf''s Live page' end,
       x.name || ' is now on TapTurf''s Live page, where anyone can find it. To keep it to people with the link, '
              || case when x.kind = 'tournament' then 'pick Private under Manage, Settings on its page.'
                      else 'open it in the scorer on the phone that scored it, tap Share and pick Private.' end,
       case when x.kind = 'tournament' then jsonb_build_object('kind', x.kind, 'code', x.code)
            else jsonb_build_object('kind', x.kind, 'code', x.code, 'tool', x.tool) end,
       false
  from (select distinct on (y.user_id) y.user_id, y.kind, y.code, y.name, y.tool
          from (select t.user_id,
                       'tournament'::text as kind,
                       t.code,
                       left(coalesce(nullif(btrim(t.name), ''), 'Your tournament'), 80) as name,
                       null::text as tool,
                       t.updated_at
                  from private.tournaments t
                 where t.status = 'on'
                   and t.user_id is not null
                   and (t.settings ->> 'listed') is null
                   and not exists (select 1 from private.live_hidden h where h.kind = 'tournament' and h.code = t.code and h.hidden)
                   -- Exactly the tournaments public.live_browse counts as fresh.
                   and ((now() at time zone 'Asia/Kolkata')::date - (t.updated_at at time zone 'Asia/Kolkata')::date <= 14
                        or (t.settings ->> 'starts') >= to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD')
                        or exists (select 1
                                     from private.tournament_fixtures f
                                     join public.live_matches c on c.code = f.live_code
                                    where f.code = t.code
                                      and f.status <> 'removed'
                                      and f.result is null and f.live_result is null
                                      and c.status = 'live' and c.updated_at > now() - interval '2 hours'))
                union all
                select s.user_id,
                       'match'::text,
                       m.code,
                       left(coalesce(nullif(btrim(m.match -> 'setup' ->> 'teamA'), ''), 'Team A'), 38) || ' vs '
                         || left(coalesce(nullif(btrim(m.match -> 'setup' ->> 'teamB'), ''), 'Team B'), 38),
                       s.tool,
                       m.updated_at
                  from public.live_matches m
                  join private.live_link_starts s on s.code = m.code
                 where m.status in ('live', 'done')
                   and jsonb_typeof(m.match) = 'object'
                   and m.updated_at > now() - interval '7 days'
                   and not exists (select 1 from private.live_listed c where c.code = m.code)
                   and not exists (select 1 from private.live_hidden h where h.kind = 'match' and h.code = m.code and h.hidden)
                   and not exists (select 1 from private.tournament_fixtures f where f.live_code = m.code and f.status <> 'removed')) y
          join public.users u on u.id = y.user_id
         order by y.user_id, (y.kind = 'tournament') desc, y.updated_at desc, y.code) x
 where not exists (select 1 from public.notifications q
                    where q.user_id = x.user_id and q.type = 'live_now_public');
