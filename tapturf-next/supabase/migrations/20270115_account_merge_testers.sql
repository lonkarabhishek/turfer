set local lock_timeout = '5s';

-- Testers for linking two accounts (the site owner, 15 Dec 2026, "Yes to both", to adding a testers list that only the
-- merge reads, so he can test linking on two spare accounts of his own before anyone else may: no admin powers).
-- While private.account_merge_settings.open is false, two accounts may be merged when both are the site owner's own
-- (as before) or both are on this list. private.account_merge_testers holds account ids only, put there by hand:
--   insert into private.account_merge_testers (user_id) select user_id from public.usernames where username = '<name>';
-- Opening linking to everyone (update private.account_merge_settings set open = true) makes the list moot.
--
-- Replaces two functions of 20270114_account_merge.sql, each only as that file left it (md5 checked below):
-- private.account_merge_why (one rule: the closed rule lets testers through) and public.account_merge_open (a tester's
-- account is open). Nothing else changes.

do $$
begin
  if md5((select p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'private' and p.proname = 'account_merge_why')) is distinct from '0c79dff7f8f57c14afaff9b5d7a26507'
     and md5((select p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'private' and p.proname = 'account_merge_why')) is distinct from '671c49a4aaf9021e9323922911162ac8' then
    raise exception 'account merge testers: private.account_merge_why is not the body this file expects';
  end if;
  if md5((select p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'account_merge_open')) is distinct from '8dbf2f4a2ecaa74d020e8146b18ba746'
     and md5((select p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'account_merge_open')) is distinct from 'd9580f456109740039a7cb21020cf715' then
    raise exception 'account merge testers: public.account_merge_open is not the body this file expects';
  end if;
end;
$$;

create table if not exists private.account_merge_testers (
  user_id uuid primary key,
  added_at timestamptz not null default now()
);
alter table private.account_merge_testers enable row level security;
revoke all on private.account_merge_testers from public, anon, authenticated;

-- Why these two cannot be merged, or null.
create or replace function private.account_merge_why(p_a uuid, p_b uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when p_a is null or p_b is null or p_a = p_b then 'same'
    when not exists (select 1 from public.users u where u.id = p_a) or not exists (select 1 from public.users u where u.id = p_b) then 'missing'
    when exists (select 1 from private.account_closures c where c.user_id in (p_a, p_b)) then 'closing'
    -- A site owner's account only with another of the site owner's own (both proven to be him), never with someone else's.
    when private.email_site_owner(p_a) <> private.email_site_owner(p_b) then 'owner'
    -- Not open yet: only the site owner's own two accounts, or two accounts on the testers list.
    when not coalesce((select s.open from private.account_merge_settings s where s.id), false)
         and not (private.email_site_owner(p_a) and private.email_site_owner(p_b))
         and not (exists (select 1 from private.account_merge_testers t where t.user_id = p_a)
                  and exists (select 1 from private.account_merge_testers t where t.user_id = p_b)) then 'closed'
    when exists (select 1 from private.account_merges m where m.absorbed_id in (p_a, p_b)) then 'merged'
    when exists (select 1 from private.account_merges m where (m.keep_id in (p_a, p_b)) and m.at > now() - interval '30 days') then 'recent'
    when not ((private.account_way(p_a) = 'phone' and private.account_way(p_b) = 'google')
              or (private.account_way(p_a) = 'google' and private.account_way(p_b) = 'phone')) then 'shape'
    else null end
$$;
revoke all on function private.account_merge_why(uuid, uuid) from public, anon, authenticated;

-- Whether this account may link another one now: open to everyone, the site owner's own account, or a tester's.
create or replace function public.account_merge_open(p_key text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  return jsonb_build_object('r', 'ok', 'open',
    coalesce((select s.open from private.account_merge_settings s where s.id), false) or coalesce(private.email_site_owner(p_id), false)
    or exists (select 1 from private.account_merge_testers t where t.user_id = p_id));
end;
$$;
revoke all on function public.account_merge_open(text, uuid) from public, anon, authenticated;
grant execute on function public.account_merge_open(text, uuid) to anon;
