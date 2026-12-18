set local lock_timeout = '5s';

-- Linking two accounts of one person (the site owner, 15 Dec 2026: "If they have a number and email and they confirm
-- both from Settings then link those accounts", and his yes to the plan: prove both, a side-by-side preview, pick what
-- to keep, all or nothing, the merged-away account kept and marked, one merge per account per 30 days).
--
-- Who may: the website's routes (lib/account/merge.ts) call these with the server key, after verifying the caller's
-- own sign-in and a fresh proof of the other account (an OTP for a number, a Google or Apple sign-in for an email).
-- The shape is one phone account (opened by its number) and one Google or Apple account (opened by its own sign-in),
-- each the person's own way in; nothing else is merged here.
--
-- What it does, in one transaction (any error and nothing changes):
--   * every row of the absorbed account in the tables that hold an account moves to the kept one, table by table;
--     where the kept account already has the same row (both in one game, both following one auction, one review of
--     the same turf each...), the absorbed one's row is left where it is, on the absorbed account, and nothing is
--     erased;
--   * the person picks, for each of name, photo and username, which account's to keep;
--   * both ways in then open the kept account: a Google or Apple account absorbed into a phone account is linked to it
--     (private.account_google_links, as "add Google" does); a phone account absorbed into a Google or Apple account
--     gives its number to it, as a proven number (private.phone_links);
--   * the absorbed account is kept, marked in private.account_merges, with no way in and its username set aside
--     (its old username redirects to the kept account through username_history);
--   * both are told in the app (one notification on the kept account).
-- Refused: the same account twice, an account waiting to be erased (account_closures), a site owner's account with one that
-- is not the site owner's, anyone but the site owner while private.account_merge_settings is not open (closed), an
-- account merged in the last 30 days, an account already merged away, and any shape but one phone and one
-- Google or Apple account.
--
-- New: tables private.account_merges and private.account_merge_settings (closed until the site owner says open); functions private.account_way, private.account_merge_why,
-- private.account_merge_side, public.account_merge_open, public.account_merge_preview, public.account_merge. No function from before is replaced.

do $$
begin
  if to_regprocedure('private.account_key_ok(text)') is null or to_regprocedure('private.email_site_owner(uuid)') is null
     or to_regprocedure('private.google_open_link(uuid)') is null or to_regprocedure('private.google_own_row(uuid)') is null
     or to_regprocedure('private.profile_json(uuid)') is null then
    raise exception 'account merge: the account files are needed first';
  end if;
  if to_regclass('private.account_closures') is null or to_regclass('private.phone_links') is null
     or to_regclass('private.account_google_links') is null or to_regclass('public.username_history') is null then
    raise exception 'account merge: the account tables are needed first';
  end if;
end;
$$;

create table if not exists private.account_merges (
  id bigint generated always as identity primary key,
  keep_id uuid not null,
  absorbed_id uuid not null,
  at timestamptz not null default now(),
  moved jsonb not null default '{}'::jsonb,
  constraint account_merges_two check (keep_id <> absorbed_id)
);
create index if not exists account_merges_keep on private.account_merges (keep_id, at);
create unique index if not exists account_merges_absorbed on private.account_merges (absorbed_id);
alter table private.account_merges enable row level security;
revoke all on private.account_merges from public, anon, authenticated;

