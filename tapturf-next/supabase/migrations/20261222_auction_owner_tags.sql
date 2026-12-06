set local lock_timeout = '5s';

-- Live player auctions: a team's owner can be tagged with a TapTurf
-- profile (6 Dec 2026).
--
-- The site owner: "for auction team owners give them taggable option".
--
-- A player on an auction's list can already carry a TapTurf username
-- (private.auction_players.username, 20261216_auctions.sql), and a player
-- card shows that profile's medal (20261218_auction_tags.sql). A team's
-- owner had only a typed name (private.auction_teams.owner). Now the
-- organiser can pick the owner's TapTurf profile on the desk as well:
--   private.auction_teams.owner_username   the username picked, or none.
-- The typed name stays what every screen says; the tag adds the profile
-- to it. A profile is on one team of an auction at most.
--
-- New:
--   a column, private.auction_teams.owner_username, with its check;
--   an index so one profile is on one team of an auction, and one so a
--   person's teams are found without reading every team;
--   a trigger on private.auction_teams: a team taken out keeps no tag,
--   and a place used again for a new team starts without one;
--   public.auction_team_tag(p_key, p_code, p_secret, p_team, p_username)
--     the organiser's change, with the secret public.auction_act takes.
--     A null or empty username clears the tag. {r, rev}: ok, unavailable
--     (key), bad (no such team, a username that is not a public profile
--     right now), gone, forbidden (wrong secret), limit (the auction's
--     40000 changes), taken (that profile is another team's owner in
--     this auction). A change that changes nothing answers ok with the
--     auction's own rev and counts as no change.
--   public.auction_owner_tags(p_key, p_code)
--     what everyone reads: [{t: team id, u: username, m: medal id or
--     null, n: medals}], only for a team still in the auction whose
--     tagged profile is public right now (public.usernames.taggable,
--     asked on every read: turn "Let others find and tag me" off and the
--     tag is gone at the next read). Never an account id, a number or an
--     email. null for an auction that is not there.
--   public.auction_owner_tags_manage(p_key, p_code, p_secret)
--     what only the organiser reads: {r: ok, owners: {"<team id>":
--     username}}, the tags as stored, so the desk shows what it saved
--     even while a profile is private.
--
-- Nobody is told by this file and nothing is sent: a tag is a link on
-- the auction's own page. The tagged person sees the auction on their own
-- home and Me tab (public.me_home, 20261223_me_home.sql). A tag gives no
-- right to bid: that is still the team's own link, from the organiser.
--
-- No foreign key to public.usernames: a username that is nobody's any
-- more is simply answered by no read.
--
-- Additive: one column, two indexes, one trigger, four new functions. No
-- function from before is touched: public.auction_act neither reads nor
-- writes the new column. Written without the destructive SQL keywords and
-- without the escape character. Safe to run again. The app works before
-- this file is applied: the routes find no function, the desk offers no
-- tag and no page shows one. Check:
-- scripts/sql-tests/auction_owner_tags.check.mjs.

do $$
begin
  if to_regclass('private.auction_teams') is null or to_regclass('private.auctions') is null
     or to_regprocedure('private.live_key_ok(text)') is null
     or to_regprocedure('private.auction_secret_ok(bytea[], text)') is null
     or to_regprocedure('private.auction_touch(text)') is null then
    raise exception 'auction owner tags: apply 20261216_auctions.sql first';
  end if;
  if to_regclass('public.usernames') is null or to_regclass('private.player_badges') is null then
    raise exception 'auction owner tags: apply 20261021_accounts_usernames.sql and 20261121_player_badges.sql first';
  end if;
end;
$$;

alter table private.auction_teams add column if not exists owner_username text;

do $$
begin
  if not exists (select 1 from pg_constraint c
                  where c.conname = 'auction_teams_owner_username_check'
                    and c.conrelid = 'private.auction_teams'::regclass) then
    alter table private.auction_teams
      add constraint auction_teams_owner_username_check
      check (owner_username is null or owner_username ~ '^[a-z0-9_]{3,20}$');
  end if;
end;
$$;

-- One profile is the owner of one team of an auction at most.
create unique index if not exists auction_teams_owner_username_one
  on private.auction_teams (code, owner_username)
  where owner_username is not null and not removed;
-- A person's teams, found by their username.
create index if not exists auction_teams_owner_username_idx
  on private.auction_teams (owner_username)
  where owner_username is not null;

