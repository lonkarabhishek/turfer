-- What a player runs, on their public profile (the site owner, 22 Dec 2026: "Also on user profiles, show if they have
-- organised a tournament, auction or match is being scored by them etc", "As well", and of the one choice put to him,
-- "Keep scoring now").
--
-- One new read, nothing replaced, nothing stored:
--   public.profile_activity(p_key text, p_user_id uuid): jsonb
--     The account key (as public.profile_owner and public.tournaments_played_mine). For an account whose profile is
--     public right now (a public.usernames row with taggable on; anyone else gets three empty lists):
--     tournaments  the ones it organised that its organiser kept with this account, that are on, not made private
--                  and not taken down by TapTurf (the Live page's own rule): a match on now first, then the one
--                  changed last, 10 at most;
--     auctions     the ones it runs that are set up, live or done and not made private (the Auctions page's own
--                  rule): live first, then set up, then done, each the one set up last first, 10 at most;
--     scoring      the scorecards it is scoring right now: a live link it started, live and updated in the last 2
--                  hours, public by the Live page's own rule (its own choice, or its tournament's), not taken down,
--                  and never for a scorer who turned "Scored by" off (private.scorer_names); 5 at most.
--     Each item says only what the Live and Auctions pages already show of it: codes, names, the sides, counts and
--     times. Never an account id, a secret, a network hash, a phone or an email.
--
-- Test: scripts/sql-tests/profile_activity.check.mjs (PGlite). Safe to run twice. To undo: revoke execute on the
-- function from anon (the website then shows no such section).

set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('private.account_key_ok(text)') is null
     or to_regprocedure('private.auction_is_listed(text)') is null
     or to_regprocedure('private.auction_ms(timestamptz)') is null
     or to_regclass('private.scorer_names') is null
     or to_regclass('private.live_listed') is null
     or to_regclass('private.live_hidden') is null
     or to_regclass('private.live_link_starts') is null then
    raise exception 'profile activity: apply the account, auction, live page, take-down and scorer files first';
  end if;
end;
$$;

