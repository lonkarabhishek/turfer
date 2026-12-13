set local lock_timeout = '5s';
-- Live player auctions: notifications while the app or the page is closed
-- (13 Dec 2026).
--
-- The site owner: "Can you use live notifications for a person who was
-- looking at an auction and then minimizes the app", then, asked about
-- this change by name: "Go ahead with all".
--
-- What is sent, as ordinary in-app notifications (public.notifications),
-- so the push that is already there takes them to phones (Expo,
-- 20270111_expo_push.sql) and browsers (Web Push, 20261102_web_push.sql),
-- and they are in the Me tab's Alerts:
--   to a team's tagged owner (private.auction_teams.owner_username,
--   20261222_auction_owner_tags.sql), with no sign-up:
--     auction_outbid    "You were outbid on Rahul": another team's bid
--                       topped theirs; at most one a minute per auction.
--     auction_won       "Rahul joins Kings for 9,000 pts": their team
--                       bought a player.
--   to followers (someone who tapped Notify me on the auction, for 12
--   hours, private.auction_follows):
--     auction_sale      "Sold: Rahul to Kings for 9,000 pts": at most one
--                       every 2 minutes; sales in between are folded into
--                       the next one ("and 2 more since the last alert").
--     auction_paused, auction_resumed: at most one of each every 5 minutes.
--     auction_finished: the auction finished (tagged owners get it too);
--                       following ends with it.
-- Each opens the auction (private.push_url learns metadata.auction below).
-- No email: private.email_kind_of knows none of these types.
--
-- New:
--   private.auction_follows (code, user_id, until, last_sale_at, pending,
--     created_at): who follows which auction until when. RLS on, no
--     grant. No foreign key to public.users: on an account erasure, clear
--     its rows by hand with its other rows (they end by themselves 12
--     hours after the tap).
--   private.auction_alert_marks (code, user_id, k, at): when each throttled
--     kind was last sent to whom, for the limits above. Same rules.
--   private.auction_money(amount, unit): an amount as the pages write it
--     ("₹12.5 L", "45,000 pts"; lib/auction/rules.ts money).
--   public.auction_follow(p_key, p_code, p_user_id, p_on): the signed-in
--     account (the route works it out from the sign-in) starts or stops
--     following. {r: ok, following, until} | unavailable (key) | gone (no
--     such auction, taken down, or finished, for a start) | limit (20
--     auctions followed at once) | bad.
--   public.auction_follow_state(p_key, p_code, p_user_id): {following,
--     until}, for the button.
--   private.auction_alerts_on_event(): the trigger function, after insert
--     on private.auction_events for bid, sold, pause, resume and finish.
--     It never fails the desk's change: any error is a warning and the
--     event stands. An undo sends nothing and takes nothing back.
--   private.push_url (made again): the same answer as before for every
--     notification there is, plus '/auction/<code>' for one whose metadata
--     has auction. The guard takes the body only as
--     20261102_web_push.sql left it (md5 7194c64e4d38986c2f21fe7b60f911f8) or as
--     this file leaves it (f589149bf35eaa950a9a4840b3beae9c).
--
-- Additive otherwise: two tables, functions, one trigger. Safe to run
-- again. Written without the destructive SQL keywords and without the
-- escape character. Apply only after the deploy with
-- /api/auction/[code]/follow is READY, and never while a production build
-- is running. Before this file: the route finds no function, the app and
-- the page offer no Notify me, and nothing is sent. Check:
-- scripts/sql-tests/auction_alerts.check.mjs.

do $$
declare
  v_src text;
