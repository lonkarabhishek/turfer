-- Career numbers a player brings from CricHeroes (the site owner, 8 Dec
-- 2026: "explore possibilities of someone who wants to bring their
-- numbers from Cricheroes and we can get them added", then "go both" and
-- "clearly always label stats from where they are coming ... with links
-- and all").
--
-- They are the player's own word. TapTurf never reads CricHeroes' site:
-- the player types their totals, or uploads a screenshot of their own
-- stats screen, which the server has read for them and which they check
-- before saving (the picture is never kept, here or anywhere). So this
-- file keeps one set of self-declared numbers per account, with the link
-- to their CricHeroes profile when they gave one, and nothing else. The
-- set is never added into the stats from matches scored on TapTurf
-- (private.player_stats, 20261229_player_stats.sql): no function here
-- reads or writes that table, and none there reads this one. It earns no
-- medal. Every screen shows it apart, labelled self-declared, with the
-- link (lib/stats/imported.ts has the rules and every word).
--
-- New.
--   private.player_imports: one row per account. user_id, source
--     ('cricheroes'), link (https://cricheroes.com/player-profile/<number>
--     and at most a name after it, or null), n (the numbers: m, and of i
--     no r hs hsno avg sr f4 s6 c50 c100 ob wr w bw br eco c st ro only
--     the ones given), method (typed or screenshot), shown (false once
--     its player took it off, when n and the link are blanked too),
--     declared_on (India's date of the last save), day and day_saves
--     (for the 5 saves an India day), saves, created_at, updated_at.
--     Row level security on, no policy, no grant.
--   private.player_import_reads: user_id, day (India's), n: how many
--     screenshot reads that account asked for that day. Row level
--     security on, no policy, no grant.
--   private.player_import_int(p, k, hi) and private.player_import_dec(p,
--     k, hi): one whole number, or one number to two places, from 0 to
--     hi; null for anything that is not a number of at least 0.
--   private.player_import_numbers(p): the set rebuilt key by key, the
--     keys not given left out, so nothing else that was sent is kept.
--   public.player_import_set(p_key, p_user_id, p_link, p_numbers,
--     p_method): jsonb
--     The account key (private.account_key_ok), else {r: unavailable}.
--     {r: bad} for no account, a method that is neither, a link that is
--     not a CricHeroes player profile's, or numbers with no match count
--     of at least 1 or that cannot be anyone's (more innings than
--     matches, more not outs than innings, a highest score above the
--     runs, best bowling with more wickets than the total). {r: none}
--     when there is no such account. {r: limit} after 5 saves in one
--     India day. Else it keeps the set (written over the one before) and
--     answers {r: ok}.
--   public.player_import_of(p_key, p_user_id): jsonb
--     The account key. {r: ok, import}: that account's own set (source,
--     link, method, on, n), or null when it has none or took it off.
--     The server reads it for the player's own tab and for their public
--     profile.
--   public.player_import_clear(p_key, p_user_id): jsonb
--     The account key. The player takes their set off: it is shown no
--     more and its numbers and link are blanked. {r: ok}, or {r: none}
--     when there was none showing.
--   public.player_import_read_note(p_key, p_user_id): jsonb
--     The account key. Called before a screenshot is read for a player:
--     {r: ok, left} and one more read counted for that India day, or
--     {r: limit} past 6 a day (each read costs TapTurf money).
--
-- Read and left as it is: public.users (that the account exists). No
-- function from before is made again.
--
-- No foreign key to public.users: on an account erasure, clear that
-- account's private.player_imports and private.player_import_reads rows
-- by hand with its other rows. To take one set off by hand (someone
-- asks, or it should not be there):
--   update private.player_imports set shown = false, n = '{"m": 0}'::jsonb, link = null
--    where user_id = '<account>';
--
-- To stop it: revoke execute on public.player_import_set and
-- public.player_import_read_note from anon (nothing new is kept or read;
-- what is kept still shows), and on public.player_import_of to stop
-- showing it.
--
-- Additive: written without the three SQL keywords that take rows or
-- objects away and without a backslash. Safe to run again. The app works
-- before this file: the server finds no function, and nothing about
-- CricHeroes shows anywhere.
-- Test: scripts/sql-tests/player_imports.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('private.account_key_ok(text)') is null then
    raise exception 'player_imports needs 20261021_accounts_usernames.sql first';
  end if;
  if to_regclass('public.users') is null then
    raise exception 'player_imports needs public.users';
  end if;
end;
$$;

-- ── 1. The sets ────────────────────────────────────────────

create table if not exists private.player_imports (
  user_id uuid primary key,
  source text not null default 'cricheroes' check (source = 'cricheroes'),
  link text check (link is null or (char_length(link) <= 140 and link ~ '^https://cricheroes[.]com/player-profile/[0-9]{1,12}(/[A-Za-z0-9._-]{1,80})?$')),
  n jsonb not null check (jsonb_typeof(n) = 'object'),
  method text not null default 'typed' check (method in ('typed', 'screenshot')),
  shown boolean not null default true,
  declared_on date not null,
  day date not null,
  day_saves integer not null default 1,
  saves integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table private.player_imports enable row level security;
revoke all on private.player_imports from public, anon, authenticated;
comment on table private.player_imports is 'One set of self-declared career cricket numbers per account, from CricHeroes, typed by the player or read from a screenshot they uploaded and checked, with their CricHeroes profile link when given. Never added into the stats scored on TapTurf, and never read with them. Written only by public.player_import_set and public.player_import_clear. No foreign key: clear an account''s row by hand on an erasure.';

create table if not exists private.player_import_reads (
  user_id uuid not null,
  day date not null,
  n integer not null default 1,
  primary key (user_id, day)
);
alter table private.player_import_reads enable row level security;
revoke all on private.player_import_reads from public, anon, authenticated;
comment on table private.player_import_reads is 'How many screenshot reads an account asked for on one India day, for the daily limit. No picture and nothing read from one is kept here.';

-- ── 2. What a set may hold ─────────────────────────────────

create or replace function private.player_import_int(p jsonb, k text, hi integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p -> k) = 'number' and (p ->> k)::numeric >= 0
              then least(hi::numeric, floor((p ->> k)::numeric))::integer end;
$$;
revoke all on function private.player_import_int(jsonb, text, integer) from public, anon, authenticated;

create or replace function private.player_import_dec(p jsonb, k text, hi numeric)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p -> k) = 'number' and (p ->> k)::numeric >= 0
              then least(hi, round((p ->> k)::numeric, 2)) end;
$$;
revoke all on function private.player_import_dec(jsonb, text, numeric) from public, anon, authenticated;

create or replace function private.player_import_numbers(p jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'm', private.player_import_int(p, 'm', 5000),
    'i', private.player_import_int(p, 'i', 5000),
    'no', private.player_import_int(p, 'no', 5000),
    'r', private.player_import_int(p, 'r', 200000),
    'hs', private.player_import_int(p, 'hs', 999),
    'hsno', case when private.player_import_int(p, 'hs', 999) is not null and p -> 'hsno' = 'true'::jsonb then true end,
    'avg', private.player_import_dec(p, 'avg', 999.99),
    'sr', private.player_import_dec(p, 'sr', 999.99),
    'f4', private.player_import_int(p, 'f4', 50000),
    's6', private.player_import_int(p, 's6', 50000),
    'c50', private.player_import_int(p, 'c50', 5000),
    'c100', private.player_import_int(p, 'c100', 5000),
    'ob', private.player_import_int(p, 'ob', 300000),
    'wr', private.player_import_int(p, 'wr', 300000),
    'w', private.player_import_int(p, 'w', 10000),
    'bw', private.player_import_int(p, 'bw', 10),
    'br', private.player_import_int(p, 'br', 999),
    'eco', private.player_import_dec(p, 'eco', 99.99),
    'c', private.player_import_int(p, 'c', 5000),
    'st', private.player_import_int(p, 'st', 5000),
    'ro', private.player_import_int(p, 'ro', 5000)
  ));
