set local lock_timeout = '5s';

-- A turf's details, sent from Ask TapTurf (the site owner, 1 Dec 2026:
-- "people are asking if they can list turf through ask tapturf ... if
-- someone asks then allow them to send"). Ask TapTurf is for players; when
-- someone asks how to list a turf, the owner's answer (lib/ask/ownerHelp.ts)
-- offers a short form in the chat (components/ask/ListingForm.tsx). What it
-- sends is kept here for TapTurf's team, who check it and add the turf by
-- hand. Nothing in this file writes public.turfs or lists anything.
--
-- Additive and safe to run twice. Replaced: none. The app works before this
-- file: the route finds no function, answers unavailable, and the form
-- offers the email instead.
--
-- Table (schema private, RLS on, no policy, no grant to anyone; only the
-- three functions below touch it; no foreign key):
--   private.listing_requests   one row per turf sent in: name, city, area,
--     maps (a Google Maps link), sports (ids from the form's own list),
--     phone (ten digits, the number typed for players to call), whatsapp
--     (whether that number is on WhatsApp), hours, prices, relation (owner,
--     manager or other), note, status (new, added, declined), handled_at,
--     created_at. No account, no network address, no device tag: a row is
--     what was typed and nothing else. If someone asks for theirs to be
--     removed (they email the team), clear the row by hand.
--
-- 1. The send (POST /api/listing-request, lib/listing/route.ts, which
--    checks the body, the page it came from and a limit per network first):
--      public.listing_request_add(p_key, p_name, p_city, p_area, p_maps,
--        p_sports, p_phone, p_whatsapp, p_hours, p_prices, p_relation,
--        p_note): server key only (private.account_key_ok, as slot_ask_add).
--        {r: ok} once kept, and also for the same number and name sent
--        again within 30 days (nothing more is kept then); {r: bad} for
--        anything that is not a request (the limits of
--        lib/listing/request.ts, held together by
--        scripts/sql-tests/listing_requests.check.mjs); {r: capped} past 3
--        for one number, or 200 in all, in one India day, so the table
--        cannot be flooded; {r: unavailable} without the key.
--        A new row writes one in-app notification (listing_request_new) to
--        each of the site owner's own accounts (private.email_site_owner),
--        10 a day at most, so the team hears of it; a failure there never
--        fails the send.
--
-- 2. The admin's "Turfs sent in" (components/admin/ListingRequests.tsx
--    through /api/admin/listing-requests; the site owner only:
--    public._is_site_owner, anything but a plain yes is refused with 42501):
--      public.admin_listing_requests(p_firebase_token, p_limit): jsonb
--        {waiting, total, rows: [{id, at, name, city, area, maps, sports,
--        phone, whatsapp, hours, prices, relation, note, status,
--        handled_at}]}, the new ones first, then the newest, 200 at most.
--      public.admin_listing_request_set(p_firebase_token, p_id, p_status):
--        text. bad for a status that is not one, gone for no such row, else
--        ok: the row is marked new, added or declined and when.

create table if not exists private.listing_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  city text not null check (char_length(city) between 2 and 40),
  area text check (area is null or char_length(area) between 1 and 60),
  maps text check (maps is null or char_length(maps) between 12 and 300),
  sports text[] not null check (cardinality(sports) between 1 and 8),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  whatsapp boolean not null default true,
  hours text check (hours is null or char_length(hours) between 1 and 80),
  prices text check (prices is null or char_length(prices) between 1 and 160),
  relation text not null check (relation in ('owner', 'manager', 'other')),
  note text check (note is null or char_length(note) between 1 and 300),
  status text not null default 'new' check (status in ('new', 'added', 'declined')),
  handled_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists listing_requests_created_idx on private.listing_requests (created_at desc);
create index if not exists listing_requests_phone_idx on private.listing_requests (phone, created_at desc);

alter table private.listing_requests enable row level security;
revoke all on private.listing_requests from public, anon, authenticated;
comment on table private.listing_requests is 'A turf''s details sent from Ask TapTurf for the team to check and add by hand: what was typed and nothing else (no account, network address or device tag). Written only by public.listing_request_add and public.admin_listing_request_set.';