begin
  if to_regclass('private.auction_events') is null or to_regclass('private.auction_teams') is null
     or to_regprocedure('private.live_key_ok(text)') is null then
    raise exception 'auction alerts: apply 20261216_auctions.sql first';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'private' and table_name = 'auction_teams' and column_name = 'owner_username') then
    raise exception 'auction alerts: apply 20261222_auction_owner_tags.sql first';
  end if;
  if to_regclass('public.notifications') is null or to_regclass('public.usernames') is null then
    raise exception 'auction alerts: public.notifications and public.usernames are needed';
  end if;
  select p.prosrc into v_src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private' and p.proname = 'push_url';
  if v_src is null then
    raise exception 'auction alerts: apply 20261102_web_push.sql first';
  end if;
  if md5(v_src) not in ('7194c64e4d38986c2f21fe7b60f911f8', 'f589149bf35eaa950a9a4840b3beae9c') then
    raise exception 'auction alerts: private.push_url is not the body this file expects (md5 %)', md5(v_src);
  end if;
end;
$$;

create table if not exists private.auction_follows (
  code text not null references private.auctions (code),
  user_id uuid not null,
  until timestamptz not null,
  last_sale_at timestamptz,
  pending integer not null default 0 check (pending >= 0),
  created_at timestamptz not null default now(),
  primary key (code, user_id)
);
alter table private.auction_follows enable row level security;
revoke all on private.auction_follows from public, anon, authenticated;
create index if not exists auction_follows_user_idx on private.auction_follows (user_id, until);
comment on table private.auction_follows is
  'Notify me on a live auction (20270106_auction_alerts.sql): who follows which auction until when. No foreign key: clear an erased account''s rows by hand.';

create table if not exists private.auction_alert_marks (
  code text not null references private.auctions (code),
  user_id uuid not null,
  k text not null check (k in ('outbid', 'pause', 'resume')),
  at timestamptz not null default now(),
  primary key (code, user_id, k)
);
alter table private.auction_alert_marks enable row level security;
revoke all on private.auction_alert_marks from public, anon, authenticated;
comment on table private.auction_alert_marks is
  'When a throttled auction notification was last sent to whom (20270106_auction_alerts.sql). No foreign key: clear an erased account''s rows by hand.';