-- A team taken out keeps no tag, and a place used again for a new team
-- (public.auction_act's team_add) starts without the old team's.
create or replace function private.auction_team_owner_tag_keep()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.removed or (old.removed and not new.removed) then
    new.owner_username := null;
  end if;
  return new;
end;
$$;
revoke all on function private.auction_team_owner_tag_keep() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger g
                  where g.tgname = 'auction_teams_owner_tag_keep'
                    and g.tgrelid = 'private.auction_teams'::regclass) then
    create trigger auction_teams_owner_tag_keep
      before update on private.auction_teams
      for each row execute function private.auction_team_owner_tag_keep();
  end if;
end;
$$;

-- The organiser tags a team's owner with a public TapTurf profile, or clears the tag.
create or replace function public.auction_team_tag(p_key text, p_code text, p_secret text, p_team integer, p_username text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.auctions;
  v_name text := nullif(p_username, '');
  v_now text;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_team is null or p_team < 1 or p_team > 16
     or (v_name is not null and v_name !~ '^[a-z0-9_]{3,20}$') then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into a from private.auctions where code = p_code for update;
  if a.code is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not private.auction_secret_ok(a.secret_hashes, p_secret) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  if not exists (select 1 from private.auction_teams t where t.code = p_code and t.id = p_team and not t.removed) then
    return jsonb_build_object('r', 'bad', 'rev', a.rev);
  end if;
  select t.owner_username into v_now from private.auction_teams t where t.code = p_code and t.id = p_team;
  if v_now is not distinct from v_name then
    return jsonb_build_object('r', 'ok', 'rev', a.rev);
  end if;
  if a.writes >= 40000 then
    return jsonb_build_object('r', 'limit', 'rev', a.rev);
  end if;
  if v_name is not null then
    -- Only a profile whose person lets others find and tag them, asked now.
    if not exists (select 1 from public.usernames n where n.username = v_name and n.taggable) then
      return jsonb_build_object('r', 'bad', 'rev', a.rev);
    end if;
    if exists (select 1 from private.auction_teams t
                where t.code = p_code and t.id <> p_team and not t.removed and t.owner_username = v_name) then
      return jsonb_build_object('r', 'taken', 'rev', a.rev);
    end if;
  end if;
  update private.auction_teams set owner_username = v_name where code = p_code and id = p_team;
  return jsonb_build_object('r', 'ok', 'rev', private.auction_touch(p_code));
end;
$$;
revoke all on function public.auction_team_tag(text, text, text, integer, text) from public;
grant execute on function public.auction_team_tag(text, text, text, integer, text) to anon, authenticated;

-- What everyone reads: the teams whose owner is tagged with a profile that is public right now.
create or replace function public.auction_owner_tags(p_key text, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.live_key_ok(p_key) then
    raise exception 'auction_owner_tags: bad key' using errcode = '42501';
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$'
     or not exists (select 1 from private.auctions a where a.code = p_code and a.status <> 'removed') then
    return null;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('t', t.id, 'u', n.username, 'm', b.medal, 'n', coalesce(b.medals, 0)) order by t.id)
                     from private.auction_teams t
                     join public.usernames n on n.username = t.owner_username and n.taggable
                     left join private.player_badges b on b.user_id = n.user_id and b.medal is not null
                    where t.code = p_code and t.owner_username is not null and not t.removed), '[]'::jsonb);
end;
$$;
revoke all on function public.auction_owner_tags(text, text) from public;
grant execute on function public.auction_owner_tags(text, text) to anon, authenticated;

-- What only the organiser reads: the tags as stored, by team id.
create or replace function public.auction_owner_tags_manage(p_key text, p_code text, p_secret text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a private.auctions;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' then
    return jsonb_build_object('r', 'gone');
  end if;
  select * into a from private.auctions where code = p_code;
  if a.code is null or a.status = 'removed' then
    return jsonb_build_object('r', 'gone');
  end if;
  if not private.auction_secret_ok(a.secret_hashes, p_secret) then
    return jsonb_build_object('r', 'forbidden');
  end if;
  return jsonb_build_object(
    'r', 'ok',
    'owners', coalesce((select jsonb_object_agg(t.id::text, t.owner_username)
                          from private.auction_teams t
                         where t.code = p_code and t.owner_username is not null and not t.removed), '{}'::jsonb));
end;
$$;
revoke all on function public.auction_owner_tags_manage(text, text, text) from public;
grant execute on function public.auction_owner_tags_manage(text, text, text) to anon, authenticated;
