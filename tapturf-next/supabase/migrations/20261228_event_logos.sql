-- A logo for an auction and for a live tournament (the site owner, 7 Dec
-- 2026: "Can we also give an option to add a logo for the auction and
-- tournament as well please?").
--
-- One small picture each, set by the organiser, shown beside the name on
-- the auction's and the tournament's own pages. It is the kind of picture
-- an auction already keeps for a team (20261216_auctions.sql,
-- private.auction_images: a team's logo, a player's photo): made small in
-- the organiser's browser (a square of 256 px at most, under 60000 bytes,
-- so the original file and whatever a camera wrote into it never leave
-- the phone), stored here as bytes, and served by the app's own route at
-- an address that carries its version.
--
-- Why a table of its own and not a row of private.auction_images: that
-- table is an auction's (its key starts with an auction's code and its
-- kinds are checked as 'p' and 't'), a tournament has no table of
-- pictures at all, and neither the auction's nor the tournament's big
-- change function is touched by this file. So:
--
--   private.event_logos (kind, code, mime, data, v, changes, updated_at)
--     kind     'auction' or 'tournament'
--     code     the auction's or the tournament's own code
--     v        the version: 1, 2, 3 ... while a logo shows; kept as a
--              negative once it is taken off, so a version is never used
--              twice and no old address ever serves a new picture
--     changes  how many times it was set (200 at most, then 'limit')
--
-- Functions, each checking the server's key itself, as every auction and
-- tournament function does (the routes are the only callers):
--
--   public.event_logo_set(p_key, p_kind, p_code, p_secret, p_mime, p_data)
--     the organiser's secret (an auction: one of private.auctions
--     .secret_hashes; a tournament: one of private.tournaments
--     .secret_hashes, or a manager's own from
--     20261225_tournament_helpers.sql, never a scorer's). p_data is the
--     picture in base64. Checked again here, whatever the route checked:
--     the type is one of three, the bytes are 16 to 60000 and start as a
--     file of that type starts. Answers { r: 'ok', v } or bad, forbidden,
--     gone, limit, unavailable.
--   public.event_logo_clear(p_key, p_kind, p_code, p_secret)
--     takes it off: the version goes negative and the bytes are written
--     over with zeros (no row is taken away). { r: 'ok' } also when
--     there was none.
--   public.event_logo(p_key, p_kind, p_code)
--     the picture as { mime, data, v }, only while it shows and its
--     auction or tournament is still on; null otherwise.
--   public.event_logo_v(p_key, p_kind, p_code)
--     its version alone (0 for none), which the page's own read carries
--     so the page knows the address to ask for.
--
-- A logo that is no longer shown is not kept either: when an auction or a
-- tournament is taken down (its status becomes 'removed'), a trigger on
-- that row writes its logo's bytes over, exactly as clearing it does. The
-- trigger can never fail the take-down: any error in it is a warning.
--
-- What is stored: the picture's bytes and type, its version, a count and
-- a time. No account, name, number, network address or device. A logo is
-- whatever picture the organiser chose; nothing checks what it shows, as
-- nothing checks a team's logo or a tournament's name. To take one off by
-- hand (someone asks, or it should not be there):
--   update private.event_logos set v = -abs(v), data = decode(repeat('00', 16), 'hex')
--    where kind = 'tournament' and code = '<code>';
-- Nothing here is tied to an account, so an account erasure has nothing
-- to clear in this table.
--
-- Additive: written without the three SQL keywords that take rows or
-- objects away and without a backslash. One new table, one new trigger
-- function with a trigger on each of two tables, five new functions. No
-- function from before is made again. Safe to run again. The app works
-- before this file: the routes find no function, no logo shows and the
-- picker says it is not available yet.
-- Test: scripts/sql-tests/event_logos.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
begin
  if to_regclass('private.auctions') is null or to_regprocedure('private.auction_secret_ok(bytea[], text)') is null then
    raise exception 'event_logos needs 20261216_auctions.sql first';
  end if;
  if to_regclass('private.tournaments') is null or to_regprocedure('private.live_key_ok(text)') is null then
    raise exception 'event_logos needs 20261102_live_tournaments.sql first';
  end if;
  if to_regprocedure('private.tournament_helper_role(text, bytea)') is null then
    raise exception 'event_logos needs 20261225_tournament_helpers.sql first';
  end if;