-- An amount as the pages write it: "₹12.5 L", "1.25 Cr", "45,000 pts" (India's grouping).
create or replace function private.auction_money(p_amount bigint, p_unit text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v numeric := abs(coalesce(p_amount, 0));
  s text;
  g text;
  head text;
  tail text;
begin
  if v >= 10000000 then
    s := trim(trailing '.' from trim(trailing '0' from to_char(round(v / 10000000, 2), 'FM999999990.00'))) || ' Cr';
  elsif v >= 100000 then
    s := trim(trailing '.' from trim(trailing '0' from to_char(round(v / 100000, 2), 'FM999999990.00'))) || ' L';
  else
    g := v::bigint::text;
    if char_length(g) > 3 then
      head := left(g, char_length(g) - 3);
      tail := right(g, 3);
      s := ',' || tail;
      while char_length(head) > 2 loop
        s := ',' || right(head, 2) || s;
        head := left(head, char_length(head) - 2);
      end loop;
      s := head || s;
    else
      s := g;
    end if;
  end if;
  if p_amount < 0 then
    s := '-' || s;
  end if;
  return case when p_unit = 'rupees' then '₹' || s else s || ' pts' end;
end;
$$;
revoke all on function private.auction_money(bigint, text) from public, anon, authenticated;

-- Notify me: on or off, for the account the route verified.
create or replace function public.auction_follow(p_key text, p_code text, p_user_id uuid, p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_until timestamptz;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_user_id is null or p_on is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select a.status into v_status from private.auctions a where a.code = p_code;
  if v_status is null or v_status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not p_on then
    update private.auction_follows set until = least(until, now()) where code = p_code and user_id = p_user_id;
    return jsonb_build_object('r', 'ok', 'following', false, 'until', null);
  end if;
  if v_status = 'done' then
    return jsonb_build_object('r', 'gone');
  end if;
  if (select count(*) from private.auction_follows f
       where f.user_id = p_user_id and f.until > now() and f.code <> p_code) >= 20 then
    return jsonb_build_object('r', 'limit');
  end if;
  v_until := now() + interval '12 hours';
  insert into private.auction_follows as f (code, user_id, until)
  values (p_code, p_user_id, v_until)
  on conflict (code, user_id) do update set until = excluded.until,
    pending = case when f.until > now() then f.pending else 0 end;
  return jsonb_build_object('r', 'ok', 'following', true, 'until', v_until);
end;
$$;
revoke all on function public.auction_follow(text, text, uuid, boolean) from public;
grant execute on function public.auction_follow(text, text, uuid, boolean) to anon, authenticated;

create or replace function public.auction_follow_state(p_key text, p_code text, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_until timestamptz;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_user_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select f.until into v_until from private.auction_follows f where f.code = p_code and f.user_id = p_user_id and f.until > now();
  return jsonb_build_object('r', 'ok', 'following', v_until is not null, 'until', v_until);
end;
$$;
revoke all on function public.auction_follow_state(text, text, uuid) from public;
grant execute on function public.auction_follow_state(text, text, uuid) to anon, authenticated;

-- A team's tagged owner, as an account: the username's account, or null.
create or replace function private.auction_team_owner_account(p_code text, p_team smallint)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.user_id
    from private.auction_teams t
    join public.usernames u on u.username = t.owner_username
   where t.code = p_code and t.id = p_team and not t.removed and t.owner_username is not null
   limit 1;
$$;
revoke all on function private.auction_team_owner_account(text, smallint) from public, anon, authenticated;

-- One notification, opening the auction.
create or replace function private.auction_alert(p_user_id uuid, p_type text, p_code text, p_title text, p_message text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, title, message, metadata, is_read)
  values (p_user_id, p_type, left(p_title, 120), left(p_message, 300), jsonb_build_object('auction', p_code), false);
$$;
revoke all on function private.auction_alert(uuid, text, text, text, text) from public, anon, authenticated;

-- Throttle: true (and noted) when this kind may go to this account now.
create or replace function private.auction_alert_due(p_code text, p_user_id uuid, p_k text, p_gap interval)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  insert into private.auction_alert_marks as m (code, user_id, k, at) values (p_code, p_user_id, p_k, now())
  on conflict (code, user_id, k) do update set at = excluded.at where m.at <= now() - p_gap;
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;
revoke all on function private.auction_alert_due(text, uuid, text, interval) from public, anon, authenticated;

create or replace function private.auction_alerts_on_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  v_unit text;
  v_player text;
  v_team text;
  v_prev smallint;
  v_owner uuid;
  v_winner uuid;
  f record;
  v_more text;
begin
  begin
    select x.name, x.settings ->> 'unit' as unit into a from private.auctions x where x.code = new.code;
    if a.name is null then
      return null;
    end if;
    v_unit := coalesce(a.unit, 'points');

    if new.k = 'bid' then
      -- The team that led this lot before this bid, if another: its tagged owner was outbid.
      select e.team into v_prev from private.auction_events e
       where e.code = new.code and e.lot = new.lot and e.k = 'bid' and not e.undone and e.id < new.id
       order by e.id desc limit 1;
      if v_prev is not null and v_prev is distinct from new.team then
        v_owner := private.auction_team_owner_account(new.code, v_prev);
        if v_owner is not null and private.auction_alert_due(new.code, v_owner, 'outbid', interval '1 minute') then
          select p.name into v_player from private.auction_players p where p.code = new.code and p.id = new.player;
          select t.name into v_team from private.auction_teams t where t.code = new.code and t.id = new.team;
          perform private.auction_alert(v_owner, 'auction_outbid', new.code,
            'You were outbid on ' || coalesce(v_player, 'the player on the block'),
            coalesce(v_team, 'Another team') || ' bid ' || private.auction_money(new.amount, v_unit) || ' in ' || a.name || '.');
        end if;
      end if;

    elsif new.k = 'sold' then
      select p.name into v_player from private.auction_players p where p.code = new.code and p.id = new.player;
      select t.name into v_team from private.auction_teams t where t.code = new.code and t.id = new.team;
      v_winner := private.auction_team_owner_account(new.code, new.team);
      if v_winner is not null then
        perform private.auction_alert(v_winner, 'auction_won', new.code,
          coalesce(v_player, 'A player') || ' joins ' || coalesce(v_team, 'your team'),
          coalesce(v_team, 'Your team') || ' bought ' || coalesce(v_player, 'a player') || ' for ' || private.auction_money(new.amount, v_unit) || ' in ' || a.name || '.');
      end if;
      for f in select x.user_id, x.last_sale_at, x.pending from private.auction_follows x
                where x.code = new.code and x.until > now() and x.user_id is distinct from v_winner
                order by x.created_at limit 500 loop
        if f.last_sale_at is null or f.last_sale_at <= now() - interval '2 minutes' then
          v_more := case when f.pending > 0 then ' And ' || f.pending || ' more sold since the last alert.' else '' end;
          perform private.auction_alert(f.user_id, 'auction_sale', new.code,
            'Sold: ' || coalesce(v_player, 'a player') || ' to ' || coalesce(v_team, 'a team'),
            'For ' || private.auction_money(new.amount, v_unit) || ' in ' || a.name || '.' || v_more);
          update private.auction_follows set last_sale_at = now(), pending = 0 where code = new.code and user_id = f.user_id;
        else
          update private.auction_follows set pending = pending + 1 where code = new.code and user_id = f.user_id;
        end if;
      end loop;

    elsif new.k in ('pause', 'resume') then
      for f in select x.user_id from private.auction_follows x
                where x.code = new.code and x.until > now() order by x.created_at limit 500 loop
        if private.auction_alert_due(new.code, f.user_id, new.k, interval '5 minutes') then
          perform private.auction_alert(f.user_id, case when new.k = 'pause' then 'auction_paused' else 'auction_resumed' end, new.code,
            case when new.k = 'pause' then a.name || ' is paused' else a.name || ' is back on' end,
            case when new.k = 'pause' then 'Bidding stopped for now. You''ll hear when it is back on.' else 'Bidding is on again.' end);
        end if;
      end loop;

    elsif new.k = 'finish' then
      for f in select distinct on (w.user_id) w.user_id, w.pending
                 from (select x.user_id, x.pending from private.auction_follows x
                        where x.code = new.code and x.until > now()
                       union all
                       select u.user_id, 0 from private.auction_teams t join public.usernames u on u.username = t.owner_username
                        where t.code = new.code and not t.removed and t.owner_username is not null) w
                order by w.user_id, w.pending desc
                limit 600 loop
        perform private.auction_alert(f.user_id, 'auction_finished', new.code,
          a.name || ' has finished',
          'Every squad and what each player went for are on the auction''s page.' ||
          case when f.pending > 0 then ' ' || f.pending || ' sold since your last alert.' else '' end);
      end loop;
      update private.auction_follows set until = least(until, now()), pending = 0 where code = new.code and until > now();
    end if;
  exception when others then
    raise warning 'auction alerts: % (%)', sqlerrm, sqlstate;
  end;
  return null;
end;
$$;
revoke all on function private.auction_alerts_on_event() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'auction_events_alerts' and tgrelid = 'private.auction_events'::regclass) then
    create trigger auction_events_alerts
      after insert on private.auction_events
      for each row
      when (new.k in ('bid', 'sold', 'pause', 'resume', 'finish'))
      execute function private.auction_alerts_on_event();
  end if;
end;
$$;

-- Where a notification opens: as before, plus an auction's page.
create or replace function private.push_url(p_type text, p_metadata jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
           when v.game ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then '/game/' || lower(v.game)
           when v.auction ~ '^[a-z0-9]{12}$' then '/auction/' || v.auction
           else '/dashboard?tab=notifications'
         end
    from (select case when jsonb_typeof(p_metadata) = 'object'
                      then coalesce(nullif(p_metadata ->> 'gameId', ''), p_metadata ->> 'game_id')
                 end as game,
                 case when jsonb_typeof(p_metadata) = 'object' then p_metadata ->> 'auction' end as auction) v;
$$;
revoke all on function private.push_url(text, jsonb) from public, anon, authenticated;
