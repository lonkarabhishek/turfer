set local lock_timeout = '5s';
-- Sign in with Apple from the TapTurf iPhone app (13 Dec 2026).
--
-- Apple asks every app that offers Google sign-in to offer Sign in with
-- Apple too. The site owner, asked about this change by name (a third kind
-- of sign-in, Apple, next to phone and Google): "Yes to both".
--
-- The app signs in with Apple through the same Supabase project
-- (signInWithIdToken), so an Apple session is a Supabase session like a
-- Google one: the website keys the account by the Supabase user
-- (lib/account/identity.ts googleIdentity now takes google or apple), and
-- this file makes the database's own rule say the same:
--   public._caller_key (made again): a session counts as a signed-in
--   account when its providers include google OR apple and the session
--   itself signed in with it (amr oauth), keyed by its email ('e:' ||
--   email) as a Google one is. Everything else in the function is as
--   20261025_claims_account.sql left it. An email and password session is
--   still never one.
-- An Apple email is often a private relay address. Nothing here makes it
-- an address TapTurf emails (private.email_proven is untouched).
--
-- The guard takes the body only as 20261025_claims_account.sql left it
-- (md5 2ab91047132da79f8f3052f95c6f52de) or as this file leaves it
-- (c0853fe3f5389fe7402cf3a0f1875029). Safe to run again. Written without
-- the destructive SQL keywords and without the escape character. Apply after
-- the deploy is READY, never while a production build is running. Check:
-- scripts/sql-tests/apple_sign_in.check.mjs.

do $$
declare
  v_src text;
begin
  select p.prosrc into v_src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = '_caller_key';
  if v_src is null then
    raise exception 'apple sign-in: apply 20261025_claims_account.sql first';
  end if;
  if md5(v_src) not in ('2ab91047132da79f8f3052f95c6f52de', 'c0853fe3f5389fe7402cf3a0f1875029') then
    raise exception 'apple sign-in: public._caller_key is not the body this file expects (md5 %)', md5(v_src);
  end if;
end;
$$;

create or replace function public._caller_key(p_token text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_phone text;
begin
  -- A Google or Apple sign-in: a Google or Apple identity, and this session
  -- signed in with it (amr oauth). An email and password session is not one,
  -- even on an account that also has Google; it falls through to the phone
  -- check.
  if v_email <> ''
     and (coalesce(auth.jwt() -> 'app_metadata' -> 'providers', '[]'::jsonb) @> '["google"]'::jsonb
          or coalesce(auth.jwt() -> 'app_metadata' -> 'providers', '[]'::jsonb) @> '["apple"]'::jsonb)
     and coalesce(auth.jwt() -> 'amr', '[]'::jsonb) @> '[{"method": "oauth"}]'::jsonb then
    return 'e:' || v_email;
  end if;
  -- Only a token of TapTurf's own project is worth a call to Google.
  if p_token is null or length(p_token) < 100 or length(p_token) > 8000
     or p_token !~ '^[A-Za-z0-9_-]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+$'
     or not private.tapturf_token(private.token_claims(p_token))
     or not exists (select 1 from pg_extension where extname = 'http') then
    return null;
  end if;
  begin
    execute $q$
      select r.content::jsonb #>> '{users,0,phoneNumber}'
      from extensions.http_post(
        'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=AIzaSyDQE1iEsJXZqqHLJw5WrtjkD5A0vwpvwxY',
        json_build_object('idToken', $1)::text,
        'application/json'
      ) r
      where r.status = 200
    $q$ into v_phone using p_token;
  exception when others then
    return null;
  end;
  if v_phone is null or v_phone !~ '^[+]91[0-9]{10}$' then
    return null;
  end if;
  v_phone := public._phone10(v_phone);
  return case when v_phone is null then null else 'p:' || v_phone end;
end;
$$;
revoke all on function public._caller_key(text) from public, anon, authenticated;
