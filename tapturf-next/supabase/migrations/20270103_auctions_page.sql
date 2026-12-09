-- The Auctions page: a list of player auctions anyone can browse, and Public or Private for each one
-- (the site owner, 10 Dec 2026: "Can you add an auction page where we have auctions like the live scorers").
--
-- Until this file an auction was listed nowhere: it opened by its link only, and the privacy page said so.
-- TapTurf's Live page (20261203_live_page.sql) is the model: what its host keeps public is listed for
-- anyone to find, and the host can make it private.
--
-- The rule.
--   An auction is listed when its organiser chose Public, or chose nothing and it was set up after the
--   Auctions page went up (the moment this file first ran, kept in private.auction_listed_since).
--   An auction set up before that, whose organiser has chosen nothing, is NOT listed: its organiser and
--   the players who registered were told it is listed nowhere. Its organiser can make it public.
--   Only an auction kept with an account, and never one taken down. The list says an auction's name,
--   where it stands, how many teams and players it has and how many are sold, the day its organiser gave,
--   its logo's version, and who organises it (below). Never a player's or an owner's name, never a secret
--   or a team's bidding link. Everything else is on the auction's own page, which opens as it always did.
--
-- Who organises it (the site owner, 10 Dec 2026: "in the auction page show who is the organiser of auction
-- as well"). Named only for an auction that is public by the rule above, and only while the account it is
-- kept with has a public profile right now (public.usernames.taggable, asked on every read), exactly as a
-- tournament names who started it (20261123_tournament_host.sql): what /u/<username> already shows, never an
-- account id, a number or an email. A private auction, and one from before the page whose organiser chose
-- nothing, names nobody, so nothing changes for an auction set up before this file.
--
-- New.
--   private.auction_listed (code, listed, set_at): one row per auction whose organiser chose. Row level
--     security on, no policy, no grant.
--   private.auction_listed_since (one, at): one row, written the first time this file runs: when the
--     Auctions page went up. Row level security on, no policy, no grant.
--   private.auction_is_listed(p_code): boolean. The rule above for one auction.
--   public.auction_listed_set(p_key, p_code, p_secret, p_listed): jsonb
--     The live write key (private.live_key_ok), else {r: unavailable}. The organiser's secret
--     (private.auction_secret_ok), else {r: forbidden}; {r: gone} for none or one taken down; {r: bad} for
--     no choice. {r: ok, listed}. It is no change to the auction itself: its rev and last change stay.
--   public.auction_listed_get(p_key, p_code, p_secret): jsonb
--     The same checks. {r: ok, listed, chosen}: whether it is listed as it stands, and whether its
--     organiser ever chose.
--   public.auction_browse(p_key): jsonb
--     The live write key, else {r: unavailable}. {r: ok, live, soon, done}, 24 of each at most:
--       live  being run: live and not paused, or live and paused with a change in the last 3 hours;
--             the one changed last first.
--       soon  being set up with a day given, from today (India) to 90 days on; the soonest first.
--       done  finished in the last 14 days; the latest first.
--     Each {code, name, status, paused, teams, players, sold, at, updated, logo, host}: at is the
--     organiser's own day as kept ("2026-12-13" or "2026-12-13T18:30", India's clock) or null; updated is
--     server ms; logo is the auction's logo version (private.event_logos, where that table is there), 0 for
--     none; host is who organises it, {u, name, photo, verified, m, n}, or null for nobody to name.
--   private.auction_host_of(p_code): jsonb. Who organises a public auction, as their public profile shows
--     them (username, name, photo, verified tick, best medal and medal count), or null.
--   public.auction_host(p_key, p_code): jsonb
--     The live write key, else {r: unavailable}. The same answer for one auction: its own page asks it.
--
-- Read and left as they are: private.auctions, private.auction_teams, private.auction_players,
-- private.event_logos, private.auction_secret_ok, private.live_key_ok, private.auction_ms, public.usernames,
-- public.users, private.user_verified, private.player_badges. No function, table, policy, index or job
-- from before is changed.
--
-- To take one auction off the list by hand (its organiser can put it back):
--   insert into private.auction_listed (code, listed) values ('<code>', false)
--   on conflict (code) do update set listed = false, set_at = now();
--
-- Nothing about a person is kept, and what is read of one is what their public profile shows. Additive: written without the three SQL keywords that take
-- rows or objects away and without a backslash. Safe to run again (the day the page went up is kept
-- from the first run). The app works before this file: the page lists nothing and the choice is not
-- offered.
-- Test: scripts/sql-tests/auctions_page.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
begin
  if to_regclass('private.auctions') is null or to_regclass('private.auction_teams') is null or to_regclass('private.auction_players') is null
     or to_regprocedure('private.auction_secret_ok(bytea[], text)') is null
     or to_regprocedure('private.live_key_ok(text)') is null
     or to_regprocedure('private.auction_ms(timestamptz)') is null then
    raise exception 'auctions_page needs 20261216_auctions.sql first';
  end if;
  if to_regclass('public.usernames') is null or to_regclass('public.users') is null or to_regclass('private.player_badges') is null
     or to_regprocedure('private.user_verified(uuid)') is null then
    raise exception 'auctions_page needs the usernames, the verified tick and 20261121_player_badges.sql first';
  end if;