-- One line as the form sends it: trimmed, no control characters, no run of spaces.
create or replace function private.listing_line_ok(p_text text, p_min integer, p_max integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_text is not null
     and char_length(p_text) between p_min and p_max
     and p_text = btrim(p_text)
     and p_text !~ '[[:cntrl:]]'
     and position('  ' in p_text) = 0
$$;

revoke all on function private.listing_line_ok(text, integer, integer) from public, anon, authenticated;

create or replace function public.listing_request_add(
  p_key text,
  p_name text,
  p_city text,
  p_area text default null,
  p_maps text default null,
  p_sports text[] default null,
  p_phone text default null,
  p_whatsapp boolean default true,
  p_hours text default null,
  p_prices text default null,
  p_relation text default 'owner',
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Kept for one number, and for everyone, in one India day.
  max_phone_day constant integer := 3;
  max_day constant integer := 200;
  -- Notifications to the site owner in one India day.
  max_notices_day constant integer := 10;
  -- The same number and name again within this many days is the same request.
  same_days constant integer := 30;
  v_sports constant text[] := array['football', 'box-cricket', 'cricket', 'badminton', 'pickleball', 'tennis', 'basketball', 'volleyball', 'table-tennis', 'padel', 'swimming', 'other'];
  v_t_today timestamptz := ((now() at time zone 'Asia/Kolkata')::date)::timestamp at time zone 'Asia/Kolkata';
  v_host text;
begin
  -- Anything but a plain yes is refused (a key check that answers null is no yes).
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if not private.listing_line_ok(p_name, 2, 80)
     or not private.listing_line_ok(p_city, 2, 40)
     or (p_area is not null and not private.listing_line_ok(p_area, 1, 60))
     or (p_hours is not null and not private.listing_line_ok(p_hours, 1, 80))
     or (p_prices is not null and not private.listing_line_ok(p_prices, 1, 160))
     or (p_note is not null and not private.listing_line_ok(p_note, 1, 300))
     or p_phone is null or p_phone !~ '^[6-9][0-9]{9}$'
     or p_whatsapp is null
     or p_relation is null or p_relation not in ('owner', 'manager', 'other')
     or p_sports is null or array_ndims(p_sports) is distinct from 1
     or cardinality(p_sports) < 1 or cardinality(p_sports) > 8
     or not (p_sports <@ v_sports)
     or (select count(distinct s) from unnest(p_sports) s) <> cardinality(p_sports) then
    return jsonb_build_object('r', 'bad');
  end if;
  if p_maps is not null then
    -- https, one of Google's Maps hosts, no spaces: what lib/listing/request.ts mapsLink hands over.
    if char_length(p_maps) > 300 or p_maps !~ '^https://[a-z0-9.-]+/[^[:space:][:cntrl:]]*$' then
      return jsonb_build_object('r', 'bad');
    end if;
    v_host := split_part(substr(p_maps, 9), '/', 1);
    if not (v_host in ('maps.app.goo.gl', 'goo.gl', 'g.co', 'share.google', 'maps.google.com')
            or (v_host in ('www.google.com', 'google.com', 'www.google.co.in', 'google.co.in')
                and (substr(p_maps, 9 + char_length(v_host)) = '/maps'
                     or substr(p_maps, 9 + char_length(v_host), 6) in ('/maps/', '/maps?')))) then
      return jsonb_build_object('r', 'bad');
    end if;
  end if;
  -- The same number and name again: kept once.
  if exists (select 1 from private.listing_requests r
              where r.phone = p_phone and lower(r.name) = lower(p_name)
                and r.created_at > now() - make_interval(days => same_days)) then
    return jsonb_build_object('r', 'ok', 'again', true);
  end if;
  if (select count(*) from private.listing_requests r where r.phone = p_phone and r.created_at >= v_t_today) >= max_phone_day
     or (select count(*) from private.listing_requests r where r.created_at >= v_t_today) >= max_day then
    return jsonb_build_object('r', 'capped');
  end if;
  insert into private.listing_requests (name, city, area, maps, sports, phone, whatsapp, hours, prices, relation, note)
  values (p_name, p_city, p_area, p_maps, p_sports, p_phone, p_whatsapp, p_hours, p_prices, p_relation, p_note);
  -- The team hears of it in the app. Never fails the send.
  begin
    if (select count(*) from public.notifications n where n.type = 'listing_request_new' and n.created_at >= v_t_today) < max_notices_day then
      insert into public.notifications (user_id, type, title, message, metadata, is_read)
      select o.id,
             'listing_request_new',
             'A turf was sent in on Ask TapTurf',
             p_name || ', ' || p_city || '. See it in Admin, under Turfs sent in.',
             jsonb_build_object('kind', 'listing_request'),
             false
        from (select u.id from public.users u
               where (u.email is not null or u.phone is not null) and private.email_site_owner(u.id)
               order by u.id
               limit 3) o;
    end if;
  exception when others then
    raise warning 'listing_request_add: the notice was not written (%)', sqlstate;
  end;
  return jsonb_build_object('r', 'ok');
end;
$$;

revoke all on function public.listing_request_add(text, text, text, text, text, text[], text, boolean, text, text, text, text) from public, anon, authenticated;
-- The route's server calls it with the app's anon key and the server key (p_key), as slot_ask_add; the key is the gate.
grant execute on function public.listing_request_add(text, text, text, text, text, text[], text, boolean, text, text, text, text) to anon;
comment on function public.listing_request_add(text, text, text, text, text, text[], text, boolean, text, text, text, text) is 'Server key only: keeps a turf''s details sent from Ask TapTurf for the team to check and add by hand. ok (also for the same number and name again within 30 days, kept once), bad, capped (3 a number and 200 in all per India day) or unavailable. Lists nothing.';

create or replace function public.admin_listing_requests(p_firebase_token text default null, p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'waiting', (select count(*) from private.listing_requests r where r.status = 'new'),
    'total', (select count(*) from private.listing_requests r),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'at', x.created_at, 'name', x.name, 'city', x.city, 'area', x.area, 'maps', x.maps,
               'sports', to_jsonb(x.sports), 'phone', x.phone, 'whatsapp', x.whatsapp, 'hours', x.hours,
               'prices', x.prices, 'relation', x.relation, 'note', x.note, 'status', x.status, 'handled_at', x.handled_at)
               order by (x.status = 'new') desc, x.created_at desc, x.id)
        from (select r.* from private.listing_requests r
               order by (r.status = 'new') desc, r.created_at desc, r.id
               limit v_limit) x), '[]'::jsonb));