-- Closed to everyone but the site owner until he says so (his words, 15 Dec 2026: "test it on two of my own accounts
-- before anyone else can use it"). While open is false only two of the site owner's own accounts may be merged; to open
-- it for everyone: update private.account_merge_settings set open = true;
create table if not exists private.account_merge_settings (
  id boolean primary key default true,
  open boolean not null default false,
  constraint account_merge_settings_one check (id)
);
insert into private.account_merge_settings (id) values (true) on conflict (id) do nothing;
alter table private.account_merge_settings enable row level security;
revoke all on private.account_merge_settings from public, anon, authenticated;

-- How an account is opened: 'phone' (its number, no Google or Apple sign-in of its own and none linked), 'google'
-- (its own Google or Apple sign-in, no number), else 'other' (both already, or neither).
create or replace function private.account_way(p_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when u.phone is not null
         and not exists (select 1 from auth.users a where a.id = u.id)
         and not exists (select 1 from private.account_google_links l where l.user_id = u.id and l.ended_at is null)
      then 'phone'
    when u.phone is null
         and exists (select 1 from auth.users a where a.id = u.id)
         and private.google_own_row(u.id) = u.id
         and not exists (select 1 from private.account_google_links l where l.user_id = u.id and l.ended_at is null)
      then 'google'
    else 'other' end
  from public.users u where u.id = p_id
$$;
revoke all on function private.account_way(uuid) from public, anon, authenticated;

-- Why these two cannot be merged, or null.
create or replace function private.account_merge_why(p_a uuid, p_b uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when p_a is null or p_b is null or p_a = p_b then 'same'
    when not exists (select 1 from public.users u where u.id = p_a) or not exists (select 1 from public.users u where u.id = p_b) then 'missing'
    when exists (select 1 from private.account_closures c where c.user_id in (p_a, p_b)) then 'closing'
    -- A site owner's account only with another of the site owner's own (both proven to be him), never with someone else's.
    when private.email_site_owner(p_a) <> private.email_site_owner(p_b) then 'owner'
    -- Not open yet: only the site owner's own two accounts.
    when not coalesce((select s.open from private.account_merge_settings s where s.id), false)
         and not (private.email_site_owner(p_a) and private.email_site_owner(p_b)) then 'closed'
    when exists (select 1 from private.account_merges m where m.absorbed_id in (p_a, p_b)) then 'merged'
    when exists (select 1 from private.account_merges m where (m.keep_id in (p_a, p_b)) and m.at > now() - interval '30 days') then 'recent'
    when not ((private.account_way(p_a) = 'phone' and private.account_way(p_b) = 'google')
              or (private.account_way(p_a) = 'google' and private.account_way(p_b) = 'phone')) then 'shape'
    else null end
$$;
revoke all on function private.account_merge_why(uuid, uuid) from public, anon, authenticated;

-- One side of the preview: who it is and what it holds (counts only).
create or replace function private.account_merge_side(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', u.id,
    'name', coalesce(nullif(btrim(u.name), ''), 'A player'),
    'photo', u.profile_image_url,
    'username', (select n.username from public.usernames n where n.user_id = u.id),
    'way', private.account_way(u.id),
    'since', u.created_at,
    'played', (select count(*) from public.game_participants p where p.user_id = u.id),
    'hosted', (select count(*) from public.games g where g.creator_id = u.id),
    'tournaments', (select count(*) from private.tournaments t where t.user_id = u.id),
    'auctions', (select count(*) from private.auctions a where a.user_id = u.id),
    'reviews', (select count(*) from public.reviews r where r.user_id = u.id),
    'turfs', (select count(*) from public.turf_owners o where o.user_id = u.id))
  from public.users u where u.id = p_id
$$;
revoke all on function private.account_merge_side(uuid) from public, anon, authenticated;

create or replace function public.account_merge_preview(p_key text, p_a uuid, p_b uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_why text;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  v_why := private.account_merge_why(p_a, p_b);
  if v_why is not null then
    return jsonb_build_object('r', v_why);
  end if;
  return jsonb_build_object('r', 'ok', 'a', private.account_merge_side(p_a), 'b', private.account_merge_side(p_b));
end;
$$;
revoke all on function public.account_merge_preview(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.account_merge_preview(text, uuid, uuid) to anon;

-- Whether this account may link another one now (the app shows its Settings row only then): open to everyone, or the
-- site owner's own account. Says nothing about any other account.
create or replace function public.account_merge_open(p_key text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  return jsonb_build_object('r', 'ok', 'open',
    coalesce((select s.open from private.account_merge_settings s where s.id), false) or coalesce(private.email_site_owner(p_id), false));
end;
$$;
revoke all on function public.account_merge_open(text, uuid) from public, anon, authenticated;
grant execute on function public.account_merge_open(text, uuid) to anon;

-- The merge. p_keep: the account that stays (the older one, chosen by the route); p_absorb: the other. p_name_from,
-- p_photo_from, p_username_from: which of the two each comes from.
create or replace function public.account_merge(p_key text, p_keep uuid, p_absorb uuid, p_name_from uuid, p_photo_from uuid, p_username_from uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_keep uuid := p_keep;
  v_absorb uuid := p_absorb;
  v_why text;
  v_kway text;
  v_phone text;
  v_xname text;
  v_xphoto text;
  v_ku text;
  v_xu text;
  v_n integer;
  v_moved jsonb := '{}'::jsonb;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_name_from not in (v_keep, v_absorb) or p_photo_from not in (v_keep, v_absorb) or p_username_from not in (v_keep, v_absorb) then
    return jsonb_build_object('r', 'bad');
  end if;
  perform pg_advisory_xact_lock(hashtext('account_merge'));
  perform pg_advisory_xact_lock(hashtext('account_link_google'));
  v_why := private.account_merge_why(v_keep, v_absorb);
  if v_why is not null then
    return jsonb_build_object('r', v_why);
  end if;
  v_kway := private.account_way(v_keep);

  -- 1. Rows that can move as they are.
  update public.games set creator_id = v_keep where creator_id = v_absorb; get diagnostics v_n = row_count; v_moved := v_moved || jsonb_build_object('games', v_n);
  update public.game_requests set user_id = v_keep where user_id = v_absorb; get diagnostics v_n = row_count; v_moved := v_moved || jsonb_build_object('requests', v_n);
  update public.notifications set user_id = v_keep where user_id = v_absorb;
  update public.bookings set user_id = v_keep where user_id = v_absorb;
  update public.ask_queries set user_id = v_keep where user_id = v_absorb;
  update public.turf_contact_clicks set user_id = v_keep where user_id = v_absorb;
  update public.turf_owners set user_id = v_keep where user_id = v_absorb; get diagnostics v_n = row_count; v_moved := v_moved || jsonb_build_object('turf_owners', v_n);
  update public.turfs set owner_id = v_keep where owner_id = v_absorb;
  update public.user_logins set user_id = v_keep where user_id = v_absorb;
  update public.user_photos set user_id = v_keep where user_id = v_absorb;
  update private.auctions set user_id = v_keep where user_id = v_absorb; get diagnostics v_n = row_count; v_moved := v_moved || jsonb_build_object('auctions', v_n);
  update private.auction_players set user_id = v_keep where user_id = v_absorb;
  update private.tournaments set user_id = v_keep where user_id = v_absorb; get diagnostics v_n = row_count; v_moved := v_moved || jsonb_build_object('tournaments', v_n);
  update private.live_link_starts set user_id = v_keep where user_id = v_absorb;
  update private.booking_requests set user_id = v_keep where user_id = v_absorb;
  update private.email_outbox set user_id = v_keep where user_id = v_absorb;
  update private.expo_push_tokens set user_id = v_keep where user_id = v_absorb;
  update private.expo_push_sends set user_id = v_keep where user_id = v_absorb;
  update private.push_subscriptions set user_id = v_keep where user_id = v_absorb;
  update private.push_sends set user_id = v_keep where user_id = v_absorb;
  update private.game_alerts set user_id = v_keep where user_id = v_absorb;
  update private.game_fill_nudges set host_id = v_keep where host_id = v_absorb;
  update private.game_invites set host_id = v_keep where host_id = v_absorb;
  update private.game_series set host_id = v_keep where host_id = v_absorb;
  update private.game_squads set host_id = v_keep where host_id = v_absorb;
  update private.game_tags set host_id = v_keep where host_id = v_absorb;
  update private.review_notes set user_id = v_keep where user_id = v_absorb;
  update private.review_photos set user_id = v_keep where user_id = v_absorb;
  update private.review_removal_requests set asked_account = v_keep where asked_account = v_absorb;
  update private.review_saves set user_id = v_keep where user_id = v_absorb;
  update private.tool_use_log set user_id = v_keep where user_id = v_absorb;
  update private.turf_owner_events set user_id = v_keep where user_id = v_absorb;
  update private.username_changes set user_id = v_keep where user_id = v_absorb;
  update private.app_waitlist set ref_by = v_keep where ref_by = v_absorb;
  update private.user_reports set reporter = v_keep where reporter = v_absorb;
  update private.user_reports set reported = v_keep where reported = v_absorb;

  -- 2. Rows the kept account may already have: moved only where it has none (else left on the absorbed account).
  update public.game_participants p set user_id = v_keep where p.user_id = v_absorb
     and not exists (select 1 from public.game_participants q where q.game_id = p.game_id and q.user_id = v_keep);
  get diagnostics v_n = row_count; v_moved := v_moved || jsonb_build_object('played', v_n);
  update public.review_votes v set user_id = v_keep where v.user_id = v_absorb
     and not exists (select 1 from public.review_votes w where w.review_id = v.review_id and w.user_id = v_keep);
  update public.reviews r set user_id = v_keep where r.user_id = v_absorb
     and (r.source is not null or not exists (select 1 from public.reviews s where s.user_id = v_keep and s.turf_id = r.turf_id and s.source is null));
  get diagnostics v_n = row_count; v_moved := v_moved || jsonb_build_object('reviews', v_n);
  update public.turf_suggestions t set user_id = v_keep where t.user_id = v_absorb
     and not exists (select 1 from public.turf_suggestions s where s.turf_id = t.turf_id and s.user_id = v_keep);
  update private.game_invites i set user_id = v_keep where i.user_id = v_absorb
     and not exists (select 1 from private.game_invites j where j.game_id = i.game_id and j.user_id = v_keep);
  update private.game_squads s set user_id = v_keep where s.user_id = v_absorb
     and not exists (select 1 from private.game_squads t where t.series_id = s.series_id and t.user_id = v_keep);
  update private.game_tags t set user_id = v_keep where t.user_id = v_absorb
     and not exists (select 1 from private.game_tags u where u.game_id = t.game_id and u.user_id = v_keep);
  update private.game_waitlist w set user_id = v_keep where w.user_id = v_absorb
     and not exists (select 1 from private.game_waitlist v where v.game_id = w.game_id and v.user_id = v_keep);
  update private.auction_alert_marks m set user_id = v_keep where m.user_id = v_absorb
     and not exists (select 1 from private.auction_alert_marks n where n.code = m.code and n.k = m.k and n.user_id = v_keep);
  update private.auction_follows f set user_id = v_keep where f.user_id = v_absorb
     and not exists (select 1 from private.auction_follows g where g.code = f.code and g.user_id = v_keep);
  update private.map_account_days d set user_id = v_keep where d.user_id = v_absorb
     and not exists (select 1 from private.map_account_days e where e.day = d.day and e.user_id = v_keep);
  update private.player_import_reads d set user_id = v_keep where d.user_id = v_absorb
     and not exists (select 1 from private.player_import_reads e where e.day = d.day and e.user_id = v_keep);
  update private.player_stats s set user_id = v_keep where s.user_id = v_absorb
     and not exists (select 1 from private.player_stats t where t.code = s.code and t.match_id = s.match_id and t.user_id = v_keep);
  update private.saved_matches s set user_id = v_keep where s.user_id = v_absorb
     and not exists (select 1 from private.saved_matches t where t.match_id = s.match_id and t.user_id = v_keep);
  update private.tournament_helpers h set user_id = v_keep where h.user_id = v_absorb
     and not exists (select 1 from private.tournament_helpers g where g.code = h.code and g.user_id = v_keep);
  update private.review_flags f set user_id = v_keep where f.user_id = v_absorb
     and (f.status <> 'open' or not exists (select 1 from private.review_flags g where g.review_id = f.review_id and g.user_id = v_keep and g.status = 'open'));
  -- Blocks: never between the two accounts themselves, never twice.
  update private.user_blocks b set blocker = v_keep where b.blocker = v_absorb and b.blocked <> v_keep
     and not exists (select 1 from private.user_blocks c where c.blocker = v_keep and c.blocked = b.blocked);
  update private.user_blocks b set blocked = v_keep where b.blocked = v_absorb and b.blocker <> v_keep
     and not exists (select 1 from private.user_blocks c where c.blocked = v_keep and c.blocker = b.blocker);
  update private.user_blocks b set active = false where (b.blocker = v_absorb and b.blocked = v_keep) or (b.blocker = v_keep and b.blocked = v_absorb);

  -- 3. One-row-each settings: the kept account's own wins; the absorbed one's moves only where the kept has none.
  update private.auction_allowances a set user_id = v_keep where a.user_id = v_absorb and not exists (select 1 from private.auction_allowances b where b.user_id = v_keep);
  update private.email_prefs a set user_id = v_keep where a.user_id = v_absorb and not exists (select 1 from private.email_prefs b where b.user_id = v_keep);
  update private.player_imports a set user_id = v_keep where a.user_id = v_absorb and not exists (select 1 from private.player_imports b where b.user_id = v_keep);
  update private.ready_players a set user_id = v_keep where a.user_id = v_absorb and not exists (select 1 from private.ready_players b where b.user_id = v_keep);
  update private.user_cities a set user_id = v_keep where a.user_id = v_absorb and not exists (select 1 from private.user_cities b where b.user_id = v_keep);
  update private.user_contact_emails a set user_id = v_keep where a.user_id = v_absorb and not exists (select 1 from private.user_contact_emails b where b.user_id = v_keep);
  update private.whatsapp_shares a set user_id = v_keep where a.user_id = v_absorb and not exists (select 1 from private.whatsapp_shares b where b.user_id = v_keep);
  update private.app_waitlist a set user_id = v_keep where a.user_id = v_absorb and not exists (select 1 from private.app_waitlist b where b.user_id = v_keep);

  -- 4. Name, photo and username, as picked.
  select u.name, u.profile_image_url into v_xname, v_xphoto from public.users u where u.id = v_absorb;
  if p_name_from = v_absorb and nullif(btrim(coalesce(v_xname, '')), '') is not null then
    update public.users set name = v_xname where id = v_keep;
  end if;
  if p_photo_from = v_absorb then
    update public.users set profile_image_url = v_xphoto where id = v_keep;
  end if;
  select n.username into v_ku from public.usernames n where n.user_id = v_keep;
  select n.username into v_xu from public.usernames n where n.user_id = v_absorb;
  if v_xu is not null then
    -- The absorbed account's username is set aside (a name no one would pick) so the kept account may take it.
    update public.usernames set username = 'm' || left(md5(v_absorb::text), 19), taggable = false where user_id = v_absorb;
    if p_username_from = v_absorb and v_ku is not null then
      update public.usernames set username = v_xu where user_id = v_keep;
      insert into public.username_history (username, user_id) values (v_ku, v_keep)
      on conflict (username) do update set user_id = excluded.user_id, released_at = now();
    elsif p_username_from = v_absorb then
      insert into public.usernames (user_id, username) values (v_keep, v_xu);
    else
      insert into public.username_history (username, user_id) values (v_xu, v_keep)
      on conflict (username) do update set user_id = excluded.user_id, released_at = now();
    end if;
  end if;
  update public.username_history set user_id = v_keep where user_id = v_absorb;

  -- 5. Both ways in open the kept account.
  if v_kway = 'phone' then
    -- The absorbed Google or Apple account is linked to the kept phone account, as "add Google" links one.
    insert into private.account_google_links (auth_uid, user_id, email)
    select v_absorb, v_keep, u.email from public.users u where u.id = v_absorb;
  else
    -- The absorbed phone account's number goes to the kept Google or Apple account, as a proven number.
    select u.phone into v_phone from public.users u where u.id = v_absorb;
    update public.users set phone = null where id = v_absorb;
    update private.phone_links set ended_at = now(), ended_reason = 'merged' where user_id = v_absorb and ended_at is null;
    update public.users set phone = v_phone where id = v_keep;
    update private.phone_links set ended_at = now(), ended_reason = 'merged' where user_id = v_keep and ended_at is null;
    insert into private.phone_links (user_id, phone_hash, change_id, proof_key)
    values (v_keep, md5(v_phone), (select max(c.id) from private.users_phone_changes c where c.user_id = v_keep), 'account_merge:' || v_absorb::text);
  end if;

  insert into private.account_merges (keep_id, absorbed_id, moved) values (v_keep, v_absorb, v_moved);
  insert into public.notifications (user_id, type, title, message, metadata, is_read)
  values (v_keep, 'account_merged', 'Your accounts are linked',
          'Your phone number and your email now open this one account, with everything from both.', jsonb_build_object('absorbed', v_absorb), false);
  return jsonb_build_object('r', 'ok', 'moved', v_moved) || jsonb_build_object('profile', private.profile_json(v_keep));
end;
$$;
revoke all on function public.account_merge(text, uuid, uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.account_merge(text, uuid, uuid, uuid, uuid, uuid) to anon;