end;
$$;

-- ── 1. The choice, and when the page went up ───────────────────────────

create table if not exists private.auction_listed (
  code text primary key references private.auctions (code),
  listed boolean not null,
  set_at timestamptz not null default now()
);
alter table private.auction_listed enable row level security;
revoke all on private.auction_listed from public, anon, authenticated;
comment on table private.auction_listed is 'Public or Private for an auction, once its organiser chose (public.auction_listed_set). No row: public when it was set up after the Auctions page went up (private.auction_listed_since), else not listed.';

create table if not exists private.auction_listed_since (
  one boolean primary key default true check (one),
  at timestamptz not null default now()
);
alter table private.auction_listed_since enable row level security;
revoke all on private.auction_listed_since from public, anon, authenticated;
comment on table private.auction_listed_since is 'One row: when the Auctions page went up (the first run of 20270103_auctions_page.sql). An auction set up before then is listed only once its organiser chooses Public.';
insert into private.auction_listed_since (one) values (true) on conflict (one) do nothing;

-- Is this auction on the Auctions page as it stands? Says nothing of its status or its account: the list checks those.
create or replace function private.auction_is_listed(p_code text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
           (select l.listed from private.auction_listed l where l.code = a.code),
           a.created_at >= (select s.at from private.auction_listed_since s),
           false)
    from private.auctions a
   where a.code = p_code;
$$;

