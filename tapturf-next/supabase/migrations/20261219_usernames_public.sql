set local lock_timeout = '5s';

-- A given username is public from the start (5 Dec 2026).
--
-- The site owner, 5 Dec 2026: "if we have given the username, by default
-- it should be taggable ... If they want to untag it then they can turn it
-- Off". This changes the rule 20261128_usernames_assigned.sql was written
-- to keep (a given name stayed private until its person tapped Keep it).
-- From this file on, an account that is given a username gets it as its
-- real username, a row of public.usernames with "Let others find and tag
-- me" on: other players can find and tag it and it has a public profile,
-- until its person turns the switch off in Profile. The person can keep
-- the name, change it once without it counting against the 3 changes in
-- 30 days, or turn the switch off; nothing else about usernames changes.
--
-- Who this file changes, and who it leaves alone.
--   * An account given a name after this file: public at once (its row in
--     private.username_assigned has public_at set, and public.usernames
--     has the name with taggable true).
--   * An account given a name before this file that has not acted on it:
--     nothing changes here. Each of them was told "It stays private until
--     you say so" (a notification, or the card), so this file leaves its
--     name waiting privately exactly as before (public_at null), and the
--     card still offers Keep it. Making those public is its own file,
--     20261220_usernames_public_existing.sql, which also tells each of
--     them; apply that one only on the site owner's word.
--   * An account that kept, changed or picked a username: nothing.
--
-- What had to change for a given name to be a real row, and how each of
-- the three things 20261128's header warned of is met:
--   1. private.account_is_empty counted any public.usernames row as "this
--      account was used", which would refuse adding Google to a phone
--      account over a Google account's own untouched row, for everyone.
--      It is made again with one line changed: a username that was given
--      and that its person has not acted on (private.username_given) is
--      not use. A username kept, changed or picked is, as before.
--      When such an untouched account is linked over (its Google sign-in
--      now opens another account), nobody can sign in to it again, so a
--      new trigger on private.account_google_links turns its given name's
--      switch off: no profile stays public with nobody able to hide it.
--   2. usernames_mark_managed_turfs fires for each new row. That is now
--      wanted: an owner or manager who is given a username shows as
--      "Managed by @name" on their turf's page, as for any username with
--      the switch on, and the page is refreshed for it.
--   3. private.profile_json hands the name to every screen as the
--      account's username. That is now true: it is their username. What
--      the app still needs to know is whether the person has acted on it;
--      public.username_ensure answers that (assigned, and public true).
--
-- New: one column, private.username_assigned.public_at (null: given under
-- the earlier rule and still private; a time: given as a public
-- username). One function, private.username_given(uuid). One trigger
-- function and its trigger on private.account_google_links.
--
-- Made again, each with the same signature, return type, grants and
-- owner, and each refused unless production has the body this file was
-- written against (read from production, select only, on 5 Dec 2026):
--   private.account_is_empty  7205b1dd4b14bc297621bf733a2c1dfb  (20261026_account_links.sql)
--   public.username_ensure    44491571ac8291314135ddb2390a417d  (20261128_usernames_assigned.sql)
--   public.username_choose    a9274a4946e219b85e6cd1ade10d18c8  (20261128_usernames_assigned.sql)
-- The check prints the md5 each has after this file; the guard takes the
-- old one or the new one, so the file is safe to run again.
--
-- public.username_ensure(p_key, p_user_id): jsonb, as before, plus
--   {r: ok, assigned, public}. assigned: the given name the person has
--   not acted on, or null. public true: it is their public username now.
--   public false: it waits privately (given before this file). An account
--   with no username and no given name gets one here, public, at its
--   first signed-in request.
-- public.username_choose(p_key, p_user_id, p_username, p_taggable):
--   as before for an account with a chosen username, or with a name that
--   waits privately. For a given public name that has not been acted on:
--   a null name (Keep it) or the same name marks it kept, and sets the
--   switch when one is sent; another name takes its place without
--   counting as one of the 3 changes in 30 days (a first username of
--   one's own never did), and the given name goes to
--   public.username_history, since it was public: an old link to it
--   opens the new profile and nobody else is ever given it.
--
-- Nothing is written by this file: no row of any table changes when it
-- is applied. No notification, no email, no push.
--
-- To undo by hand, removing no row: apply 20261026_account_links.sql's
-- account_is_empty and 20261128's two functions again (their bodies are
-- in those files), and for each account that should be private again
--   update public.usernames set taggable = false where user_id = ...;
-- A username already kept or changed is its person's and stays.
--
-- The app works before this file: names are given privately, as before.
-- Needs 20261128_usernames_assigned.sql and 20261026_account_links.sql.
-- Additive apart from the three bodies above. Written without the
-- destructive SQL keywords and without the escape character. Safe to
-- run again.
-- Erasing an account: nothing new to clear (its public.usernames and
-- private.username_assigned rows, as before).
-- Test: scripts/sql-tests/usernames_public.check.mjs (PGlite).

