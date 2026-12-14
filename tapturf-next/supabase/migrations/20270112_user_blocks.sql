set local lock_timeout = '5s';

-- Blocking and reporting another player (the site owner, 14 Dec 2026, before the App Store review: "Yes, add block").
-- Apple asks an app where people reach each other to let a person block someone and report them. On TapTurf one
-- player reaches another by a join request (to a game they host) and by a tag (a host adding a player to a game).
--
-- Tables (schema private, RLS on, no policy, no grant to anyone; only the functions below read or write them):
--   private.user_blocks   one row per (blocker, blocked); unblocking sets active false. No foreign key to public.users: on an account erasure,
--                         clear its rows by hand (blocker or blocked) with its other rows.
--   private.user_reports  one row per report: who reported whom, a reason from a fixed list, an optional note of
--                         300 characters and where it was sent from. Same note on erasure.
--
-- Functions (server key, private.account_key_ok, as listing_request_add; the routes pass the verified caller):
--   public.user_block_set(p_key, p_user_id, p_target, p_username, p_on)  block or unblock one account, named by its
--        id or its username: r ok with blocked, or bad, self, missing, limit (200 blocks at most).
--   public.user_blocks_mine(p_key, p_user_id)  the caller's blocks, newest first: id, name, photo, and the username
--        only while it is public.
--   public.user_block_check(p_key, p_user_id, p_game_id)  whether the caller and the game's host block each other
--        (either way): the request route asks first, so a blocked person is told plainly that they cannot ask.
--   public.user_report_add(p_key, p_user_id, p_target, p_username, p_reason, p_note, p_context, p_block)  keeps a
--        report (10 a reporter a day), blocks too when p_block, and tells the site owner's own accounts in the app
--        (user_report_new, 30 a day at most; no email: private.email_kind_of knows no such type).
--   public.admin_user_reports(p_firebase_token, p_limit)  the newest reports, the site owner only.
--
-- What a block does, both ways, enforced here and not only in the app:
--   * no join request between them: a trigger on public.game_requests refuses the row (the route asks first and
--     answers not_allowed; the trigger is the backstop for any other way in);
--   * no tag between them: private.game_tags_add skips that player (one line added; the guard takes the body only as
--     production had it on 14 Dec 2026, md5 of its source 994da5fdde4315d2e563f8ff96f10519, or as this file leaves it,
--     04742bcfe6f1eac64d613f8dc34cd611).
-- What it does not do (said in the app): requests and tags made before the block stay as they are; a person already
-- in a game stays in it; names on auctions, tournaments and live scores are not changed.

do $$
declare
  v_src text;
begin
  if to_regprocedure('private.account_key_ok(text)') is null or to_regprocedure('private.email_site_owner(uuid)') is null
     or to_regprocedure('public._is_site_owner(text)') is null then
    raise exception 'user blocks: the account and email files are needed first';
  end if;
  if to_regclass('public.game_requests') is null or to_regclass('private.game_tags') is null
     or to_regclass('public.usernames') is null or to_regclass('public.notifications') is null then
    raise exception 'user blocks: the games, usernames and notifications tables are needed first';
  end if;
  select p.prosrc into v_src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private' and p.proname = 'game_tags_add';
  if v_src is null then
    raise exception 'user blocks: apply 20261118_game_tags_shown.sql first';
  end if;
  if md5(v_src) not in ('994da5fdde4315d2e563f8ff96f10519', '04742bcfe6f1eac64d613f8dc34cd611') then
    raise exception 'user blocks: private.game_tags_add is not the body this file expects (md5 %)', md5(v_src);
  end if;
end;
$$;

-- ── 1. Tables ──────────────────────────────────────────────

create table if not exists private.user_blocks (
  blocker uuid not null,
  blocked uuid not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  constraint user_blocks_not_self check (blocker <> blocked)
);
create index if not exists user_blocks_blocked on private.user_blocks (blocked);
alter table private.user_blocks enable row level security;
revoke all on private.user_blocks from public, anon, authenticated;

