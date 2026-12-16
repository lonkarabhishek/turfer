-- Scorers and organisers delete their own matches, tournaments and auctions, and a scorecard says who scored it.
--
-- The site owner, 16 Dec 2026: "Give option to delete matches, tournaments etc for the scorer, organiser",
-- "confirm twice and thrice", "Update privacy accordingly", "Delete stats too", and "For scores, show who is the
-- scorer on the scorecard". His answers the same evening ("Go with all five"): deleting a tournament also deletes
-- its matches' scorecards and their players' stats; delete any time, with a typed confirm; delete right away, no
-- waiting period; the word that removes rows is allowed in these three delete functions only; "Scored by" shows by
-- default, with a switch for scorers to hide it.
--
-- Until now a scorecard could only be turned off (public.live_match_stop, live_match_stop_mine): its players' stat
-- lines stayed, and a tournament or an auction could only be marked removed (its rows stayed). This file adds:
--
--   public.live_match_delete(p_key, p_code, p_secret, p_user_id, p_apply): jsonb
--   public.tournament_delete(p_key, p_code, p_secret, p_user_id, p_apply): jsonb
--   public.auction_delete(p_key, p_code, p_secret, p_user_id, p_apply): jsonb
--     The account key (private.account_key_ok), else {r: unavailable}. A code that is not twelve lower-case letters
--     and digits: {r: bad}. No such item: {r: gone}. Only its owner: the secret its phone holds (the link's secret,
--     the tournament's or the auction's organiser secret, never a helper's, a scorer's desk or a team owner's) or the
--     account that made it (live: private.live_link_starts; tournament and auction: their user_id). The website
--     passes p_user_id only for the account it verified from the sign-in. Anyone else: {r: ok, mine: false}, and
--     nothing happens.
--     p_apply not true only asks: {r: ok, mine: true, ...counts} for the confirm text.
--     p_apply true deletes at once:
--       a match: every player's stat lines from it (private.player_stats), its views, listing and start record; the
--         scorecard is cleared exactly as a stop clears it (match null, status stopped, rev moved on) and the row is
--         kept only as that stop marker, so the scorer's phone, if still sending, is answered gone and cannot put
--         the match back; a tournament fixture scored on it loses the link and its live result.
--       a tournament: each of its matches as above, then its fixtures, teams, helpers, views and logo, then the
--         tournament; an auction linked to it is unlinked.
--       an auction: its alert marks, follows, listing, events, images, players, teams, pause warnings and logo, then
--         the auction. A tournament made from it stays.
--     The answer names the codes whose caches the website clears.
--
--   private.scorer_names (user_id, show, set_at): a scorer's own switch for "Scored by". No row: shown.
--   public.scorer_name_get(p_key, p_user_id) / public.scorer_name_set(p_key, p_user_id, p_show): the account key;
--     the switch, for the verified caller only.
--   public.live_scorer(p_key, p_code): jsonb
--     The account key. {r: ok, scorer: null or {u, name, photo}}: the account that started the link, only while the
--     scorecard shows a score, only when that profile is public right now (public.usernames.taggable, as
--     public.profile_get) and the switch is not off. Never an account id, a number or an email.
--
-- No function from before is changed. The only statements that remove rows are inside the three delete functions
-- (his yes, 16 Dec 2026). No backslash. Safe to run again. The app and the website work before this file: the routes
-- find no function and answer that delete and "Scored by" are not there yet.
-- Test: scripts/sql-tests/delete_and_scorer.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
begin
  if to_regclass('public.live_matches') is null or to_regclass('private.live_link_starts') is null
     or to_regclass('private.player_stats') is null or to_regclass('private.tournaments') is null
     or to_regclass('private.tournament_fixtures') is null or to_regclass('private.tournament_helpers') is null
     or to_regclass('private.auctions') is null or to_regclass('private.auction_alert_marks') is null
     or to_regclass('private.event_logos') is null or to_regclass('public.usernames') is null
     or to_regprocedure('private.account_key_ok(text)') is null
     or to_regprocedure('private.auction_secret_ok(bytea[], text)') is null then
    raise exception 'delete_and_scorer needs the live, stats, tournament, auction, logo and account files first';
  end if;
end;
$$;

-- ── A scorer's switch for "Scored by". ──
create table if not exists private.scorer_names (
  user_id uuid primary key,
  show boolean not null,
  set_at timestamptz not null default now()
);
alter table private.scorer_names enable row level security;
revoke all on table private.scorer_names from public, anon, authenticated;
comment on table private.scorer_names is 'A scorer''s own switch: show their name as "Scored by" on scorecards they start signed in. No row: shown. Read and set only through public.scorer_name_get and public.scorer_name_set with the account key.';

-- ── Delete a match. ──
create or replace function public.live_match_delete(p_key text, p_code text, p_secret text, p_user_id uuid, p_apply boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.live_matches;
  v_players integer;
  v_tours text[];
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or (p_secret is not null and p_secret !~ '^[0-9a-f]{64}$') then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into r from public.live_matches m where m.code = p_code for update;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  if not ((p_secret is not null and r.secret_hash = sha256(convert_to(p_secret, 'UTF8')))
          or (p_user_id is not null and exists (select 1 from private.live_link_starts s where s.code = p_code and s.user_id = p_user_id))) then
    return jsonb_build_object('r', 'ok', 'mine', false);
  end if;
  select count(distinct st.user_id)::integer into v_players from private.player_stats st where st.code = p_code;
  select coalesce(array_agg(distinct f.code), '{}') into v_tours from private.tournament_fixtures f where f.live_code = p_code;
  if p_apply is not true then
    return jsonb_build_object('r', 'ok', 'mine', true, 'players', v_players, 'shows', r.match is not null, 'tournaments', to_jsonb(v_tours));
  end if;

  delete from private.player_stats st where st.code = p_code;
  update public.live_matches m
     set match = null, status = 'stopped', rev = m.rev + 1, ip_hash = null, updated_at = now()
   where m.code = p_code;
  update private.tournament_fixtures f
     set live_code = null, live_result = null, live_rev = 0, updated_at = now()
   where f.live_code = p_code;
  update private.tournaments x set rev = x.rev + 1, updated_at = now() where x.code = any (v_tours);
  delete from private.live_link_views v where v.code = p_code;
  delete from private.live_listed l where l.code = p_code;
  delete from private.live_link_starts s where s.code = p_code;
  return jsonb_build_object('r', 'ok', 'mine', true, 'done', true, 'players', v_players, 'tournaments', to_jsonb(v_tours));
end;
$$;

-- ── Delete a tournament, its matches and their stats. ──
create or replace function public.tournament_delete(p_key text, p_code text, p_secret text, p_user_id uuid, p_apply boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t private.tournaments;
  v_lives text[];
  v_players integer;
  v_auctions text[];
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or (p_secret is not null and p_secret !~ '^[0-9a-f]{64}$') then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into t from private.tournaments x where x.code = p_code for update;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  if not ((p_secret is not null and sha256(convert_to(p_secret, 'UTF8')) = any (t.secret_hashes))
          or (p_user_id is not null and t.user_id = p_user_id)) then
    return jsonb_build_object('r', 'ok', 'mine', false);
  end if;
  select coalesce(array_agg(distinct f.live_code), '{}') into v_lives
    from private.tournament_fixtures f where f.code = p_code and f.live_code is not null;
  select count(distinct st.user_id)::integer into v_players from private.player_stats st where st.code = any (v_lives);
  select coalesce(array_agg(a.code), '{}') into v_auctions from private.auctions a where a.settings ->> 'tournament' = p_code;
  if p_apply is not true then
    return jsonb_build_object('r', 'ok', 'mine', true, 'name', t.name, 'matches', cardinality(v_lives), 'players', v_players);
  end if;

  -- Its matches, as public.live_match_delete deletes one.
  delete from private.player_stats st where st.code = any (v_lives);
  update public.live_matches m
     set match = null, status = 'stopped', rev = m.rev + 1, ip_hash = null, updated_at = now()
   where m.code = any (v_lives);
  delete from private.live_link_views v where v.code = any (v_lives);
  delete from private.live_listed l where l.code = any (v_lives);
  delete from private.live_link_starts s where s.code = any (v_lives);
  -- An auction linked to it keeps going without the link.
  update private.auctions a
     set settings = a.settings - 'tournament', rev = a.rev + 1, updated_at = now()
   where a.code = any (v_auctions);
  -- Then the tournament itself.
  delete from private.tournament_fixtures f where f.code = p_code;
  delete from private.tournament_helpers h where h.code = p_code;
  delete from private.tournament_views v where v.code = p_code;
  delete from private.tournament_teams tt where tt.code = p_code;
  delete from private.event_logos e where e.kind = 'tournament' and e.code = p_code;
  delete from private.tournaments x where x.code = p_code;
  return jsonb_build_object('r', 'ok', 'mine', true, 'done', true, 'matches', cardinality(v_lives), 'players', v_players,
                            'lives', to_jsonb(v_lives), 'auctions', to_jsonb(v_auctions));
end;
$$;

-- ── Delete an auction. ──
create or replace function public.auction_delete(p_key text, p_code text, p_secret text, p_user_id uuid, p_apply boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a private.auctions;
  v_players integer;
  v_teams integer;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or (p_secret is not null and p_secret !~ '^[0-9a-f]{64}$') then
    return jsonb_build_object('r', 'bad');
  end if;
  select * into a from private.auctions x where x.code = p_code for update;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  if not ((p_secret is not null and private.auction_secret_ok(a.secret_hashes, p_secret))
          or (p_user_id is not null and a.user_id = p_user_id)) then
    return jsonb_build_object('r', 'ok', 'mine', false);
  end if;
  select count(*)::integer into v_players from private.auction_players p where p.code = p_code;
  select count(*)::integer into v_teams from private.auction_teams tm where tm.code = p_code;
  if p_apply is not true then
    return jsonb_build_object('r', 'ok', 'mine', true, 'name', a.name, 'players', v_players, 'teams', v_teams, 'status', a.status);
  end if;

  delete from private.auction_alert_marks k where k.code = p_code;
  delete from private.auction_follows fo where fo.code = p_code;
  delete from private.auction_listed l where l.code = p_code;
  delete from private.auction_events ev where ev.code = p_code;
  delete from private.auction_images i where i.code = p_code;
  delete from private.auction_players p where p.code = p_code;
  delete from private.auction_teams tm where tm.code = p_code;
  delete from private.auction_pause_warnings w where w.code = p_code;
  delete from private.event_logos e where e.kind = 'auction' and e.code = p_code;
  delete from private.auctions x where x.code = p_code;
  return jsonb_build_object('r', 'ok', 'mine', true, 'done', true, 'players', v_players, 'teams', v_teams,
                            'tournament', a.settings ->> 'tournament');
end;
$$;

-- ── "Scored by". ──
create or replace function public.scorer_name_get(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  return jsonb_build_object('r', 'ok', 'show', coalesce((select n.show from private.scorer_names n where n.user_id = p_user_id), true));
end;
$$;

create or replace function public.scorer_name_set(p_key text, p_user_id uuid, p_show boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_show is null then
    return jsonb_build_object('r', 'bad');
  end if;
  insert into private.scorer_names (user_id, show, set_at) values (p_user_id, p_show, now())
  on conflict (user_id) do update set show = excluded.show, set_at = excluded.set_at;
  return jsonb_build_object('r', 'ok', 'show', p_show);
end;
$$;

create or replace function public.live_scorer(p_key text, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' then
    return jsonb_build_object('r', 'bad');
  end if;
  return jsonb_build_object('r', 'ok', 'scorer', (
    select jsonb_build_object('u', n.username, 'name', u.name, 'photo', u.profile_image_url)
      from public.live_matches m
      join private.live_link_starts s on s.code = m.code
      join public.usernames n on n.user_id = s.user_id and n.taggable
      join public.users u on u.id = s.user_id
     where m.code = p_code
       and m.status in ('live', 'done')
       and not exists (select 1 from private.scorer_names sn where sn.user_id = s.user_id and not sn.show)
     limit 1));
end;
$$;

revoke all on function public.live_match_delete(text, text, text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.tournament_delete(text, text, text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.auction_delete(text, text, text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.scorer_name_get(text, uuid) from public, anon, authenticated;
revoke all on function public.scorer_name_set(text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.live_scorer(text, text) from public, anon, authenticated;
grant execute on function public.live_match_delete(text, text, text, uuid, boolean) to anon, authenticated;
grant execute on function public.tournament_delete(text, text, text, uuid, boolean) to anon, authenticated;
grant execute on function public.auction_delete(text, text, text, uuid, boolean) to anon, authenticated;
grant execute on function public.scorer_name_get(text, uuid) to anon, authenticated;
grant execute on function public.scorer_name_set(text, uuid, boolean) to anon, authenticated;
grant execute on function public.live_scorer(text, text) to anon, authenticated;

comment on function public.live_match_delete(text, text, text, uuid, boolean) is 'Account key only. The scorer (the link secret, or the account that started it) deletes a scorecard and every player''s stat lines from it at once; the row stays only as a stop marker. p_apply false only asks.';
comment on function public.tournament_delete(text, text, text, uuid, boolean) is 'Account key only. The organiser (the tournament secret, or the account that made it) deletes it, its fixtures, teams, helpers, views and logo, and each of its matches with their players'' stat lines, at once. p_apply false only asks.';
comment on function public.auction_delete(text, text, text, uuid, boolean) is 'Account key only. The organiser (the auction secret, or the account that made it) deletes it with its teams, players, events, images, follows and logo, at once. p_apply false only asks.';
comment on function public.live_scorer(text, text) is 'Account key only. Who scored a scorecard: the public profile (username, name, photo) of the account that started it, only while it shows a score, the profile is public and their Scored by switch is on. Else null.';
