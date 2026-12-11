set local lock_timeout = '5s';

-- Who is ready to play, for the admin (the site owner, 11 Dec 2026: "add Im
-- ready to play people list in admin"). Ready to Play (20261210_ready_players.sql)
-- keeps one row per account that said it is ready: a city, sports,
-- localities, days and parts of the day. Until now who is ready was read
-- only by the host of an open game in that city and sport. This adds one
-- read for the site owner: the people who are ready right now, and, when
-- asked, the ones whose days have passed or who turned it off.
--
-- Additive and safe to run twice. Replaced: none. Read only: it writes
-- nothing, makes no table and no index, and changes no function from
-- before. The app works before this file: the admin's section says it is
-- not set up.
--
-- public.admin_ready_players(p_firebase_token, p_past, p_limit): the site
-- owner only (public._is_site_owner; anything but a plain yes is refused
-- with 42501). jsonb {on, all, cities: [{city, n}], rows: [{name, username,
-- public, city, sports, areas, from, to, bands, at, on, off}]}: on is how
-- many are ready now, all how many rows there are; cities counts the ones
-- ready now; rows are the ready ones first, the latest set first, 500 at
-- most, and with p_past the others after them. A row whose account is gone
-- is never read or counted. No phone number and no email address.

do $$
begin
  if to_regclass('private.ready_players') is null
     or to_regprocedure('private.ready_on(private.ready_players)') is null
     or to_regprocedure('public._is_site_owner(text)') is null
     or to_regclass('public.usernames') is null then
    raise exception 'admin_ready_players: run this after the Ready to Play file';
  end if;
end
$$;

create or replace function public.admin_ready_players(p_firebase_token text default null, p_past boolean default false, p_limit integer default 200)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 200), 1), 500);
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return (
    with people as (
      select r.user_id, r.city, r.sports, r.areas, r.from_day, r.to_day, r.bands, r.set_at, r.off_at,
             private.ready_on(r) as is_on,
             u.name::text as name
        from private.ready_players r
        join public.users u on u.id = r.user_id
    )
    select jsonb_build_object(
      'on', (select count(*) from people p where p.is_on),
      'all', (select count(*) from people),
      'cities', coalesce((
        select jsonb_agg(jsonb_build_object('city', c.city, 'n', c.n) order by c.n desc, c.city)
          from (select p.city, count(*) as n from people p where p.is_on group by p.city) c), '[]'::jsonb),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'name', x.name,
                 'username', (select n.username::text from public.usernames n where n.user_id = x.user_id),
                 'public', coalesce((select n.taggable from public.usernames n where n.user_id = x.user_id), false),
                 'city', x.city, 'sports', to_jsonb(x.sports), 'areas', to_jsonb(x.areas),
                 'from', x.from_day, 'to', x.to_day, 'bands', to_jsonb(x.bands),
                 'at', x.set_at, 'on', x.is_on, 'off', x.off_at is not null)
                 order by x.is_on desc, x.set_at desc, x.user_id)
          from (select p.* from people p
                 where p.is_on or p_past is true
                 order by p.is_on desc, p.set_at desc, p.user_id
                 limit v_limit) x), '[]'::jsonb)));
end;
$$;

revoke all on function public.admin_ready_players(text, boolean, integer) from public, anon, authenticated;
-- As public.admin_listing_requests: callable with the app's keys; the site owner check inside is the gate.
grant execute on function public.admin_ready_players(text, boolean, integer) to anon, authenticated;
comment on function public.admin_ready_players(text, boolean, integer) is 'Site owner only: who said they are ready to play (name, username, city, sports, localities, days, parts of the day), the ready ones first, 500 at most. Read only, and nothing to reach them by.';
