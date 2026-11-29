set local lock_timeout = '5s';

-- The admin's people list says which accounts were GIVEN a username.
--
-- Why. The site owner, 29 Nov 2026, looking at recent accounts in the
-- admin: "i see none has picked one". Every account has had a username
-- since 28 Nov (20261128_usernames_assigned.sql): it waits, private, in
-- private.username_assigned until its person taps Keep it or saves
-- another. The admin's list reads public.usernames, where a name that is
-- still waiting is not, so the list said "Not picked yet" for all of
-- them and looked as if nobody had been given one.
--
-- What it adds. One function, public.admin_usernames_given(p_firebase_token):
-- for the site owner only (public._is_site_owner, the check admin_people,
-- admin_ticks and the other admin reads make; here an answer that is not
-- a plain yes is refused too), the names that are still waiting: user_id,
-- username, source (backfill or signin), assigned_at.
-- Only for an account that is in public.users and has no public.usernames
-- row, so a name someone kept or changed is never listed as waiting.
--
-- What it does not change. A waiting name stays private: this is the one
-- public function that reads private.username_assigned beside the three
-- that give and choose a name, it answers nobody but the site owner, and
-- nothing a player or a visitor can read learns of it. No profile becomes
-- public, findable or taggable by it. No table, column, index, trigger,
-- policy or job is made; no function from before is made again; nothing
-- is written.
--
-- Before this file is applied the admin's read finds no function and the
-- list says what it said before. Safe to run again.
-- Check: scripts/sql-tests/admin_usernames_given.check.mjs.

do $$
begin
  if to_regclass('private.username_assigned') is null
     or to_regclass('public.usernames') is null
     or to_regclass('public.users') is null
     or to_regprocedure('public._is_site_owner(text)') is null then
    raise exception 'given usernames for the admin: apply 20261025_claims_account.sql and 20261128_usernames_assigned.sql first';
  end if;
end;
$$;

create or replace function public.admin_usernames_given(p_firebase_token text default null)
returns table (user_id uuid, username text, source text, assigned_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select a.user_id, a.username, a.source, a.assigned_at
    from private.username_assigned a
   where a.chosen_at is null
     and exists (select 1 from public.users u where u.id = a.user_id)
     and not exists (select 1 from public.usernames n where n.user_id = a.user_id)
   order by a.user_id;
end;
$$;
revoke all on function public.admin_usernames_given(text) from public;
grant execute on function public.admin_usernames_given(text) to anon, authenticated;
