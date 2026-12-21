-- Adding Apple to a phone account from the TapTurf app (the site owner, 21 Dec 2026: "I think confirming account with
-- Apple and google is broken when someone logs in through phone and wants to add apple or gmail / Fix it asap / On
-- app").
--
-- What was wrong: the app's Add Apple (src/lib/accountLink.ts addGoogleToPhone, the website's POST
-- /api/account/link/google/app) signs in with Apple on a throwaway session and sends that Supabase sign-in, which the
-- website accepts as it accepts every Apple sign-in (lib/account/identity.ts: "Google means Google or Apple here").
-- The database then refused it: private.google_link_problem answered 'bad' for any Supabase user whose provider is
-- not google, so every Apple account was refused at the attach step, and the app said "Couldn't reach TapTurf".
-- Read from production on 21 Dec 2026: both app attempts since the route went live (account_link_intents 40 and 42,
-- 19 and 20 Dec) were Apple accounts refused this way. Adding Google (the website's flow and the app's) was not
-- affected: the last one was linked on 20 Dec.
--
-- What this file changes, and nothing else:
--   private.google_link_problem  takes a Supabase user signed in with Apple as it takes a Google one (provider apple, or
--        apple in providers). Every other rule is the same, in the same order: already on another account, its own
--        used TapTurf account, an old-app row, no confirmed email.
--   private.google_verified_email  also reads a confirmed email from the user's Apple identity (Apple's
--        email_verified is true; often a private relay address). A Google identity still comes first when there are
--        both. An Apple identity without an email gives none, so that account is still refused as unverified.
-- Who reads them: account_link_attach and account_link_google (the add flow, website and app), account_link_status
-- (the website's own page, which only ever holds Google accounts). Nothing about emails changes: private.email_proven
-- still counts Google-confirmed addresses only, so an account with Apple added gets no TapTurf emails (as before for
-- Apple sign-ins).
--
-- The guard takes each body only as production had it on 21 Dec 2026 (md5 of prosrc, read from production; the same
-- as 20261026_account_links.sql) or as this file leaves it. Signatures, language, stable, security definer,
-- search_path and grants stay as they are. Safe to run twice.
-- To undo: apply the two bodies from 20261026_account_links.sql again (Apple accounts are then refused as before;
-- a link already made stays).

do $$
declare
  v_problem text;
  v_email text;
begin
  select p.prosrc into v_problem from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private' and p.proname = 'google_link_problem';
  select p.prosrc into v_email from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private' and p.proname = 'google_verified_email';
  if v_problem is null or v_email is null then
    raise exception 'link apple: apply 20261026_account_links.sql first';
  end if;
  if md5(v_problem) not in ('2f4dd12d7fd47dff5a7b187b554a15ab', '7a85b618504cf51166045a454c039276') then
    raise exception 'link apple: private.google_link_problem is not the body this file expects (md5 %)', md5(v_problem);
  end if;
  if md5(v_email) not in ('0cc0015940795c6ac5cdb31794b8b9d5', 'e36fee1b2b4ba0782eda3266da25dad5') then
    raise exception 'link apple: private.google_verified_email is not the body this file expects (md5 %)', md5(v_email);
  end if;
end;
$$;

create or replace function private.google_verified_email(p_auth_uid uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lower(i.identity_data ->> 'email')
    from auth.identities i
   where i.user_id = p_auth_uid and i.provider in ('google', 'apple')
     and i.identity_data ->> 'email_verified' = 'true'
     and coalesce(i.identity_data ->> 'email', '') <> ''
   order by (i.provider = 'google') desc, i.created_at desc nulls last
   limit 1;
$$;
revoke all on function private.google_verified_email(uuid) from public, anon, authenticated;

create or replace function private.google_link_problem(p_auth_uid uuid, p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not exists (select 1 from auth.users a
                      where a.id = p_auth_uid
                        and (a.raw_app_meta_data ->> 'provider' in ('google', 'apple')
                             or coalesce(a.raw_app_meta_data -> 'providers', '[]'::jsonb) @> '["google"]'::jsonb
                             or coalesce(a.raw_app_meta_data -> 'providers', '[]'::jsonb) @> '["apple"]'::jsonb)) then 'bad'
    when exists (select 1 from private.account_google_links l
                  where l.auth_uid = p_auth_uid and l.ended_at is null and l.user_id <> p_user_id) then 'other_account'
    -- Already on this account: nothing to refuse.
    when exists (select 1 from private.account_google_links l
                  where l.auth_uid = p_auth_uid and l.ended_at is null and l.user_id = p_user_id) then null
    -- It has a TapTurf account of its own that was used: never joined to this one.
    -- Its own row never used is not in the way (the owner's decision): the link is
    -- made over it, and the row stays as it is.
    when exists (select 1 from public.users u where u.id = p_auth_uid)
         and not private.account_is_empty(p_auth_uid) then 'has_account'
    -- It lands on an old-app row (the legacy rule): refused, used or not.
    when not exists (select 1 from public.users u where u.id = p_auth_uid)
         and private.google_legacy_row(p_auth_uid) is not null then 'has_account'
    when private.google_verified_email(p_auth_uid) is null then 'unverified'
  end;
$$;
revoke all on function private.google_link_problem(uuid, uuid) from public, anon, authenticated;
