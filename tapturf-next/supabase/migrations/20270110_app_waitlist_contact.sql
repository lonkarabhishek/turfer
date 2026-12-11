set local lock_timeout = '5s';

-- The app waitlist asks an account with no confirmed address for one (the
-- site owner, 11 Dec 2026: "make adding an email compulsory for the waitlist
-- pls if they are having phone otp. Also email is okay if we dont verify just
-- tell them that we will send email to you here so make sure to write the
-- correct mail").
--
-- Until now an account joined with its id alone, and its launch email went
-- to the address Google confirmed for it. An account that signed in with a
-- phone code has no such address, so it was on the list with nowhere to
-- send the email. From this file on such an account types an address when it
-- joins, and that address is where its launch email goes. It is not checked
-- by a code or a link: the form says so in plain words.
--
-- Additive and safe to run twice. One column is added:
--   private.app_waitlist.contact_email   the address an account typed for
--     its launch email (account rows only, lower case, null when none was
--     typed). Not unique: two accounts may type the same one, and the claim
--     below emails an address once per platform.
-- Replaced (each only from the body 20270108_app_waitlist.sql gave it, or
-- the one this file leaves; the guard refuses any other):
--   public.app_waitlist_join            9b649bd406bab9ded4c0811c067db40b
--   public.app_waitlist_mine            52117d2d3e3436686edbd0dd08a33d33
--   public.admin_app_waitlist_rows      2a87774f3491388f32bc5f99ebc6ecb5
--   public.admin_app_waitlist_send_claim 03b58234594df74eac3e3a0917bb9064
-- New: private.app_waitlist_address(private.app_waitlist), the one place
-- that says where a row's launch email goes.
--
-- What changes, and nothing else:
--   public.app_waitlist_join: for an account, p_email is now read. A typed
--     address that is no address answers {r: email}. A new account row
--     whose account has no confirmed address and typed none answers
--     {r: email} and nothing is kept. Otherwise the typed address is kept
--     on the row (contact_email); an account already on the list may give
--     or correct it the same way, and is never refused. A guest's join is
--     exactly as it was. The account's name is still never copied.
--   public.app_waitlist_mine: read by account, the answer also says
--     email: whether that row has an address to send to. Read by a code it
--     says nothing new.
--   public.admin_app_waitlist_rows: a row's email is the typed address
--     first, and typed: true marks it; the search reads it too.
--   public.admin_app_waitlist_send_claim: an account's email goes to the
--     typed address when it has one, else to its confirmed address as
--     before. An address another row was already claimed or sent for on
--     that platform is skipped (note same_address), so nobody gets two.
--     Everything else (the store link, the daily cap, stopped rows, bounced
--     addresses, an account with all emails off, the one in-app notice) is
--     as it was. It still sends nothing itself.
--
-- The app works before this file: the join route sends the typed address
-- and the earlier function ignores it, so an account still joins with one
-- tap and nothing fails; the typed address is simply not kept until this
-- file is applied.
--
-- On an account erasure the row goes with the account's other rows, as
-- 20270108 says; the typed address is on that row and nowhere else.

do $$
declare
  v_md5 text;
begin
  if to_regclass('private.app_waitlist') is null
     or to_regclass('private.app_waitlist_sends') is null
     or to_regprocedure('private.app_waitlist_founding(timestamptz)') is null
     or to_regprocedure('private.app_waitlist_label(text,integer)') is null
     or to_regprocedure('private.app_waitlist_setting(text)') is null
     or to_regprocedure('private.email_address(uuid)') is null
     or to_regprocedure('private.email_suppressed(text)') is null
     or to_regprocedure('public._is_site_owner(text)') is null
     or to_regprocedure('public.app_waitlist_join(text,uuid,text,text,text,text,text,text,jsonb)') is null
     or to_regprocedure('public.app_waitlist_mine(text,uuid,text)') is null
     or to_regprocedure('public.admin_app_waitlist_rows(text,text,integer,integer)') is null
     or to_regprocedure('public.admin_app_waitlist_send_claim(text,text,integer,boolean)') is null then
    raise exception 'app_waitlist_contact: run this after 20270108_app_waitlist.sql';
  end if;
  select md5(p.prosrc) into v_md5 from pg_proc p where p.oid = to_regprocedure('public.app_waitlist_join(text,uuid,text,text,text,text,text,text,jsonb)');
  if v_md5 not in ('9b649bd406bab9ded4c0811c067db40b', 'f4359de66b911b4d09a7bf35dfc75d81') then
    raise exception 'app_waitlist_contact: public.app_waitlist_join is not the body this file was written against (md5 %)', v_md5;
  end if;
  select md5(p.prosrc) into v_md5 from pg_proc p where p.oid = to_regprocedure('public.app_waitlist_mine(text,uuid,text)');
  if v_md5 not in ('52117d2d3e3436686edbd0dd08a33d33', 'c012784a70652bf506babb43af4faa07') then
    raise exception 'app_waitlist_contact: public.app_waitlist_mine is not the body this file was written against (md5 %)', v_md5;
  end if;
  select md5(p.prosrc) into v_md5 from pg_proc p where p.oid = to_regprocedure('public.admin_app_waitlist_rows(text,text,integer,integer)');
  if v_md5 not in ('2a87774f3491388f32bc5f99ebc6ecb5', 'cb85b28db3dd7bdbb08a43aedd3b7823') then
    raise exception 'app_waitlist_contact: public.admin_app_waitlist_rows is not the body this file was written against (md5 %)', v_md5;
  end if;
  select md5(p.prosrc) into v_md5 from pg_proc p where p.oid = to_regprocedure('public.admin_app_waitlist_send_claim(text,text,integer,boolean)');
  if v_md5 not in ('03b58234594df74eac3e3a0917bb9064', '9b17172b0371c084de238d7d6dc7911a') then
    raise exception 'app_waitlist_contact: public.admin_app_waitlist_send_claim is not the body this file was written against (md5 %)', v_md5;
  end if;
end;
$$;

alter table private.app_waitlist add column if not exists contact_email text;

do $$
begin
  if not exists (select 1 from pg_constraint c where c.conrelid = 'private.app_waitlist'::regclass and c.conname = 'app_waitlist_contact_email_check') then
    alter table private.app_waitlist add constraint app_waitlist_contact_email_check
      check (contact_email is null or (user_id is not null and char_length(contact_email) between 6 and 254 and contact_email = lower(contact_email)));
  end if;
end;
$$;

comment on column private.app_waitlist.contact_email is 'The address an account typed for its launch email (account rows only; not checked by a code or a link; not unique). 20270110_app_waitlist_contact.sql';

-- Where a row's launch email goes, or null: a guest's typed address; an account's typed address, else the one Google confirmed for it.
create or replace function private.app_waitlist_address(p_row private.app_waitlist)
returns text
language sql
stable
set search_path = ''
as $$
  select case
           when (p_row).user_id is null then (p_row).email
           else coalesce((p_row).contact_email, lower(private.email_address((p_row).user_id)))
         end
$$;

revoke all on function private.app_waitlist_address(private.app_waitlist) from public, anon, authenticated;

create or replace function public.app_waitlist_join(
  p_key text,
  p_user_id uuid default null,
  p_name text default null,
  p_email text default null,
  p_platform text default null,
  p_ref text default null,
  p_via text default null,
  p_source text default null,
  p_utm jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- New rows kept in one India day.
  max_day constant integer := 2000;
  v_t_today timestamptz := ((now() at time zone 'Asia/Kolkata')::date)::timestamp at time zone 'Asia/Kolkata';
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := btrim(coalesce(p_name, ''));
  v_email_ok boolean;
  v_row private.app_waitlist;
  v_ref uuid;
  v_addr text;
  v_code text;
  v_try integer := 0;
begin
  -- Anything but a plain yes is refused (a key check that answers null is no yes).
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_platform is null or p_platform not in ('ios', 'android', 'both') then
    return jsonb_build_object('r', 'bad');
  end if;
  v_email_ok := char_length(v_email) between 6 and 254
            and v_email ~ '^[^@[:space:]<>,;"]+@[^@[:space:]<>,;"]+[.][^@[:space:]<>,;"]+$';

  if p_user_id is not null then
    if not exists (select 1 from public.users u where u.id = p_user_id) then
      return jsonb_build_object('r', 'bad');
    end if;
    -- An address typed for an account has to be one. None typed is looked at below.
    if v_email <> '' and not v_email_ok then
      return jsonb_build_object('r', 'email');
    end if;
    select * into v_row from private.app_waitlist w where w.user_id = p_user_id;
    if found then
      -- Already on the list: the platform is theirs to change, and the address to give or correct.
      if v_row.platform is distinct from p_platform or (v_email_ok and v_row.contact_email is distinct from v_email) then
        update private.app_waitlist w
           set platform = p_platform,
               contact_email = case when v_email_ok then v_email else w.contact_email end
         where w.id = v_row.id;
      end if;
      return jsonb_build_object('r', 'ok', 'code', v_row.code, 'founding', private.app_waitlist_founding(v_row.created_at), 'account', true, 'again', true);
    end if;
    -- The same person joined as a guest before, with the address their account has confirmed: that row becomes the account's.
    v_addr := lower(private.email_address(p_user_id));
    if v_addr is not null then
      select * into v_row from private.app_waitlist w where w.email = v_addr and w.user_id is null;
      if found then
        update private.app_waitlist w
           set user_id = p_user_id, platform = p_platform,
               contact_email = case when v_email_ok then v_email end
         where w.id = v_row.id;
        return jsonb_build_object('r', 'ok', 'code', v_row.code, 'founding', private.app_waitlist_founding(v_row.created_at), 'account', true, 'again', true);
      end if;
    elsif not v_email_ok then
      -- No confirmed address on the account (a phone sign-in) and none typed: there would be nowhere to send the launch email.
      return jsonb_build_object('r', 'email');
    end if;
  else
    if char_length(v_name) < 2 or char_length(v_name) > 60
       or v_name ~ '[[:cntrl:][:digit:]<>@/:;"]' or position('  ' in v_name) > 0
       or not v_email_ok then
      return jsonb_build_object('r', 'bad');
    end if;
    select * into v_row from private.app_waitlist w where w.email = v_email;
    if found then
      -- Kept once. The answer is the one a new row gets, so nobody learns from it whether an address is on the list.
      return jsonb_build_object('r', 'ok', 'code', v_row.code, 'founding', private.app_waitlist_founding(v_row.created_at), 'account', false);
    end if;
  end if;

  if (select count(*) from private.app_waitlist w where w.created_at >= v_t_today) >= max_day then
    return jsonb_build_object('r', 'capped');
  end if;

  if p_ref is not null and p_ref ~ '^[0-9a-f]{10}$' then
    select w.id into v_ref from private.app_waitlist w where w.code = p_ref;
  end if;

  loop
    v_try := v_try + 1;
    v_code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
    exit when not exists (select 1 from private.app_waitlist w where w.code = v_code) or v_try >= 5;
  end loop;

  begin
    insert into private.app_waitlist (user_id, name, email, contact_email, platform, code, ref_by, via, source, utm_source, utm_medium, utm_campaign, off_token)
    values (
      p_user_id,
      case when p_user_id is null then v_name end,
      case when p_user_id is null then v_email end,
      case when p_user_id is not null and v_email_ok then v_email end,
      p_platform,
      v_code,
      v_ref,
      private.app_waitlist_label(p_via, 24),
      private.app_waitlist_label(p_source, 40),
      private.app_waitlist_label(p_utm ->> 'source', 40),
      private.app_waitlist_label(p_utm ->> 'medium', 40),
      private.app_waitlist_label(p_utm ->> 'campaign', 40),
      replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
    )
    returning * into v_row;
  exception when unique_violation then
    -- Two sends at once for the same person: the first one stands.
    select * into v_row from private.app_waitlist w
     where (p_user_id is not null and w.user_id = p_user_id) or (p_user_id is null and w.email = v_email);
    if not found then
      return jsonb_build_object('r', 'unavailable');
    end if;
  end;
  return jsonb_build_object('r', 'ok', 'code', v_row.code, 'founding', private.app_waitlist_founding(v_row.created_at), 'account', v_row.user_id is not null);
end;
$$;

revoke all on function public.app_waitlist_join(text, uuid, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
-- The route's server calls it with the app's anon key and the server key (p_key), as before; the key is the gate.
grant execute on function public.app_waitlist_join(text, uuid, text, text, text, text, text, text, jsonb) to anon;
comment on function public.app_waitlist_join(text, uuid, text, text, text, text, text, text, jsonb) is 'Server key only: puts an account, or a guest''s name and email, on the app''s waitlist with a platform. Kept once per account or address. An account with no confirmed address must type one (email); the typed address is kept on its row. ok (with the row''s referral code), bad, email, capped (2000 new rows an India day) or unavailable. Sends nothing.';

create or replace function public.app_waitlist_mine(p_key text, p_user_id uuid default null, p_code text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_row private.app_waitlist;
  v_out jsonb;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is not null then
    select * into v_row from private.app_waitlist w where w.user_id = p_user_id;
  elsif p_code is not null and p_code ~ '^[0-9a-f]{10}$' then
    select * into v_row from private.app_waitlist w where w.code = p_code;
  end if;
  if v_row.id is null then
    return jsonb_build_object('r', 'ok', 'joined', false);
  end if;
  v_out := jsonb_build_object(
    'r', 'ok', 'joined', true, 'code', v_row.code, 'platform', v_row.platform,
    'founding', private.app_waitlist_founding(v_row.created_at),
    'account', v_row.user_id is not null,
    'referred', (select count(*) from private.app_waitlist w where w.ref_by = v_row.id));
  -- Only the account itself is told whether its row has an address to send to; whoever holds a referral code is not.
  if p_user_id is not null then
    v_out := v_out || jsonb_build_object('email', private.app_waitlist_address(v_row) is not null);
  end if;
  return v_out;
end;
$$;

revoke all on function public.app_waitlist_mine(text, uuid, text) from public, anon, authenticated;
grant execute on function public.app_waitlist_mine(text, uuid, text) to anon;
comment on function public.app_waitlist_mine(text, uuid, text) is 'Server key only: whether an account (or the holder of a referral code) is on the app''s waitlist, with its code, platform, Founding Player state and how many joined with its link; for the account itself, also whether its row has an address to send to. A count, never who.';

create or replace function public.admin_app_waitlist_rows(p_firebase_token text default null, p_q text default null, p_limit integer default 50, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 500);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_q text := nullif(lower(btrim(coalesce(p_q, ''))), '');
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_q is not null then
    v_q := left(v_q, 80);
  end if;
  return (
    with people as (
      select w.id, w.created_at, w.platform, w.code, w.ref_by, w.via, w.source, w.utm_source, w.utm_medium, w.utm_campaign,
             w.off_at, w.user_id,
             coalesce(w.name, u.name::text) as name,
             coalesce(w.contact_email, w.email, lower(btrim(u.email::text))) as email,
             w.contact_email is not null as typed,
             (select n.username::text from public.usernames n where n.user_id = w.user_id) as username
        from private.app_waitlist w
        left join public.users u on u.id = w.user_id
    ), hits as (
      select p.* from people p
       where v_q is null
          or position(v_q in lower(coalesce(p.name, ''))) > 0
          or position(v_q in coalesce(p.email, '')) > 0
          or position(v_q in lower(coalesce(p.username, ''))) > 0
          or p.code = v_q
    )
    select jsonb_build_object(
      'total', (select count(*) from hits),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', x.id, 'at', x.created_at, 'name', x.name, 'email', x.email, 'typed', x.typed, 'username', x.username,
                 'account', x.user_id is not null, 'platform', x.platform, 'code', x.code,
                 'via', x.via, 'source', x.source, 'utm_source', x.utm_source, 'utm_medium', x.utm_medium, 'utm_campaign', x.utm_campaign,
                 'ref', (select r.code from private.app_waitlist r where r.id = x.ref_by),
                 'referred', (select count(*) from private.app_waitlist r where r.ref_by = x.id),
                 'founding', x.user_id is not null and private.app_waitlist_founding(x.created_at),
                 'stopped', x.off_at is not null,
                 'ios', (select s.state from private.app_waitlist_sends s where s.waitlist_id = x.id and s.platform = 'ios'),
                 'android', (select s.state from private.app_waitlist_sends s where s.waitlist_id = x.id and s.platform = 'android'))
                 order by x.created_at desc, x.id)
          from (select h.* from hits h order by h.created_at desc, h.id limit v_limit offset v_offset) x), '[]'::jsonb)));