create or replace function public.profile_activity(p_key text, p_user_id uuid)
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
  -- Only a profile that is public right now: the switch is asked on every call.
  if not exists (select 1 from public.usernames n where n.user_id = p_user_id and n.taggable) then
    return jsonb_build_object('r', 'ok', 'tournaments', '[]'::jsonb, 'auctions', '[]'::jsonb, 'scoring', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'r', 'ok',
    'tournaments', (
      select coalesce(jsonb_agg(x.j order by x.on_now desc, x.updated_at desc, x.code), '[]'::jsonb)
        from (
          select t.code, t.updated_at, l.live > 0 as on_now,
                 jsonb_build_object(
                   'code', t.code,
                   'name', t.name,
                   'format', t.format,
                   'played', (select count(*) from private.tournament_fixtures f
                               where f.code = t.code and f.status <> 'removed' and (f.result is not null or f.live_result is not null)),
                   'total', (select count(*) from private.tournament_fixtures f where f.code = t.code and f.status <> 'removed'),
                   'live', l.live,
                   'finished', exists (select 1 from private.tournament_fixtures z
                                        where z.code = t.code and z.status <> 'removed' and z.stage = 'final'
                                          and (z.result is not null or z.live_result is not null)),
                   'created', (extract(epoch from t.created_at) * 1000)::bigint,
                   'updated', (extract(epoch from t.updated_at) * 1000)::bigint) as j
            from private.tournaments t
           cross join lateral (
                  -- Its matches being scored right now, as the Live page counts them.
                  select count(*) as live
                    from private.tournament_fixtures f
                    join public.live_matches c on c.code = f.live_code
                   where f.code = t.code
                     and f.status <> 'removed'
                     and f.result is null and f.live_result is null
                     and c.status = 'live' and c.updated_at > now() - interval '2 hours'
                     and not exists (select 1 from private.live_hidden h where h.kind = 'match' and h.code = f.live_code and h.hidden)) l
           where t.user_id = p_user_id
             and t.status = 'on'
             and (t.settings ->> 'listed') is distinct from 'false'
             and not exists (select 1 from private.live_hidden h where h.kind = 'tournament' and h.code = t.code and h.hidden)
           order by l.live > 0 desc, t.updated_at desc, t.code
           limit 10) x),
    'auctions', (
      select coalesce(jsonb_agg(x.j order by x.rank, x.created_at desc, x.code), '[]'::jsonb)
        from (
          select a.code, a.created_at,
                 case a.status when 'live' then 0 when 'setup' then 1 else 2 end as rank,
                 jsonb_build_object(
                   'code', a.code,
                   'name', a.name,
                   'status', a.status,
                   'paused', a.paused,
                   'teams', (select count(*) from private.auction_teams g where g.code = a.code and not g.removed),
                   'players', (select count(*) from private.auction_players p where p.code = a.code and p.status in ('upcoming', 'sold', 'unsold')),
                   'sold', (select count(*) from private.auction_players p where p.code = a.code and p.status = 'sold'),
                   'created', private.auction_ms(a.created_at),
                   'updated', private.auction_ms(a.updated_at)) as j
            from private.auctions a
           where a.user_id = p_user_id
             and a.status in ('setup', 'live', 'done')
             and private.auction_is_listed(a.code)
           order by case a.status when 'live' then 0 when 'setup' then 1 else 2 end, a.created_at desc, a.code
           limit 10) x),
    'scoring', (
      select coalesce(jsonb_agg(x.j order by x.updated_at desc, x.code), '[]'::jsonb)
        from (
          select m.code, m.updated_at,
                 jsonb_build_object(
                   'code', m.code,
                   'tool', s.tool,
                   -- Only these four values of the match are read, as the Live page reads them.
                   'sport', case when m.match ->> 'kind' = 'board' then left(m.match ->> 'sport', 24) end,
                   'team_a', left(m.match -> 'setup' ->> 'teamA', 40),
                   'team_b', left(m.match -> 'setup' ->> 'teamB', 40),
                   'title', left(m.match -> 'setup' ->> 'title', 60),
                   'tournament', case when t.ok then t.code end,
                   'tournament_name', case when t.ok then t.name end,
                   'updated', (extract(epoch from m.updated_at) * 1000)::bigint) as j
            from private.live_link_starts s
            join public.live_matches m on m.code = s.code
            left join private.live_listed c on c.code = m.code
            -- The tournament this link is a match of, picked as public.live_browse picks it.
            left join lateral (
              select y.code, y.name,
                     (y.status = 'on' and y.user_id is not null and (y.settings ->> 'listed') is distinct from 'false'
                      and not exists (select 1 from private.live_hidden h where h.kind = 'tournament' and h.code = y.code and h.hidden)) as ok
                from private.tournament_fixtures f
                join private.tournaments y on y.code = f.code
               where f.live_code = m.code
                 and f.status <> 'removed'
               order by (y.status = 'on') desc, (f.result is null and f.live_result is null) desc, f.updated_at desc, f.code, f.id
               limit 1) t on true
           where s.user_id = p_user_id
             and m.status = 'live'
             and m.updated_at > now() - interval '2 hours'
             and jsonb_typeof(m.match) = 'object'
             and case when t.code is null then c.listed is distinct from false else t.ok end
             and not exists (select 1 from private.live_hidden h where h.kind = 'match' and h.code = m.code and h.hidden)
             and not exists (select 1 from private.scorer_names sn where sn.user_id = s.user_id and not sn.show)
           order by m.updated_at desc, m.code
           limit 5) x));
end;
$$;

revoke all on function public.profile_activity(text, uuid) from public, anon, authenticated;
grant execute on function public.profile_activity(text, uuid) to anon;

comment on function public.profile_activity(text, uuid) is 'The account key. A public profile''s tournaments it organised, auctions it runs and scorecards it is scoring right now, each only where the Live or Auctions page would list it, and scoring only with "Scored by" on. Three empty lists for anyone without a public profile. Never an account id, secret, phone or email.';
