-- The Auctions page lists every public auction, the newest first (the site owner, 10 Dec 2026: "In auction
-- page, can we show regardless of if it's open or close etc. Sorted by time created at first. Show created
-- date, last updated datetime etc etc. Also should be filterable").
--
-- 20270103_auctions_page.sql listed an auction only while it was being run, coming up with a day given, or
-- finished in the last 14 days, in three lists, and left every auction from before the page off it until its
-- organiser chose Public. That night the page was empty: all 25 auctions were from before it. Asked whether
-- the older ones should be listed too, the site owner chose "List, and tell them".
--
-- So, two functions are made again, each only from the body 20270103 gave it.
--   private.auction_is_listed(p_code): boolean
--     An auction is listed unless its organiser chose Private. One with no choice is listed, whenever it
--     was set up. (private.auction_listed_since is kept: it still says when the page went up, and the
--     notice in 20270104_auctions_all_notice.sql goes by it.) Who organises a listed auction is named as
--     before, only while their profile is public (private.auction_host_of, untouched).
--   public.auction_browse(p_key): jsonb
--     The live write key, else {r: unavailable}. {r: ok, list}: every listed auction that is kept with an
--     account and not taken down, whatever its status (being set up, with or without a day; being run,
--     paused or not; finished, however long ago), the one set up last first, 100 at most. Each card is as
--     before with one field more, created (server ms): {code, name, status, paused, teams, players, sold,
--     at, created, updated, logo, host}. The page filters and sorts them in the browser.
--
-- Nothing else changes: no table, policy, index, job or grant (create or replace keeps the grants each
-- function has). Nothing is written by this file. Written without the three SQL keywords that take rows or
-- objects away and without a backslash. Safe to run again. The app works before this file: it reads the
-- three lists the function answered until now as one.
-- Test: scripts/sql-tests/auctions_all.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
declare
  v_listed text := (select md5(p.prosrc) from pg_proc p where p.oid = to_regprocedure('private.auction_is_listed(text)'));
  v_browse text := (select md5(p.prosrc) from pg_proc p where p.oid = to_regprocedure('public.auction_browse(text)'));
begin
  if to_regclass('private.auction_listed') is null or to_regclass('private.auction_listed_since') is null
     or to_regprocedure('private.auction_host_of(text)') is null or v_listed is null or v_browse is null then
    raise exception 'auctions_all needs 20270103_auctions_page.sql first';
  end if;
  -- Each body is taken only as 20270103 left it, or as this file leaves it.
  if v_listed not in ('ed5c1bf1371ec23bd759f08af82bee71', '0e1243aec5ca2c5e975524625be5ffb0') then
    raise exception 'auctions_all: private.auction_is_listed is not the body it was written against (%)', v_listed;
  end if;
  if v_browse not in ('6de3a8aae84afb25f4514ac7e1d904dc', '68a80b6493b2c37e9d7bd8f101252a73') then
    raise exception 'auctions_all: public.auction_browse is not the body it was written against (%)', v_browse;
  end if;
end;
$$;

-- Is this auction on the Auctions page as it stands? Listed unless its organiser chose Private. Says nothing
-- of its status or its account: the list checks those.
create or replace function private.auction_is_listed(p_code text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select l.listed from private.auction_listed l where l.code = a.code), true)
    from private.auctions a
   where a.code = p_code;
$$;

create or replace function public.auction_browse(p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_logos jsonb := '{}'::jsonb;
  v_list jsonb;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  -- An auction's logo, where logos are kept: its version alone, never the picture.
  if to_regclass('private.event_logos') is not null then
    select coalesce(jsonb_object_agg(g.code, g.v), '{}'::jsonb) into v_logos
      from private.event_logos g
     where g.kind = 'auction' and g.v > 0;
  end if;

  with picked as (
    select a.code, a.name, a.status, a.paused, a.created_at, a.updated_at,
           case when (a.settings ->> 'at') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}(T[0-9]{2}:[0-9]{2})?$' then a.settings ->> 'at' end as at,
           row_number() over (order by a.created_at desc, a.code) as n
      from private.auctions a
     where a.status in ('setup', 'live', 'done')
       and a.user_id is not null
       and private.auction_is_listed(a.code)
     order by a.created_at desc, a.code
     limit 100
  ), cards as (
    select k.n,
           jsonb_build_object(
             'code', k.code,
             'name', k.name,
             'status', k.status,
             'paused', k.paused,
             'teams', (select count(*) from private.auction_teams t where t.code = k.code and not t.removed),
             'players', (select count(*) from private.auction_players x where x.code = k.code and x.status in ('upcoming', 'sold', 'unsold')),
             'sold', (select count(*) from private.auction_players x where x.code = k.code and x.status = 'sold'),
             'at', k.at,
             'created', private.auction_ms(k.created_at),
             'updated', private.auction_ms(k.updated_at),
             'logo', coalesce((v_logos ->> k.code)::integer, 0),
             'host', private.auction_host_of(k.code)) as card
      from picked k
  )
  select coalesce(jsonb_agg(c.card order by c.n), '[]'::jsonb) into v_list from cards c;

  return jsonb_build_object('r', 'ok', 'list', v_list);
end;
$$;

comment on function private.auction_is_listed(text) is 'Is this auction on the Auctions page: listed unless its organiser chose Private (private.auction_listed).';
comment on function public.auction_browse(text) is 'The Auctions page: every public auction kept with an account and not taken down, whatever its status, the one set up last first, 100 at most (private.auction_is_listed). Who organises one only while their profile is public (private.auction_host_of). Never a name of a player or an owner.';
