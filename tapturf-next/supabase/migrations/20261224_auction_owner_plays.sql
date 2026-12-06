set local lock_timeout = '5s';

-- Live player auctions: a team's owner who is also a player (7 Dec 2026).
--
-- The site owner: "give an option to show if Owner is also a player or
-- no, like a toggle. In Auction as well as tournaments".
--
-- In a local auction a team's owner often plays for the team. Until now a
-- team had the owner's name (private.auction_teams.owner) and, since
-- 20261222_auction_owner_tags.sql, the owner's TapTurf profile. Now the
-- organiser can also say the owner plays:
--   private.auction_teams.owner_plays   true when the owner also plays.
-- It is a fact about the team that the pages show beside the owner's
-- name ("also plays") and that puts the owner's name in the team's list
-- of names for scoring. It changes no rule of the auction: the owner is
-- not a row of private.auction_players, costs nothing, and is not counted
-- in the squad's size or its money.
--
-- New:
--   a column, private.auction_teams.owner_plays (false for every team
--   there is);
--   a trigger on private.auction_teams: a team taken out, and a place used
--   again for a new team, go back to false;
--   public.auction_team_owner_plays(p_key, p_code, p_secret, p_team, p_plays)
--     the organiser's change, with the secret public.auction_act takes.
--     {r, rev}: ok, unavailable (key), bad (no such team, no yes or no),
--     gone, forbidden (wrong secret), limit (the auction's 40000
--     changes). A change that changes nothing answers ok with the
--     auction's own rev and counts as no change.
--   public.auction_owner_plays(p_key, p_code)
--     what everyone reads: the ids of the teams still in the auction
--     whose owner also plays, as a list ([1, 3]); null for an auction
--     that is not there.
--
-- Nobody is told by this file and nothing is sent.
--
-- Additive: one column, one trigger, three new functions. No function
-- from before is touched: public.auction_act neither reads nor writes the
-- new column. Written without the destructive SQL keywords and without
-- the escape character. Safe to run again. The app works before this file
-- is applied: the routes find no function, the desk's switch says it
-- could not be saved, and no page says an owner plays. Check:
-- scripts/sql-tests/auction_owner_plays.check.mjs.

do $$
begin
  if to_regclass('private.auction_teams') is null or to_regclass('private.auctions') is null
     or to_regprocedure('private.live_key_ok(text)') is null
     or to_regprocedure('private.auction_secret_ok(bytea[], text)') is null
     or to_regprocedure('private.auction_touch(text)') is null then
    raise exception 'auction owner plays: apply 20261216_auctions.sql first';
  end if;
end;
$$;

alter table private.auction_teams add column if not exists owner_plays boolean not null default false;

-- A team taken out, and a place used again for a new team (public.auction_act's
-- team_add), start with an owner who is not said to play.
create or replace function private.auction_team_owner_plays_keep()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.removed or (old.removed and not new.removed) then
    new.owner_plays := false;
  end if;
  return new;
end;
$$;
revoke all on function private.auction_team_owner_plays_keep() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger g
                  where g.tgname = 'auction_teams_owner_plays_keep'
                    and g.tgrelid = 'private.auction_teams'::regclass) then
    create trigger auction_teams_owner_plays_keep
      before update on private.auction_teams
      for each row execute function private.auction_team_owner_plays_keep();
  end if;
end;
$$;

-- The organiser says whether a team's owner also plays.
create or replace function public.auction_team_owner_plays(p_key text, p_code text, p_secret text, p_team integer, p_plays boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.auctions;
  v_now boolean;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_team is null or p_team < 1 or p_team > 16 or p_plays is null then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into a from private.auctions where code = p_code for update;
  if a.code is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not private.auction_secret_ok(a.secret_hashes, p_secret) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  select t.owner_plays into v_now from private.auction_teams t where t.code = p_code and t.id = p_team and not t.removed;
  if v_now is null then
    return jsonb_build_object('r', 'bad', 'rev', a.rev);
  end if;
  if v_now = p_plays then
    return jsonb_build_object('r', 'ok', 'rev', a.rev);
  end if;
  if a.writes >= 40000 then
    return jsonb_build_object('r', 'limit', 'rev', a.rev);
  end if;
  update private.auction_teams set owner_plays = p_plays where code = p_code and id = p_team;
  return jsonb_build_object('r', 'ok', 'rev', private.auction_touch(p_code));
end;
$$;
revoke all on function public.auction_team_owner_plays(text, text, text, integer, boolean) from public;
grant execute on function public.auction_team_owner_plays(text, text, text, integer, boolean) to anon, authenticated;

-- What everyone reads: the teams whose owner also plays.
create or replace function public.auction_owner_plays(p_key text, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.live_key_ok(p_key) then
    raise exception 'auction_owner_plays: bad key' using errcode = '42501';
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$'
     or not exists (select 1 from private.auctions a where a.code = p_code and a.status <> 'removed') then
    return null;
  end if;
  return coalesce((select jsonb_agg(t.id order by t.id)
                     from private.auction_teams t
                    where t.code = p_code and t.owner_plays and not t.removed), '[]'::jsonb);
end;
$$;
revoke all on function public.auction_owner_plays(text, text) from public;
grant execute on function public.auction_owner_plays(text, text) to anon, authenticated;