do $$
declare
  v_md5 text;
begin
  if to_regclass('private.username_assigned') is null
     or to_regclass('private.account_google_links') is null
     or to_regclass('public.usernames') is null
     or to_regclass('public.username_history') is null
     or to_regprocedure('private.account_is_empty(uuid)') is null
     or to_regprocedure('private.username_assign(uuid,text)') is null
     or to_regprocedure('private.username_is_free(text,uuid)') is null
     or to_regprocedure('private.profile_json(uuid)') is null
     or to_regprocedure('public.username_ensure(text,uuid)') is null
     or to_regprocedure('public.username_choose(text,uuid,text,boolean)') is null
     or to_regprocedure('public.username_set(text,uuid,text,boolean)') is null then
    raise exception 'usernames_public needs 20261026_account_links.sql and 20261128_usernames_assigned.sql first';
  end if;
  select md5(p.prosrc) into v_md5 from pg_proc p where p.oid = to_regprocedure('private.account_is_empty(uuid)');
  if v_md5 not in ('7205b1dd4b14bc297621bf733a2c1dfb', 'beb3b69dcc2e5e2f4c28b00063c05adb') then
    raise exception 'usernames_public: private.account_is_empty is not the body this file was written against (md5 %)', v_md5;
  end if;
  select md5(p.prosrc) into v_md5 from pg_proc p where p.oid = to_regprocedure('public.username_ensure(text,uuid)');
  if v_md5 not in ('44491571ac8291314135ddb2390a417d', 'fb53314597f3e3b4eafb759966c81f13') then
    raise exception 'usernames_public: public.username_ensure is not the body this file was written against (md5 %)', v_md5;
  end if;
  select md5(p.prosrc) into v_md5 from pg_proc p where p.oid = to_regprocedure('public.username_choose(text,uuid,text,boolean)');
  if v_md5 not in ('a9274a4946e219b85e6cd1ade10d18c8', '42ddeab6b09214de0ad985cb87c5d2c9') then
    raise exception 'usernames_public: public.username_choose is not the body this file was written against (md5 %)', v_md5;
  end if;
end;
$$;

-- ── 1. When a given name went public ──

alter table private.username_assigned add column if not exists public_at timestamptz;
comment on column private.username_assigned.public_at is
  'When the given name became the account''s public username (a row of public.usernames with the switch on). Null: given under the earlier rule and still waiting privately.';
comment on table private.username_assigned is
  'The username TapTurf gave an account, and what became of it. chosen_at null: its person has not acted on it yet. public_at set: it is their public username already (20261219_usernames_public.sql), theirs to keep, change or switch off; public_at null: it waits privately until they keep it.';

-- Whether an account''s public username is a given one its person has not acted on.
create or replace function private.username_given(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1
                   from private.username_assigned a
                   join public.usernames n on n.user_id = a.user_id and n.username = a.username
                  where a.user_id = p_user_id and a.chosen_at is null and a.public_at is not null);
$$;
revoke all on function private.username_given(uuid) from public, anon, authenticated;

-- ── 2. "This account was never used" ──