-- Who organises this auction, as their public profile shows them: only for an auction that is public and
-- not taken down, and only while that account's profile is public right now. null for anything else.
create or replace function private.auction_host_of(p_code text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
           'u', n.username,
           'name', u.name,
           'photo', u.profile_image_url,
           'verified', private.user_verified(u.id),
           'm', b.medal,
           'n', coalesce(b.medals, 0))
    from private.auctions a
    -- Only an organiser whose profile is public right now: the switch is asked on every call.
    join public.usernames n on n.user_id = a.user_id and n.taggable
    join public.users u on u.id = n.user_id
    -- A row that says no medal now has medal null and medals 0 (the table's own check).
    left join private.player_badges b on b.user_id = n.user_id
   where a.code = p_code
     and a.status in ('setup', 'live', 'done')
     and nullif(btrim(u.name), '') is not null
     and private.auction_is_listed(a.code);
$$;

create or replace function public.auction_host(p_key text, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' then
    return null;
  end if;
  return private.auction_host_of(p_code);
end;
$$;

-- ── 2. The organiser's choice ──────────────────────────────────────────

create or replace function public.auction_listed_set(p_key text, p_code text, p_secret text, p_listed boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.auctions%rowtype;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_listed is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into a from private.auctions where code = p_code;
  if a.code is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not private.auction_secret_ok(a.secret_hashes, p_secret) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  insert into private.auction_listed (code, listed) values (p_code, p_listed)
  on conflict (code) do update set listed = excluded.listed, set_at = now();
  return jsonb_build_object('r', 'ok', 'listed', p_listed);
end;
$$;

create or replace function public.auction_listed_get(p_key text, p_code text, p_secret text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a private.auctions%rowtype;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into a from private.auctions where code = p_code;
  if a.code is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not private.auction_secret_ok(a.secret_hashes, p_secret) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  return jsonb_build_object(
    'r', 'ok',
    'listed', coalesce(private.auction_is_listed(p_code), false),
    'chosen', exists (select 1 from private.auction_listed l where l.code = p_code));
end;
$$;

-- ── 3. The page's list ─────────────────────────────────────────────────

create or replace function public.auction_browse(p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_logos jsonb := '{}'::jsonb;
  v_today text := to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD');
  v_until text := to_char((now() at time zone 'Asia/Kolkata')::date + 90, 'YYYY-MM-DD');
  v_live jsonb;
  v_soon jsonb;
  v_done jsonb;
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

  with pub as (
    select a.code, a.name, a.status, a.paused, a.updated_at,
           case when (a.settings ->> 'at') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}(T[0-9]{2}:[0-9]{2})?$' then a.settings ->> 'at' end as at
      from private.auctions a
     where a.status in ('setup', 'live', 'done')
       and a.user_id is not null
       and private.auction_is_listed(a.code)
  ), picked as (
    (select 'live' as list, p.*, row_number() over (order by p.updated_at desc, p.code) as n
       from pub p
      where p.status = 'live' and (not p.paused or p.updated_at > now() - interval '3 hours')
      order by p.updated_at desc, p.code
      limit 24)
    union all
    (select 'soon' as list, p.*, row_number() over (order by p.at, p.code) as n
       from pub p
      where p.status = 'setup' and p.at is not null and left(p.at, 10) >= v_today and left(p.at, 10) <= v_until
      order by p.at, p.code
      limit 24)
    union all
    (select 'done' as list, p.*, row_number() over (order by p.updated_at desc, p.code) as n
       from pub p
      where p.status = 'done' and p.updated_at > now() - interval '14 days'
      order by p.updated_at desc, p.code
      limit 24)
  ), cards as (
    select k.list, k.n,
           jsonb_build_object(
             'code', k.code,
             'name', k.name,
             'status', k.status,
             'paused', k.paused,
             'teams', (select count(*) from private.auction_teams t where t.code = k.code and not t.removed),
             'players', (select count(*) from private.auction_players x where x.code = k.code and x.status in ('upcoming', 'sold', 'unsold')),
             'sold', (select count(*) from private.auction_players x where x.code = k.code and x.status = 'sold'),
             'at', k.at,
             'updated', private.auction_ms(k.updated_at),
             'logo', coalesce((v_logos ->> k.code)::integer, 0),
             'host', private.auction_host_of(k.code)) as card
      from picked k
  )
  select coalesce(jsonb_agg(c.card order by c.n) filter (where c.list = 'live'), '[]'::jsonb),
         coalesce(jsonb_agg(c.card order by c.n) filter (where c.list = 'soon'), '[]'::jsonb),
         coalesce(jsonb_agg(c.card order by c.n) filter (where c.list = 'done'), '[]'::jsonb)
    into v_live, v_soon, v_done
    from cards c;

  return jsonb_build_object('r', 'ok', 'live', v_live, 'soon', v_soon, 'done', v_done);
end;
$$;

revoke all on function private.auction_is_listed(text) from public, anon, authenticated;
revoke all on function private.auction_host_of(text) from public, anon, authenticated;
revoke all on function public.auction_host(text, text) from public;
grant execute on function public.auction_host(text, text) to anon, authenticated;
revoke all on function public.auction_listed_set(text, text, text, boolean) from public;
revoke all on function public.auction_listed_get(text, text, text) from public;
revoke all on function public.auction_browse(text) from public;
grant execute on function public.auction_listed_set(text, text, text, boolean) to anon, authenticated;
grant execute on function public.auction_listed_get(text, text, text) to anon, authenticated;
grant execute on function public.auction_browse(text) to anon, authenticated;

comment on function public.auction_browse(text) is 'The Auctions page: public auctions being run, coming up with a day given, and finished in the last 14 days. Only ones kept with an account and listed (private.auction_is_listed). Who organises one only while their profile is public (private.auction_host_of). Never a name of a player or an owner.';
comment on function public.auction_host(text, text) is 'Live write key only: who organises this auction, as their public profile shows them, only for a public auction and only while that account has a public profile right now. null for anything else. Never an account id, a number or an email.';
