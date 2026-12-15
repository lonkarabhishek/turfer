set local lock_timeout = '5s';

-- Auction notifications for a team's tagged owner (the site owner, 15 Dec 2026: "If person is tagged as an owner of an
-- auction, give them notifications and all", then "Outbidding notifications not needed", and "Yes to all 3").
--
-- Replaces private.auction_alerts_on_event (20270106_auction_alerts.sql), only over production's body as it was on
-- 15 Dec 2026 (md5 f25a962626875a015640edc080b02258: the file's body with its one comment taken out when it was
-- applied) or this file's own (8632482e35945d979538b02b92c124ab), and remakes its trigger:
--   * no "You were outbid" any more: a bid sends nothing, so the trigger no longer fires on bids at all;
--   * new: "<auction> has started" (auction_started) when the organiser starts it, to the teams' tagged owners and to
--     followers, once each;
--   * paused and back on now go to the tagged owners too, not only followers (the same 5 minutes apart);
--   * a sale ("joins your team" to the owner, "Sold" to followers) and the finish are as before.
-- No new table, nothing else replaced; the lock-screen live card stays off in the app. Each one is an ordinary in-app
-- notification, so push takes it to phones as before; private.push_url already opens the auction for metadata.auction.
-- No email (private.email_kind_of knows none of these types). Written without the destructive SQL keywords and without
-- the escape character. Check: scripts/sql-tests/auction_alerts.check.mjs.

do $$
begin
  if md5((select p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'private' and p.proname = 'auction_alerts_on_event'))
     not in ('f25a962626875a015640edc080b02258', '151e477c7dc1aa17dc6c909b13434b76', '8632482e35945d979538b02b92c124ab') then
    raise exception 'auction owner alerts: private.auction_alerts_on_event is not the body this file expects';
  end if;
end;
$$;

create or replace function private.auction_alerts_on_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  v_unit text;
  v_player text;
  v_team text;
  v_winner uuid;
  f record;
  v_more text;
begin
  begin
    select x.name, x.settings ->> 'unit' as unit into a from private.auctions x where x.code = new.code;
    if a.name is null then
      return null;
    end if;
    v_unit := coalesce(a.unit, 'points');

    if new.k = 'sold' then
      select p.name into v_player from private.auction_players p where p.code = new.code and p.id = new.player;
      select t.name into v_team from private.auction_teams t where t.code = new.code and t.id = new.team;
      v_winner := private.auction_team_owner_account(new.code, new.team);
      if v_winner is not null then
        perform private.auction_alert(v_winner, 'auction_won', new.code,
          coalesce(v_player, 'A player') || ' joins ' || coalesce(v_team, 'your team'),
          coalesce(v_team, 'Your team') || ' bought ' || coalesce(v_player, 'a player') || ' for ' || private.auction_money(new.amount, v_unit) || ' in ' || a.name || '.');
      end if;
      for f in select x.user_id, x.last_sale_at, x.pending from private.auction_follows x
                where x.code = new.code and x.until > now() and x.user_id is distinct from v_winner
                order by x.created_at limit 500 loop
        if f.last_sale_at is null or f.last_sale_at <= now() - interval '2 minutes' then
          v_more := case when f.pending > 0 then ' And ' || f.pending || ' more sold since the last alert.' else '' end;
          perform private.auction_alert(f.user_id, 'auction_sale', new.code,
            'Sold: ' || coalesce(v_player, 'a player') || ' to ' || coalesce(v_team, 'a team'),
            'For ' || private.auction_money(new.amount, v_unit) || ' in ' || a.name || '.' || v_more);
          update private.auction_follows set last_sale_at = now(), pending = 0 where code = new.code and user_id = f.user_id;
        else
          update private.auction_follows set pending = pending + 1 where code = new.code and user_id = f.user_id;
        end if;
      end loop;

    elsif new.k in ('start', 'pause', 'resume') then
      -- Followers and the teams' tagged owners, once each; pause and resume at most once in 5 minutes each.
      for f in select distinct w.user_id
                 from (select x.user_id from private.auction_follows x
                        where x.code = new.code and x.until > now()
                       union all
                       select u.user_id from private.auction_teams t join public.usernames u on u.username = t.owner_username
                        where t.code = new.code and not t.removed and t.owner_username is not null) w
                limit 600 loop
        if new.k = 'start' then
          perform private.auction_alert(f.user_id, 'auction_started', new.code,
            a.name || ' has started',
            'Bidding is on. Open the auction to follow every player as they come up.');
        elsif private.auction_alert_due(new.code, f.user_id, new.k, interval '5 minutes') then
          perform private.auction_alert(f.user_id, case when new.k = 'pause' then 'auction_paused' else 'auction_resumed' end, new.code,
            case when new.k = 'pause' then a.name || ' is paused' else a.name || ' is back on' end,
            case when new.k = 'pause' then 'Bidding stopped for now. You''ll hear when it is back on.' else 'Bidding is on again.' end);
        end if;
      end loop;

    elsif new.k = 'finish' then
      for f in select distinct on (w.user_id) w.user_id, w.pending
                 from (select x.user_id, x.pending from private.auction_follows x
                        where x.code = new.code and x.until > now()
                       union all
                       select u.user_id, 0 from private.auction_teams t join public.usernames u on u.username = t.owner_username
                        where t.code = new.code and not t.removed and t.owner_username is not null) w
                order by w.user_id, w.pending desc
                limit 600 loop
        perform private.auction_alert(f.user_id, 'auction_finished', new.code,
          a.name || ' has finished',
          'Every squad and what each player went for are on the auction''s page.' ||
          case when f.pending > 0 then ' ' || f.pending || ' sold since your last alert.' else '' end);
      end loop;
      update private.auction_follows set until = least(until, now()), pending = 0 where code = new.code and until > now();
    end if;
  exception when others then
    raise warning 'auction alerts: % (%)', sqlerrm, sqlstate;
  end;
  return null;
end;
$$;
revoke all on function private.auction_alerts_on_event() from public, anon, authenticated;

create or replace trigger auction_events_alerts
  after insert on private.auction_events
  for each row
  when (new.k in ('start', 'sold', 'pause', 'resume', 'finish'))
  execute function private.auction_alerts_on_event();
