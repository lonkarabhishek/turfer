set local lock_timeout = '5s';

-- Ready to Play (the site owner, 1 Dec 2026: "Players can mark themselves as
-- available based on sport, city, preferred locality and timings. Display
-- actual available player counts by city ... Availability should
-- automatically expire. Protect player privacy").
--
-- A signed-in player says they are ready to play: one city, one to three
-- sports, up to three localities of that city (none: anywhere in it), a run
-- of days (today to six days on at the most) and parts of the day (none: any
-- time). That is one row per account, written again each time they set it.
-- It ends by itself: a row counts only while its last day is today or later
-- in India and it has not been turned off, and no job is needed for that.
--
-- What anyone can read is how many players are ready, per city and per
-- sport (public.ready_counts): numbers only. Who is ready is read only by
-- the host of an open game in that city and sport, through the functions of
-- 20261211_game_invites.sql, never here.
--
-- Additive and safe to run twice. Replaced: none. The app works before this
-- file: the routes find no function, the Games page shows no count and the
-- "I'm ready to play" sheet says it is not available yet.
--
-- Table (schema private, RLS on, no policy, no grant; no foreign key to
-- public.users, so when an account is erased clear its row here by hand;
-- a row whose account is gone is never read or counted):
--   private.ready_players   user_id, rid (the handle a host's list carries
--     in place of the account id; a new one each time it is set), city (a
--     city id as public.turfs.city has it), sports, areas, from_day, to_day,
--     bands, set_at, off_at, sets and sets_day (how many times it was set
--     that India day: 10 at most).
--
-- Functions (server key: private.account_key_ok; anything but a plain yes
-- is refused; p_user_id is always the caller the route verified):
--   public.ready_set(p_key, p_user_id, p_ready)   {city, sports, areas, from, to, bands}
--     -> {r: ok, ready} | {r: bad, field} | {r: limit} | {r: unavailable}
--   public.ready_off(p_key, p_user_id)            -> {r: ok}
--   public.ready_mine(p_key, p_user_id)           -> {r: ok, ready (while it counts, else null), last (what was set last, to fill the form)}
--   public.ready_counts(p_key)                    -> {r: ok, cities: [{city, n, sports: {football: 3}}]}
--   public.ready_areas(p_key, p_city)             -> {r: ok, areas: [text]} the city's localities, the ones with most turfs first
--
-- The sports, the parts of the day and the limits are the same in
-- lib/ready/ready.ts; both sides run lib/ready/cases.json.

do $$
begin
  if to_regprocedure('private.account_key_ok(text)') is null
     or to_regprocedure('private.game_date_or_null(text)') is null
     or to_regclass('public.users') is null
     or to_regclass('public.turfs') is null then
    raise exception 'ready_players: run this after the accounts file and the games files';
  end if;
end
$$;

create table if not exists private.ready_players (
  user_id uuid primary key,
  rid uuid not null default gen_random_uuid(),
  city text not null check (city ~ '^[a-z][a-z0-9-]{1,39}$'),
  sports text[] not null check (cardinality(sports) between 1 and 3),
  areas text[] not null default '{}' check (cardinality(areas) <= 3),
  from_day date not null,
  to_day date not null,
  bands text[] not null default '{}' check (cardinality(bands) <= 4),
  set_at timestamptz not null default now(),
  off_at timestamptz,
  sets smallint not null default 1,
  sets_day date not null,
  check (to_day >= from_day and to_day <= from_day + 6)
);

create unique index if not exists ready_players_rid_idx on private.ready_players (rid);
create index if not exists ready_players_city_idx on private.ready_players (city, to_day) where off_at is null;

alter table private.ready_players enable row level security;
revoke all on private.ready_players from public, anon, authenticated;
comment on table private.ready_players is 'Ready to Play: one row per account that said it is ready to play (city, sports, localities, days, parts of the day). Counts only while to_day is today or later in India and off_at is null. Written only by public.ready_set and public.ready_off; who is ready is read only for the host of an open game (20261211_game_invites.sql).';

-- The sports a player can be ready for, and the parts of a day.
create or replace function private.ready_sports()
returns text[] language sql immutable set search_path = '' as
$$ select array['football', 'cricket', 'badminton', 'pickleball', 'tennis', 'basketball', 'volleyball'] $$;
revoke all on function private.ready_sports() from public, anon, authenticated;

create or replace function private.ready_bands()
returns text[] language sql immutable set search_path = '' as
$$ select array['morning', 'afternoon', 'evening', 'night'] $$;
revoke all on function private.ready_bands() from public, anon, authenticated;

-- Which of those sports a game's own sport words are (a host types them freely: "Box Cricket", "5v5 Football"); null for any other.
create or replace function private.ready_sport_of(p_sport text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_sport is null then null
    when lower(p_sport) like '%cricket%' then 'cricket'
    when lower(p_sport) like '%football%' or lower(p_sport) like '%futsal%' or lower(p_sport) like '%soccer%' then 'football'
    when lower(p_sport) like '%badminton%' then 'badminton'
    when lower(p_sport) like '%pickle%' then 'pickleball'
    when lower(p_sport) like '%table tennis%' or lower(p_sport) like '%table-tennis%' then null
    when lower(p_sport) like '%tennis%' then 'tennis'
    when lower(p_sport) like '%basket%' then 'basketball'
    when lower(p_sport) like '%volley%' then 'volleyball'
    else null end
$$;
revoke all on function private.ready_sport_of(text) from public, anon, authenticated;

-- The part of the day a start time is in: morning from 5, afternoon from 12, evening from 4, night from 8 until 5.
create or replace function private.ready_band_of(p_start time)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_start is null then null
    when p_start >= time '05:00' and p_start < time '12:00' then 'morning'
    when p_start >= time '12:00' and p_start < time '16:00' then 'afternoon'
    when p_start >= time '16:00' and p_start < time '20:00' then 'evening'
    else 'night' end
$$;
revoke all on function private.ready_band_of(time) from public, anon, authenticated;

create or replace function private.ready_today()
returns date language sql stable set search_path = '' as
$$ select (now() at time zone 'Asia/Kolkata')::date $$;
revoke all on function private.ready_today() from public, anon, authenticated;

-- A list of words from the request: null when it is not a list of at most p_max strings.
create or replace function private.ready_texts(p jsonb, p_max integer)
returns text[] language sql immutable set search_path = '' as $$
  select case
    when p is null or jsonb_typeof(p) = 'null' then array[]::text[]
    when jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > p_max then null
    when exists (select 1 from jsonb_array_elements(p) e where jsonb_typeof(e) <> 'string') then null
    else array(select x.e #>> '{}' from jsonb_array_elements(p) with ordinality x(e, i) order by x.i) end
$$;
revoke all on function private.ready_texts(jsonb, integer) from public, anon, authenticated;

-- Whether a row counts right now.
create or replace function private.ready_on(r private.ready_players)
returns boolean language sql stable set search_path = '' as
$$ select r.off_at is null and r.to_day >= private.ready_today() $$;
revoke all on function private.ready_on(private.ready_players) from public, anon, authenticated;

create or replace function private.ready_json(r private.ready_players)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('city', r.city, 'sports', to_jsonb(r.sports), 'areas', to_jsonb(r.areas),
                            'from', r.from_day, 'to', r.to_day, 'bands', to_jsonb(r.bands), 'at', r.set_at)
$$;
revoke all on function private.ready_json(private.ready_players) from public, anon, authenticated;

-- A locality of a city, as its listed turfs name it.
create or replace function private.ready_area_ok(p_city text, p_area text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_area is not null and char_length(p_area) between 2 and 40
     and exists (select 1 from public.turfs t where t.is_active is true and t.city = p_city and btrim(t.area) = p_area)
$$;
revoke all on function private.ready_area_ok(text, text) from public, anon, authenticated;

create or replace function public.ready_set(p_key text, p_user_id uuid, p_ready jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_sets_day constant integer := 10;
  v_today date := private.ready_today();
  v_city text;
  v_sports text[];
  v_areas text[];
  v_bands text[];
  v_from date;
  v_to date;
  v_row private.ready_players;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_ready is null or jsonb_typeof(p_ready) <> 'object'
     or not exists (select 1 from public.users u where u.id = p_user_id) then
    return jsonb_build_object('r', 'bad');
  end if;
  v_city := case when jsonb_typeof(p_ready -> 'city') = 'string' then p_ready ->> 'city' end;
  if v_city is null or v_city !~ '^[a-z][a-z0-9-]{1,39}$'
     or not exists (select 1 from public.turfs t where t.is_active is true and t.city = v_city) then
    return jsonb_build_object('r', 'bad', 'field', 'city');
  end if;
  v_sports := private.ready_texts(p_ready -> 'sports', 3);
  if v_sports is null or cardinality(v_sports) < 1 or not (v_sports <@ private.ready_sports())
     or (select count(distinct s) from unnest(v_sports) s) <> cardinality(v_sports) then
    return jsonb_build_object('r', 'bad', 'field', 'sports');
  end if;
  v_areas := private.ready_texts(p_ready -> 'areas', 3);
  if v_areas is null
     or (select count(distinct a) from unnest(v_areas) a) <> cardinality(v_areas)
     or exists (select 1 from unnest(v_areas) a where not private.ready_area_ok(v_city, a)) then
    return jsonb_build_object('r', 'bad', 'field', 'areas');
  end if;
  v_bands := private.ready_texts(p_ready -> 'bands', 4);
  if v_bands is null or not (v_bands <@ private.ready_bands())
     or (select count(distinct b) from unnest(v_bands) b) <> cardinality(v_bands) then
    return jsonb_build_object('r', 'bad', 'field', 'bands');
  end if;
  v_from := case when jsonb_typeof(p_ready -> 'from') = 'string' then private.game_date_or_null(p_ready ->> 'from') end;
  v_to := case when jsonb_typeof(p_ready -> 'to') = 'string' then private.game_date_or_null(p_ready ->> 'to') end;
  if v_from is null or v_to is null or v_from < v_today or v_to < v_from or v_to > v_today + 6 then
    return jsonb_build_object('r', 'bad', 'field', 'when');
  end if;
  select * into v_row from private.ready_players r where r.user_id = p_user_id for update;
  if found and v_row.sets_day = v_today and v_row.sets >= max_sets_day then
    return jsonb_build_object('r', 'limit');
  end if;
  insert into private.ready_players as r (user_id, city, sports, areas, from_day, to_day, bands, sets, sets_day)
  values (p_user_id, v_city, v_sports, v_areas, v_from, v_to, v_bands, 1, v_today)
  on conflict (user_id) do update
     set rid = gen_random_uuid(), city = excluded.city, sports = excluded.sports, areas = excluded.areas,
         from_day = excluded.from_day, to_day = excluded.to_day, bands = excluded.bands,
         set_at = now(), off_at = null,
         sets = case when r.sets_day = v_today then r.sets + 1 else 1 end, sets_day = v_today
  returning * into v_row;
  return jsonb_build_object('r', 'ok', 'ready', private.ready_json(v_row));
end;
$$;

revoke all on function public.ready_set(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.ready_set(text, uuid, jsonb) to anon;
comment on function public.ready_set(text, uuid, jsonb) is 'Server key only: the caller says they are ready to play (city, 1 to 3 sports, up to 3 localities of that city, days from today to 6 days on, parts of the day). One row an account, set again each time, 10 times an India day at most. ok, bad (with the field), limit or unavailable.';

create or replace function public.ready_off(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  update private.ready_players r set off_at = now() where r.user_id = p_user_id and r.off_at is null;
  return jsonb_build_object('r', 'ok');
end;
$$;

revoke all on function public.ready_off(text, uuid) from public, anon, authenticated;
grant execute on function public.ready_off(text, uuid) to anon;
comment on function public.ready_off(text, uuid) is 'Server key only: the caller is no longer ready to play. Always ok for a real key.';

create or replace function public.ready_mine(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_row private.ready_players;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into v_row from private.ready_players r where r.user_id = p_user_id;
  if not found then
    return jsonb_build_object('r', 'ok', 'ready', null, 'last', null);
  end if;
  return jsonb_build_object('r', 'ok',
                            'ready', case when private.ready_on(v_row) then private.ready_json(v_row) end,
                            'last', private.ready_json(v_row));
end;
$$;

revoke all on function public.ready_mine(text, uuid) from public, anon, authenticated;
grant execute on function public.ready_mine(text, uuid) to anon;
comment on function public.ready_mine(text, uuid) is 'Server key only: what the caller set (ready while it counts, else null; last: what they set last, to fill the form).';

create or replace function public.ready_counts(p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  return jsonb_build_object('r', 'ok', 'cities', coalesce((
    with active as (
      select r.city, r.sports
        from private.ready_players r
        join public.users u on u.id = r.user_id
       where private.ready_on(r)
    ),
    per_sport as (
      select a.city, s.sport, count(*)::integer as n
        from active a cross join lateral unnest(a.sports) as s(sport)
       group by a.city, s.sport
    ),
    per_city as (
      select a.city, count(*)::integer as n from active a group by a.city
    )
    select jsonb_agg(jsonb_build_object('city', c.city, 'n', c.n,
                                        'sports', (select jsonb_object_agg(p.sport, p.n) from per_sport p where p.city = c.city))
                     order by c.n desc, c.city)
      from (select * from per_city order by n desc, city limit 300) c), '[]'::jsonb));
end;
$$;

revoke all on function public.ready_counts(text) from public, anon, authenticated;
grant execute on function public.ready_counts(text) to anon;
comment on function public.ready_counts(text) is 'Server key only: how many players are ready to play right now, per city and per sport. Numbers only, never who.';

create or replace function public.ready_areas(p_key text, p_city text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_city is null or p_city !~ '^[a-z][a-z0-9-]{1,39}$' then
    return jsonb_build_object('r', 'bad');
  end if;
  return jsonb_build_object('r', 'ok', 'areas', coalesce((
    select jsonb_agg(x.area order by x.n desc, x.area)
      from (select btrim(t.area) as area, count(*) as n
              from public.turfs t
             where t.is_active is true and t.city = p_city
               and char_length(btrim(coalesce(t.area, ''))) between 2 and 40
             group by btrim(t.area)
             order by count(*) desc, btrim(t.area)
             limit 80) x), '[]'::jsonb));
end;
$$;

revoke all on function public.ready_areas(text, text) from public, anon, authenticated;
grant execute on function public.ready_areas(text, text) to anon;
comment on function public.ready_areas(text, text) is 'Server key only: a city''s localities as its listed turfs name them, the ones with most turfs first, 80 at most.';
