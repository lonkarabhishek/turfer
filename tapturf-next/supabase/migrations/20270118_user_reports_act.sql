set local lock_timeout = '5s';

-- Acting on a reported player (the site owner, 15 Dec 2026: "Go ahead", to a suspend that can be undone and a way to
-- mark a report handled, after the terms promised reports are acted on within 24 hours). Run after 20270112_user_blocks.sql.
-- NOT applied by itself: apply only after the deploy that carries the admin buttons is READY, and only on his word.
--
-- Table (schema private, RLS on, no policy, no grant; only the functions below read or write it):
--   private.account_suspensions  one row per account ever suspended: active, the note the admin typed (300 at most),
--        the report it came from, whether its profile was public before (to give that back), when it was suspended
--        and lifted. No foreign key to public.users: on an account erasure, clear its row by hand with its other rows.
--
-- Functions (the site owner only: public._is_site_owner, as public.admin_user_reports):
--   public.admin_user_report_set(p_firebase_token, p_id, p_status)  marks one report new, seen or acted: ok, gone, bad.
--   public.admin_account_suspend(p_firebase_token, p_user_id, p_on, p_note, p_report)  suspends or lifts one account:
--        r ok with suspended, or bad, missing, self (the site owner's own accounts are never suspended).
--   public.admin_account_suspensions(p_firebase_token)  the accounts suspended now: id, note, when.
--   private.account_suspended(p_user_id)  true while an account is suspended (for the triggers).
--
-- What a suspension does, enforced here:
--   * the profile is no longer public (public.usernames.taggable false, so /u/<name>, search, tagging and the medal
--     badge stop at once); lifting it gives back what it was before, unless the person changed it meanwhile;
--   * no new game, join request, tag or review from that account: a trigger on each table refuses the row
--     ("account_suspended"); what is already there stays;
--   * the person is told once in the app (account_suspended: no email, private.email_kind_of knows no such type),
--     with the address to write to; lifting it tells them too (account_restored);
--   * every new report about them is marked acted.
-- What it does not do: it signs nobody out (their sessions run until they end; every write above is refused), and it
-- changes nothing on auctions, tournaments or live scores.

do $$
begin
  if to_regclass('private.user_reports') is null or to_regprocedure('public.admin_user_reports(text, integer)') is null then
    raise exception 'user reports act: apply 20270112_user_blocks.sql first';
  end if;
  if to_regprocedure('public._is_site_owner(text)') is null or to_regprocedure('private.email_site_owner(uuid)') is null then
    raise exception 'user reports act: the account and email files are needed first';
  end if;
  if to_regclass('public.usernames') is null or to_regclass('public.games') is null or to_regclass('public.game_requests') is null
     or to_regclass('private.game_tags') is null or to_regclass('public.notifications') is null then
    raise exception 'user reports act: the games, usernames and notifications tables are needed first';
  end if;
end;
$$;

-- ── 1. Table ───────────────────────────────────────────────

create table if not exists private.account_suspensions (
  user_id uuid primary key,
  active boolean not null default true,
  note text check (note is null or char_length(note) between 1 and 300),
  report_id uuid,
  was_taggable boolean,
  suspended_at timestamptz not null default now(),
  lifted_at timestamptz
);
create index if not exists account_suspensions_active on private.account_suspensions (suspended_at desc) where active;
alter table private.account_suspensions enable row level security;
revoke all on private.account_suspensions from public, anon, authenticated;

-- ── 2. The one rule ────────────────────────────────────────

create or replace function private.account_suspended(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is not null and exists (select 1 from private.account_suspensions s where s.user_id = p_user_id and s.active);
$$;
revoke all on function private.account_suspended(uuid) from public, anon, authenticated;

-- ── 3. Marking a report ────────────────────────────────────

create or replace function public.admin_user_report_set(p_firebase_token text, p_id uuid, p_status text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'admin_user_report_set: not allowed' using errcode = '42501';
  end if;
  if p_id is null or p_status is null or p_status not in ('new', 'seen', 'acted') then
    return 'bad';
  end if;
  update private.user_reports set status = p_status where id = p_id;
  return case when found then 'ok' else 'gone' end;
end;
$$;
revoke all on function public.admin_user_report_set(text, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_user_report_set(text, uuid, text) to anon, authenticated;

-- ── 4. Suspending and lifting ──────────────────────────────

create or replace function public.admin_account_suspend(p_firebase_token text, p_user_id uuid, p_on boolean, p_note text, p_report uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_row private.account_suspensions;
  v_taggable boolean;
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'admin_account_suspend: not allowed' using errcode = '42501';
  end if;
  if p_user_id is null or p_on is null or (v_note is not null and char_length(v_note) > 300) then
    return jsonb_build_object('r', 'bad');
  end if;
  if not exists (select 1 from public.users u where u.id = p_user_id) then
    return jsonb_build_object('r', 'missing');
  end if;
  if private.email_site_owner(p_user_id) then
    return jsonb_build_object('r', 'self');
  end if;
  select * into v_row from private.account_suspensions s where s.user_id = p_user_id for update;

  if p_on then
    if v_row.user_id is not null and v_row.active then
      return jsonb_build_object('r', 'ok', 'suspended', true);
    end if;
    select n.taggable into v_taggable from public.usernames n where n.user_id = p_user_id;
    insert into private.account_suspensions (user_id, active, note, report_id, was_taggable, suspended_at, lifted_at)
    values (p_user_id, true, v_note, p_report, v_taggable, now(), null)
    on conflict (user_id) do update
       set active = true, note = excluded.note, report_id = excluded.report_id, was_taggable = excluded.was_taggable,
           suspended_at = now(), lifted_at = null;
    update public.usernames set taggable = false where user_id = p_user_id and taggable;
    update private.user_reports set status = 'acted' where reported = p_user_id and status <> 'acted';
    insert into public.notifications (user_id, type, title, message, metadata, is_read)
    values (p_user_id, 'account_suspended', 'Your TapTurf account is suspended',
            'After a report, your account can no longer post games, join requests, tags or reviews, and your profile is hidden. If you think this is a mistake, write to info@tapturf.in.',
            '{}'::jsonb, false);
    return jsonb_build_object('r', 'ok', 'suspended', true);
  end if;

  if v_row.user_id is null or not v_row.active then
    return jsonb_build_object('r', 'ok', 'suspended', false);
  end if;
  update private.account_suspensions set active = false, lifted_at = now() where user_id = p_user_id;
  -- Public again only if it was before and nobody changed it meanwhile (it is still the false this file wrote).
  if v_row.was_taggable is true then
    update public.usernames set taggable = true where user_id = p_user_id and not taggable;
  end if;
  insert into public.notifications (user_id, type, title, message, metadata, is_read)
  values (p_user_id, 'account_restored', 'Your TapTurf account is back',
          'Your account can post games, join requests, tags and reviews again.', '{}'::jsonb, false);
  return jsonb_build_object('r', 'ok', 'suspended', false);
end;
$$;
revoke all on function public.admin_account_suspend(text, uuid, boolean, text, uuid) from public, anon, authenticated;
grant execute on function public.admin_account_suspend(text, uuid, boolean, text, uuid) to anon, authenticated;

create or replace function public.admin_account_suspensions(p_firebase_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'admin_account_suspensions: not allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', s.user_id, 'note', s.note, 'at', s.suspended_at) order by s.suspended_at desc)
      from private.account_suspensions s where s.active), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_account_suspensions(text) from public, anon, authenticated;
grant execute on function public.admin_account_suspensions(text) to anon, authenticated;

-- ── 5. Enforced: nothing new from a suspended account ──────

create or replace function private.refuse_suspended()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_who uuid;
begin
  v_who := case tg_table_name
             when 'games' then (to_jsonb(new) ->> 'creator_id')::uuid
             when 'game_tags' then (to_jsonb(new) ->> 'host_id')::uuid
             else (to_jsonb(new) ->> 'user_id')::uuid
           end;
  if private.account_suspended(v_who) then
    raise exception 'account_suspended' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.refuse_suspended() from public, anon, authenticated;

create or replace trigger games_refuse_suspended before insert on public.games
  for each row execute function private.refuse_suspended();
create or replace trigger game_requests_refuse_suspended before insert on public.game_requests
  for each row execute function private.refuse_suspended();
create or replace trigger game_tags_refuse_suspended before insert on private.game_tags
  for each row execute function private.refuse_suspended();

do $$
begin
  if to_regclass('public.reviews') is not null
     and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'reviews' and column_name = 'user_id') then
    execute 'create or replace trigger reviews_refuse_suspended before insert on public.reviews for each row execute function private.refuse_suspended()';
  end if;
end;
$$;