end;
$$;

revoke all on function public.admin_listing_requests(text, integer) from public, anon, authenticated;
-- As public.admin_live_visibility: callable with the app's keys; the site owner check inside is the gate.
grant execute on function public.admin_listing_requests(text, integer) to anon, authenticated;
comment on function public.admin_listing_requests(text, integer) is 'Site owner only: the turfs sent in from Ask TapTurf, the new ones first, 200 at most, with how many wait and how many there are.';

create or replace function public.admin_listing_request_set(p_firebase_token text, p_id uuid, p_status text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_id is null or p_status is null or p_status not in ('new', 'added', 'declined') then
    return 'bad';
  end if;
  update private.listing_requests r
     set status = p_status,
         handled_at = case when p_status = 'new' then null else now() end
   where r.id = p_id and r.status is distinct from p_status;
  if not found and not exists (select 1 from private.listing_requests r where r.id = p_id) then
    return 'gone';
  end if;
  return 'ok';
end;
$$;

revoke all on function public.admin_listing_request_set(text, uuid, text) from public, anon, authenticated;
-- As public.admin_live_hide: callable with the app's keys; the site owner check inside is the gate.
grant execute on function public.admin_listing_request_set(text, uuid, text) to anon, authenticated;
comment on function public.admin_listing_request_set(text, uuid, text) is 'Site owner only: marks a turf sent in from Ask TapTurf as new, added or declined. bad, gone or ok. Changes nothing else.';