end;
$$;

-- ── 1. The pictures ────────────────────────────────────────

create table if not exists private.event_logos (
  kind text not null check (kind in ('auction', 'tournament')),
  code text not null check (code ~ '^[a-z0-9]{12}$'),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  data bytea not null check (octet_length(data) between 16 and 60000),
  v integer not null default 1,
  changes integer not null default 1 check (changes >= 1),
  updated_at timestamptz not null default now(),
  primary key (kind, code)
);
alter table private.event_logos enable row level security;
revoke all on private.event_logos from public, anon, authenticated;

-- ── 2. Who may, and what a picture is ──────────────────────

-- 'ok' for the organiser of that auction or tournament (a tournament's manager too), 'forbidden' for anyone
-- else, 'gone' when there is none or it was taken down.
create or replace function private.event_logo_may(p_kind text, p_code text, p_secret text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a private.auctions;
  t private.tournaments;
  v_hash bytea;
begin
  if p_secret is null or p_secret !~ '^[0-9a-f]{64}$' then
    return 'forbidden';
  end if;
  if p_kind = 'auction' then
    select * into a from private.auctions x where x.code = p_code;
    if a.code is null or a.status = 'removed' then
      return 'gone';
    end if;
    return case when private.auction_secret_ok(a.secret_hashes, p_secret) then 'ok' else 'forbidden' end;
  end if;
  select * into t from private.tournaments x where x.code = p_code;
  if t.code is null or t.status <> 'on' then
    return 'gone';
  end if;
  v_hash := sha256(convert_to(p_secret, 'UTF8'));
  if v_hash = any (t.secret_hashes) then
    return 'ok';
  end if;
  -- A manager the organiser added may; a scorer may not.
  return case when private.tournament_helper_role(p_code, v_hash) = 'manager' then 'ok' else 'forbidden' end;
end;
$$;
revoke all on function private.event_logo_may(text, text, text) from public, anon, authenticated;

-- Whether the auction or tournament is still on (a logo of one taken down is served to nobody).
create or replace function private.event_logo_on(p_kind text, p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case p_kind
           when 'auction' then exists (select 1 from private.auctions a where a.code = p_code and a.status <> 'removed')
           when 'tournament' then exists (select 1 from private.tournaments t where t.code = p_code and t.status = 'on')
           else false
         end;
$$;
revoke all on function private.event_logo_on(text, text) from public, anon, authenticated;

-- Bytes that start as a file of that type starts: JPEG, PNG, or WebP (RIFF....WEBP).
create or replace function private.event_logo_bytes_ok(p_mime text, p_bytes bytea)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    octet_length(p_bytes) between 16 and 60000
    and case p_mime
          when 'image/jpeg' then substring(p_bytes from 1 for 3) = decode('ffd8ff', 'hex')
          when 'image/png' then substring(p_bytes from 1 for 8) = decode('89504e470d0a1a0a', 'hex')
          when 'image/webp' then substring(p_bytes from 1 for 4) = decode('52494646', 'hex') and substring(p_bytes from 9 for 4) = decode('57454250', 'hex')
          else false
        end,
    false);
$$;
revoke all on function private.event_logo_bytes_ok(text, bytea) from public, anon, authenticated;

-- ── 3. Set, clear, read ────────────────────────────────────

create or replace function public.event_logo_set(p_key text, p_kind text, p_code text, p_secret text, p_mime text, p_data text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_may text;
  v_bytes bytea;
  v_changes integer;
  v_v integer;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_kind is null or p_kind not in ('auction', 'tournament')
     or p_code is null or p_code !~ '^[a-z0-9]{12}$'
     or p_mime is null or p_mime not in ('image/jpeg', 'image/png', 'image/webp')
     or p_data is null or length(p_data) < 24 or length(p_data) > 80004 or p_data !~ '^[A-Za-z0-9+/]+={0,2}$' or length(p_data) % 4 <> 0 then
    return jsonb_build_object('r', 'bad');
  end if;
  v_may := private.event_logo_may(p_kind, p_code, p_secret);
  if v_may <> 'ok' then
    return jsonb_build_object('r', v_may);
  end if;
  begin
    v_bytes := decode(p_data, 'base64');
  exception when others then
    return jsonb_build_object('r', 'bad');
  end;
  if not private.event_logo_bytes_ok(p_mime, v_bytes) then
    return jsonb_build_object('r', 'bad');
  end if;
  select l.changes into v_changes from private.event_logos l where l.kind = p_kind and l.code = p_code for update;
  if v_changes >= 200 then
    return jsonb_build_object('r', 'limit');
  end if;
  insert into private.event_logos as l (kind, code, mime, data)
  values (p_kind, p_code, p_mime, v_bytes)
  on conflict (kind, code) do update
    set mime = excluded.mime, data = excluded.data, v = abs(l.v) + 1, changes = l.changes + 1, updated_at = now()
  returning l.v into v_v;
  return jsonb_build_object('r', 'ok', 'v', v_v);
end;
$$;

create or replace function public.event_logo_clear(p_key text, p_kind text, p_code text, p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_may text;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_kind is null or p_kind not in ('auction', 'tournament') or p_code is null or p_code !~ '^[a-z0-9]{12}$' then
    return jsonb_build_object('r', 'bad');
  end if;
  v_may := private.event_logo_may(p_kind, p_code, p_secret);
  if v_may <> 'ok' then
    return jsonb_build_object('r', v_may);
  end if;
  update private.event_logos l
     set v = -abs(l.v), data = decode(repeat('00', 16), 'hex'), updated_at = now()
   where l.kind = p_kind and l.code = p_code and l.v > 0;
  return jsonb_build_object('r', 'ok');
end;
$$;

-- The picture, only while it shows and its auction or tournament is on.
create or replace function public.event_logo(p_key text, p_kind text, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.live_key_ok(p_key) then
    raise exception 'event_logo: bad key' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('auction', 'tournament') or p_code is null or p_code !~ '^[a-z0-9]{12}$' then
    return null;
  end if;
  if not private.event_logo_on(p_kind, p_code) then
    return null;
  end if;
  return (select jsonb_build_object('mime', l.mime, 'data', encode(l.data, 'base64'), 'v', l.v)
            from private.event_logos l where l.kind = p_kind and l.code = p_code and l.v > 0);
end;
$$;

-- Its version alone: 0 for none, one taken off, or an auction or tournament that is not on.
create or replace function public.event_logo_v(p_key text, p_kind text, p_code text)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.live_key_ok(p_key) then
    raise exception 'event_logo_v: bad key' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('auction', 'tournament') or p_code is null or p_code !~ '^[a-z0-9]{12}$' then
    return 0;
  end if;
  if not private.event_logo_on(p_kind, p_code) then
    return 0;
  end if;
  return coalesce((select l.v from private.event_logos l where l.kind = p_kind and l.code = p_code and l.v > 0), 0);
end;
$$;

revoke all on function public.event_logo_set(text, text, text, text, text, text) from public;
revoke all on function public.event_logo_clear(text, text, text, text) from public;
revoke all on function public.event_logo(text, text, text) from public;
revoke all on function public.event_logo_v(text, text, text) from public;
grant execute on function public.event_logo_set(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.event_logo_clear(text, text, text, text) to anon, authenticated;
grant execute on function public.event_logo(text, text, text) to anon, authenticated;
grant execute on function public.event_logo_v(text, text, text) to anon, authenticated;

-- ── 4. Taken down: the logo's bytes go too ─────────────────

create or replace function private.event_logo_on_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    update private.event_logos l
       set v = -abs(l.v), data = decode(repeat('00', 16), 'hex'), updated_at = now()
     where l.kind = tg_argv[0] and l.code = new.code and l.v > 0;
  exception when others then
    raise warning 'event logo: % % not written over: %', tg_argv[0], new.code, sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function private.event_logo_on_removed() from public, anon, authenticated;

create or replace trigger auctions_logo_on_removed
  after update of status on private.auctions
  for each row
  when (new.status = 'removed' and old.status is distinct from 'removed')
  execute function private.event_logo_on_removed('auction');

create or replace trigger tournaments_logo_on_removed
  after update of status on private.tournaments
  for each row
  when (new.status = 'removed' and old.status is distinct from 'removed')
  execute function private.event_logo_on_removed('tournament');