create table if not exists private.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null,
  reported uuid not null,
  reason text not null check (reason in ('abuse', 'spam', 'fake', 'unsafe', 'other')),
  note text check (note is null or char_length(note) between 1 and 300),
  context text check (context is null or context in ('profile', 'request', 'game', 'tag', 'other')),
  status text not null default 'new' check (status in ('new', 'seen', 'acted')),
  created_at timestamptz not null default now()
);
create index if not exists user_reports_reporter on private.user_reports (reporter, created_at);
create index if not exists user_reports_new on private.user_reports (created_at desc);
alter table private.user_reports enable row level security;
revoke all on private.user_reports from public, anon, authenticated;

-- ── 2. The one rule ────────────────────────────────────────

-- Whether either of two accounts blocks the other.
create or replace function private.user_blocked(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_a is not null and p_b is not null and exists (
    select 1 from private.user_blocks b
     where b.active and ((b.blocker = p_a and b.blocked = p_b) or (b.blocker = p_b and b.blocked = p_a)))
$$;
revoke all on function private.user_blocked(uuid, uuid) from public, anon, authenticated;

-- An account named by its id or by its username (a public one or not: a block may name anyone it can see).
create or replace function private.user_target(p_target uuid, p_username text)
returns uuid language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select u.id from public.users u where p_target is not null and u.id = p_target),
    (select n.user_id from public.usernames n join public.users u on u.id = n.user_id
      where p_target is null and p_username is not null and n.username = lower(btrim(p_username))))
$$;
revoke all on function private.user_target(uuid, text) from public, anon, authenticated;

-- ── 3. Block, unblock, list ────────────────────────────────

create or replace function public.user_block_set(p_key text, p_user_id uuid, p_target uuid, p_username text, p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target uuid;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_on is null or not exists (select 1 from public.users u where u.id = p_user_id) then
    return jsonb_build_object('r', 'bad');
  end if;
  v_target := private.user_target(p_target, p_username);
  if v_target is null then
    return jsonb_build_object('r', 'missing');
  end if;
  if v_target = p_user_id then
    return jsonb_build_object('r', 'self');
  end if;
  if p_on and not exists (select 1 from private.user_blocks b where b.blocker = p_user_id and b.blocked = v_target and b.active)
     and (select count(*) from private.user_blocks b where b.blocker = p_user_id and b.active) >= 200 then
    return jsonb_build_object('r', 'limit');
  end if;
  insert into private.user_blocks (blocker, blocked, active) values (p_user_id, v_target, p_on)
  on conflict (blocker, blocked) do update
     set active = excluded.active,
         created_at = case when private.user_blocks.active = excluded.active then private.user_blocks.created_at else now() end;
  return jsonb_build_object('r', 'ok', 'id', v_target, 'blocked', p_on);
end;
$$;
revoke all on function public.user_block_set(text, uuid, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.user_block_set(text, uuid, uuid, text, boolean) to anon;

create or replace function public.user_blocks_mine(p_key text, p_user_id uuid)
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
  if p_user_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  return jsonb_build_object('r', 'ok', 'blocks', coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', b.blocked,
             'name', coalesce(nullif(btrim(u.name), ''), 'A player'),
             'photo', u.profile_image_url,
             'u', (select n.username from public.usernames n where n.user_id = b.blocked and n.taggable limit 1),
             'at', b.created_at) order by b.created_at desc)
      from private.user_blocks b
      left join public.users u on u.id = b.blocked
     where b.blocker = p_user_id and b.active), '[]'::jsonb));
end;
$$;
revoke all on function public.user_blocks_mine(text, uuid) from public, anon, authenticated;
grant execute on function public.user_blocks_mine(text, uuid) to anon;

create or replace function public.user_block_check(p_key text, p_user_id uuid, p_game_id uuid)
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
  return jsonb_build_object('r', 'ok', 'blocked', coalesce((
    select private.user_blocked(p_user_id, g.creator_id) from public.games g where g.id = p_game_id), false));
