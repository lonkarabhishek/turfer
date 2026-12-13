set local lock_timeout = '5s';
-- Live player auctions: a tagged team owner gets their team's bid link
-- (13 Dec 2026).
--
-- The site owner: "make sure if you are tagged as an owner, you get to see
-- your team's current auction like our url for each teams", then, asked
-- about this change by name: "Go ahead with all".
--
-- Since 20261222_auction_owner_tags.sql the organiser can tag a team's
-- owner with a TapTurf profile (private.auction_teams.owner_username).
-- The tag was a link on the page and gave no bidding: that took the
-- team's own link (private.auction_teams.token), sent by the organiser.
-- Now the tagged person, signed in, can ask for that link themselves:
-- tagging an owner hands them their team. The desk says so beside the tag.
--
-- New:
--   public.auction_owner_link_for(p_key, p_code, p_user_id)
--     for the signed-in account (the route works the account out from the
--     sign-in; a browser never names one): {r: 'ok', team, token} for the
--     team of this auction whose owner tag is that account's username,
--     {r: 'none'} when it is no team's tagged owner (or has no username),
--     {r: 'gone'} for an auction that is not there or was taken down,
--     {r: 'unavailable'} for a wrong key. The organiser's untagging, a new
--     link for the team (team_token) or the team taken out takes it away
--     at once: the next ask answers none, or the new token.
--
-- Reads only. Nobody is told by this file and nothing is sent.
--
-- Additive: one new function. No table, column or function from before is
-- touched. Written without the destructive SQL keywords and without the
-- escape character. Safe to run again. The app works before this file is
-- applied: the route finds no function and answers that it can't tell, and
-- the owner bids with the link the organiser sends, as before. Check:
-- scripts/sql-tests/auction_owner_link.check.mjs.

do $$
begin
  if to_regclass('private.auction_teams') is null or to_regclass('private.auctions') is null
     or to_regprocedure('private.live_key_ok(text)') is null then
    raise exception 'auction owner link: apply 20261216_auctions.sql first';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'private' and table_name = 'auction_teams' and column_name = 'owner_username') then
    raise exception 'auction owner link: apply 20261222_auction_owner_tags.sql first';
  end if;
  if to_regclass('public.usernames') is null then
    raise exception 'auction owner link: apply 20261021_accounts_usernames.sql first';
  end if;
end;
$$;

create or replace function public.auction_owner_link_for(p_key text, p_code text, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_username text;
  v_team smallint;
  v_token text;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$'
     or not exists (select 1 from private.auctions a where a.code = p_code and a.status <> 'removed') then
    return jsonb_build_object('r', 'gone');
  end if;
  if p_user_id is null then
    return jsonb_build_object('r', 'none');
  end if;
  select u.username into v_username from public.usernames u where u.user_id = p_user_id;
  if v_username is null then
    return jsonb_build_object('r', 'none');
  end if;
  select t.id, t.token into v_team, v_token
    from private.auction_teams t
   where t.code = p_code and t.owner_username = v_username and not t.removed
   order by t.id
   limit 1;
  if v_team is null then
    return jsonb_build_object('r', 'none');
  end if;
  return jsonb_build_object('r', 'ok', 'team', v_team, 'token', v_token);
end;
$$;
revoke all on function public.auction_owner_link_for(text, text, uuid) from public;
grant execute on function public.auction_owner_link_for(text, text, uuid) to anon, authenticated;
