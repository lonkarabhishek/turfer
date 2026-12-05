-- Live player auctions: two guardrails.
--
-- The site owner, 5 Dec 2026, the day auctions went live: "for player
-- registration ask for sign in first" and "add some guardrails that not
-- more than 2 auctions allowed per person for a week".
--
-- 1. A player who puts their own name in on an auction's registration
--    link is signed in. The route verifies the sign-in and hands the
--    account to public.auction_register_as, which keeps it on the
--    registration (private.auction_players.user_id) for one purpose: one
--    account puts in at most 5 names for one auction, whatever became of
--    them (a name turned away does not give the place back). The account is
--    never served: not to the organiser, not to followers, not in a report.
--    A player who asks for it on the form ("show my TapTurf profile and
--    medals on my player card") is tagged with their own username, and only
--    when their profile is public at that moment (public.usernames.taggable):
--    the same link the organiser can make by hand on the desk.
--    public.auction_register (20261216_auctions.sql) is left as it is; the
--    app no longer calls it once this file is applied.
--
-- 2. One account starts at most 2 auctions in any 7 days. An auction taken
--    down still counts (taking one down is no way round the limit). The
--    answer says when the next one may be started. The site owner's own
--    accounts (private.email_site_owner, 20261110_email.sql) are not
--    counted, so the limit never stops the site's own rehearsals.
--
-- Changed: one function, public.auction_create, by create or replace with
-- the same arguments. Its body in 20261216_auctions.sql has md5
-- e75056735c0b81a68e6b1e4f6c5e7329 (equal to production on 5 Dec 2026); with
-- this file it has md5 67e642e88f8637c0ce77f8a353796ced. The guard below
-- refuses any other body, so this never writes over a change it has not seen.
-- What is added to it is the weekly limit and nothing else.
--
-- What is stored that was not: the account on a registration. No foreign
-- key to public.users, like the other private per-user tables: on an
-- account erasure set private.auction_players.user_id to null for that
-- account by hand, with its other rows.
--
-- The app works before this file is applied: registration asks for the
-- sign-in and uses public.auction_register (no account kept, no limit per
-- account), and the weekly limit is simply not there yet.
--
-- Additive: one column, one index, one new function, one function made
-- again. No job. Written without the destructive SQL keywords. Safe to run
-- again. Check: scripts/sql-tests/auction_guardrails.check.mjs.

do $$
declare
  v_md5 text;
begin
  if to_regclass('private.auction_players') is null
     or to_regprocedure('public.auction_create(text,text,text,uuid,jsonb,text)') is null
     or to_regprocedure('public.auction_register(text,text,jsonb,text)') is null
     or to_regprocedure('private.auction_hashes_clear()') is null
     or to_regprocedure('private.auction_ms(timestamptz)') is null
     or to_regclass('public.usernames') is null then
    raise exception 'auction guardrails: apply 20261216_auctions.sql first (and 20261021_accounts_usernames.sql)';
  end if;
  select md5(p.prosrc) into v_md5 from pg_proc p where p.oid = to_regprocedure('public.auction_create(text,text,text,uuid,jsonb,text)');
  if v_md5 not in ('e75056735c0b81a68e6b1e4f6c5e7329', '67e642e88f8637c0ce77f8a353796ced') then
    raise exception 'auction guardrails: public.auction_create is not the body this file was written against (md5 %)', v_md5;
  end if;
end;
$$;

-- ── The account on a registration ─────────────────────────────────────

alter table private.auction_players add column if not exists user_id uuid;
create index if not exists auction_players_user_idx on private.auction_players (code, user_id) where user_id is not null;

-- Whether an account is the site owner's own (never counted against the weekly limit). The helper
-- is from 20261110_email.sql; where it is not there, nobody is.
create or replace function private.auction_site_owner(p_user_id uuid)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_user_id is null or to_regprocedure('private.email_site_owner(uuid)') is null then
    return false;
  end if;
  return coalesce(private.email_site_owner(p_user_id), false);
exception when others then
  return false;
end;
$$;
revoke all on function private.auction_site_owner(uuid) from public, anon, authenticated;

-- A signed-in player puts their own name in: {name, role, stats, photo: {mime, data}, profile}. It waits
-- for the organiser's yes and is shown to nobody until then. profile true: the player is tagged with their
-- own TapTurf username, when their profile is public now. {r}: ok, closed (registration is off, or the
-- auction is over), limit (this network sent 40 today, or 300 are waiting), mine (this account has put
-- in 5 names for this auction already), gone, bad, unavailable.
create or replace function public.auction_register_as(p_key text, p_code text, p_user_id uuid, p_data jsonb, p_ip_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.auctions;
  v_id integer;
  v_username text;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_user_id is null
     or p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{32}$'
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
  -- One account, 5 names for one auction, whatever became of them.
  if (select count(*) from private.auction_players x where x.code = p_code and x.user_id = p_user_id) >= 5 then
    return jsonb_build_object('r', 'mine');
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
  -- Asked for on the form: the player's own username, only when their profile is public now, and on one
  -- name an auction (a second name from the same account is a friend's, and wears nobody's medals).
  if (p_data ->> 'profile') = 'true' then
    select n.username into v_username from public.usernames n
     where n.user_id = p_user_id and n.taggable
       and not exists (select 1 from private.auction_players x
                        where x.code = p_code and x.username = n.username and x.status in ('pending', 'upcoming', 'sold', 'unsold'));
  end if;
  begin
    insert into private.auction_players (code, id, name, role, base, stats, status, source, ip_hash, user_id, username)
    values (p_code, v_id, p_data ->> 'name', nullif(p_data ->> 'role', ''), (a.settings ->> 'basePrice')::bigint,
            coalesce(case when jsonb_typeof(p_data -> 'stats') = 'object' then p_data -> 'stats' end, '{}'::jsonb), 'pending', 'registered', p_ip_hash, p_user_id, v_username);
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
revoke all on function public.auction_register_as(text, text, uuid, jsonb, text) from public;
grant execute on function public.auction_register_as(text, text, uuid, jsonb, text) to anon, authenticated;

-- ── Two auctions an account in 7 days ─────────────────────────────────

-- p_data: { name, settings, teams: [{name, short, color, owner, purse}] } as the route read it
-- (lib/auction/payload.ts readCreate). {r}: ok, taken (the code is in use: mint another),
-- week (this account started 2 in the last 7 days; `next` is when it may start another, server ms),
-- limit (this network made too many), busy (site-wide), bad, unavailable (a wrong key).
create or replace function public.auction_create(p_key text, p_code text, p_secret text, p_user_id uuid, p_data jsonb, p_ip_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_teams integer;
  v_next timestamptz;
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

  -- One account starts at most 2 auctions in any 7 days; one taken down still counts. The next may be
  -- started when the older of its newest two is 7 days old. The site owner's own accounts are not counted.
  if not private.auction_site_owner(p_user_id) then
    select min(y.created_at) + interval '7 days' into v_next
      from (select a.created_at from private.auctions a
             where a.user_id = p_user_id and a.created_at > now() - interval '7 days'
             order by a.created_at desc limit 2) y
    having count(*) >= 2;
    if v_next is not null then
      return jsonb_build_object('r', 'week', 'next', private.auction_ms(v_next));
    end if;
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
