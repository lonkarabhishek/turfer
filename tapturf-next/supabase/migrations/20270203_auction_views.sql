set local lock_timeout = '5s';

-- The view count an auction shows in the TapTurf app (the site owner, 1 Jan 2027, asked which count auctions should
-- show: "Total since Dec 5"). The website already counts every page shown (20261104_traffic.sql: private.traffic_pages,
-- one row per India day and path, from 5 Dec 2026). An auction's count is the sum of views of its own page,
-- /auction/<code>, since 5 Dec 2026; its sub-pages (/register, /bid, /manage, /screen: players, the host and the big
-- screen at work) are not counted. Repeats are included, so the app says "views", not "unique views".
--
-- What the count is: website page views only. The phone app's own screens send no page views to /api/traffic; a
-- website page the app opens in a browser (the desk's Watch page button) is a website view and is counted. On an
-- iPhone with the app, a tapped auction link opens the app (apple-app-site-association claims /auction/*), so it is
-- not counted either. The counter already leaves out bots, prefetches and the site owner's own signed-in views.
--
-- public.auction_views(p_codes text[]): {"<code>": views, ...} for up to 30 auction codes (12 lower-case letters or
-- digits; anything else is left out), 0 for a code with no views. It reads nothing else from the table and answers
-- nothing but these totals. Read-only (stable), for anon and authenticated, as the app reads it with the anon key.
--
-- Additive: one function, nothing replaced, no table or index changed. Safe to run again.

do $$
begin
  if to_regclass('private.traffic_pages') is null then
    raise exception 'auction views: apply 20261104_traffic.sql first';
  end if;
end;
$$;

create or replace function public.auction_views(p_codes text[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with asked as (
    select distinct c as code
      from unnest(coalesce(p_codes, '{}'::text[])) c
     where c ~ '^[a-z0-9]{12}$'
     limit 30
  )
  select coalesce(jsonb_object_agg(a.code, coalesce((
           select sum(t.views)
             from private.traffic_pages t
            where t.path = '/auction/' || a.code
              and t.day >= date '2026-12-05'), 0)::bigint), '{}'::jsonb)
    from asked a
$$;

revoke all on function public.auction_views(text[]) from public;
grant execute on function public.auction_views(text[]) to anon, authenticated;
