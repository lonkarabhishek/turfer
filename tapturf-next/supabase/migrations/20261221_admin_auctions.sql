set local lock_timeout = '5s';

-- Auctions in the admin: how many, and what happened in them (6 Dec 2026).
-- The site owner: "Can i see how many auctions and all Analytics in admin
-- please".
--
-- Nothing new is collected for this. Every number is counted from rows
-- TapTurf already keeps:
--   private.auctions           one row an auction (20261216_auctions.sql)
--   private.auction_teams      its teams
--   private.auction_players    its players, and how each came in
--                              (organiser, import, registered)
--   private.auction_events     what happened on the day: a player put up,
--                              a bid, sold, unsold
--   private.traffic_pages      views of auction pages by India day and
--                              path (20261104_traffic.sql); no person, no
--                              device, and the site owner's own signed-in
--                              views were never counted
--
-- New, one function, read only, for the admin's "Auctions" fold
-- (components/admin/AuctionNumbers.tsx through GET /api/admin/auctions;
-- lib/admin/auctions.ts has every word):
--
-- public.admin_auctions(p_token text default null): jsonb
--   {today, windows: {d7, d30, all}, list, total, list_max}
-- Gated exactly as public.admin_growth (20261130_growth_numbers.sql):
-- public._caller_key(p_token), then public._is_admin_key; anyone but the
-- site owner gets {error: forbidden} and nothing else. Stable, security
-- definer, search_path '', execute for anon and authenticated as
-- admin_growth has it (the check inside is the gate).
--
-- today: India's date now. Each window is India days, today included
-- (d7 since today - 6, d30 since today - 29, all: since is the India day
-- of the first auction, null with none). Each thing is counted on the
-- India day it happened:
--   auctions         auctions started in the window, whatever became of
--                    them; setup, live, done and removed (taken down by
--                    the organiser) are their state now and add up to it
--   organisers       different accounts that started them
--   own              how many of them the site owner's own accounts
--                    started (private.auction_site_owner)
--   online           with bids from team owners' phones (settings.mode)
--   registration     with the registration link taking players now
--   for_tournament   linked to a TapTurf tournament
--   teams            teams (not taken out) of the auctions started in
--                    the window
--   players          player rows made in the window, whatever became of
--                    them; by_organiser, imported and registered add up
--                    to it
--   reg_waiting, reg_turned_away
--                    of the registered ones, those still waiting for the
--                    organiser and those turned away
--   tagged           players with a TapTurf username on them
--   retained         players a team had before the auction (pre-selected)
--   lots, bids, bids_owner, sold, unsold
--                    events in the window that were not taken back: a
--                    player put up, a bid (bids_owner: from a team
--                    owner's phone), a hammer either way
--   views, visits    page views of /auction and everything under it, and
--                    how many of them were arrivals from outside
--   views_home, views_new, views_watch, views_register, views_bid,
--   views_screen, views_manage, views_other
--                    the views by page: the front door, the create form,
--                    an auction's public page, its registration form, a
--                    team owner's page, the big screen, the organiser's
--                    desk, anything else
-- list: the newest 50 auctions (list_max), newest first, each
--   {code, name, status, paused, created_at, updated_at, own, organiser,
--    mode, unit, registration, tournament, teams, players, waiting, sold,
--    unsold, registered, tagged, spent, bids, bids_owner, views, visits}
--   organiser is the name on the account that started it (null when the
--   account is gone): the admin's people list already shows names. Never
--   an account id, a number or an address, and nothing about who
--   registered. players is the players on the list now (upcoming, sold or
--   unsold); spent is the sold prices added up, in the auction's own unit.
-- total: every auction there is.
--
-- Additive: one new function. No table, no index, no column, no job,
-- nothing written, no function from before touched. Written without the
-- destructive SQL keywords and without the escape character. Safe to run
-- again. Before it is applied the fold says "These numbers aren't
-- available yet." and nothing else changes.
-- Check: scripts/sql-tests/admin_auctions.check.mjs.

do $$
begin
  if to_regprocedure('public._caller_key(text)') is null
     or to_regprocedure('public._is_admin_key(text)') is null then
    raise exception 'admin_auctions: the admin key functions are not here';
  end if;
  if to_regclass('private.auctions') is null
     or to_regclass('private.auction_teams') is null
     or to_regclass('private.auction_players') is null
     or to_regclass('private.auction_events') is null
     or to_regprocedure('private.auction_site_owner(uuid)') is null then
    raise exception 'admin_auctions: apply 20261216_auctions.sql and 20261217_auction_guardrails.sql first';
  end if;
  if to_regclass('private.traffic_pages') is null or to_regclass('public.users') is null then
    raise exception 'admin_auctions: apply 20261104_traffic.sql first';
  end if;
end;
$$;

create or replace function public.admin_auctions(p_token text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  k text := public._caller_key(p_token);
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_windows jsonb;
  v_list jsonb;
begin
  if k is null or not coalesce(public._is_admin_key(k), false) then
    return jsonb_build_object('error', 'forbidden');
  end if;

  with w(key, days, since) as (
    values ('d7', 7, v_today - 6), ('d30', 30, v_today - 29), ('all', null::integer, null::date)
  ),
  -- Every auction, once: its India day, and whether the site owner's own account started it.
  a as materialized (
    select x.code, x.status, x.user_id, x.settings,
           (x.created_at at time zone 'Asia/Kolkata')::date as day,
           coalesce(private.auction_site_owner(x.user_id), false) as own
      from private.auctions x
  ),
  -- A team belongs to the day its auction was started.
  t as materialized (
    select a.day
      from private.auction_teams y
      join a on a.code = y.code
     where not y.removed
  ),
  p as materialized (
    select (y.created_at at time zone 'Asia/Kolkata')::date as day, y.source, y.status, y.retained,
           (y.username is not null) as tagged
      from private.auction_players y
  ),
  e as materialized (
    select (y.at at time zone 'Asia/Kolkata')::date as day, y.k, y.who
      from private.auction_events y
     where not y.undone
  ),
  v as materialized (
    select y.day, y.views, y.visits,
           case when y.path = '/auction' then 'home'
                when y.path = '/auction/new' then 'new'
                when y.path ~ '^/auction/[a-z0-9]{12}$' then 'watch'
                when y.path ~ '^/auction/[a-z0-9]{12}/register$' then 'register'
                when y.path ~ '^/auction/[a-z0-9]{12}/bid$' then 'bid'
                when y.path ~ '^/auction/[a-z0-9]{12}/screen$' then 'screen'
                when y.path ~ '^/auction/[a-z0-9]{12}/manage$' then 'manage'
                else 'other' end as part
      from private.traffic_pages y
     where y.path = '/auction' or y.path like '/auction/%'
  )
  select jsonb_object_agg(w.key,
           jsonb_build_object('days', w.days, 'since', coalesce(w.since, (select min(a.day) from a)))
           || (select jsonb_build_object(
                        'auctions', count(*),
                        'setup', count(*) filter (where a.status = 'setup'),
                        'live', count(*) filter (where a.status = 'live'),
                        'done', count(*) filter (where a.status = 'done'),
                        'removed', count(*) filter (where a.status = 'removed'),
                        'organisers', count(distinct a.user_id),
                        'own', count(*) filter (where a.own),
                        'online', count(*) filter (where (a.settings ->> 'mode') = 'online'),
                        'registration', count(*) filter (where (a.settings ->> 'registration') = 'true'),
                        'for_tournament', count(*) filter (where (a.settings ->> 'tournament') is not null))
                 from a
                where w.since is null or a.day >= w.since)
           || (select jsonb_build_object('teams', count(*))
                 from t
                where w.since is null or t.day >= w.since)
           || (select jsonb_build_object(
                        'players', count(*),
                        'by_organiser', count(*) filter (where p.source = 'organiser'),
                        'imported', count(*) filter (where p.source = 'import'),
                        'registered', count(*) filter (where p.source = 'registered'),
                        'reg_waiting', count(*) filter (where p.source = 'registered' and p.status = 'pending'),
                        'reg_turned_away', count(*) filter (where p.source = 'registered' and p.status = 'rejected'),
                        'tagged', count(*) filter (where p.tagged),
                        'retained', count(*) filter (where p.retained))
                 from p
                where w.since is null or p.day >= w.since)
           || (select jsonb_build_object(
                        'lots', count(*) filter (where e.k = 'open'),
                        'bids', count(*) filter (where e.k = 'bid'),
                        'bids_owner', count(*) filter (where e.k = 'bid' and e.who = 'owner'),
                        'sold', count(*) filter (where e.k = 'sold'),
                        'unsold', count(*) filter (where e.k = 'unsold'))
                 from e
                where w.since is null or e.day >= w.since)
           || (select jsonb_build_object(
                        'views', coalesce(sum(v.views), 0),
                        'visits', coalesce(sum(v.visits), 0),
                        'views_home', coalesce(sum(v.views) filter (where v.part = 'home'), 0),
                        'views_new', coalesce(sum(v.views) filter (where v.part = 'new'), 0),
                        'views_watch', coalesce(sum(v.views) filter (where v.part = 'watch'), 0),
                        'views_register', coalesce(sum(v.views) filter (where v.part = 'register'), 0),
                        'views_bid', coalesce(sum(v.views) filter (where v.part = 'bid'), 0),
                        'views_screen', coalesce(sum(v.views) filter (where v.part = 'screen'), 0),
                        'views_manage', coalesce(sum(v.views) filter (where v.part = 'manage'), 0),
                        'views_other', coalesce(sum(v.views) filter (where v.part = 'other'), 0))
                 from v
                where w.since is null or v.day >= w.since))
    into v_windows
    from w;

  -- The newest 50, each with its own counts.
  select coalesce(jsonb_agg(z.item order by z.created_at desc, z.code), '[]'::jsonb)
    into v_list
    from (
      select x.created_at, x.code,
             jsonb_build_object(
               'code', x.code,
               'name', x.name,
               'status', x.status,
               'paused', x.paused,
               'created_at', x.created_at,
               'updated_at', x.updated_at,
               'own', coalesce(private.auction_site_owner(x.user_id), false),
               'organiser', (select u.name from public.users u where u.id = x.user_id),
               'mode', x.settings ->> 'mode',
               'unit', x.settings ->> 'unit',
               'registration', (x.settings ->> 'registration') = 'true',
               'tournament', x.settings ->> 'tournament',
               'teams', (select count(*) from private.auction_teams y where y.code = x.code and not y.removed),
               'players', (select count(*) from private.auction_players y where y.code = x.code and y.status in ('upcoming', 'sold', 'unsold')),
               'waiting', (select count(*) from private.auction_players y where y.code = x.code and y.status = 'pending'),
               'sold', (select count(*) from private.auction_players y where y.code = x.code and y.status = 'sold'),
               'unsold', (select count(*) from private.auction_players y where y.code = x.code and y.status = 'unsold'),
               'registered', (select count(*) from private.auction_players y where y.code = x.code and y.source = 'registered'),
               'tagged', (select count(*) from private.auction_players y where y.code = x.code and y.username is not null and y.status in ('upcoming', 'sold', 'unsold')),
               'spent', (select coalesce(sum(y.price), 0) from private.auction_players y where y.code = x.code and y.status = 'sold'),
               'bids', (select count(*) from private.auction_events y where y.code = x.code and y.k = 'bid' and not y.undone),
               'bids_owner', (select count(*) from private.auction_events y where y.code = x.code and y.k = 'bid' and y.who = 'owner' and not y.undone),
               'views', (select coalesce(sum(y.views), 0) from private.traffic_pages y where y.path = '/auction/' || x.code or y.path like '/auction/' || x.code || '/%'),
               'visits', (select coalesce(sum(y.visits), 0) from private.traffic_pages y where y.path = '/auction/' || x.code or y.path like '/auction/' || x.code || '/%')
             ) as item
        from private.auctions x
       order by x.created_at desc, x.code
       limit 50
    ) z;

  return jsonb_build_object(
    'today', v_today,
    'windows', v_windows,
    'list', v_list,
    'total', (select count(*) from private.auctions),
    'list_max', 50);
end;
$$;

revoke all on function public.admin_auctions(text) from public, anon, authenticated;
-- As admin_growth: the admin route calls it as the site owner's own session or with his Firebase token; the check inside is the gate.
grant execute on function public.admin_auctions(text) to anon, authenticated;
