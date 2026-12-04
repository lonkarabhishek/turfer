-- Live player auctions: /auction/<code>.
--
-- The site owner asked (4 Dec 2026) for a real auction room for local
-- cricket tournaments: an organiser sets up teams with a purse each and a
-- list of players, then runs the auction live. Bids come from the
-- auctioneer's desk (a room with paddles) or from team owners' phones
-- (their own secret links); a projector page and a spectator page follow
-- along. lib/auction/types.ts has the whole flow.
--
-- Trust, as for live tournaments (20261102_live_tournaments.sql): only the
-- Next routes call these functions, and each refuses a call without the
-- server's live write key (private.live_key_ok). The routes mint the codes
-- (lib/auction/codes.ts). Three roles, all decided here:
--   the organiser   a secret their browser made, kept only as its sha256
--                   (and their account, which can add a secret for another
--                   of its devices: public.auction_claim);
--   a team's owner  that team's own link token, made here, which lets its
--                   holder bid for that one team and nothing else;
--   everyone else   reads public.auction_get: never a secret, a token, a
--                   network hash, an account, or a player still waiting
--                   for the organiser's yes.
--
-- The database is the one authority on the auction's state. Every change
-- to an auction takes that auction's row lock first, so two bids sent at
-- the same moment are decided one after the other: the first stands, the
-- second is checked against it (and is refused as too low). A bid is
-- refused when the lot is closed, the auction is paused, the amount is
-- under the next step, the team already leads, its squad is full, or the
-- amount is more than its purse can spend while still filling its minimum
-- squad at the base price. A player is one row with one team: sold once.
-- Nothing is ever taken away: an undo marks the event it reverses, and the
-- whole trail stays in private.auction_events with its times.
--
-- What is stored: what the organiser typed (the auction's, teams' and
-- players' names, owners' names, prices, small pictures), what a player
-- typed on the registration link (name, role, a few numbers, a note and a
-- small picture, shown to nobody until the organiser approves), the bids
-- and results, and the account the organiser was signed in with (never
-- served to anyone but them). A one-way hash of the network is kept for
-- the create and registration limits and cleared once it is 47 hours old:
-- by an hourly job (auction-hashes-clear, made where pg_cron is there), and
-- by every create and registration besides.
--
-- Limits: new auctions 5 an hour and 20 a day per network, 60 an hour
-- site-wide; 16 teams, 500 players, 300 waiting registrations, 40 of them
-- per network a day per auction (a whole club signing up on one ground's
-- Wi-Fi), 40000 changes per auction; a picture is 60 KB at most.
--
-- The app works before this file is applied: the routes find no function
-- (PGRST202) and the auction pages say it is not ready yet.
--
-- Additive: new tables in the private schema and new functions; no
-- existing table, function or job is touched. Written without the
-- destructive SQL keywords. Safe to run again. Check:
-- scripts/sql-tests/auctions.check.mjs.

-- ── Checks the tables use ─────────────────────────────────────────────