$$;
revoke all on function private.player_import_numbers(jsonb) from public, anon, authenticated;

-- ── 3. Saving, reading, taking off ─────────────────────────

create or replace function public.player_import_set(p_key text, p_user_id uuid, p_link text, p_numbers jsonb, p_method text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n jsonb;
  v_m integer;
  v_i integer;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_row private.player_imports;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_method is null or p_method not in ('typed', 'screenshot')
     or p_numbers is null or jsonb_typeof(p_numbers) <> 'object'
     or (p_link is not null and (char_length(p_link) > 140 or p_link !~ '^https://cricheroes[.]com/player-profile/[0-9]{1,12}(/[A-Za-z0-9._-]{1,80})?$')) then
    return jsonb_build_object('r', 'bad');
  end if;
  v_n := private.player_import_numbers(p_numbers);
  v_m := coalesce((v_n ->> 'm')::integer, 0);
  v_i := coalesce((v_n ->> 'i')::integer, v_m);
  -- Only what cannot be true of anyone is refused: the numbers are the player's word.
  if v_m < 1
     or v_i > v_m
     or coalesce((v_n ->> 'no')::integer, 0) > v_i
     or coalesce((v_n ->> 'hs')::integer, 0) > coalesce((v_n ->> 'r')::integer, 200000)
     or coalesce((v_n ->> 'c50')::integer, 0) + coalesce((v_n ->> 'c100')::integer, 0) > v_i
     or coalesce((v_n ->> 'bw')::integer, 0) > coalesce((v_n ->> 'w')::integer, 10000)
     or (v_n ? 'br' and not v_n ? 'bw') then
    return jsonb_build_object('r', 'bad');
  end if;
  if not exists (select 1 from public.users u where u.id = p_user_id) then
    return jsonb_build_object('r', 'none');
  end if;

  select * into v_row from private.player_imports x where x.user_id = p_user_id for update;
  if found and v_row.day = v_today and v_row.day_saves >= 5 then
    return jsonb_build_object('r', 'limit');
  end if;
  insert into private.player_imports as x (user_id, source, link, n, method, shown, declared_on, day, day_saves, saves)
  values (p_user_id, 'cricheroes', p_link, v_n, p_method, true, v_today, v_today, 1, 1)
  on conflict (user_id) do update
    set link = excluded.link, n = excluded.n, method = excluded.method, shown = true, declared_on = excluded.declared_on,
        day_saves = case when x.day = excluded.day then x.day_saves + 1 else 1 end,
        day = excluded.day, saves = x.saves + 1, updated_at = now();
  return jsonb_build_object('r', 'ok');
end;
$$;
revoke all on function public.player_import_set(text, uuid, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.player_import_set(text, uuid, text, jsonb, text) to anon;
comment on function public.player_import_set(text, uuid, text, jsonb, text) is 'Server key only (the account key): a player saves their own self-declared career numbers from CricHeroes, with their CricHeroes profile link when given. Bounded numbers under known keys only; 5 saves an India day. Never touches the stats scored on TapTurf.';

create or replace function public.player_import_of(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  return jsonb_build_object('r', 'ok', 'import', (
    select jsonb_build_object('source', x.source, 'link', x.link, 'method', x.method, 'on', to_char(x.declared_on, 'YYYY-MM-DD'), 'n', x.n)
      from private.player_imports x
     where x.user_id = p_user_id and x.shown and coalesce((x.n ->> 'm')::integer, 0) >= 1));
end;
$$;
revoke all on function public.player_import_of(text, uuid) from public, anon, authenticated;
grant execute on function public.player_import_of(text, uuid) to anon;
comment on function public.player_import_of(text, uuid) is 'Server key only (the account key): one account''s own self-declared career numbers from CricHeroes, or null when it has none or took them off. Never another account''s, never an id of anyone.';

create or replace function public.player_import_clear(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  update private.player_imports x
     set shown = false, n = jsonb_build_object('m', 0), link = null, updated_at = now()
   where x.user_id = p_user_id and x.shown;
  get diagnostics v_rows = row_count;
  return jsonb_build_object('r', case when v_rows > 0 then 'ok' else 'none' end);
end;
$$;
revoke all on function public.player_import_clear(text, uuid) from public, anon, authenticated;
grant execute on function public.player_import_clear(text, uuid) to anon;
comment on function public.player_import_clear(text, uuid) is 'Server key only (the account key): a player takes their self-declared CricHeroes numbers off. The row stays, blank and not shown.';

create or replace function public.player_import_read_note(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_n integer;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  insert into private.player_import_reads as x (user_id, day, n)
  values (p_user_id, v_today, 1)
  on conflict (user_id, day) do update set n = x.n + 1 where x.n < 6
  returning x.n into v_n;
  if v_n is null then
    return jsonb_build_object('r', 'limit');
  end if;
  return jsonb_build_object('r', 'ok', 'left', 6 - v_n);
end;
$$;
revoke all on function public.player_import_read_note(text, uuid) from public, anon, authenticated;
grant execute on function public.player_import_read_note(text, uuid) to anon;
comment on function public.player_import_read_note(text, uuid) is 'Server key only (the account key): counts one screenshot read for an account today, or answers limit past 6 an India day. Called before the picture is read; nothing of the picture is kept.';
