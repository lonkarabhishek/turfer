set local lock_timeout = '5s';

-- Turf owners confirm the photos they added (the site owner, 16 Dec 2026: "Publish, ask to confirm"). The terms
-- now say (For venue owners, #owner-photos, live 16 Dec 2026) that adding a photo confirms you may share it and lets
-- TapTurf show it. Photos added before that never said so, so their uploaders are asked once, in the app and on
-- myTapturf, to confirm; their photos keep showing meanwhile (his choice: ask, not hide).
--
-- 1. public.turf_owner_photos.rights_confirmed_at: when the person who added a photo confirmed it. A photo added
--    after private.owner_photo_terms_at() was added under the new terms and needs no confirmation.
-- 2. public.owner_photo_rights(p_token, p_turf_id): how many of the caller's own photos on that turf wait for it.
-- 3. public.owner_photo_rights_confirm(p_token, p_turf_id): confirms the caller's own waiting photos on that turf.
--    Only the person who added a photo confirms it (user_key = the caller's key), never another manager.
-- 4. One in-app notification (owner_photo_rights) to each account with a waiting photo on a page now, claimed in
--    private.push_sends first so it never goes to a phone. No email. Safe to run again: nobody is told twice.
-- No function from before is replaced; nothing is taken out of any table.

do $$
begin
  if to_regclass('public.turf_owner_photos') is null or to_regprocedure('public._caller_key(text)') is null
     or to_regprocedure('public._can_manage(text, uuid)') is null or to_regprocedure('private.account_for_key(text)') is null
     or to_regclass('private.push_sends') is null then
    raise exception 'owner photo rights: apply 20261025_owner_photos.sql and the account and push files first';
  end if;
end;
$$;

alter table public.turf_owner_photos add column if not exists rights_confirmed_at timestamptz;

create or replace function private.owner_photo_terms_at()
returns timestamptz
language sql
immutable
set search_path = ''
as $$ select timestamptz '2026-12-16 16:30:00+00' $$;

create or replace function public.owner_photo_rights(p_token text, p_turf_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  k text := public._caller_key(p_token);
begin
  if k is null or not public._can_manage(k, p_turf_id) then
    return jsonb_build_object('error', 'forbidden');
  end if;
  return jsonb_build_object('waiting', (
    select count(*) from public.turf_owner_photos p
     where p.turf_id = p_turf_id and p.user_key = k and p.status in ('live', 'checking', 'held')
       and p.rights_confirmed_at is null and p.created_at < private.owner_photo_terms_at()
  ));
end;
$$;

create or replace function public.owner_photo_rights_confirm(p_token text, p_turf_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  k text := public._caller_key(p_token);
  n integer;
begin
  if k is null or not public._can_manage(k, p_turf_id) then
    return jsonb_build_object('error', 'forbidden');
  end if;
  update public.turf_owner_photos p
     set rights_confirmed_at = now()
   where p.turf_id = p_turf_id and p.user_key = k and p.rights_confirmed_at is null
     and p.created_at < private.owner_photo_terms_at();
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'confirmed', n);
end;
$$;

revoke all on function private.owner_photo_terms_at() from public, anon, authenticated;
revoke all on function public.owner_photo_rights(text, uuid) from public;
revoke all on function public.owner_photo_rights_confirm(text, uuid) from public;
grant execute on function public.owner_photo_rights(text, uuid) to anon, authenticated;
grant execute on function public.owner_photo_rights_confirm(text, uuid) to anon, authenticated;

do $$
declare
  r record;
  v_note uuid;
  v_done integer := 0;
begin
  for r in
    select x.uid, min(x.turf_id::text)::uuid as turf_id, count(distinct x.turf_id) as turfs,
           (select t.name from public.turfs t where t.id = min(x.turf_id::text)::uuid) as turf_name
      from (select private.account_for_key(p.user_key) as uid, p.turf_id
              from public.turf_owner_photos p
             where p.status = 'live' and p.rights_confirmed_at is null and p.created_at < private.owner_photo_terms_at()) x
     where x.uid is not null
       and not exists (select 1 from public.notifications n where n.user_id = x.uid and n.type = 'owner_photo_rights')
     group by x.uid
  loop
    insert into public.notifications (user_id, type, title, message, metadata, is_read)
    values (r.uid,
            'owner_photo_rights',
            'Confirm your turf photos',
            'TapTurf''s terms now say how the photos you add are shown. Open Photos for '
              || coalesce(r.turf_name, 'your turf')
              || case when r.turfs > 1 then ' (and your other turfs)' else '' end
              || ' and confirm you took them or may share them. They stay on your page meanwhile.',
            jsonb_build_object('turfId', r.turf_id),
            false)
    returning id into v_note;
    insert into private.push_sends (kind, notification_id, user_id, targets, sent, gone, failed, reported_at)
    values ('notification', v_note, r.uid, 0, 0, 0, 0, now())
    on conflict (notification_id) where notification_id is not null do nothing;
    v_done := v_done + 1;
  end loop;
  raise notice 'owner_photo_rights: % accounts told', v_done;
end;
$$;
