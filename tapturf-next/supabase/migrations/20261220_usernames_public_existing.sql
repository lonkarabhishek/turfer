set local lock_timeout = '5s';

-- The usernames already given become public too, and each person is told
-- (5 Dec 2026). APPLY ONLY ON THE SITE OWNER'S WORD.
--
-- The site owner, 5 Dec 2026: "if we have given the username, by default
-- it should be taggable ... If they want to untag it then they can turn it
-- Off". 20261219_usernames_public.sql makes that the rule for every
-- account given a name from then on, and changes nobody who already had
-- one. This file is the other half: the accounts that were given a name
-- before, and have not acted on it (653 on 5 Dec 2026, read from
-- production, select only: 423 from the first file's own run, 230 given
-- at sign-in since; 12 more had kept theirs and are not touched).
--
-- It is its own file because every one of those people was told the
-- opposite. The first file's notification said "It stays private until
-- you say so", and the card said keeping it was what made a profile
-- public. This file makes their profile public without their tap, so it
-- tells each of them in the app, in plain words, and how to turn it off.
-- Whether to do that to accounts that were promised otherwise is the
-- site owner's decision; the new rule for new accounts does not need it.
--
-- What it writes, once, in one transaction:
--   * public.usernames: one row for each such account, the name it was
--     given, taggable true. From then on other players can find and tag
--     them, they have a public profile at /u/<name>, their best medal
--     shows on their photo in lineups, and, for the 11 of them who run a
--     turf (5 Dec 2026), the turf's page says "Managed by @name". Each
--     new row fires usernames_mark_managed_turfs, which is wanted: those
--     turf pages are refreshed.
--   * private.username_assigned.public_at: set for each, so the app knows
--     the name is public and still theirs to keep, change (once, free of
--     the 3 in 30 days) or switch off.
--   * public.notifications: one for each, type username_public, "Your
--     TapTurf profile is now public" / "Other players can now find and
--     tag you as @asha_rao. Change your username or turn this off any
--     time in Profile." The app links it to
--     /dashboard?tab=profile#find-and-tag (lib/my/claimNotice.ts).
--   * private.push_sends: the claim that keeps that notification off
--     phones (public.push_targets finds it and sends nothing), as the
--     first file did. No email: private.email_kind_of knows no such type.
-- Left alone: an account that has a username, one that kept, changed or
-- set its given name aside, one whose Google sign-in opens another
-- account (nobody can sign in to it), and one whose given name someone
-- else holds by now (it is given another, privately, the next time it
-- signs in, as before).
-- Run again, it changes nobody a second time: it only looks at names
-- that are still waiting privately.
--
-- To undo by hand, removing no row: for the accounts this file changed,
--   update public.usernames n set taggable = false
--     from private.username_assigned a
--    where a.user_id = n.user_id and a.username = n.username and a.chosen_at is null;
-- Their profiles are then hidden again and each still has the name; what
-- was seen while they were public cannot be unseen, and the notices stay
-- as text.
--
-- Needs 20261219_usernames_public.sql (it refuses to run without it,
-- changing nothing). Written without the destructive SQL keywords and
-- without the escape character.
-- Test: scripts/sql-tests/usernames_public.check.mjs (PGlite).

do $$
begin
  if to_regprocedure('private.username_given(uuid)') is null
     or not exists (select 1 from information_schema.columns c
                     where c.table_schema = 'private' and c.table_name = 'username_assigned' and c.column_name = 'public_at')
     or to_regclass('public.notifications') is null
     or to_regclass('private.push_sends') is null then
    raise exception 'usernames_public_existing needs 20261219_usernames_public.sql first';
  end if;
end;
$$;

do $$
declare
  r record;
  v_note uuid;
  v_done integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('username_set'));
  for r in
    select a.user_id, a.username
      from private.username_assigned a
     where a.chosen_at is null
       and a.public_at is null
       and exists (select 1 from public.users u where u.id = a.user_id)
       and not exists (select 1 from public.usernames n where n.user_id = a.user_id)
       and not exists (select 1 from private.account_google_links l
                        where l.auth_uid = a.user_id and l.ended_at is null and l.user_id <> a.user_id)
       and private.username_is_free(a.username, a.user_id)
     order by a.assigned_at, a.user_id
  loop
    insert into public.usernames (user_id, username, taggable) values (r.user_id, r.username, true);
    update private.username_assigned set public_at = now() where user_id = r.user_id and chosen_at is null;
    insert into public.notifications (user_id, type, title, message, metadata, is_read)
    values (r.user_id,
            'username_public',
            'Your TapTurf profile is now public',
            'Other players can now find and tag you as @' || r.username || '. Change your username or turn this off any time in Profile.',
            jsonb_build_object('username', r.username),
            false)
    returning id into v_note;
    -- Claimed before any send, so it never goes to a phone.
    insert into private.push_sends (kind, notification_id, user_id, targets, sent, gone, failed, reported_at)
    values ('notification', v_note, r.user_id, 0, 0, 0, 0, now())
    on conflict (notification_id) where notification_id is not null do nothing;
    v_done := v_done + 1;
  end loop;
  raise notice 'usernames_public_existing: % accounts now have a public username', v_done;
end;
$$;
