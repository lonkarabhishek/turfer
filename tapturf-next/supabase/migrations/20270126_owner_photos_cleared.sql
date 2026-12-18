-- Which owner photos the app may show (the site owner, 16 Dec 2026, of photos added before the photo terms and not
-- yet confirmed by the person who added them: "Hide until confirmed").
--
-- public.owner_photos_cleared(): text[]
--   The ids (the 24 hex of the file name, public.turf_owner_photos.name) of every live owner photo that is cleared:
--   confirmed by the person who added it (rights_confirmed_at, 20270122_owner_photo_rights.sql), or added after the
--   terms said adding a photo gives the right to show it (private.owner_photo_terms_at()). Nothing else: no turf, no
--   person, no time. The photos themselves are already public on turf pages; this only says which ones are cleared.
--   The app shows an owner's photo only when its id is in this list; before this file it shows none.
--
-- Read only: one new function, no table, column, policy or job, and no function from before is changed. No
-- destructive keyword and no backslash. Safe to run again. The website is unchanged by it.
-- Test: scripts/sql-tests/owner_photos_cleared.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
begin
  if to_regclass('public.turf_owner_photos') is null or to_regprocedure('private.owner_photo_terms_at()') is null then
    raise exception 'owner_photos_cleared needs 20261025_owner_photos.sql and 20270122_owner_photo_rights.sql first';
  end if;
end;
$$;

create or replace function public.owner_photos_cleared()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(p.name order by p.name), '{}')
    from public.turf_owner_photos p
   where p.status = 'live'
     and p.name ~ '^[0-9a-f]{24}$'
     and (p.rights_confirmed_at is not null or p.created_at >= private.owner_photo_terms_at());
$$;

revoke all on function public.owner_photos_cleared() from public, anon, authenticated;
grant execute on function public.owner_photos_cleared() to anon, authenticated;
comment on function public.owner_photos_cleared() is 'The ids (file name hex) of live owner photos cleared to show in the app: confirmed by whoever added them, or added under the photo terms. Nothing else.';