end;
$$;

revoke all on function public.admin_app_waitlist_rows(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.admin_app_waitlist_rows(text, text, integer, integer) to anon, authenticated;
comment on function public.admin_app_waitlist_rows(text, text, integer, integer) is 'Site owner only: the people on the app''s waitlist, newest first, searchable by name, email, username or code, 500 at most a call. An account''s typed address comes first and is marked typed.';

create or replace function public.admin_app_waitlist_send_claim(p_firebase_token text, p_platform text, p_limit integer default 20, p_retry boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t_today timestamptz := ((now() at time zone 'Asia/Kolkata')::date)::timestamp at time zone 'Asia/Kolkata';
  v_max integer := 60;
  v_used bigint;
  v_room integer;
  v_url text;
  v_store text;
  v_out jsonb := '[]'::jsonb;
  v_addr text;
  v_name text;
  v_note text;
  r record;
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_platform is null or p_platform not in ('ios', 'android') then
    return jsonb_build_object('r', 'bad');
  end if;
  v_url := private.app_waitlist_setting(p_platform || '_url') #>> '{}';
  if v_url is null then
    -- No store link, no launch: nothing is claimed.
    return jsonb_build_object('r', 'no_url');
  end if;
  v_store := case when p_platform = 'ios' then 'the App Store' else 'Google Play' end;
  if jsonb_typeof(private.app_waitlist_setting('send_daily_max')) = 'number' then
    v_max := (private.app_waitlist_setting('send_daily_max') #>> '{}')::integer;
  end if;
  if p_retry is true then
    -- A failed one may be tried again, and one claimed over an hour ago was never reported back.
    update private.app_waitlist_sends s set state = 'failed', note = 'never_reported'
     where s.platform = p_platform and s.state = 'claimed' and s.at < now() - interval '1 hour';
  end if;
  select count(*) into v_used from private.app_waitlist_sends s where s.state in ('claimed', 'sent') and s.at >= v_t_today;
  v_room := least(greatest(coalesce(p_limit, 20), 1), 25, greatest(v_max - v_used, 0)::integer);
  if v_room <= 0 then
    return jsonb_build_object('r', 'capped', 'url', v_url, 'list', v_out);
  end if;
  for r in
    select w.id, w.user_id, w.name, w.email, w.contact_email, w.off_token, s.state as was
      from private.app_waitlist w
      left join private.app_waitlist_sends s on s.waitlist_id = w.id and s.platform = p_platform
     where w.platform in (p_platform, 'both')
       and w.off_at is null
       and (s.waitlist_id is null or (p_retry is true and s.state = 'failed'))
     order by w.created_at, w.id
     limit v_room * 4
  loop
    exit when jsonb_array_length(v_out) >= v_room;
    if r.user_id is not null then
      -- The address they typed for this, else the one Google confirmed for the account.
      v_addr := coalesce(r.contact_email, lower(private.email_address(r.user_id)));
      select u.name::text into v_name from public.users u where u.id = r.user_id;
      if not exists (select 1 from public.users u where u.id = r.user_id) then
        v_addr := null;
      elsif exists (select 1 from private.email_prefs p where p.user_id = r.user_id and p.unsubscribed_all_at is not null) then
        v_addr := null;
      end if;
      -- The account hears of it in the app either way, once.
      if r.was is null and exists (select 1 from public.users u where u.id = r.user_id) then
        begin
          insert into public.notifications (user_id, type, title, message, metadata, is_read)
          values (r.user_id, 'app_launch', 'The TapTurf app is here',
                  'You asked us to tell you. TapTurf is now on ' || v_store || '.',
                  jsonb_build_object('kind', 'app_launch', 'platform', p_platform), false);
        exception when others then
          raise warning 'admin_app_waitlist_send_claim: the notice was not written (%)', sqlstate;
        end;
      end if;
    else
      v_addr := r.email;
      v_name := r.name;
    end if;
    v_note := case
                when v_addr is null then 'no_address'
                when private.email_suppressed(v_addr) is true then 'suppressed'
                -- Another row on the list has the same address and was already claimed or sent for this platform: one email an address.
                when exists (select 1 from private.app_waitlist_sends s2
                               join private.app_waitlist o on o.id = s2.waitlist_id
                              where s2.platform = p_platform and s2.state in ('claimed', 'sent') and o.id <> r.id
                                and private.app_waitlist_address(o) = v_addr) then 'same_address'
              end;
    if v_note is not null then
      insert into private.app_waitlist_sends as s (waitlist_id, platform, state, note, at)
      values (r.id, p_platform, 'skipped', v_note, now())
      on conflict (waitlist_id, platform) do update set state = excluded.state, note = excluded.note, at = now();
    else
      insert into private.app_waitlist_sends as s (waitlist_id, platform, state, note, at)
      values (r.id, p_platform, 'claimed', null, now())
      on conflict (waitlist_id, platform) do update set state = excluded.state, note = null, at = now();
      v_out := v_out || jsonb_build_object('id', r.id, 'to', v_addr, 'name', v_name, 'token', r.off_token);
    end if;
  end loop;
  return jsonb_build_object('r', 'ok', 'url', v_url, 'list', v_out);
end;
$$;

revoke all on function public.admin_app_waitlist_send_claim(text, text, integer, boolean) from public, anon, authenticated;
grant execute on function public.admin_app_waitlist_send_claim(text, text, integer, boolean) to anon, authenticated;
comment on function public.admin_app_waitlist_send_claim(text, text, integer, boolean) is 'Site owner only: the next people to email that the app is out on one platform (25 at most a call, never past send_daily_max an India day, only with the store link set), marked claimed; an account''s typed address first, else its confirmed one; one email an address; each account gets one in-app notice. Sends no email itself.';