-- 20261026_account_links.sql's body with one line changed: a username
-- that was given and not acted on is not use of the account.
create or replace function private.account_is_empty(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is not null
     and not exists (select 1 from public.games x where x.creator_id = p_user_id)
     and not exists (select 1 from public.game_requests x where x.user_id = p_user_id)
     and not exists (select 1 from public.game_participants x where x.user_id = p_user_id)
     and not exists (select 1 from public.reviews x where x.user_id = p_user_id)
     and not exists (select 1 from public.review_votes x where x.user_id = p_user_id)
     -- A username its person kept, changed or picked. One TapTurf gave and they have not acted on is not use.
     and not exists (select 1 from public.usernames x where x.user_id = p_user_id and not private.username_given(x.user_id))
     and not exists (select 1 from public.username_history x where x.user_id = p_user_id)
     -- Claims made for the account, and any made under its sign-in keys before claims named the account.
     and not exists (select 1 from public.turf_owners x
                      where x.user_id = p_user_id
                         or (x.user_id is null and x.user_key in (
                               select 'e:' || lower(a.email::text) from auth.users a where a.id = p_user_id and a.email is not null
                               union all
                               select 'p:' || public._phone10(u.phone::text) from public.users u where u.id = p_user_id and u.phone is not null)))
     and not exists (select 1 from public.turfs x where x.owner_id = p_user_id)
     and not exists (select 1 from public.turf_suggestions x where x.user_id = p_user_id)
     and not exists (select 1 from public.bookings x where x.user_id = p_user_id)
     -- A live match names people only by username tag ({"u": name} under "tag", or under
     -- "tags" by side). Someone tagged by a given name was named in a match, which is use.
     and not exists (select 1
                       from (select n.username from public.usernames n where n.user_id = p_user_id
                             union all
                             select h.username from public.username_history h where h.user_id = p_user_id) nm
                      where exists (select 1 from public.live_matches m
                                     where m.match is not null
                                       and jsonb_path_exists(m.match, '$.** ? (@.tag.u == $n || @.tags.*.u == $n)',
                                                             jsonb_build_object('n', nm.username))));
$$;
revoke all on function private.account_is_empty(uuid) from public, anon, authenticated;

-- An account whose Google sign-in now opens another account can never be
-- signed in to again. If its username is a given one nobody acted on,
-- its switch goes off, so no profile stays public with nobody to hide it.
create or replace function private.username_given_unreachable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.ended_at is null and new.auth_uid <> new.user_id and private.username_given(new.auth_uid) then
    update public.usernames set taggable = false, updated_at = now()
     where user_id = new.auth_uid and taggable;
  end if;
  return new;
exception when others then
  -- Never in the way of a link.
  raise warning 'username_given_unreachable: %', sqlerrm;
  return new;
end;
$$;
revoke all on function private.username_given_unreachable() from public, anon, authenticated;
create or replace trigger account_google_links_given_username
  after insert or update of ended_at on private.account_google_links
  for each row execute function private.username_given_unreachable();

-- ── 3. For the server (the account key is the gate) ──

-- The given name an account has not acted on, and whether it is public.
-- An account with no username and no given name is given one here, as
-- its public username.
create or replace function public.username_ensure(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.username_assigned;
  v_cur text;
  v_name text;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or not exists (select 1 from public.users u where u.id = p_user_id) then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into v_row from private.username_assigned a where a.user_id = p_user_id;
  select n.username into v_cur from public.usernames n where n.user_id = p_user_id;
  if v_cur is not null then
    if v_row.user_id is not null and v_row.chosen_at is null then
      if v_row.public_at is not null and v_cur = v_row.username then
        -- The given name, public already, theirs to keep, change or switch off.
        return jsonb_build_object('r', 'ok', 'assigned', v_row.username, 'public', true);
      end if;
      -- They have a username picked without these functions: close the waiting row.
      update private.username_assigned set chosen_at = now(), chosen_how = 'own' where user_id = p_user_id and chosen_at is null;
    end if;
    return jsonb_build_object('r', 'ok', 'assigned', null);
  end if;
  if v_row.chosen_at is not null then
    -- Set aside by hand: nothing is offered.
    return jsonb_build_object('r', 'ok', 'assigned', null);
  end if;
  if v_row.user_id is not null and v_row.public_at is null and private.username_is_free(v_row.username, p_user_id) then
    -- Given under the earlier rule: it waits privately, as its person was told.
    return jsonb_build_object('r', 'ok', 'assigned', v_row.username, 'public', false);
  end if;
  -- None yet, or its name went to someone else: one writer at a time.
  perform pg_advisory_xact_lock(hashtext('username_set'));
  if exists (select 1 from public.usernames n where n.user_id = p_user_id) then
    return jsonb_build_object('r', 'ok', 'assigned', null);
  end if;
  select * into v_row from private.username_assigned a where a.user_id = p_user_id;
  if v_row.chosen_at is not null then
    return jsonb_build_object('r', 'ok', 'assigned', null);
  end if;
  if v_row.user_id is not null and v_row.public_at is null then
    if private.username_is_free(v_row.username, p_user_id) then
      return jsonb_build_object('r', 'ok', 'assigned', v_row.username, 'public', false);
    end if;
    -- Someone took it through the older function: another, still private.
    v_name := private.username_assign(p_user_id, v_row.source);
    return jsonb_build_object('r', 'ok', 'assigned', v_name, 'public', false);
  end if;
  -- An account with no name yet (or one whose public name was never written): its username, public from the start.
  if v_row.user_id is null or not private.username_is_free(v_row.username, p_user_id) then
    v_name := private.username_assign(p_user_id, coalesce(v_row.source, 'signin'));
  else
    v_name := v_row.username;
  end if;
  if v_name is null then
    return jsonb_build_object('r', 'ok', 'assigned', null);
  end if;
  if exists (select 1 from private.account_google_links l
              where l.auth_uid = p_user_id and l.ended_at is null and l.user_id <> p_user_id) then
    -- Nobody signs in to this account: nothing of it goes public.
    return jsonb_build_object('r', 'ok', 'assigned', v_name, 'public', false);
  end if;
  insert into public.usernames (user_id, username, taggable) values (p_user_id, v_name, true);
  update private.username_assigned set public_at = now() where user_id = p_user_id and chosen_at is null;
  return jsonb_build_object('r', 'ok', 'assigned', v_name, 'public', true);
exception when unique_violation then
  return jsonb_build_object('r', 'unavailable');
end;
$$;
revoke all on function public.username_ensure(text, uuid) from public, anon, authenticated;
grant execute on function public.username_ensure(text, uuid) to anon, authenticated;

-- Keep the given name (p_username null), or set or change a username
-- and/or the "Let others find and tag me" switch.
create or replace function public.username_choose(p_key text, p_user_id uuid, p_username text default null, p_taggable boolean default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.username_assigned;
  v_cur public.usernames%rowtype;
  v_problem text;
  v_name text;
  v_res jsonb;
  v_new text;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  perform pg_advisory_xact_lock(hashtext('username_set'));
  if p_user_id is null or not exists (select 1 from public.users u where u.id = p_user_id) then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into v_row from private.username_assigned a where a.user_id = p_user_id and a.chosen_at is null;
  select * into v_cur from public.usernames n where n.user_id = p_user_id;

  if p_username is not null then
    -- The rules first, on the name as typed, so only plain letters are ever lowered.
    v_problem := private.username_problem(p_username);
    if v_problem is not null then
      return jsonb_build_object('r', v_problem);
    end if;
    v_name := lower(p_username);
    if exists (select 1 from private.username_assigned o
                where o.username = v_name and o.user_id <> p_user_id and o.chosen_at is null) then
      return jsonb_build_object('r', 'taken');
    end if;
  end if;

  if v_cur.user_id is not null and v_row.user_id is not null and v_row.public_at is not null and v_cur.username = v_row.username then
    -- Their username is the given one, public already, and this is the first thing they do about it.
    if p_username is null or v_name = v_cur.username then
      -- Keep it; the switch too, when one was sent.
      if p_taggable is not null and p_taggable is distinct from v_cur.taggable then
        update public.usernames set taggable = p_taggable, updated_at = now() where user_id = p_user_id;
      end if;
      update private.username_assigned set chosen_at = now(), chosen_how = 'kept' where user_id = p_user_id and chosen_at is null;
      return private.profile_json(p_user_id) || jsonb_build_object('r', 'ok');
    end if;
    -- A name of their own in its place. Like a first username it is not one of the 3 changes in 30 days.
    -- The given name was public, so it is kept as theirs: an old link opens the new profile and nobody else gets it.
    if exists (select 1 from public.usernames n where n.username = v_name and n.user_id <> p_user_id)
       or exists (select 1 from public.username_history h where h.username = v_name and h.user_id <> p_user_id) then
      return jsonb_build_object('r', 'taken');
    end if;
    insert into public.username_history (username, user_id, released_at)
    values (v_cur.username, p_user_id, now())
    on conflict (username) do update set released_at = now()
      where public.username_history.user_id = excluded.user_id;
    update public.usernames
       set username = v_name, taggable = coalesce(p_taggable, taggable), updated_at = now()
     where user_id = p_user_id;
    update private.username_assigned set chosen_at = now(), chosen_how = 'changed' where user_id = p_user_id and chosen_at is null;
    return private.profile_json(p_user_id) || jsonb_build_object('r', 'ok');
  end if;

  if v_cur.user_id is not null then
    -- They have a username of their own already: today's change, with today's limit.
    v_res := public.username_set(p_key, p_user_id, p_username, p_taggable);
    if v_row.user_id is not null then
      update private.username_assigned set chosen_at = now(), chosen_how = 'own' where user_id = p_user_id and chosen_at is null;
    end if;
    return v_res;
  end if;

  if p_username is null then
    if v_row.user_id is null then
      -- Nothing waiting to keep, and the switch alone has no username to be set on.
      return jsonb_build_object('r', 'bad');
    end if;
    v_name := v_row.username;
  end if;

  -- A name that waits privately (given under the earlier rule), or none: their first username, by their own tap.
  v_res := public.username_set(p_key, p_user_id, coalesce(p_username, v_name), coalesce(p_taggable, true));
  if v_res ->> 'r' = 'ok' then
    if v_row.user_id is not null then
      update private.username_assigned
         set chosen_at = now(), chosen_how = case when v_name = v_row.username then 'kept' else 'changed' end
       where user_id = p_user_id and chosen_at is null;
    end if;
    return v_res;
  end if;
  if p_username is null and v_res ->> 'r' = 'taken' then
    -- The name they were keeping went to someone else through the older function: give another.
    v_new := private.username_assign(p_user_id, v_row.source);
    return jsonb_build_object('r', 'moved', 'assigned', v_new);
  end if;
  return v_res;
exception when unique_violation then
  return jsonb_build_object('r', 'taken');
end;
$$;
revoke all on function public.username_choose(text, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.username_choose(text, uuid, text, boolean) to anon, authenticated;