-- The bid steps: [{upTo, by}], 1 to 6 of them, each upTo above the one before and the last one null.
create or replace function private.auction_steps_ok(j jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  s jsonb;
  v_n integer;
  v_i integer := 0;
  v_last bigint := 0;
begin
  if j is null or jsonb_typeof(j) <> 'array' then
    return false;
  end if;
  v_n := jsonb_array_length(j);
  if v_n < 1 or v_n > 6 then
    return false;
  end if;
  for s in select value from jsonb_array_elements(j) loop
    v_i := v_i + 1;
    if jsonb_typeof(s) <> 'object' or jsonb_typeof(s -> 'by') is distinct from 'number'
       or (s ->> 'by') !~ '^[0-9]{1,11}$' or (s ->> 'by')::bigint < 1 or (s ->> 'by')::bigint > 10000000000 then
      return false;
    end if;
    if v_i = v_n then
      if jsonb_typeof(s -> 'upTo') is distinct from 'null' then
        return false;
      end if;
    else
      if jsonb_typeof(s -> 'upTo') is distinct from 'number' or (s ->> 'upTo') !~ '^[0-9]{1,11}$'
         or (s ->> 'upTo')::bigint <= v_last or (s ->> 'upTo')::bigint > 10000000000 then
        return false;
      end if;
      v_last := (s ->> 'upTo')::bigint;
    end if;
  end loop;
  return true;
exception when others then
  return false;
end;
$$;

-- The settings, each within limits (lib/auction/types.ts Settings).
create or replace function private.auction_settings_ok(j jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if j is null or jsonb_typeof(j) <> 'object' or octet_length(j::text) > 2000 then
    return false;
  end if;
  if jsonb_typeof(j -> 'purse') is distinct from 'number' or (j ->> 'purse') !~ '^[0-9]{1,11}$'
     or (j ->> 'purse')::bigint < 1 or (j ->> 'purse')::bigint > 10000000000 then
    return false;
  end if;
  if jsonb_typeof(j -> 'basePrice') is distinct from 'number' or (j ->> 'basePrice') !~ '^[0-9]{1,11}$'
     or (j ->> 'basePrice')::bigint < 1 or (j ->> 'basePrice')::bigint > (j ->> 'purse')::bigint then
    return false;
  end if;
  if jsonb_typeof(j -> 'minSquad') is distinct from 'number' or (j ->> 'minSquad') !~ '^[0-9]{1,2}$'
     or jsonb_typeof(j -> 'maxSquad') is distinct from 'number' or (j ->> 'maxSquad') !~ '^[0-9]{1,2}$' then
    return false;
  end if;
  if (j ->> 'minSquad')::integer < 1 or (j ->> 'maxSquad')::integer > 40 or (j ->> 'minSquad')::integer > (j ->> 'maxSquad')::integer then
    return false;
  end if;
  if jsonb_typeof(j -> 'timer') is distinct from 'number' or (j ->> 'timer') !~ '^[0-9]{1,3}$'
     or (j ->> 'timer')::integer < 5 or (j ->> 'timer')::integer > 300
     or jsonb_typeof(j -> 'bidTimer') is distinct from 'number' or (j ->> 'bidTimer') !~ '^[0-9]{1,3}$'
     or (j ->> 'bidTimer')::integer < 5 or (j ->> 'bidTimer')::integer > 300 then
    return false;
  end if;
  if not private.auction_steps_ok(j -> 'steps') then
    return false;
  end if;
  return coalesce(
    (j ->> 'mode') in ('room', 'online')
    and jsonb_typeof(j -> 'autoSell') = 'boolean'
    and (j ->> 'autoNext') in ('off', 'order', 'random')
    and (j ->> 'unit') in ('rupees', 'points')
    and jsonb_typeof(j -> 'registration') = 'boolean'
    and (jsonb_typeof(j -> 'tournament') = 'null' or (j ->> 'tournament') ~ '^[a-z0-9]{12}$'),
    false);
exception when others then
  return false;
end;
$$;

-- A player's optional numbers: matches, runs, wickets (whole, up to 99999) and a short note.
create or replace function private.auction_stats_ok(j jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(j) = 'object' and octet_length(j::text) <= 400
    and (j -> 'matches' is null or (jsonb_typeof(j -> 'matches') = 'number' and (j ->> 'matches') ~ '^[0-9]{1,5}$'))
    and (j -> 'runs' is null or (jsonb_typeof(j -> 'runs') = 'number' and (j ->> 'runs') ~ '^[0-9]{1,5}$'))
    and (j -> 'wickets' is null or (jsonb_typeof(j -> 'wickets') = 'number' and (j ->> 'wickets') ~ '^[0-9]{1,5}$'))
    and (j -> 'note' is null or (jsonb_typeof(j -> 'note') = 'string' and char_length(j ->> 'note') between 1 and 80 and (j ->> 'note') !~ '[[:cntrl:]]')),
    false);
$$;

revoke all on function private.auction_steps_ok(jsonb) from public, anon, authenticated;
revoke all on function private.auction_settings_ok(jsonb) from public, anon, authenticated;
revoke all on function private.auction_stats_ok(jsonb) from public, anon, authenticated;

-- ── Tables ────────────────────────────────────────────────────────────

create table if not exists private.auctions (
  code text primary key check (code ~ '^[a-z0-9]{12}$'),
  -- sha256 of each secret that may run it: the organiser's browser, and any device their account added.
  secret_hashes bytea[] not null check (cardinality(secret_hashes) between 1 and 10),
  name text not null check (char_length(name) between 1 and 60 and name !~ '[[:cntrl:]]'),
  settings jsonb not null check (private.auction_settings_ok(settings)),
  status text not null default 'setup' check (status in ('setup', 'live', 'done', 'removed')),
  paused boolean not null default false,
  -- The account it is kept with. No foreign key, like the other private per-user tables.
  user_id uuid,
  -- sha256 of the live write key and the organiser's network, for the create limits; cleared after 47 hours.
  ip_hash text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{32}$'),
  rev bigint not null default 1,
  writes integer not null default 0,
  -- Lots opened so far, and the one on the block now: its number, player, highest bid and that bid's team.
  lots integer not null default 0,
  lot_no integer,
  lot_player integer,
  lot_bid bigint,
  lot_team smallint,
  -- When the lot's clock runs out; while paused, the milliseconds it had left.
  lot_ends_at timestamptz,
  lot_left_ms integer,
  lot_opened_at timestamptz,
  -- With "next player by itself" on: when the next lot opens.
  next_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((lot_player is null) = (lot_no is null)),
  check ((lot_bid is null) = (lot_team is null)),
  check (lot_player is not null or (lot_bid is null and lot_ends_at is null and lot_left_ms is null))
);
alter table private.auctions enable row level security;
revoke all on private.auctions from public, anon, authenticated;
create index if not exists auctions_created_idx on private.auctions (created_at);
create index if not exists auctions_ip_created_idx on private.auctions (ip_hash, created_at) where ip_hash is not null;
create index if not exists auctions_user_idx on private.auctions (user_id) where user_id is not null;

create table if not exists private.auction_teams (
  code text not null references private.auctions (code),
  id smallint not null check (id between 1 and 16),
  name text not null check (char_length(name) between 1 and 30 and name !~ '[[:cntrl:]]'),
  short text check (short is null or short ~ '^[A-Z0-9]{1,4}$'),
  color text not null default '#00a699' check (color ~ '^#[0-9a-f]{6}$'),
  owner text check (owner is null or (char_length(owner) between 1 and 40 and owner !~ '[[:cntrl:]]')),
  purse bigint not null check (purse between 0 and 10000000000),
  -- The owner's link: whoever holds it bids for this team.
  token text not null check (token ~ '^[0-9a-f]{32}$'),
  removed boolean not null default false,
  logo_v integer not null default 0,
  primary key (code, id)
);
alter table private.auction_teams enable row level security;
revoke all on private.auction_teams from public, anon, authenticated;
create unique index if not exists auction_teams_name_idx on private.auction_teams (code, lower(name)) where not removed;
create unique index if not exists auction_teams_token_idx on private.auction_teams (token);

create table if not exists private.auction_players (
  code text not null references private.auctions (code),
  id integer not null check (id between 1 and 5000),
  name text not null check (char_length(name) between 1 and 40 and name !~ '[[:cntrl:]]'),
  role text check (role is null or role in ('bat', 'bowl', 'all', 'wk')),
  set_name text check (set_name is null or (char_length(set_name) between 1 and 24 and set_name !~ '[[:cntrl:]]')),
  base bigint not null check (base between 1 and 10000000000),
  stats jsonb not null default '{}'::jsonb check (private.auction_stats_ok(stats)),
  -- A TapTurf username the organiser picked from the player search (a public profile), or none.
  username text check (username is null or username ~ '^[a-z0-9_]{3,20}$'),
  -- pending and rejected: sent from the registration link, never shown. On the block now is the auction's lot_player.
  status text not null default 'upcoming' check (status in ('pending', 'upcoming', 'sold', 'unsold', 'rejected', 'removed')),
  team smallint,
  price bigint check (price is null or price between 0 and 10000000000),
  retained boolean not null default false,
  photo_v integer not null default 0,
  source text not null default 'organiser' check (source in ('organiser', 'import', 'registered')),
  ip_hash text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{32}$'),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (code, id),
  foreign key (code, team) references private.auction_teams (code, id),
  check ((status = 'sold') = (team is not null and price is not null)),
  check (status = 'sold' or (team is null and price is null)),
  check (not retained or status = 'sold')
);
alter table private.auction_players enable row level security;
revoke all on private.auction_players from public, anon, authenticated;
create index if not exists auction_players_status_idx on private.auction_players (code, status);
create index if not exists auction_players_ip_idx on private.auction_players (created_at) where ip_hash is not null;

-- The whole trail, with times. An undo marks the event it reverses (undone) and adds its own line; nothing is taken away.
create table if not exists private.auction_events (
  id bigint generated always as identity primary key,
  code text not null references private.auctions (code),
  at timestamptz not null default clock_timestamp(),
  k text not null check (k in ('start', 'open', 'bid', 'sold', 'unsold', 'pause', 'resume', 'extend', 'undo', 'retain', 'release', 'back', 'finish', 'again')),
  lot integer,
  player integer,
  team smallint,
  amount bigint,
  who text not null default 'auctioneer' check (who in ('auctioneer', 'owner', 'timer')),
  undone boolean not null default false,
  data jsonb
);
alter table private.auction_events enable row level security;
revoke all on private.auction_events from public, anon, authenticated;
create index if not exists auction_events_code_idx on private.auction_events (code, id);

-- Small pictures: a player's photo (kind p) or a team's logo (kind t).
create table if not exists private.auction_images (
  code text not null references private.auctions (code),
  kind text not null check (kind in ('p', 't')),
  id integer not null,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  data bytea not null check (octet_length(data) between 16 and 60000),
  primary key (code, kind, id)
);
alter table private.auction_images enable row level security;
revoke all on private.auction_images from public, anon, authenticated;

-- ── Small helpers ─────────────────────────────────────────────────────

-- The step that applies at an amount: the first tier the amount is under, else the last.
create or replace function private.auction_step(p_steps jsonb, p_amount bigint)
returns bigint
language plpgsql
immutable
set search_path = ''
as $$
declare
  s jsonb;
  v_by bigint := 1;
begin
  for s in select value from jsonb_array_elements(p_steps) loop
    v_by := (s ->> 'by')::bigint;
    if jsonb_typeof(s -> 'upTo') = 'null' or p_amount < (s ->> 'upTo')::bigint then
      return v_by;
    end if;
  end loop;
  return v_by;
end;
$$;

-- What a team has left: its purse less every player it holds.
create or replace function private.auction_left(p_code text, p_team smallint)
returns bigint
language sql
stable
set search_path = ''
as $$
  select t.purse - coalesce((select sum(p.price) from private.auction_players p where p.code = p_code and p.team = p_team and p.status = 'sold'), 0)
    from private.auction_teams t
   where t.code = p_code and t.id = p_team;
$$;

create or replace function private.auction_squad(p_code text, p_team smallint)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer from private.auction_players p where p.code = p_code and p.team = p_team and p.status = 'sold';
$$;

create or replace function private.auction_ms(p_at timestamptz)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select (extract(epoch from p_at) * 1000)::bigint;
$$;

create or replace function private.auction_secret_ok(p_hashes bytea[], p_secret text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_secret is not null and p_secret ~ '^[0-9a-f]{64}$' and sha256(convert_to(p_secret, 'UTF8')) = any (p_hashes);
$$;

-- One more change: the rev everyone follows.
create or replace function private.auction_touch(p_code text)
returns bigint
language sql
set search_path = ''
as $$
  update private.auctions set rev = rev + 1, writes = writes + 1, updated_at = now() where code = p_code returning rev;
$$;

create or replace function private.auction_note(p_code text, p_k text, p_lot integer, p_player integer, p_team smallint, p_amount bigint, p_who text, p_data jsonb default null)
returns void
language sql
set search_path = ''
as $$
  insert into private.auction_events (code, k, lot, player, team, amount, who, data) values (p_code, p_k, p_lot, p_player, p_team, p_amount, p_who, p_data);
$$;

-- The network hashes are for the create and registration limits only: each is cleared once it is 47 hours old.
create or replace function private.auction_hashes_clear()
returns void
language sql
set search_path = ''
as $$
  update private.auctions set ip_hash = null where ip_hash is not null and created_at < now() - interval '47 hours';
  update private.auction_players set ip_hash = null where ip_hash is not null and created_at < now() - interval '47 hours';
$$;

-- A picture that is no longer shown is not kept either: its bytes are written over (no row is taken away).
create or replace function private.auction_image_blank(p_code text, p_kind text, p_id integer)
returns void
language sql
set search_path = ''
as $$
  update private.auction_images set data = decode(repeat('00', 16), 'hex') where code = p_code and kind = p_kind and id = p_id;
$$;

-- What a team has standing on the lot that is open now: its leading bid, which is as good as spent
-- until the lot closes (and a place in its squad). 0 when it does not lead.
create or replace function private.auction_held(p_code text, p_team smallint)
returns bigint
language sql
stable
set search_path = ''
as $$
  select coalesce((select a.lot_bid from private.auctions a where a.code = p_code and a.lot_player is not null and a.lot_team = p_team), 0);
$$;

-- ── The lot: open, bid, close ─────────────────────────────────────────
-- Each of these expects the caller to hold the auction's row lock.

create or replace function private.auction_open(p_code text, p_player integer, p_who text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  a private.auctions;
  p private.auction_players;
begin
  select * into a from private.auctions where code = p_code for update;
  if a.status <> 'live' then
    return 'closed';
  end if;
  if a.lot_player is not null then
    return 'busy';
  end if;
  select * into p from private.auction_players where code = p_code and id = p_player;
  if p.id is null or p.status not in ('upcoming', 'unsold') then
    return 'bad';
  end if;
  update private.auctions
     set lots = lots + 1, lot_no = lots + 1, lot_player = p_player, lot_bid = null, lot_team = null,
         lot_ends_at = case when paused then null else now() + make_interval(secs => (settings ->> 'timer')::integer) end,
         lot_left_ms = case when paused then (settings ->> 'timer')::integer * 1000 else null end,
         lot_opened_at = now(), next_at = null
   where code = p_code;
  perform private.auction_note(p_code, 'open', a.lots + 1, p_player, null, p.base, p_who, jsonb_build_object('prev', p.status));
  return 'ok';
end;
$$;

-- Why a bid can't stand, or ok. The rules are lib/auction/rules.ts's own (the check compares the two).
create or replace function private.auction_bid_check(p_code text, p_team smallint, p_amount bigint)
returns text
language plpgsql
set search_path = ''
as $$
declare
  a private.auctions;
  v_base bigint;
  v_need bigint;
  v_squad integer;
  v_left bigint;
  v_keep bigint;
begin
  select * into a from private.auctions where code = p_code for update;
  if a.status <> 'live' or a.lot_player is null then
    return 'closed';
  end if;
  if a.paused then
    return 'paused';
  end if;
  if (a.settings ->> 'autoSell')::boolean and a.lot_ends_at is not null and now() >= a.lot_ends_at then
    return 'closed';
  end if;
  if p_team is null or not exists (select 1 from private.auction_teams t where t.code = p_code and t.id = p_team and not t.removed) then
    return 'forbidden';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 10000000000 then
    return 'bad';
  end if;
  if a.lot_team = p_team then
    return 'leader';
  end if;
  if a.lot_bid is null then
    select p.base into v_base from private.auction_players p where p.code = p_code and p.id = a.lot_player;
    v_need := v_base;
  else
    v_need := a.lot_bid + private.auction_step(a.settings -> 'steps', a.lot_bid);
  end if;
  if p_amount < v_need then
    return 'low';
  end if;
  v_squad := private.auction_squad(p_code, p_team);
  if v_squad >= (a.settings ->> 'maxSquad')::integer then
    return 'squad';
  end if;
  v_left := private.auction_left(p_code, p_team);
  -- Kept back: the base price for every place still to fill after this one, up to the minimum squad.
  v_keep := greatest(0, (a.settings ->> 'minSquad')::integer - v_squad - 1) * (a.settings ->> 'basePrice')::bigint;
  if p_amount > v_left - v_keep then
    return 'purse';
  end if;
  return 'ok';
end;
$$;

create or replace function private.auction_bid_put(p_code text, p_team smallint, p_amount bigint, p_who text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  a private.auctions;
  v_why text;
begin
  v_why := private.auction_bid_check(p_code, p_team, p_amount);
  if v_why <> 'ok' then
    return v_why;
  end if;
  select * into a from private.auctions where code = p_code for update;
  update private.auctions
     set lot_bid = p_amount, lot_team = p_team,
         lot_ends_at = now() + make_interval(secs => (settings ->> 'bidTimer')::integer), lot_left_ms = null
   where code = p_code;
  perform private.auction_note(p_code, 'bid', a.lot_no, a.lot_player, p_team, p_amount, p_who);
  return 'ok';
end;
$$;

-- The hammer: sold to the leading team at its bid, or unsold with no bid.
create or replace function private.auction_close(p_code text, p_who text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  a private.auctions;
  v_prev text;
  v_more boolean;
begin
  select * into a from private.auctions where code = p_code for update;
  if a.status <> 'live' or a.lot_player is null then
    return 'closed';
  end if;
  select p.status into v_prev from private.auction_players p where p.code = p_code and p.id = a.lot_player;
  if a.lot_team is not null then
    update private.auction_players
       set status = 'sold', team = a.lot_team, price = a.lot_bid, retained = false, decided_at = now()
     where code = p_code and id = a.lot_player and status in ('upcoming', 'unsold');
    if not found then
      return 'bad';
    end if;
    perform private.auction_note(p_code, 'sold', a.lot_no, a.lot_player, a.lot_team, a.lot_bid, p_who, jsonb_build_object('prev', v_prev));
  else
    update private.auction_players
       set status = 'unsold', decided_at = now()
     where code = p_code and id = a.lot_player and status in ('upcoming', 'unsold');
    if not found then
      return 'bad';
    end if;
    perform private.auction_note(p_code, 'unsold', a.lot_no, a.lot_player, null, null, p_who, jsonb_build_object('prev', v_prev));
  end if;
  v_more := exists (select 1 from private.auction_players p where p.code = p_code and p.status = 'upcoming');
  update private.auctions
     set lot_no = null, lot_player = null, lot_bid = null, lot_team = null, lot_ends_at = null, lot_left_ms = null, lot_opened_at = null,
         next_at = case when (settings ->> 'autoNext') <> 'off' and v_more and not paused then now() + interval '8 seconds' else null end
   where code = p_code;
  return 'ok';
end;
$$;

-- What the clock owes: a lot whose time ran out is closed, and the next one opened, when the auction runs itself.
-- True when something changed.
create or replace function private.auction_settle_locked(p_code text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  a private.auctions;
  v_next integer;
begin
  select * into a from private.auctions where code = p_code for update;
  if a.code is null or a.status <> 'live' or a.paused then
    return false;
  end if;
  if a.lot_player is not null then
    if (a.settings ->> 'autoSell')::boolean and a.lot_ends_at is not null and now() >= a.lot_ends_at then
      return private.auction_close(p_code, 'timer') = 'ok';
    end if;
    return false;
  end if;
  if a.next_at is not null and now() >= a.next_at then
    if (a.settings ->> 'autoNext') = 'random' then
      select p.id into v_next from private.auction_players p where p.code = p_code and p.status = 'upcoming' order by random() limit 1;
    elsif (a.settings ->> 'autoNext') = 'order' then
      select p.id into v_next from private.auction_players p where p.code = p_code and p.status = 'upcoming' order by p.id limit 1;
    end if;
    if v_next is null then
      update private.auctions set next_at = null where code = p_code;
      return true;
    end if;
    return private.auction_open(p_code, v_next, 'timer') = 'ok';
  end if;
  return false;
end;
$$;

-- One step back. With a lot open: its last bid is taken back, or with no bid the lot itself.
-- With none open: the last sale or unsold call is reversed and its lot is back on the block, paused.
-- p_expect is the event the desk's button named (the bid, the lot's opening, or the sale). When the
-- step back would be of another event (an owner's phone bid landed, the clock moved on), nothing is
-- reversed and the answer is moved: the desk shows what is true now and asks again. null: whatever is last.
create or replace function private.auction_undo_at(p_code text, p_expect bigint)
returns text
language plpgsql
set search_path = ''
as $$
declare
  a private.auctions;
  e private.auction_events;
  b private.auction_events;
  p private.auction_players;
  v_tries integer := 0;
begin
  select * into a from private.auctions where code = p_code for update;
  if a.status <> 'live' then
    return 'closed';
  end if;
  if a.lot_player is not null then
    select * into e from private.auction_events x
     where x.code = p_code and x.lot = a.lot_no and x.k = 'bid' and not x.undone order by x.id desc limit 1;
    if e.id is not null then
      if p_expect is not null and e.id <> p_expect then
        return 'moved';
      end if;
      update private.auction_events set undone = true where id = e.id;
      perform private.auction_note(p_code, 'undo', a.lot_no, a.lot_player, e.team, e.amount, 'auctioneer', jsonb_build_object('what', 'bid', 'event', e.id));
      -- The bid before it leads again, if its team could still make it. A team taken out since, or one whose
      -- purse or squad has changed so that it no longer could, is passed over (marked, with its own line).
      loop
        select * into b from private.auction_events x
         where x.code = p_code and x.lot = a.lot_no and x.k = 'bid' and not x.undone order by x.id desc limit 1;
        exit when b.id is null;
        exit when exists (select 1 from private.auction_teams t where t.code = p_code and t.id = b.team and not t.removed)
                  and private.auction_squad(p_code, b.team) < (a.settings ->> 'maxSquad')::integer
                  and b.amount <= private.auction_left(p_code, b.team);
        update private.auction_events set undone = true where id = b.id;
        perform private.auction_note(p_code, 'undo', a.lot_no, a.lot_player, b.team, b.amount, 'auctioneer', jsonb_build_object('what', 'bid', 'event', b.id, 'passed', true));
      end loop;
      update private.auctions
         set lot_bid = b.amount, lot_team = b.team,
             lot_ends_at = case when paused then null else now() + make_interval(secs => (settings ->> 'bidTimer')::integer) end
       where code = p_code;
      return 'ok';
    end if;
    select * into e from private.auction_events x
     where x.code = p_code and x.lot = a.lot_no and x.k = 'open' and not x.undone order by x.id desc limit 1;
    if p_expect is not null and e.id is distinct from p_expect then
      return 'moved';
    end if;
    update private.auction_events set undone = true where id = e.id;
    update private.auctions
       set lot_no = null, lot_player = null, lot_bid = null, lot_team = null, lot_ends_at = null, lot_left_ms = null, lot_opened_at = null, next_at = null
     where code = p_code;
    perform private.auction_note(p_code, 'undo', a.lot_no, a.lot_player, null, null, 'auctioneer', jsonb_build_object('what', 'open'));
    return 'ok';
  end if;
  loop
    v_tries := v_tries + 1;
    select * into e from private.auction_events x
     where x.code = p_code and x.k in ('sold', 'unsold') and not x.undone order by x.id desc limit 1;
    if e.id is null or v_tries > 50 then
      return 'none';
    end if;
    if p_expect is not null and e.id <> p_expect then
      return 'moved';
    end if;
    update private.auction_events set undone = true where id = e.id;
    select * into p from private.auction_players where code = p_code and id = e.player;
    -- Only an outcome that still stands is reversed: a player since released, kept or taken out is passed over.
    if e.k = 'sold' and p.status = 'sold' and not p.retained and p.team = e.team and p.price = e.amount then
      update private.auction_players
         set status = coalesce(nullif(e.data ->> 'prev', 'sold'), 'upcoming'), team = null, price = null, decided_at = null
       where code = p_code and id = e.player;
      update private.auctions
         set lot_no = e.lot, lot_player = e.player, lot_bid = e.amount, lot_team = e.team,
             paused = true, lot_ends_at = null, lot_left_ms = (settings ->> 'bidTimer')::integer * 1000, lot_opened_at = now(), next_at = null
       where code = p_code;
      perform private.auction_note(p_code, 'undo', e.lot, e.player, e.team, e.amount, 'auctioneer', jsonb_build_object('what', 'sold', 'event', e.id));
      return 'ok';
    elsif e.k = 'unsold' and p.status = 'unsold' then
      update private.auction_players
         set status = coalesce(nullif(e.data ->> 'prev', 'sold'), 'upcoming'), decided_at = null
       where code = p_code and id = e.player;
      update private.auctions
         set lot_no = e.lot, lot_player = e.player, lot_bid = null, lot_team = null,
             paused = true, lot_ends_at = null, lot_left_ms = (settings ->> 'timer')::integer * 1000, lot_opened_at = now(), next_at = null
       where code = p_code;
      perform private.auction_note(p_code, 'undo', e.lot, e.player, null, null, 'auctioneer', jsonb_build_object('what', 'unsold', 'event', e.id));
      return 'ok';
    end if;
    -- The event the desk named no longer stands: it is marked, and the desk is shown what is last now
    -- instead of this walking on to a sale nobody asked to reverse.
    if p_expect is not null then
      return 'moved';
    end if;
  end loop;
end;
$$;

revoke all on function private.auction_step(jsonb, bigint) from public, anon, authenticated;
revoke all on function private.auction_left(text, smallint) from public, anon, authenticated;
revoke all on function private.auction_squad(text, smallint) from public, anon, authenticated;
revoke all on function private.auction_ms(timestamptz) from public, anon, authenticated;
revoke all on function private.auction_secret_ok(bytea[], text) from public, anon, authenticated;
revoke all on function private.auction_touch(text) from public, anon, authenticated;
revoke all on function private.auction_note(text, text, integer, integer, smallint, bigint, text, jsonb) from public, anon, authenticated;
revoke all on function private.auction_open(text, integer, text) from public, anon, authenticated;
revoke all on function private.auction_bid_check(text, smallint, bigint) from public, anon, authenticated;
revoke all on function private.auction_bid_put(text, smallint, bigint, text) from public, anon, authenticated;
revoke all on function private.auction_close(text, text) from public, anon, authenticated;
revoke all on function private.auction_settle_locked(text) from public, anon, authenticated;
revoke all on function private.auction_undo_at(text, bigint) from public, anon, authenticated;
revoke all on function private.auction_hashes_clear() from public, anon, authenticated;
revoke all on function private.auction_image_blank(text, text, integer) from public, anon, authenticated;
revoke all on function private.auction_held(text, smallint) from public, anon, authenticated;

-- ── What everyone reads ───────────────────────────────────────────────

-- The auction as followers see it. Never a secret, a token, a network hash or an account;
-- never a player waiting for the organiser's yes, turned away or taken out; never the TapTurf
-- username the organiser linked to a player (that is on the organiser's own read).
create or replace function private.auction_view(p_code text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'code', a.code,
    'name', a.name,
    'status', a.status,
    'paused', a.paused,
    'rev', a.rev,
    'now', private.auction_ms(clock_timestamp()),
    'settings', a.settings,
    'lot', case when a.lot_player is null then null else jsonb_build_object(
      'no', a.lot_no,
      'player', a.lot_player,
      'bid', a.lot_bid,
      'team', a.lot_team,
      'endsAt', case when a.lot_ends_at is null then null else private.auction_ms(a.lot_ends_at) end,
      'leftMs', a.lot_left_ms,
      'openedAt', private.auction_ms(a.lot_opened_at),
      'bids', (select count(*) from private.auction_events e where e.code = a.code and e.lot = a.lot_no and e.k = 'bid' and not e.undone)) end,
    'nextAt', case when a.next_at is null then null else private.auction_ms(a.next_at) end,
    'last', (select jsonb_build_object('id', e.id, 'k', e.k, 'player', e.player, 'team', e.team, 'amount', e.amount, 'at', private.auction_ms(e.at))
               from private.auction_events e
              where e.code = a.code and e.k in ('sold', 'unsold') and not e.undone
              order by e.id desc limit 1),
    'teams', coalesce((select jsonb_agg(jsonb_build_object(
                 'id', t.id, 'name', t.name, 'short', t.short, 'color', t.color, 'owner', t.owner, 'purse', t.purse, 'logo', greatest(t.logo_v, 0)) order by t.id)
               from private.auction_teams t where t.code = a.code and not t.removed), '[]'::jsonb),
    'players', coalesce((select jsonb_agg(jsonb_build_object(
                 'id', p.id, 'name', p.name, 'role', p.role, 'set', p.set_name, 'base', p.base, 'status', p.status,
                 'team', p.team, 'price', p.price, 'retained', p.retained, 'stats', p.stats, 'photo', greatest(p.photo_v, 0),
                 'at', case when p.decided_at is null then null else private.auction_ms(p.decided_at) end) order by p.id)
               from private.auction_players p where p.code = a.code and p.status in ('upcoming', 'sold', 'unsold')), '[]'::jsonb),
    'feed', coalesce((select jsonb_agg(jsonb_build_object(
                 'id', f.id, 'at', private.auction_ms(f.at), 'k', f.k, 'lot', f.lot, 'player', f.player, 'team', f.team, 'amount', f.amount, 'who', f.who) order by f.id desc)
               from (select e.* from private.auction_events e
                      where e.code = a.code and not e.undone and e.k in ('open', 'bid', 'sold', 'unsold', 'retain')
                      order by e.id desc limit 40) f), '[]'::jsonb),
    'created', private.auction_ms(a.created_at),
    'updated', private.auction_ms(a.updated_at))
    from private.auctions a
   where a.code = p_code;
$$;
revoke all on function private.auction_view(text) from public, anon, authenticated;

-- What followers poll. An auction taken down answers only that it was. null: no such auction.
create or replace function public.auction_get(p_key text, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not private.live_key_ok(p_key) then
    raise exception 'auction_get: bad key' using errcode = '42501';
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' then
    return null;
  end if;
  select a.status into v_status from private.auctions a where a.code = p_code;
  if v_status is null then
    return null;
  end if;
  if v_status = 'removed' then
    return (select jsonb_build_object('code', a.code, 'name', a.name, 'status', 'removed', 'rev', a.rev) from private.auctions a where a.code = p_code);
  end if;
  return private.auction_view(p_code);
end;
$$;

-- The whole trail, oldest first (the newest 5000): every bid, sale, pause and undo with its time.
create or replace function public.auction_history(p_key text, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.live_key_ok(p_key) then
    raise exception 'auction_history: bad key' using errcode = '42501';
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$'
     or not exists (select 1 from private.auctions a where a.code = p_code and a.status <> 'removed') then
    return null;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
             'id', f.id, 'at', private.auction_ms(f.at), 'k', f.k, 'lot', f.lot, 'player', f.player, 'team', f.team,
             'amount', f.amount, 'who', f.who, 'undone', f.undone, 'what', f.data ->> 'what') order by f.id)
           from (select e.* from private.auction_events e where e.code = p_code order by e.id desc limit 5000) f), '[]'::jsonb);
end;
$$;

-- A picture, with its version (the address carries it, so a changed picture is a new address).
-- One of a player still waiting is served only with the organiser's secret; one taken off, to nobody.
create or replace function public.auction_image(p_key text, p_code text, p_kind text, p_id integer, p_secret text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a private.auctions;
  v_status text;
  v_v integer;
begin
  if not private.live_key_ok(p_key) then
    raise exception 'auction_image: bad key' using errcode = '42501';
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_kind is null or p_kind not in ('p', 't') or p_id is null then
    return null;
  end if;
  select * into a from private.auctions where code = p_code;
  if a.code is null or a.status = 'removed' then
    return null;
  end if;
  if p_kind = 'p' then
    select p.status, p.photo_v into v_status, v_v from private.auction_players p where p.code = p_code and p.id = p_id;
    if v_status is null or v_status in ('rejected', 'removed') then
      return null;
    end if;
    if v_status = 'pending' and not private.auction_secret_ok(a.secret_hashes, p_secret) then
      return null;
    end if;
  else
    select t.logo_v into v_v from private.auction_teams t where t.code = p_code and t.id = p_id and not t.removed;
  end if;
  -- A picture that was taken off (its version is 0 or under) is served to nobody.
  if v_v is null or v_v < 1 then
    return null;
  end if;
  return (select jsonb_build_object('mime', i.mime, 'data', encode(i.data, 'base64'), 'v', v_v)
            from private.auction_images i where i.code = p_code and i.kind = p_kind and i.id = p_id);
end;
$$;

-- ── Create ────────────────────────────────────────────────────────────

-- p_data: { name, settings, teams: [{name, short, color, owner, purse}] } as the route read it
-- (lib/auction/payload.ts readCreate). {r}: ok, taken (the code is in use: mint another),
-- limit (this network made too many), busy (site-wide), bad, unavailable (a wrong key).
create or replace function public.auction_create(p_key text, p_code text, p_secret text, p_user_id uuid, p_data jsonb, p_ip_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_teams integer;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$'
     or p_secret is null or p_secret !~ '^[0-9a-f]{64}$'
     or p_user_id is null
     or p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{32}$'
     or p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 20000
     or jsonb_typeof(p_data -> 'name') is distinct from 'string'
     or jsonb_typeof(p_data -> 'settings') is distinct from 'object'
     or jsonb_typeof(p_data -> 'teams') is distinct from 'array' then
    return jsonb_build_object('r', 'bad');
  end if;
  v_teams := jsonb_array_length(p_data -> 'teams');
  if v_teams < 2 or v_teams > 16 or not private.auction_settings_ok(p_data -> 'settings') then
    return jsonb_build_object('r', 'bad');
  end if;
  if exists (select 1 from private.auctions a where a.code = p_code) then
    return jsonb_build_object('r', 'taken');
  end if;

  -- The network hashes are for these limits only: older ones are cleared here too.
  perform private.auction_hashes_clear();
  if (select count(*) from (select 1 from private.auctions a where a.ip_hash = p_ip_hash and a.created_at > now() - interval '24 hours' limit 20) x) >= 20
     or (select count(*) from (select 1 from private.auctions a where a.ip_hash = p_ip_hash and a.created_at > now() - interval '1 hour' limit 5) x) >= 5 then
    return jsonb_build_object('r', 'limit');
  end if;
  if (select count(*) from (select 1 from private.auctions a where a.created_at > now() - interval '1 hour' limit 60) x) >= 60 then
    return jsonb_build_object('r', 'busy');
  end if;

  begin
    insert into private.auctions (code, secret_hashes, name, settings, user_id, ip_hash)
    values (p_code, array[sha256(convert_to(p_secret, 'UTF8'))], p_data ->> 'name', p_data -> 'settings', p_user_id, p_ip_hash);
    insert into private.auction_teams (code, id, name, short, color, owner, purse, token)
    select p_code, x.n::smallint, x.t ->> 'name', nullif(x.t ->> 'short', ''), coalesce(nullif(x.t ->> 'color', ''), '#00a699'), nullif(x.t ->> 'owner', ''),
           coalesce((x.t ->> 'purse')::bigint, (p_data -> 'settings' ->> 'purse')::bigint), replace(gen_random_uuid()::text, '-', '')
      from jsonb_array_elements(p_data -> 'teams') with ordinality as x (t, n);
  exception when others then
    return jsonb_build_object('r', 'bad');
  end;
  return jsonb_build_object('r', 'ok', 'rev', 1);
end;
$$;

-- ── The organiser's desk ──────────────────────────────────────────────

-- One change, with the organiser's secret. p_op and p_data:
--   settings       {name, settings, purseAll}   purseAll: every team's purse becomes the setting's
--   link           {tournament}         the tournament it is for (a code, or null), also once finished
--   team_add       {name, short, color, owner, purse}
--   team_edit      {id, name, short, color, owner, purse}
--   team_remove    {id}                 only a team holding nobody; marked removed
--   team_token     {id}                 a new owner's link; the old one stops working
--   player_add     {name, role, set, base, stats, username}
--   players_add    {players: [...]}     up to 400 in one go, all or none
--   player_edit    {id, name, role, set, base, stats, username}
--   player_remove  {id}                 not one sold or on the block; marked removed
--   approve        {ids}   reject {ids} registrations waiting
--   retain         {id, team, price}    kept by a team before the auction, off its purse
--   release        {id}                 a sold or kept player back to the list, the money back to the purse
--   photo          {kind, id, mime, data}  base64; photo_clear {kind, id}
--   start, finish, again (a finished auction opened again), remove (taken down)
--   open {player}  draw {set}  bid {player, team, amount}  sold {player}  unsold {player}
--   pause, resume, extend {seconds}, undo {expect}, back (every unsold player to the list)
-- {r, rev}: ok, forbidden (wrong secret), gone, taken (a team name in use), limit, busy (a lot is
-- on the block), closed, paused, low, leader, purse, squad, none (nothing to undo), moved (an undo
-- that named an event which is no longer the last), bad, unavailable. The rev in a refusal is the
-- auction's own: it has gone up when the clock closed or opened a lot on the way in.
create or replace function public.auction_act(p_key text, p_code text, p_secret text, p_op text, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.auctions;
  p private.auction_players;
  t private.auction_teams;
  v_why text := 'ok';
  v_id integer;
  v_team smallint;
  v_n integer;
  v_amount bigint;
  v_rev bigint;
  v_ids integer[];
  v_moved boolean := false;
  v_squad integer;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_op is null then
    return jsonb_build_object('r', 'bad');
  end if;
  p_data := coalesce(p_data, '{}'::jsonb);
  if jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 200000 then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into a from private.auctions where code = p_code for update;
  if a.code is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not private.auction_secret_ok(a.secret_hashes, p_secret) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  -- At the cap an auction can still be brought to its end: the lot closed, a step back, the finish.
  if a.writes >= 40000 and p_op not in ('sold', 'unsold', 'undo', 'pause', 'finish', 'link', 'remove') then
    return jsonb_build_object('r', 'limit');
  end if;
  -- What the clock owes comes first, so the desk always acts on the true state. When it closed or
  -- opened a lot here, the rev goes up whatever becomes of the desk's own change (below).
  v_moved := private.auction_settle_locked(p_code);
  if v_moved then
    select * into a from private.auctions where code = p_code for update;
  end if;

  begin
    case p_op
    when 'settings' then
      if a.status = 'done' or not private.auction_settings_ok(p_data -> 'settings') or jsonb_typeof(p_data -> 'name') is distinct from 'string' then
        v_why := 'bad';
      -- No squad already held is over the new maximum (a leading bid is a place taken).
      elsif exists (select 1 from private.auction_teams x where x.code = p_code and not x.removed
                     and private.auction_squad(p_code, x.id) + case when private.auction_held(p_code, x.id) > 0 then 1 else 0 end
                         > (p_data -> 'settings' ->> 'maxSquad')::integer) then
        v_why := 'squad';
      -- No purse goes under what its team has spent, its leading bid counted.
      elsif coalesce((p_data ->> 'purseAll')::boolean, false)
            and exists (select 1 from private.auction_teams x where x.code = p_code and not x.removed
                         and (p_data -> 'settings' ->> 'purse')::bigint < x.purse - private.auction_left(p_code, x.id) + private.auction_held(p_code, x.id)) then
        v_why := 'purse';
      else
        update private.auctions set name = p_data ->> 'name', settings = p_data -> 'settings' where code = p_code;
        if coalesce((p_data ->> 'purseAll')::boolean, false) then
          update private.auction_teams set purse = (p_data -> 'settings' ->> 'purse')::bigint where code = p_code and not removed;
        end if;
        -- A clock that no longer closes lots owes nothing.
        if (p_data -> 'settings' ->> 'autoNext') = 'off' then
          update private.auctions set next_at = null where code = p_code;
        end if;
        -- A clock that starts closing lots gives the one on the block a full count first, so a lot
        -- that sat past its time in the room is not sold the moment the setting is saved.
        if (p_data -> 'settings' ->> 'autoSell')::boolean and not (a.settings ->> 'autoSell')::boolean
           and a.lot_player is not null and a.lot_ends_at is not null then
          update private.auctions
             set lot_ends_at = greatest(lot_ends_at, now() + make_interval(secs => (p_data -> 'settings' ->> 'bidTimer')::integer))
           where code = p_code;
        end if;
      end if;

    -- Which tournament the auction is for, set at any time (a tournament made from a finished auction's teams).
    when 'link' then
      if p_data -> 'tournament' is null or jsonb_typeof(p_data -> 'tournament') = 'null' then
        update private.auctions set settings = jsonb_set(settings, '{tournament}', 'null'::jsonb) where code = p_code;
      elsif jsonb_typeof(p_data -> 'tournament') = 'string' and (p_data ->> 'tournament') ~ '^[a-z0-9]{12}$' then
        update private.auctions set settings = jsonb_set(settings, '{tournament}', p_data -> 'tournament') where code = p_code;
      else
        v_why := 'bad';
      end if;

    when 'team_add' then
      if a.status = 'done' then
        v_why := 'closed';
      elsif exists (select 1 from private.auction_teams x where x.code = p_code and not x.removed and lower(x.name) = lower(p_data ->> 'name')) then
        v_why := 'taken';
      else
        -- A place a removed team left is used again before a new one, but never one the trail names:
        -- a bid stays the bid of the team that made it.
        select x.id into v_team from private.auction_teams x
         where x.code = p_code and x.removed
           and not exists (select 1 from private.auction_events e where e.code = p_code and e.team = x.id)
         order by x.id limit 1;
        if v_team is not null then
          perform private.auction_image_blank(p_code, 't', v_team);
          update private.auction_teams
             set name = p_data ->> 'name', short = nullif(p_data ->> 'short', ''), color = coalesce(nullif(p_data ->> 'color', ''), '#00a699'),
                 owner = nullif(p_data ->> 'owner', ''), purse = coalesce((p_data ->> 'purse')::bigint, (a.settings ->> 'purse')::bigint),
                 token = replace(gen_random_uuid()::text, '-', ''), removed = false, logo_v = -abs(logo_v)
           where code = p_code and id = v_team;
        else
          select coalesce(max(x.id), 0) + 1 into v_n from private.auction_teams x where x.code = p_code;
          if v_n > 16 then
            v_why := 'limit';
          else
            insert into private.auction_teams (code, id, name, short, color, owner, purse, token)
            values (p_code, v_n::smallint, p_data ->> 'name', nullif(p_data ->> 'short', ''), coalesce(nullif(p_data ->> 'color', ''), '#00a699'),
                    nullif(p_data ->> 'owner', ''), coalesce((p_data ->> 'purse')::bigint, (a.settings ->> 'purse')::bigint), replace(gen_random_uuid()::text, '-', ''));
          end if;
        end if;
      end if;

    when 'team_edit' then
      v_team := (p_data ->> 'id')::smallint;
      select * into t from private.auction_teams where code = p_code and id = v_team and not removed;
      if t.id is null then
        v_why := 'bad';
      elsif exists (select 1 from private.auction_teams x where x.code = p_code and not x.removed and x.id <> v_team and lower(x.name) = lower(p_data ->> 'name')) then
        v_why := 'taken';
      -- Not under what the team has spent, its leading bid on the open lot counted.
      elsif (p_data ->> 'purse')::bigint < t.purse - private.auction_left(p_code, v_team) + private.auction_held(p_code, v_team) then
        v_why := 'purse';
      else
        update private.auction_teams
           set name = p_data ->> 'name', short = nullif(p_data ->> 'short', ''), color = coalesce(nullif(p_data ->> 'color', ''), color),
               owner = nullif(p_data ->> 'owner', ''), purse = (p_data ->> 'purse')::bigint
         where code = p_code and id = v_team;
      end if;

    when 'team_remove' then
      v_team := (p_data ->> 'id')::smallint;
      if not exists (select 1 from private.auction_teams x where x.code = p_code and x.id = v_team and not x.removed) then
        v_why := 'bad';
      -- Not a team with a bid standing on the open lot: a step back could make it the leader again.
      elsif a.lot_team = v_team or private.auction_squad(p_code, v_team) > 0
            or (a.lot_player is not null and exists (select 1 from private.auction_events e
                 where e.code = p_code and e.lot = a.lot_no and e.k = 'bid' and not e.undone and e.team = v_team))
            or (select count(*) from private.auction_teams x where x.code = p_code and not x.removed) <= 2 then
        v_why := 'busy';
      else
        perform private.auction_image_blank(p_code, 't', v_team);
        update private.auction_teams set removed = true, token = replace(gen_random_uuid()::text, '-', ''), logo_v = -abs(logo_v) where code = p_code and id = v_team;
      end if;

    when 'team_token' then
      update private.auction_teams set token = replace(gen_random_uuid()::text, '-', '') where code = p_code and id = (p_data ->> 'id')::smallint and not removed;
      if not found then
        v_why := 'bad';
      end if;

    when 'player_add', 'players_add' then
      if a.status = 'done' then
        v_why := 'closed';
      else
        if p_op = 'player_add' then
          p_data := jsonb_build_object('players', jsonb_build_array(p_data));
        end if;
        if jsonb_typeof(p_data -> 'players') is distinct from 'array' or jsonb_array_length(p_data -> 'players') < 1 or jsonb_array_length(p_data -> 'players') > 400 then
          v_why := 'bad';
        else
          select count(*) into v_n from private.auction_players x where x.code = p_code and x.status in ('upcoming', 'sold', 'unsold', 'pending');
          select coalesce(max(x.id), 0) into v_id from private.auction_players x where x.code = p_code;
          if v_n + jsonb_array_length(p_data -> 'players') > 500 or v_id + jsonb_array_length(p_data -> 'players') > 5000 then
            v_why := 'limit';
          else
            insert into private.auction_players (code, id, name, role, set_name, base, stats, username, source)
            select p_code, v_id + x.n::integer, x.j ->> 'name', nullif(x.j ->> 'role', ''), nullif(x.j ->> 'set', ''),
                   coalesce((x.j ->> 'base')::bigint, (a.settings ->> 'basePrice')::bigint),
                   coalesce(case when jsonb_typeof(x.j -> 'stats') = 'object' then x.j -> 'stats' end, '{}'::jsonb),
                   nullif(x.j ->> 'username', ''), case when p_op = 'players_add' then 'import' else 'organiser' end
              from jsonb_array_elements(p_data -> 'players') with ordinality as x (j, n);
          end if;
        end if;
      end if;

    when 'player_edit' then
      v_id := (p_data ->> 'id')::integer;
      select * into p from private.auction_players where code = p_code and id = v_id;
      if p.id is null or p.status in ('rejected', 'removed') then
        v_why := 'bad';
      else
        update private.auction_players
           set name = p_data ->> 'name', role = nullif(p_data ->> 'role', ''), set_name = nullif(p_data ->> 'set', ''),
               -- A base price is fixed once the player is on the block or sold.
               base = case when status = 'sold' or a.lot_player = v_id then base else coalesce((p_data ->> 'base')::bigint, base) end,
               stats = coalesce(case when jsonb_typeof(p_data -> 'stats') = 'object' then p_data -> 'stats' end, '{}'::jsonb),
               username = nullif(p_data ->> 'username', '')
         where code = p_code and id = v_id;
      end if;

    when 'player_remove' then
      v_id := (p_data ->> 'id')::integer;
      if a.lot_player = v_id then
        v_why := 'busy';
      else
        update private.auction_players set status = 'removed', ip_hash = null, photo_v = -abs(photo_v) where code = p_code and id = v_id and status in ('upcoming', 'unsold', 'pending');
        if not found then
          v_why := 'bad';
        else
          perform private.auction_image_blank(p_code, 'p', v_id);
        end if;
      end if;

    when 'approve', 'reject' then
      if jsonb_typeof(p_data -> 'ids') is distinct from 'array' or jsonb_array_length(p_data -> 'ids') < 1 or jsonb_array_length(p_data -> 'ids') > 500 then
        v_why := 'bad';
      else
        select array_agg((x.v #>> '{}')::integer) into v_ids from jsonb_array_elements(p_data -> 'ids') as x (v);
        update private.auction_players
           set status = case when p_op = 'approve' then 'upcoming' else 'rejected' end, ip_hash = null
         where code = p_code and id = any (v_ids) and status = 'pending';
        -- A photo sent with a registration that was turned away is not kept.
        if p_op = 'reject' then
          update private.auction_images set data = decode(repeat('00', 16), 'hex')
           where code = p_code and kind = 'p'
             and id in (select x.id from private.auction_players x where x.code = p_code and x.id = any (v_ids) and x.status = 'rejected');
        end if;
      end if;

    when 'retain' then
      v_id := (p_data ->> 'id')::integer;
      v_team := (p_data ->> 'team')::smallint;
      v_amount := (p_data ->> 'price')::bigint;
      select * into p from private.auction_players where code = p_code and id = v_id;
      -- The team's leading bid on the open lot is a place taken and money as good as spent.
      v_squad := private.auction_squad(p_code, v_team) + case when a.lot_team = v_team then 1 else 0 end;
      if a.status = 'done' then
        v_why := 'closed';
      elsif p.id is null or p.status not in ('upcoming', 'unsold') or a.lot_player = v_id or v_amount is null or v_amount < 0
         or not exists (select 1 from private.auction_teams x where x.code = p_code and x.id = v_team and not x.removed) then
        v_why := 'bad';
      elsif v_squad >= (a.settings ->> 'maxSquad')::integer then
        v_why := 'squad';
      -- As a bid: enough is kept back to fill the minimum squad at the base price.
      elsif v_amount > private.auction_left(p_code, v_team) - private.auction_held(p_code, v_team)
                       - greatest(0, (a.settings ->> 'minSquad')::integer - v_squad - 1) * (a.settings ->> 'basePrice')::bigint then
        v_why := 'purse';
      else
        update private.auction_players set status = 'sold', team = v_team, price = v_amount, retained = true, decided_at = now() where code = p_code and id = v_id;
        perform private.auction_note(p_code, 'retain', null, v_id, v_team, v_amount, 'auctioneer');
      end if;

    when 'release' then
      v_id := (p_data ->> 'id')::integer;
      select * into p from private.auction_players where code = p_code and id = v_id;
      if a.status = 'done' then
        v_why := 'closed';
      elsif p.id is null or p.status <> 'sold' then
        v_why := 'bad';
      else
        update private.auction_players set status = 'upcoming', team = null, price = null, retained = false, decided_at = null where code = p_code and id = v_id;
        -- Its sale no longer stands, so a later undo passes over it.
        update private.auction_events set undone = true where code = p_code and player = v_id and k in ('sold', 'retain') and not undone;
        perform private.auction_note(p_code, 'release', null, v_id, p.team, p.price, 'auctioneer');
      end if;

    when 'photo' then
      v_id := (p_data ->> 'id')::integer;
      if (p_data ->> 'kind') = 'p' and exists (select 1 from private.auction_players x where x.code = p_code and x.id = v_id and x.status not in ('rejected', 'removed')) then
        insert into private.auction_images (code, kind, id, mime, data) values (p_code, 'p', v_id, p_data ->> 'mime', decode(p_data ->> 'data', 'base64'))
        on conflict (code, kind, id) do update set mime = excluded.mime, data = excluded.data;
        -- A version is never used twice (a cleared one is kept as a negative), so no old address serves a new picture.
        update private.auction_players set photo_v = abs(photo_v) + 1 where code = p_code and id = v_id;
      elsif (p_data ->> 'kind') = 't' and exists (select 1 from private.auction_teams x where x.code = p_code and x.id = v_id and not x.removed) then
        insert into private.auction_images (code, kind, id, mime, data) values (p_code, 't', v_id, p_data ->> 'mime', decode(p_data ->> 'data', 'base64'))
        on conflict (code, kind, id) do update set mime = excluded.mime, data = excluded.data;
        update private.auction_teams set logo_v = abs(logo_v) + 1 where code = p_code and id = v_id::smallint;
      else
        v_why := 'bad';
      end if;

    when 'photo_clear' then
      v_id := (p_data ->> 'id')::integer;
      if (p_data ->> 'kind') = 'p' then
        update private.auction_players set photo_v = -abs(photo_v) where code = p_code and id = v_id;
        perform private.auction_image_blank(p_code, 'p', v_id);
      elsif (p_data ->> 'kind') = 't' then
        update private.auction_teams set logo_v = -abs(logo_v) where code = p_code and id = v_id::smallint;
        perform private.auction_image_blank(p_code, 't', v_id);
      else
        v_why := 'bad';
      end if;

    when 'start' then
      if a.status <> 'setup' then
        v_why := 'bad';
      elsif (select count(*) from private.auction_teams x where x.code = p_code and not x.removed) < 2
            or not exists (select 1 from private.auction_players x where x.code = p_code and x.status = 'upcoming') then
        v_why := 'none';
      else
        update private.auctions set status = 'live', paused = false where code = p_code;
        perform private.auction_note(p_code, 'start', null, null, null, null, 'auctioneer');
      end if;

    when 'finish' then
      if a.status <> 'live' then
        v_why := 'bad';
      elsif a.lot_player is not null then
        v_why := 'busy';
      else
        update private.auctions set status = 'done', paused = false, next_at = null where code = p_code;
        perform private.auction_note(p_code, 'finish', null, null, null, null, 'auctioneer');
      end if;

    when 'again' then
      if a.status <> 'done' then
        v_why := 'bad';
      else
        update private.auctions set status = 'live', paused = false where code = p_code;
        perform private.auction_note(p_code, 'again', null, null, null, null, 'auctioneer');
      end if;

    when 'remove' then
      update private.auctions
         set status = 'removed', paused = false, lot_no = null, lot_player = null, lot_bid = null, lot_team = null,
             lot_ends_at = null, lot_left_ms = null, lot_opened_at = null, next_at = null
       where code = p_code;
      -- Taken down: its pictures are not kept.
      update private.auction_images set data = decode(repeat('00', 16), 'hex') where code = p_code;

    when 'open' then
      v_why := private.auction_open(p_code, (p_data ->> 'player')::integer, 'auctioneer');

    when 'draw' then
      if a.status <> 'live' then
        v_why := 'closed';
      elsif a.lot_player is not null then
        v_why := 'busy';
      else
        select x.id into v_id from private.auction_players x
         where x.code = p_code and x.status = 'upcoming'
           and (nullif(p_data ->> 'set', '') is null or x.set_name = (p_data ->> 'set'))
         order by random() limit 1;
        if v_id is null then
          v_why := 'none';
        else
          v_why := private.auction_open(p_code, v_id, 'auctioneer');
        end if;
      end if;

    when 'bid' then
      if a.lot_player is null or a.lot_player is distinct from (p_data ->> 'player')::integer then
        v_why := 'closed';
      else
        v_why := private.auction_bid_put(p_code, (p_data ->> 'team')::smallint, (p_data ->> 'amount')::bigint, 'auctioneer');
      end if;

    when 'sold' then
      if a.lot_player is null or a.lot_player is distinct from (p_data ->> 'player')::integer then
        v_why := 'closed';
      elsif a.lot_team is null then
        v_why := 'none';
      else
        v_why := private.auction_close(p_code, 'auctioneer');
      end if;

    when 'unsold' then
      if a.lot_player is null or a.lot_player is distinct from (p_data ->> 'player')::integer then
        v_why := 'closed';
      elsif a.lot_team is not null then
        v_why := 'leader';
      else
        v_why := private.auction_close(p_code, 'auctioneer');
      end if;

    when 'pause' then
      if a.status <> 'live' or a.paused then
        v_why := 'bad';
      else
        update private.auctions
           set paused = true, next_at = null,
               lot_left_ms = case when lot_player is null then null
                                  else greatest(0, (extract(epoch from (coalesce(lot_ends_at, now()) - now())) * 1000)::integer) end,
               lot_ends_at = null
         where code = p_code;
        perform private.auction_note(p_code, 'pause', a.lot_no, a.lot_player, null, null, 'auctioneer');
      end if;

    when 'resume' then
      if a.status <> 'live' or not a.paused then
        v_why := 'bad';
      else
        update private.auctions
           set paused = false,
               lot_ends_at = case when lot_player is null then null else now() + make_interval(secs => greatest(coalesce(lot_left_ms, 0), 3000) / 1000.0) end,
               lot_left_ms = null,
               next_at = case when lot_player is null and (settings ->> 'autoNext') <> 'off'
                                   and exists (select 1 from private.auction_players x where x.code = p_code and x.status = 'upcoming')
                              then now() + interval '5 seconds' else null end
         where code = p_code;
        perform private.auction_note(p_code, 'resume', a.lot_no, a.lot_player, null, null, 'auctioneer');
      end if;

    when 'extend' then
      v_n := (p_data ->> 'seconds')::integer;
      if a.status <> 'live' or a.lot_player is null or v_n is null or v_n < 1 or v_n > 300 then
        v_why := 'bad';
      else
        update private.auctions
           set lot_ends_at = case when paused then null else greatest(coalesce(lot_ends_at, now()), now()) + make_interval(secs => v_n) end,
               lot_left_ms = case when paused then least(coalesce(lot_left_ms, 0) + v_n * 1000, 3600000) else null end
         where code = p_code;
        perform private.auction_note(p_code, 'extend', a.lot_no, a.lot_player, null, v_n, 'auctioneer');
      end if;

    when 'undo' then
      v_why := private.auction_undo_at(p_code, case when (p_data ->> 'expect') ~ '^[0-9]{1,18}$' then (p_data ->> 'expect')::bigint end);

    when 'back' then
      if a.status = 'done' then
        v_why := 'closed';
      else
        update private.auction_events set undone = true
         where code = p_code and k = 'unsold' and not undone
           and player in (select x.id from private.auction_players x where x.code = p_code and x.status = 'unsold' and x.id is distinct from a.lot_player);
        update private.auction_players set status = 'upcoming', decided_at = null where code = p_code and status = 'unsold' and id is distinct from a.lot_player;
        if not found then
          v_why := 'none';
        else
          perform private.auction_note(p_code, 'back', null, null, null, null, 'auctioneer');
        end if;
      end if;

    else
      v_why := 'bad';
    end case;
  exception when unique_violation then
    v_why := 'taken';
  when others then
    v_why := 'bad';
  end;

  if v_why <> 'ok' then
    -- Refused, but the auction may have moved all the same: the clock closed or opened a lot on the way
    -- in, or an undo marked an outcome that no longer stood. Then the rev goes up, so every page reads it.
    if v_moved or v_why = 'moved' then
      return jsonb_build_object('r', v_why, 'rev', private.auction_touch(p_code));
    end if;
    return jsonb_build_object('r', v_why, 'rev', (select x.rev from private.auctions x where x.code = p_code));
  end if;
  v_rev := private.auction_touch(p_code);
  return jsonb_build_object('r', 'ok', 'rev', v_rev);
end;
$$;

-- What only the organiser reads: registrations waiting (and turned away), each team's owner link,
-- and the TapTurf username linked to a player.
create or replace function public.auction_manage_get(p_key text, p_code text, p_secret text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a private.auctions;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' then
    return jsonb_build_object('r', 'gone');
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
    'view', private.auction_view(p_code),
    'tokens', coalesce((select jsonb_object_agg(t.id::text, t.token) from private.auction_teams t where t.code = p_code and not t.removed), '{}'::jsonb),
    'pending', coalesce((select jsonb_agg(jsonb_build_object(
                  'id', p.id, 'name', p.name, 'role', p.role, 'set', p.set_name, 'base', p.base, 'stats', p.stats, 'photo', greatest(p.photo_v, 0),
                  'status', p.status, 'at', private.auction_ms(p.created_at)) order by p.id)
                from private.auction_players p where p.code = p_code and p.status in ('pending', 'rejected') and p.source = 'registered'), '[]'::jsonb),
    'usernames', coalesce((select jsonb_object_agg(p.id::text, p.username)
                  from private.auction_players p where p.code = p_code and p.username is not null and p.status in ('upcoming', 'sold', 'unsold')), '{}'::jsonb),
    'writes', a.writes);
end;
$$;

-- ── A team owner's phone ──────────────────────────────────────────────

-- Which team a link's token bids for. {r, team}: ok, forbidden, gone.
create or replace function public.auction_owner(p_key text, p_code text, p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_team smallint;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return jsonb_build_object('r', 'forbidden');
  end if;
  if not exists (select 1 from private.auctions a where a.code = p_code and a.status <> 'removed') then
    return jsonb_build_object('r', 'gone');
  end if;
  select t.id into v_team from private.auction_teams t where t.code = p_code and t.token = p_token and not t.removed;
  if v_team is null then
    return jsonb_build_object('r', 'forbidden');
  end if;
  return jsonb_build_object('r', 'ok', 'team', v_team);
end;
$$;

-- A bid from a team owner's phone, for the player they saw on the block. {r, rev}: ok, forbidden
-- (not a team's link), gone, room (bids are taken at the desk only), closed, paused, low (someone
-- bid first), leader, purse, squad, bad, limit, unavailable.
create or replace function public.auction_bid(p_key text, p_code text, p_token text, p_player integer, p_amount bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.auctions;
  v_team smallint;
  v_why text;
  v_moved boolean;
  v_rev bigint;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_token is null or p_token !~ '^[0-9a-f]{32}$' or p_player is null or p_amount is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into a from private.auctions where code = p_code for update;
  if a.code is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  select t.id into v_team from private.auction_teams t where t.code = p_code and t.token = p_token and not t.removed;
  if v_team is null then
    return jsonb_build_object('r', 'forbidden');
  end if;
  if a.writes >= 40000 then
    return jsonb_build_object('r', 'limit');
  end if;
  v_moved := private.auction_settle_locked(p_code);
  if v_moved then
    select * into a from private.auctions where code = p_code for update;
  end if;
  if (a.settings ->> 'mode') <> 'online' then
    v_why := 'room';
  elsif a.lot_player is null or a.lot_player <> p_player then
    v_why := 'closed';
  else
    v_why := private.auction_bid_put(p_code, v_team, p_amount, 'owner');
  end if;
  if v_why = 'ok' or v_moved then
    v_rev := private.auction_touch(p_code);
  else
    v_rev := a.rev;
  end if;
  return jsonb_build_object('r', v_why, 'rev', v_rev);
end;
$$;

-- What the clock owes, asked by any page whose countdown reached zero. Cheap when nothing is due.
create or replace function public.auction_settle(p_key text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.auctions;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' then
    return jsonb_build_object('r', 'gone');
  end if;
  select * into a from private.auctions where code = p_code;
  if a.code is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if a.status <> 'live' or a.paused
     or not ((a.lot_player is not null and (a.settings ->> 'autoSell')::boolean and a.lot_ends_at is not null and now() >= a.lot_ends_at)
             or (a.lot_player is null and a.next_at is not null and now() >= a.next_at)) then
    return jsonb_build_object('r', 'none', 'rev', a.rev);
  end if;
  if private.auction_settle_locked(p_code) then
    return jsonb_build_object('r', 'ok', 'rev', private.auction_touch(p_code));
  end if;
  return jsonb_build_object('r', 'none', 'rev', (select x.rev from private.auctions x where x.code = p_code));
end;
$$;

-- ── The registration link ─────────────────────────────────────────────

-- A player puts their own name in: {name, role, stats, photo: {mime, data}}. It waits for the
-- organiser's yes and is shown to nobody until then. {r}: ok, closed (registration is off, or
-- the auction is over), limit (this network sent 40 today, or 300 are waiting), gone, bad.
create or replace function public.auction_register(p_key text, p_code text, p_data jsonb, p_ip_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.auctions;
  v_id integer;
  v_n integer;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{32}$'
     or p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 120000
     or jsonb_typeof(p_data -> 'name') is distinct from 'string' then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into a from private.auctions where code = p_code for update;
  if a.code is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if a.status = 'done' or not (a.settings ->> 'registration')::boolean then
    return jsonb_build_object('r', 'closed');
  end if;
  perform private.auction_hashes_clear();
  if (select count(*) from private.auction_players x where x.code = p_code and x.ip_hash = p_ip_hash and x.created_at > now() - interval '24 hours') >= 40
     or (select count(*) from private.auction_players x where x.code = p_code and x.status = 'pending') >= 300
     or (select count(*) from private.auction_players x where x.code = p_code and x.status in ('upcoming', 'sold', 'unsold', 'pending')) >= 500 then
    return jsonb_build_object('r', 'limit');
  end if;
  select coalesce(max(x.id), 0) + 1 into v_id from private.auction_players x where x.code = p_code;
  if v_id > 5000 then
    return jsonb_build_object('r', 'limit');
  end if;
  begin
    insert into private.auction_players (code, id, name, role, base, stats, status, source, ip_hash)
    values (p_code, v_id, p_data ->> 'name', nullif(p_data ->> 'role', ''), (a.settings ->> 'basePrice')::bigint,
            coalesce(case when jsonb_typeof(p_data -> 'stats') = 'object' then p_data -> 'stats' end, '{}'::jsonb), 'pending', 'registered', p_ip_hash);
    if jsonb_typeof(p_data -> 'photo') = 'object' then
      insert into private.auction_images (code, kind, id, mime, data) values (p_code, 'p', v_id, p_data -> 'photo' ->> 'mime', decode(p_data -> 'photo' ->> 'data', 'base64'));
      update private.auction_players set photo_v = 1 where code = p_code and id = v_id;
    end if;
  exception when others then
    return jsonb_build_object('r', 'bad');
  end;
  -- The organiser's own page shows the count; followers see nothing new, so the rev stays.
  return jsonb_build_object('r', 'ok');
end;
$$;

-- ── The organiser's account ───────────────────────────────────────────

-- Another device of the account an auction is kept with: its secret may run it too (the newest 10).
-- {r}: ok, other (kept with another account), gone, bad.
create or replace function public.auction_claim(p_key text, p_code text, p_user_id uuid, p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.auctions;
  v_hash bytea;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_user_id is null or p_secret is null or p_secret !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into a from private.auctions where code = p_code for update;
  if a.code is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if a.user_id is distinct from p_user_id then
    return jsonb_build_object('r', 'other');
  end if;
  v_hash := sha256(convert_to(p_secret, 'UTF8'));
  if not v_hash = any (a.secret_hashes) then
    update private.auctions
       set secret_hashes = (select array_agg(h order by n) from (
             select h, n from unnest(secret_hashes || v_hash) with ordinality as u (h, n) order by n desc limit 10) k)
     where code = p_code;
  end if;
  return jsonb_build_object('r', 'ok');
end;
$$;

-- The account's own auctions, newest first (50 at most).
create or replace function public.auction_mine(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.live_key_ok(p_key) then
    raise exception 'auction_mine: bad key' using errcode = '42501';
  end if;
  if p_user_id is null then
    return '[]'::jsonb;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
             'code', m.code, 'name', m.name, 'status', m.status, 'created', private.auction_ms(m.created_at), 'updated', private.auction_ms(m.updated_at),
             'teams', (select count(*) from private.auction_teams t where t.code = m.code and not t.removed),
             'players', (select count(*) from private.auction_players p where p.code = m.code and p.status in ('upcoming', 'sold', 'unsold')),
             'sold', (select count(*) from private.auction_players p where p.code = m.code and p.status = 'sold'),
             'waiting', (select count(*) from private.auction_players p where p.code = m.code and p.status = 'pending')) order by m.created_at desc)
           from (select a.* from private.auctions a where a.user_id = p_user_id and a.status <> 'removed' order by a.created_at desc limit 50) m), '[]'::jsonb);
end;
$$;

-- ── A tournament's auction ────────────────────────────────────────────

-- The auction held for a tournament (its settings name the tournament), so the tournament's page can show
-- the squads: the newest one, and only when both are kept with the same account, so nobody can put squads
-- on someone else's tournament. {code}, or null. Reads private.tournaments (20261102_live_tournaments.sql).
create or replace function public.auction_of_tournament(p_key text, p_tournament text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if not private.live_key_ok(p_key) then
    raise exception 'auction_of_tournament: bad key' using errcode = '42501';
  end if;
  if p_tournament is null or p_tournament !~ '^[a-z0-9]{12}$' then
    return null;
  end if;
  select a.code into v_code
    from private.auctions a
    join private.tournaments t on t.code = p_tournament
   where a.settings ->> 'tournament' = p_tournament
     and a.status <> 'removed' and t.status = 'on'
     and a.user_id is not null and a.user_id = t.user_id
   order by a.created_at desc
   limit 1;
  if v_code is null then
    return null;
  end if;
  return jsonb_build_object('code', v_code);
end;
$$;
create index if not exists auctions_tournament_idx on private.auctions ((settings ->> 'tournament')) where (settings ->> 'tournament') is not null;

-- ── Grants ────────────────────────────────────────────────────────────
-- Each function checks the server's key itself; the routes are the only callers.

revoke all on function public.auction_get(text, text) from public;
revoke all on function public.auction_history(text, text) from public;
revoke all on function public.auction_image(text, text, text, integer, text) from public;
revoke all on function public.auction_create(text, text, text, uuid, jsonb, text) from public;
revoke all on function public.auction_act(text, text, text, text, jsonb) from public;
revoke all on function public.auction_manage_get(text, text, text) from public;
revoke all on function public.auction_owner(text, text, text) from public;
revoke all on function public.auction_bid(text, text, text, integer, bigint) from public;
revoke all on function public.auction_settle(text, text) from public;
revoke all on function public.auction_register(text, text, jsonb, text) from public;
revoke all on function public.auction_claim(text, text, uuid, text) from public;
revoke all on function public.auction_mine(text, uuid) from public;
revoke all on function public.auction_of_tournament(text, text) from public;
grant execute on function public.auction_get(text, text) to anon, authenticated;
grant execute on function public.auction_history(text, text) to anon, authenticated;
grant execute on function public.auction_image(text, text, text, integer, text) to anon, authenticated;
grant execute on function public.auction_create(text, text, text, uuid, jsonb, text) to anon, authenticated;
grant execute on function public.auction_act(text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.auction_manage_get(text, text, text) to anon, authenticated;
grant execute on function public.auction_owner(text, text, text) to anon, authenticated;
grant execute on function public.auction_bid(text, text, text, integer, bigint) to anon, authenticated;
grant execute on function public.auction_settle(text, text) to anon, authenticated;
grant execute on function public.auction_register(text, text, jsonb, text) to anon, authenticated;
grant execute on function public.auction_claim(text, text, uuid, text) to anon, authenticated;
grant execute on function public.auction_mine(text, uuid) to anon, authenticated;
grant execute on function public.auction_of_tournament(text, text) to anon, authenticated;

-- ── The hourly clearing of network hashes ─────────────────────────────
-- Made only where pg_cron is there and there is no job of that name: a second run makes no second
-- job, and one stopped by hand (cron.alter_job, active := false) stays stopped.
do $$
begin
  if to_regclass('cron.job') is not null and to_regprocedure('cron.schedule(text,text,text)') is not null then
    if not exists (select 1 from cron.job j where j.jobname = 'auction-hashes-clear') then
      perform cron.schedule('auction-hashes-clear', '17 * * * *', 'select private.auction_hashes_clear()');
    end if;
  end if;
end;
$$;
