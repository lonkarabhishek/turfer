set local lock_timeout = '5s';

-- What is on for one person: the signed-in home and the Me tab (6 Dec 2026).
-- The site owner, of the signed-in home: "This looks boring. Can we show
-- here in a nice way which Turf the person has contacted as well. Plus
-- show whatever is happening for the person next. Say if he is in an
-- auction than that. If a game is there and he is tagged in the scores or
-- tournaments whatever." and, of the Me tab: "show Auctions if the person
-- is tagged in one, show him nicely. If organiser show him that nicely as
-- well".
--
-- Nothing new is collected. One read, for the account that asks and
-- nobody else, of rows TapTurf already keeps:
--   private.auctions, private.auction_teams, private.auction_players
--                              auctions the account started, auctions
--                              where a player on the list carries the
--                              account's own username, and auctions
--                              where a team's owner is tagged with it
--                              (20261222_auction_owner_tags.sql)
--   public.turf_contact_clicks the account's own signed-in Call and
--                              WhatsApp taps (the privacy page says a
--                              signed-in tap is kept with the account)
--   private.live_link_starts, public.live_matches
--                              live score links the account started that
--                              are being scored now, and live or just
--                              finished scorecards that tag its username
--   private.tournaments, private.tournament_fixtures
--                              tournaments the account runs that are on
--   public.usernames           the account's own username, whatever its
--                              switch says: this is its own view
--
-- New:
--   an index, turf_contact_clicks_user_idx, on public.turf_contact_clicks
--   (user_id, created_at desc) where user_id is not null, so one person's
--   taps are found without reading everyone's;
--   a function, public.me_home(p_key text, p_user_id uuid): jsonb.
--
-- public.me_home is gated exactly as public.live_links_mine
-- (20261124_live_mine.sql): private.account_key_ok(p_key), else
-- {r: unavailable}; a null account is {r: bad}. The Next server calls it
-- with the account key for the caller it has verified (GET /api/me/home).
-- Stable, security definer, search_path ''. It answers
--   {r: ok, auctions, contacted, live, tagged, tournaments}
--
-- auctions (20 at most, a live one first, then the one changed last):
--   every auction not taken down that the account started, or where a
--   player who is on the list (upcoming, sold or unsold) carries its
--   username, or where a team still in it has its username as the
--   owner's tag. Each: code, name, status, paused, at (the auction day the
--   organiser gave, settings.at, or null), unit, tournament, created_at,
--   updated_at, organiser (true when the account started it), teams,
--   players (on the list), sold, waiting (registrations waiting for a
--   yes: the organiser's own only, 0 for anyone else), player: null, or
--   the account's own entry {name, role, status, price, retained, team,
--   team_short, team_color}, and owner: null, or the team it is tagged
--   as the owner of {team, team_short, team_color, purse, left (money
--   still to spend), squad}. Never another player, a team owner's link,
--   a secret or a network hash.
-- contacted (12 at most, the turf tapped last first):
--   listed turfs the account tapped Call or WhatsApp on while signed in.
--   Each: id, name, slug, area, city, cover_image, images (the first 4),
--   last_at, last_kind, taps, call, whatsapp. The account on a tap is the
--   one the browser said it was (public.log_turf_contact_click does not
--   check it), so this is the person's own list and nothing more is made
--   of it.
-- live (3 at most): live score links the account started that are live
--   and had an update in the last 2 hours: code, tool, status,
--   updated_at, a board's sport, the two sides and the title.
-- tagged (6 at most, a live one first): scorecards that tag the
--   account's username, live with an update in the last 2 hours or
--   finished in the last 3 days, the same eight values. Never one its
--   host made Private or the site owner took off the lists, and never a
--   match of a tournament that is private, taken off or taken down.
-- tournaments (3 at most, the one changed last first): tournaments the
--   account runs that are on and changed in the last 14 days: code, name,
--   format, updated_at, fixtures, played, live_now (its matches being
--   scored right now).
--
-- Additive: one index, one function. No table, no column, no job, nothing
-- written, no function from before touched. Written without the
-- destructive SQL keywords and without the escape character. Safe to run
-- again. Before it is applied GET /api/me/home answers that it is not
-- there yet, and the home and the Me tab show what they showed before.
-- Check: scripts/sql-tests/me_home.check.mjs.

