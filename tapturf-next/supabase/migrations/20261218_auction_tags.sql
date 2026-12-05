-- Live player auctions: the medals of a player who is tagged with a
-- TapTurf profile.
--
-- The site owner, 5 Dec 2026, of the players list on an auction's page:
-- "Let players card here be popable, show their photo ability etc. If
-- tapturf is tagged with username show little medals or something".
--
-- A player on an auction's list can carry a TapTurf username
-- (private.auction_players.username): the organiser picked the profile on
-- the desk, or the player asked for it when they registered signed in
-- (20261217_auction_guardrails.sql). public.auction_tags answers, for one
-- auction, which of its listed players are tagged with a profile that is
-- public right now, with that profile's best medal and how many it has:
--   [{p: player id, u: username, m: medal id or null, n: medals}]
-- Only a profile whose person has "Let others find and tag me" on
-- (public.usernames.taggable) is ever answered, and that is asked again on
-- every read: turn the switch off and the tag is gone from the auction at
-- the next read. A username that is nobody's, or a private one, is simply
-- not in the answer. Never an account id, a number or an email. Players
-- still waiting for the organiser's yes, turned away or taken out are
-- never answered. The medals themselves are worked out by the app and kept
-- in private.player_badges (20261121_player_badges.sql); this only reads.
--
-- Nothing is stored and no function from before is changed. The app
-- works before this file is applied: the route finds no function and no
-- player card shows a medal.
--
-- Additive: one new function. Written without the destructive SQL
-- keywords. Safe to run again. Check: scripts/sql-tests/auction_tags.check.mjs.

do $$
begin
  if to_regclass('private.auction_players') is null or to_regclass('private.auctions') is null
     or to_regprocedure('private.live_key_ok(text)') is null then
    raise exception 'auction tags: apply 20261216_auctions.sql first';
  end if;
  if to_regclass('public.usernames') is null or to_regclass('private.player_badges') is null then
    raise exception 'auction tags: apply 20261021_accounts_usernames.sql and 20261121_player_badges.sql first';
  end if;
end;
$$;

create or replace function public.auction_tags(p_key text, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.live_key_ok(p_key) then
    raise exception 'auction_tags: bad key' using errcode = '42501';
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$'
     or not exists (select 1 from private.auctions a where a.code = p_code and a.status <> 'removed') then
    return null;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('p', p.id, 'u', n.username, 'm', b.medal, 'n', coalesce(b.medals, 0)) order by p.id)
                     from private.auction_players p
                     join public.usernames n on n.username = p.username and n.taggable
                     left join private.player_badges b on b.user_id = n.user_id and b.medal is not null
                    where p.code = p_code and p.username is not null
                      and p.status in ('upcoming', 'sold', 'unsold')), '[]'::jsonb);
end;
$$;
revoke all on function public.auction_tags(text, text) from public;
grant execute on function public.auction_tags(text, text) to anon, authenticated;