end;
$$;
revoke all on function public.user_block_check(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.user_block_check(text, uuid, uuid) to anon;

-- ── 4. Reports ─────────────────────────────────────────────

create or replace function public.user_report_add(p_key text, p_user_id uuid, p_target uuid, p_username text, p_reason text,
                                                  p_note text, p_context text, p_block boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target uuid;
  v_note text := nullif(btrim(regexp_replace(coalesce(p_note, ''), '[[:space:]]+', ' ', 'g')), '');
  v_name text;
  v_u text;
  v_day timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or not exists (select 1 from public.users u where u.id = p_user_id)
     or p_reason is null or p_reason not in ('abuse', 'spam', 'fake', 'unsafe', 'other')
     or (p_context is not null and p_context not in ('profile', 'request', 'game', 'tag', 'other'))
     or char_length(coalesce(v_note, '')) > 300 then
    return jsonb_build_object('r', 'bad');
  end if;
  v_target := private.user_target(p_target, p_username);
  if v_target is null then
    return jsonb_build_object('r', 'missing');
  end if;
  if v_target = p_user_id then
    return jsonb_build_object('r', 'self');
  end if;
  if (select count(*) from private.user_reports r where r.reporter = p_user_id and r.created_at >= v_day) >= 10 then
    return jsonb_build_object('r', 'limit');
  end if;
  insert into private.user_reports (reporter, reported, reason, note, context)
  values (p_user_id, v_target, p_reason, v_note, p_context);
  if coalesce(p_block, false) then
    insert into private.user_blocks (blocker, blocked, active) values (p_user_id, v_target, true)
    on conflict (blocker, blocked) do update set active = true, created_at = now() where not private.user_blocks.active;
  end if;
  -- The team hears of it in the app, on the site owner's own accounts; never the reported person.
  select coalesce(nullif(btrim(u.name), ''), 'A player') into v_name from public.users u where u.id = v_target;
  select n.username into v_u from public.usernames n where n.user_id = v_target limit 1;
  if (select count(*) from public.notifications n where n.type = 'user_report_new' and n.created_at >= v_day) < 30 then
    insert into public.notifications (user_id, type, title, message, metadata, is_read)
    select u.id, 'user_report_new', 'A player was reported',
           v_name || coalesce(' (@' || v_u || ')', '') || ': ' || p_reason || coalesce('. ' || left(v_note, 120), '') || '.',
           jsonb_build_object('reported', v_target), false
      from public.users u
     where (u.email is not null or u.phone is not null) and private.email_site_owner(u.id);
  end if;
  return jsonb_build_object('r', 'ok', 'blocked', coalesce(p_block, false) or private.user_blocked(p_user_id, v_target));
end;
$$;
revoke all on function public.user_report_add(text, uuid, uuid, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.user_report_add(text, uuid, uuid, text, text, text, text, boolean) to anon;

-- The newest reports for the site owner: who was reported (name, username, id), why, the note, from where, when, and
-- how many times that account has been reported in all. The reporter is not named.
create or replace function public.admin_user_reports(p_firebase_token text, p_limit integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'admin_user_reports: not allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(x order by x->>'at' desc) from (
      select jsonb_build_object(
               'id', r.id, 'reported', r.reported,
               'name', coalesce(nullif(btrim(u.name), ''), 'A player'),
               'u', (select n.username from public.usernames n where n.user_id = r.reported limit 1),
               'reason', r.reason, 'note', r.note, 'context', r.context, 'status', r.status, 'at', r.created_at,
               'times', (select count(*) from private.user_reports o where o.reported = r.reported)) as x
        from private.user_reports r
        left join public.users u on u.id = r.reported
       order by r.created_at desc
       limit greatest(1, least(coalesce(p_limit, 50), 200))) t), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_user_reports(text, integer) from public, anon, authenticated;
grant execute on function public.admin_user_reports(text, integer) to anon, authenticated;

-- ── 5. Enforced: no join request between them ─────────────

create or replace function private.game_requests_blocked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.user_blocked(new.user_id, (select g.creator_id from public.games g where g.id = new.game_id)) then
    raise exception 'blocked' using errcode = 'P0001', hint = 'user_blocks';
  end if;
  return new;
end;
$$;
revoke all on function private.game_requests_blocked() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'game_requests_blocked' and tgrelid = 'public.game_requests'::regclass) then
    create trigger game_requests_blocked before insert on public.game_requests
      for each row execute function private.game_requests_blocked();
  end if;
end;
$$;

-- ── 6. Enforced: no tag between them ───────────────────────

-- As 20261118_game_tags_shown.sql, with one line: a player who blocks the host, or whom the host blocks, is skipped.
create or replace function private.game_tags_add(p_game_id uuid, p_host_id uuid, p_usernames text[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games;
  v_user uuid;
  v_tag private.game_tags;
  v_made integer := 0;
  v_message text;
begin
  if p_game_id is null or p_host_id is null or coalesce(cardinality(p_usernames), 0) = 0 then
    return 0;
  end if;
  select * into v_game from public.games g where g.id = p_game_id;
  if not found or v_game.creator_id is distinct from p_host_id
     or coalesce(v_game.status, 'open') not in ('open', 'full')
     or private.game_start_at(v_game.date, v_game.start_time) <= now() then
    return 0;
  end if;
  -- One host's tags one after the other: the daily limit counts every one before this.
  perform pg_advisory_xact_lock(hashtextextended('game_tag_by:' || p_host_id::text, 0));
  v_message := coalesce(nullif(split_part(btrim(coalesce(v_game.host_name, '')), ' ', 1), ''), 'Your host')
               || ' added you to ' || coalesce(private.game_sport_text(v_game.sport), 'a game') || ', '
               || to_char(v_game.date, 'Dy FMDD Mon') || ', ' || private.game_clock_text(v_game.start_time)
               || ' at ' || private.email_venue_name(v_game) || '. You''re on the list.';
  for v_user in
    select n.user_id
      from unnest(p_usernames) with ordinality x(name, i)
      join public.usernames n on n.username = lower(x.name) and n.taggable
      join public.users u on u.id = n.user_id
     group by n.user_id
     order by min(x.i)
  loop
    continue when v_user = p_host_id;
    -- 20270112_user_blocks.sql: never a player who blocks the host or whom the host blocks.
    continue when private.user_blocked(p_host_id, v_user);
    continue when exists (select 1 from public.game_participants p where p.game_id = p_game_id and p.user_id = v_user);
    exit when private.game_tags_pending(p_game_id) >= private.game_tag_max();
    exit when (select coalesce(sum(t.notified), 0) from private.game_tags t
                where t.host_id = p_host_id and t.notified_at > now() - interval '1 day') >= private.game_tag_day_max();
    select * into v_tag from private.game_tags t where t.game_id = p_game_id and t.user_id = v_user for update;
    if found then
      continue when v_tag.status in ('pending', 'yes', 'no') or v_tag.notified >= private.game_tag_tell_max();
      update private.game_tags t
         set status = 'pending', host_id = p_host_id, notified = t.notified + 1, notified_at = now(), answered_at = null,
             shown = true, asked_at = null
       where t.id = v_tag.id
      returning * into v_tag;
    else
      insert into private.game_tags (game_id, user_id, host_id, shown) values (p_game_id, v_user, p_host_id, true)
      returning * into v_tag;
    end if;
    perform private.game_notify(v_user, 'game_tagged', 'You''re on the list', v_message,
                                jsonb_build_object('gameId', p_game_id, 'tagId', v_tag.id, 'shown', true));
    v_made := v_made + 1;
  end loop;
  return v_made;
end;
$$;
revoke all on function private.game_tags_add(uuid, uuid, text[]) from public, anon, authenticated;