do $$
begin
  if to_regprocedure('private.account_key_ok(text)') is null
     or to_regclass('public.usernames') is null
     or to_regclass('public.turfs') is null then
    raise exception 'me_home needs the account key check, public.usernames and public.turfs';
  end if;
  if to_regclass('public.turf_contact_clicks') is null then
    raise exception 'me_home needs 20260930_turf_contact_clicks.sql';
  end if;
  if to_regclass('private.auctions') is null
     or to_regclass('private.auction_teams') is null
     or to_regclass('private.auction_players') is null then
    raise exception 'me_home needs 20261216_auctions.sql';
  end if;
  if not exists (select 1 from information_schema.columns c
                  where c.table_schema = 'private' and c.table_name = 'auction_teams' and c.column_name = 'owner_username')
     or to_regprocedure('private.auction_left(text, smallint)') is null
     or to_regprocedure('private.auction_squad(text, smallint)') is null then
    raise exception 'me_home needs 20261222_auction_owner_tags.sql';
  end if;
  if to_regclass('public.live_matches') is null
     or to_regclass('private.live_link_starts') is null
     or to_regclass('private.live_listed') is null
     or to_regclass('private.live_hidden') is null then
    raise exception 'me_home needs the live links (20261021, 20261029, 20261203_live_page.sql, 20261206_live_takedown.sql)';
  end if;
  if to_regclass('private.tournaments') is null or to_regclass('private.tournament_fixtures') is null then
    raise exception 'me_home needs 20261102_live_tournaments.sql';
  end if;
end;
$$;

create index if not exists turf_contact_clicks_user_idx
  on public.turf_contact_clicks (user_id, created_at desc)
  where user_id is not null;

