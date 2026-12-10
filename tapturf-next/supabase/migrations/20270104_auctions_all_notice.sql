set local lock_timeout = '5s';

-- One notice to each organiser whose auction, set up before TapTurf's Auctions page, now shows on it
-- (10 Dec 2026). 20270104_auctions_all.sql lists every auction unless its organiser chose Private; until
-- it, an auction from before the page (private.auction_listed_since) was on no list, and its organiser had
-- been told so. Asked, the site owner chose "List, and tell them", as he did for the Live page
-- (20261207_live_public_notice.sql).
--
-- So this file writes one in-app notification (type auction_now_listed) to each account that has an
-- auction which is now listed and was not before: set up before the page went up, not taken down, and with
-- no choice of Public or Private recorded. One per organiser, not per auction: it names the one changed
-- last, says so when they have more, and its metadata carries that auction's code. The app links it to the
-- auction's desk, whose Share tab has Public or Private (lib/my/claimNotice.ts notificationLink). An
-- auction whose organiser already chose (either way) changes nothing, so there is nothing to say; one kept
-- with no account is on no list.
--
-- Run again, it finds its own notice and adds nothing. No email goes with it (private.email_kind_of knows no
-- such type, so the email trigger returns at once); a phone with web push on gets it as any notification.
-- Nothing else is written, no function, table, policy or grant changes.
-- Written without the destructive SQL keywords and without a backslash.
-- Apply after 20270104_auctions_all.sql, with the deploy that lists every auction.

do $$
begin
  if to_regclass('private.auctions') is null
     or to_regclass('private.auction_listed') is null
     or to_regclass('private.auction_listed_since') is null
     or to_regclass('public.users') is null
     or to_regclass('public.notifications') is null
     or (select count(*) from private.auction_listed_since) <> 1 then
    raise exception 'auctions_all_notice needs 20270103_auctions_page.sql and 20270104_auctions_all.sql first';
  end if;
end;
$$;

insert into public.notifications (user_id, type, title, message, metadata, is_read)
select x.user_id,
       'auction_now_listed',
       'Your auction now shows on TapTurf''s Auctions page',
       x.name || ' is now on TapTurf''s Auctions page (tapturf.in/auctions), where anyone can find it'
              || case when x.more > 0 then ', and so are your other auctions' else '' end
              || '. To keep an auction to people with its link, open its desk, tap Share and pick Private.',
       jsonb_build_object('code', x.code),
       false
  from (select distinct on (a.user_id) a.user_id, a.code,
               left(coalesce(nullif(btrim(a.name), ''), 'Your auction'), 80) as name,
               count(*) over (partition by a.user_id) - 1 as more
          from private.auctions a
          join public.users u on u.id = a.user_id
         where a.status in ('setup', 'live', 'done')
           and a.user_id is not null
           and a.created_at < (select s.at from private.auction_listed_since s)
           and not exists (select 1 from private.auction_listed l where l.code = a.code)
         order by a.user_id, a.updated_at desc, a.code) x
 where not exists (select 1 from public.notifications q
                    where q.user_id = x.user_id and q.type = 'auction_now_listed');
