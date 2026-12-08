set local lock_timeout = '5s';

-- A turf for a corporate match (the site owner, 8 Dec 2026: "make a page for Book Turf For Corporate
-- matches? Where people from corporate want to book turfs ... Get the requests in with normal details
-- like, office name, contact details etc. Then turf requirements").
--
-- Someone from an office fills in a form on /corporate-turf-booking: who they are and what turf they
-- need. The route (POST /api/corporate-request, lib/corporate/route.ts) checks it and hands it to
-- corporate_request_add below with the server key, which checks it all again and keeps it for TapTurf's
-- team. The route then emails the team the request and the sender a confirmation
-- (lib/corporate/mail.ts) and notes here which of the two went. The team finds a turf by hand and
-- replies on that email thread. Nothing is reserved, charged or listed by any of this.
--
-- New:
--   private.corporate_requests
--     One row per request: a reference to quote ("CT-3F9A1C"), what was typed (office, the person's
--     name, email and mobile number, whether it is on WhatsApp, city, area, sport, what it is for, the
--     day, whether the day can move, a start time, hours, players, grounds, budget, must-haves, a note),
--     where the team stands with it (new, working, done, declined) and when each of the two emails
--     went. No account, no network address, no device tag. Row level security on, no policy, no grant.
--   private.corporate_text_ok(p_text, p_min, p_max): boolean
--     One line of free text as the form sends it: trimmed, single spaces, no control characters, the
--     length asked for, and no link in it (what is typed is emailed on).
--   public.corporate_request_add(p_key, p_data): jsonb
--     The server key (private.account_key_ok), else {r: unavailable}. p_data is the request as
--     lib/corporate/request.ts checkDraft hands it over. {r: bad} for anything the form could not have
--     sent. The same email, day, sport and city again within ten minutes is the same request:
--     {r: ok, again: true, ref, id} and nothing new is kept (a double tap sends no second email).
--     At most 3 a day for one email address, 3 for one number and 200 in all (India's day), else
--     {r: capped}. Otherwise {r: ok, id, ref, mail}: mail is false when that address bounced or
--     complained before (private.email_suppressed), and the route then sends it no confirmation.
--     Writes one in-app notification to the site owner's own accounts (ten a day at most); a failure
--     there never fails the request.
--   public.corporate_request_mailed(p_key, p_id, p_team, p_them): jsonb
--     The server key. Notes that the team's email and, or, the sender's confirmation went, once each.
--   public.admin_corporate_requests(p_token, p_limit): jsonb
--     The site owner only (public._caller_key, public._is_admin_key), else {error: forbidden}.
--     {r: ok, waiting, total, list}: the new ones first, then the newest, 200 at most.
--   public.admin_corporate_request_set(p_token, p_id, p_status): jsonb
--     The site owner only. Marks one new, working, done or declined. {r: ok}, {r: none}, {r: bad}.
--     A note for the team: it tells nobody.
--
-- Replaced: none. Read and left as they are: private.account_key_ok, private.email_suppressed,
-- private.email_site_owner, public.users (which accounts are the site owner's), public._caller_key,
-- public._is_admin_key. Written outside its own table: public.notifications, one notice per request.
--
-- No account is kept with a request, so an account erasure has nothing to clear here. If someone asks
-- for theirs to be removed (the privacy page says to email), clear the row by hand.
--
-- Additive: written without the three SQL keywords that take rows or objects away and without a
-- backslash. Safe to run again. The app works before this file: the route finds no function, answers
-- that it could not send, and the form offers the same details as an email.
-- Test: scripts/sql-tests/corporate_requests.check.mjs (PGlite).

-- ── 1. The requests ────────────────────────────────────────

create table if not exists private.corporate_requests (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique check (ref ~ '^CT-[0-9A-F]{6}$'),
  company text not null check (char_length(company) between 2 and 80),
  name text not null check (char_length(name) between 2 and 60),
  email text not null check (char_length(email) between 6 and 120),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  whatsapp boolean not null default true,
  city text not null check (char_length(city) between 2 and 40),
  area text check (area is null or char_length(area) between 1 and 60),
  sport text not null check (sport in ('cricket', 'box-cricket', 'football', 'badminton', 'pickleball', 'tennis', 'basketball', 'volleyball', 'other')),
  kind text not null check (kind in ('match', 'tournament', 'regular')),
  day date not null,
  flexible boolean not null default false,
  start_time text check (start_time is null or start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  hours numeric(3, 1) not null check (hours between 1 and 12),
  players integer not null check (players between 2 and 500),
  grounds integer not null check (grounds between 1 and 10),
  budget text check (budget is null or char_length(budget) between 1 and 80),
  needs text[] not null default '{}' check (cardinality(needs) <= 12),
  note text check (note is null or char_length(note) between 1 and 500),
  status text not null default 'new' check (status in ('new', 'working', 'done', 'declined')),
  handled_at timestamptz,
  team_mailed_at timestamptz,
  them_mailed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists corporate_requests_created_idx on private.corporate_requests (created_at desc);
create index if not exists corporate_requests_email_idx on private.corporate_requests (email, created_at desc);

alter table private.corporate_requests enable row level security;
revoke all on private.corporate_requests from public, anon, authenticated;
comment on table private.corporate_requests is 'Turf requests for corporate matches, sent from /corporate-turf-booking: what the sender typed (their office, name, email and number among it), where the team stands with it and when the two emails went. No account, network address or device tag. Written only by public.corporate_request_add, corporate_request_mailed and admin_corporate_request_set.';

-- ── 2. One line of free text ───────────────────────────────

create or replace function private.corporate_text_ok(p_text text, p_min integer, p_max integer)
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
     and p_text !~* '(https?:|www[.]|://)'
$$;

revoke all on function private.corporate_text_ok(text, integer, integer) from public, anon, authenticated;

-- ── 3. A request comes in ──────────────────────────────────

create or replace function public.corporate_request_add(p_key text, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Kept for one address, for one number, and for everyone, in one India day.
  max_email_day constant integer := 3;
  max_phone_day constant integer := 3;
  max_day constant integer := 200;
  -- Notifications to the site owner in one India day.
  max_notices_day constant integer := 10;
  -- The same email, day, sport and city again within this many minutes is the same request.
  same_minutes constant integer := 10;
  -- The day asked for: from today to this many days on (a day of slack either side for the clock).
  days_ahead constant integer := 180;
  v_sports constant text[] := array['cricket', 'box-cricket', 'football', 'badminton', 'pickleball', 'tennis', 'basketball', 'volleyball', 'other'];
  v_needs_all constant text[] := array['floodlights', 'parking', 'washrooms', 'changing', 'water', 'equipment', 'umpire', 'scorer', 'food', 'seating', 'covered', 'invoice'];
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_t_today timestamptz := ((now() at time zone 'Asia/Kolkata')::date)::timestamp at time zone 'Asia/Kolkata';
  v_company text; v_name text; v_email text; v_phone text; v_city text; v_area text; v_sport text; v_kind text;
  v_start text; v_budget text; v_note text;
  v_day date; v_hours numeric; v_players integer; v_grounds integer;
  v_whatsapp boolean; v_flexible boolean;
  v_needs text[];
  v_id uuid; v_ref text; v_try integer := 0;
  x private.corporate_requests;
begin
  -- Anything but a plain yes is refused (a key check that answers null is no yes).
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    return jsonb_build_object('r', 'bad');
  end if;
  -- Read as the shapes the route sends; anything that is not those shapes is no request.
  begin
    if jsonb_typeof(p_data -> 'whatsapp') is distinct from 'boolean'
       or jsonb_typeof(p_data -> 'flexible') is distinct from 'boolean'
       or jsonb_typeof(p_data -> 'hours') is distinct from 'number'
       or jsonb_typeof(p_data -> 'players') is distinct from 'number'
       or jsonb_typeof(p_data -> 'grounds') is distinct from 'number'
       or jsonb_typeof(p_data -> 'needs') is distinct from 'array'
       or jsonb_array_length(p_data -> 'needs') > 12
       or coalesce(p_data ->> 'date', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or exists (select 1 from jsonb_array_elements(p_data -> 'needs') n where jsonb_typeof(n) <> 'string') then
      return jsonb_build_object('r', 'bad');
    end if;
    v_company := p_data ->> 'company';
    v_name := p_data ->> 'name';
    v_email := p_data ->> 'email';
    v_phone := p_data ->> 'phone';
    v_city := p_data ->> 'city';
    v_area := p_data ->> 'area';
    v_sport := p_data ->> 'sport';
    v_kind := p_data ->> 'kind';
    v_start := p_data ->> 'start';
    v_budget := p_data ->> 'budget';
    v_note := p_data ->> 'note';
    v_whatsapp := (p_data ->> 'whatsapp')::boolean;
    v_flexible := (p_data ->> 'flexible')::boolean;
    v_hours := (p_data ->> 'hours')::numeric;
    if (p_data ->> 'players') !~ '^[0-9]{1,3}$' or (p_data ->> 'grounds') !~ '^[0-9]{1,2}$' then
      return jsonb_build_object('r', 'bad');
    end if;
    v_players := (p_data ->> 'players')::integer;
    v_grounds := (p_data ->> 'grounds')::integer;
    v_day := (p_data ->> 'date')::date;
    select coalesce(array_agg(n order by o), '{}') into v_needs from jsonb_array_elements_text(p_data -> 'needs') with ordinality as t(n, o);
  exception when others then
    return jsonb_build_object('r', 'bad');
  end;
  if not private.corporate_text_ok(v_company, 2, 80)
     or not private.corporate_text_ok(v_name, 2, 60)
     or not private.corporate_text_ok(v_city, 2, 40)
     or (v_area is not null and not private.corporate_text_ok(v_area, 1, 60))
     or (v_budget is not null and not private.corporate_text_ok(v_budget, 1, 80))
     or (v_note is not null and not private.corporate_text_ok(v_note, 1, 500))
     or v_email is null or char_length(v_email) > 120
     or v_email !~ '^[a-z0-9._%+-]{1,64}@[a-z0-9-]+([.][a-z0-9-]+)+$'
     or position('..' in v_email) > 0
     or v_phone is null or v_phone !~ '^[6-9][0-9]{9}$'
     or v_sport is null or not (v_sport = any (v_sports))
     or v_kind is null or v_kind not in ('match', 'tournament', 'regular')
     or (v_start is not null and v_start !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
     or v_hours is null or v_hours < 1 or v_hours > 12 or (v_hours * 2) <> floor(v_hours * 2)
     or v_players < 2 or v_players > 500
     or v_grounds < 1 or v_grounds > 10
     or v_day < v_today - 1 or v_day > v_today + days_ahead + 1
     or not (v_needs <@ v_needs_all)
     or (select count(distinct n) from unnest(v_needs) n) <> cardinality(v_needs) then
    return jsonb_build_object('r', 'bad');
  end if;
  -- The same request again, moments later (a double tap, a retry): kept once, and no second email.
  select * into x from private.corporate_requests r
   where r.email = v_email and r.day = v_day and r.sport = v_sport and lower(r.city) = lower(v_city)
     and r.created_at > now() - make_interval(mins => same_minutes)
   order by r.created_at desc limit 1;
  if found then
    return jsonb_build_object('r', 'ok', 'again', true, 'id', x.id, 'ref', x.ref);
  end if;
  if (select count(*) from private.corporate_requests r where r.email = v_email and r.created_at >= v_t_today) >= max_email_day
     or (select count(*) from private.corporate_requests r where r.phone = v_phone and r.created_at >= v_t_today) >= max_phone_day
     or (select count(*) from private.corporate_requests r where r.created_at >= v_t_today) >= max_day then
    return jsonb_build_object('r', 'capped');
  end if;
  -- A reference to quote: CT- and six characters nobody else has.
  loop
    v_try := v_try + 1;
    v_ref := 'CT-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from private.corporate_requests r where r.ref = v_ref);
    if v_try >= 8 then
      return jsonb_build_object('r', 'unavailable');
    end if;
  end loop;
  insert into private.corporate_requests (ref, company, name, email, phone, whatsapp, city, area, sport, kind, day, flexible, start_time, hours, players, grounds, budget, needs, note)
  values (v_ref, v_company, v_name, v_email, v_phone, v_whatsapp, v_city, v_area, v_sport, v_kind, v_day, v_flexible, v_start, v_hours, v_players, v_grounds, v_budget, v_needs, v_note)
  returning id into v_id;
  -- The team hears of it in the app too. Never fails the request.
  begin
    if (select count(*) from public.notifications n where n.type = 'corporate_request_new' and n.created_at >= v_t_today) < max_notices_day then
      insert into public.notifications (user_id, type, title, message, metadata, is_read)
      select o.id,
             'corporate_request_new',
             'A corporate turf request came in',
             v_company || ', ' || v_city || '. See it in Admin, under Corporate requests.',
             jsonb_build_object('kind', 'corporate_request'),
             false
        from (select u.id from public.users u
               where (u.email is not null or u.phone is not null) and private.email_site_owner(u.id)
               order by u.id
               limit 3) o;
    end if;
  exception when others then
    raise warning 'corporate_request_add: the notice was not written (%)', sqlstate;
  end;
  return jsonb_build_object('r', 'ok', 'id', v_id, 'ref', v_ref, 'mail', private.email_suppressed(v_email) is not true);
end;
$$;

revoke all on function public.corporate_request_add(text, jsonb) from public, anon, authenticated;
grant execute on function public.corporate_request_add(text, jsonb) to anon;
comment on function public.corporate_request_add(text, jsonb) is 'Server key only: keeps a turf request for a corporate match sent from /corporate-turf-booking for the team to work on by hand. Checks every field again, keeps a repeat within ten minutes once, caps an address, a number and a day, and tells the site owner in the app. Nothing is reserved or listed by it.';

-- ── 4. Which emails went ───────────────────────────────────

create or replace function public.corporate_request_mailed(p_key text, p_id uuid, p_team boolean, p_them boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  update private.corporate_requests r
     set team_mailed_at = case when p_team is true then coalesce(r.team_mailed_at, now()) else r.team_mailed_at end,
         them_mailed_at = case when p_them is true then coalesce(r.them_mailed_at, now()) else r.them_mailed_at end
   where r.id = p_id;
  if not found then
    return jsonb_build_object('r', 'none');
  end if;
  return jsonb_build_object('r', 'ok');
end;
$$;

revoke all on function public.corporate_request_mailed(text, uuid, boolean, boolean) from public, anon, authenticated;
grant execute on function public.corporate_request_mailed(text, uuid, boolean, boolean) to anon;
comment on function public.corporate_request_mailed(text, uuid, boolean, boolean) is 'Server key only: notes that the team''s email and, or, the sender''s confirmation for a corporate turf request went. Each is noted once.';

-- ── 5. The site owner's list ───────────────────────────────

create or replace function public.admin_corporate_requests(p_token text, p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  k text := public._caller_key(p_token);
  v_limit integer := least(greatest(coalesce(p_limit, 100), 1), 200);
begin
  if k is null or not coalesce(public._is_admin_key(k), false) then
    return jsonb_build_object('error', 'forbidden');
  end if;
  return jsonb_build_object(
    'r', 'ok',
    'waiting', (select count(*) from private.corporate_requests r where r.status = 'new'),
    'total', (select count(*) from private.corporate_requests),
    'list', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id, 'ref', q.ref, 'status', q.status,
               'at', floor(extract(epoch from q.created_at) * 1000),
               'company', q.company, 'name', q.name, 'email', q.email, 'phone', q.phone, 'whatsapp', q.whatsapp,
               'city', q.city, 'area', q.area, 'sport', q.sport, 'kind', q.kind,
               'date', to_char(q.day, 'YYYY-MM-DD'), 'flexible', q.flexible, 'start', q.start_time,
               'hours', q.hours, 'players', q.players, 'grounds', q.grounds,
               'budget', q.budget, 'needs', to_jsonb(q.needs), 'note', q.note,
               'team_mailed', q.team_mailed_at is not null, 'them_mailed', q.them_mailed_at is not null)
             order by (q.status = 'new') desc, q.created_at desc)
        from (select * from private.corporate_requests r
               order by (r.status = 'new') desc, r.created_at desc
               limit v_limit) q), '[]'::jsonb));
end;
$$;

revoke all on function public.admin_corporate_requests(text, integer) from public, anon, authenticated;
grant execute on function public.admin_corporate_requests(text, integer) to anon, authenticated;
comment on function public.admin_corporate_requests(text, integer) is 'Site owner only: the turf requests for corporate matches, the new ones first, 200 at most, with how many wait and how many there are.';

create or replace function public.admin_corporate_request_set(p_token text, p_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text := public._caller_key(p_token);
begin
  if k is null or not coalesce(public._is_admin_key(k), false) then
    return jsonb_build_object('error', 'forbidden');
  end if;
  if p_id is null or p_status is null or p_status not in ('new', 'working', 'done', 'declined') then
    return jsonb_build_object('r', 'bad');
  end if;
  update private.corporate_requests r
     set status = p_status, handled_at = case when p_status = 'new' then null else now() end
   where r.id = p_id;
  if not found then
    return jsonb_build_object('r', 'none');
  end if;
  return jsonb_build_object('r', 'ok');
end;
$$;

revoke all on function public.admin_corporate_request_set(text, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_corporate_request_set(text, uuid, text) to anon, authenticated;
comment on function public.admin_corporate_request_set(text, uuid, text) is 'Site owner only: marks a corporate turf request new, working, done or declined. A note for the team; it tells nobody and changes nothing else.';