create or replace function public.me_home(p_key text, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_auctions jsonb;
  v_contacted jsonb;
  v_live jsonb;
  v_tagged jsonb := '[]'::jsonb;
  v_tournaments jsonb;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  -- The account's own username, whatever its switch says: this is its own view.
  select n.username into v_name from public.usernames n where n.user_id = p_user_id;

  -- Auctions it started, auctions where a player on the list carries its username, and auctions where
  -- a team's owner is tagged with it.
  select coalesce(jsonb_agg(z.item order by z.live desc, z.updated_at desc, z.code), '[]'::jsonb)
    into v_auctions
    from (
      select a.code, a.updated_at, (a.status = 'live') as live,
             jsonb_build_object(
               'code', a.code,
               'name', a.name,
               'status', a.status,
               'paused', a.paused,
               'at', a.settings ->> 'at',
               'unit', a.settings ->> 'unit',
               'tournament', a.settings ->> 'tournament',
               'created_at', a.created_at,
               'updated_at', a.updated_at,
               'organiser', coalesce(a.user_id = p_user_id, false),
               'teams', (select count(*) from private.auction_teams t where t.code = a.code and not t.removed),
               'players', (select count(*) from private.auction_players p where p.code = a.code and p.status in ('upcoming', 'sold', 'unsold')),
               'sold', (select count(*) from private.auction_players p where p.code = a.code and p.status = 'sold'),
               'waiting', case when coalesce(a.user_id = p_user_id, false)
                               then (select count(*) from private.auction_players p where p.code = a.code and p.status = 'pending')
                               else 0 end,
               'player', (select jsonb_build_object(
                                   'name', p.name,
                                   'role', p.role,
                                   'status', p.status,
                                   'price', p.price,
                                   'retained', p.retained,
                                   'team', t.name,
                                   'team_short', t.short,
                                   'team_color', t.color)
                            from private.auction_players p
                            left join private.auction_teams t on t.code = p.code and t.id = p.team
                           where p.code = a.code
                             and v_name is not null
                             and p.username = v_name
                             and p.status in ('upcoming', 'sold', 'unsold')
                           order by p.id
                           limit 1),
               'owner', (select jsonb_build_object(
                                  'team', t.name,
                                  'team_short', t.short,
                                  'team_color', t.color,
                                  'purse', t.purse,
                                  'left', private.auction_left(a.code, t.id),
                                  'squad', private.auction_squad(a.code, t.id))
                           from private.auction_teams t
                          where t.code = a.code
                            and v_name is not null
                            and t.owner_username = v_name
                            and not t.removed
                          order by t.id
                          limit 1)
             ) as item
        from private.auctions a
       where a.status <> 'removed'
         and (coalesce(a.user_id = p_user_id, false)
              or (v_name is not null
                  and (exists (select 1 from private.auction_players p
                                where p.code = a.code and p.username = v_name and p.status in ('upcoming', 'sold', 'unsold'))
                       or exists (select 1 from private.auction_teams t
                                   where t.code = a.code and t.owner_username = v_name and not t.removed))))
       order by (a.status = 'live') desc, a.updated_at desc, a.code
       limit 20
    ) z;

  -- Turfs it tapped Call or WhatsApp on while signed in: listed turfs only, the one tapped last first.
  select coalesce(jsonb_agg(z.item order by z.last_at desc, z.id), '[]'::jsonb)
    into v_contacted
    from (
      select c.turf_id as id, c.last_at,
             jsonb_build_object(
               'id', t.id,
               'name', t.name,
               'slug', t.slug,
               'area', t.area,
               'city', t.city,
               'cover_image', t.cover_image,
               'images', case when jsonb_typeof(t.images) = 'array'
                              then (select coalesce(jsonb_agg(e.v order by e.n), '[]'::jsonb)
                                      from jsonb_array_elements(t.images) with ordinality as e (v, n)
                                     where e.n <= 4)
                              else '[]'::jsonb end,
               'last_at', c.last_at,
               'last_kind', c.last_kind,
               'taps', c.taps,
               'call', c.calls,
               'whatsapp', c.whatsapps
             ) as item
        from (
          select k.turf_id,
                 max(k.created_at) as last_at,
                 count(*) as taps,
                 count(*) filter (where k.kind = 'call') as calls,
                 count(*) filter (where k.kind = 'whatsapp') as whatsapps,
                 (array_agg(k.kind order by k.created_at desc, k.id desc))[1] as last_kind
            from public.turf_contact_clicks k
           where k.user_id = p_user_id and k.signed_in
           group by k.turf_id
        ) c
        join public.turfs t on t.id = c.turf_id and t.is_active
       order by c.last_at desc, c.turf_id
       limit 12
    ) z;

  -- Live score links it started that are being scored now.
  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.updated_at desc, x.code), '[]'::jsonb)
    into v_live
    from (
      select s.code, s.tool, m.status, m.updated_at,
             case when m.match ->> 'kind' = 'board' then left(m.match ->> 'sport', 24) end as sport,
             left(m.match -> 'setup' ->> 'teamA', 40) as team_a,
             left(m.match -> 'setup' ->> 'teamB', 40) as team_b,
             left(m.match -> 'setup' ->> 'title', 60) as title
        from private.live_link_starts s
        join public.live_matches m on m.code = s.code
                                  and m.status = 'live'
                                  and jsonb_typeof(m.match) = 'object'
                                  and m.updated_at > now() - interval '2 hours'
       where s.user_id = p_user_id
       order by m.updated_at desc, s.code
       limit 3
    ) x;

  -- Scorecards that tag its username: live now, or finished in the last 3 days. Never one made private or taken off.
  if v_name is not null then
    select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.live desc, x.updated_at desc, x.code), '[]'::jsonb)
      into v_tagged
      from (
        select m.code, null::text as tool, m.status, m.updated_at, (m.status = 'live') as live,
               case when m.match ->> 'kind' = 'board' then left(m.match ->> 'sport', 24) end as sport,
               left(m.match -> 'setup' ->> 'teamA', 40) as team_a,
               left(m.match -> 'setup' ->> 'teamB', 40) as team_b,
               left(m.match -> 'setup' ->> 'title', 60) as title
          from public.live_matches m
         where m.status in ('live', 'done')
           and jsonb_typeof(m.match) = 'object'
           and m.updated_at > now() - interval '3 days'
           and (m.status = 'done' or m.updated_at > now() - interval '2 hours')
           and not exists (select 1 from private.live_listed l where l.code = m.code and l.listed = false)
           and not exists (select 1 from private.live_hidden h where h.kind = 'match' and h.code = m.code and h.hidden)
           and not exists (select 1
                             from private.tournament_fixtures f
                             join private.tournaments y on y.code = f.code
                            where f.live_code = m.code
                              and f.status <> 'removed'
                              and (y.status <> 'on'
                                   or (y.settings ->> 'listed') = 'false'
                                   or exists (select 1 from private.live_hidden h where h.kind = 'tournament' and h.code = y.code and h.hidden)))
           and (jsonb_path_exists(m.match, '$.**.tag ? (@.u == $u)', jsonb_build_object('u', v_name))
                or jsonb_path_exists(m.match, '$.**.tags.* ? (@.u == $u)', jsonb_build_object('u', v_name)))
         order by (m.status = 'live') desc, m.updated_at desc, m.code
         limit 6
      ) x;
  end if;

  -- Tournaments it runs that are on and changed in the last 14 days.
  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.updated_at desc, x.code), '[]'::jsonb)
    into v_tournaments
    from (
      select t.code, t.name, t.format, t.updated_at,
             (select count(*) from private.tournament_fixtures f where f.code = t.code and f.status <> 'removed')::integer as fixtures,
             (select count(*) from private.tournament_fixtures f
               where f.code = t.code and f.status <> 'removed' and (f.result is not null or f.live_result is not null))::integer as played,
             (select count(*)
                from private.tournament_fixtures f
                join public.live_matches m on m.code = f.live_code and m.status = 'live' and m.updated_at > now() - interval '2 hours'
               where f.code = t.code and f.status <> 'removed' and f.result is null and f.live_result is null)::integer as live_now
        from private.tournaments t
       where t.user_id = p_user_id
         and t.status = 'on'
         and t.updated_at > now() - interval '14 days'
       order by t.updated_at desc, t.code
       limit 3
    ) x;

  return jsonb_build_object(
    'r', 'ok',
    'auctions', v_auctions,
    'contacted', v_contacted,
    'live', v_live,
    'tagged', v_tagged,
    'tournaments', v_tournaments);
end;
$$;

revoke all on function public.me_home(text, uuid) from public, anon, authenticated;
-- As public.live_links_mine: the Next server calls it with the app's anon key and the account key (p_key); the key is the gate.
grant execute on function public.me_home(text, uuid) to anon, authenticated;
