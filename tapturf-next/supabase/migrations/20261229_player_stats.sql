-- Player stats (the site owner, 8 Dec 2026: "can we add Stats? For each
-- player who is being scored on Tapturf? Only tagged correctly").
--
-- What counts: a cricket match scored to the end on the Live Cricket
-- Scorer with its live link on (the only matches the server ever sees),
-- for each player the scorer tagged with a TapTurf profile that is public
-- ("Let others find and tag me" on). A name that was only typed is
-- nobody's stats. The numbers of a line are worked out by the server from
-- the scorecard (lib/stats/lines.ts, from the scoring engine's own view)
-- and handed over here; this file keeps them, one line per player per
-- match, and reads them back. The totals (runs, average, strike rate,
-- wickets, best figures, catches) are summed in TypeScript
-- (lib/stats/career.ts), never here.
--
-- New.
--   private.player_stats: one row per (live link, match on it, account).
--     code, match_id (the scorer's own id of the match, so a link kept
--     for a second match keeps both), user_id, rev (the write of the
--     match the line is from), counted (false while the match is being
--     scored again after an undo, or once the tag is off it), hidden_at
--     (the player took the match out of their own stats), played_on
--     (India's date the match was finished), team and vs (the two sides
--     as the scorer typed them, 40 characters at most), res (w, l, t, n
--     for the player's side) and n, the numbers: bi bo r b f4 s6 hs hso
--     wi wb wr w m bw br c st ro pm, each within what one match can hold.
--     Row level security on, no policy, no grant.
--   private.player_stat_int(p, k, hi): one whole number of a line, from 0
--     to hi; anything that is not a number is 0.
--   private.player_stat_numbers(p): the numbers of a line rebuilt key by
--     key, so nothing else a line carries is ever kept.
--   public.player_stats_put(p_key, p_code, p_match, p_rev, p_lines): jsonb
--     The live write key (private.live_key_ok), else {r: unavailable}.
--     bad for a malformed code, match id, rev or list (40 lines at most).
--     gone unless that link holds that match, finished, as a cricket
--     match, right now; stale when the link has moved on to another write
--     (that write sends its own lines). Else, for each line whose
--     username is a public profile's now (an old username is followed, as
--     public.live_tags_check does), it keeps the line: a new row, or the
--     row it already has written over (hidden_at stays as its player left
--     it, played_on stays the day it was first kept). Rows of that match
--     whose player is not in the list any more stop being counted. A
--     player with 12 matches kept for that India day already gets no new
--     row for it. {r: ok, n, told}.
--     Told: a player whose line is new is told once in the app
--     (stats_added), unless they started the link themselves, 3 such
--     notices a player an India day at most. The notice has numbers only,
--     never a team's name or anything else that was typed. No email (the
--     email functions know no such type).
--   public.player_stats_of(p_key, p_user_id): jsonb
--     The account key (private.account_key_ok), else {r: unavailable}.
--     {r: ok, rows}: that account's own counted lines, the newest 500,
--     each its numbers with code, match, on, team, vs, res and hidden.
--     The server sums them for the player's own tab and, without the ones
--     taken out, for their public profile, where only totals are shown.
--   public.player_stat_hide(p_key, p_user_id, p_code, p_match, p_hide): jsonb
--     The account key. The player takes one match out of their own stats
--     (p_hide true) or counts it again (false): {r: ok} or {r: none} when
--     they have no counted line of that match; {r: bad} for malformed
--     input.
--   private.player_stats_on_reopen() with the trigger
--     live_matches_stats_reopen on public.live_matches: when a finished
--     match is scored again (status done to live, an undo of the last
--     ball), its lines stop being counted until it is finished again and
--     sent afresh. The trigger runs only on that change of status, and
--     any error in it is a warning: it can never fail a score update.
--
-- Read and left as they are: public.live_matches (status, rev,
-- updated_at, and the match's id and kind), private.live_link_starts
-- (who started the link, only to leave them untold), public.usernames,
-- public.username_history, public.notifications (one insert per new
-- line, as above). No function from before is made again.
--
-- No foreign key to public.users: on an account erasure, clear that
-- account's private.player_stats rows by hand with its other rows. Until
-- then they are read by nobody (the reads go by account id).
--
-- To stop it: revoke execute on public.player_stats_put from anon (the
-- app then keeps nothing new and says nothing; what is kept still
-- shows), and on public.player_stats_of to stop showing it.
--
-- Additive: written without the three SQL keywords that take rows or
-- objects away and without a backslash. Safe to run again. The app works
-- before this file: the server finds no function, keeps nothing, and no
-- stats show anywhere.
-- Test: scripts/sql-tests/player_stats.check.mjs (PGlite).

set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('private.live_key_ok(text)') is null or to_regprocedure('private.account_key_ok(text)') is null
     or to_regclass('public.usernames') is null or to_regclass('public.username_history') is null then
    raise exception 'player_stats needs 20261021_accounts_usernames.sql first';
  end if;
  if to_regclass('public.live_matches') is null then
    raise exception 'player_stats needs 20261021_live_matches.sql first';
  end if;
  if to_regclass('private.live_link_starts') is null then
    raise exception 'player_stats needs 20261029_live_link_starts.sql first';
  end if;
  if to_regclass('public.notifications') is null then
    raise exception 'player_stats needs public.notifications';
  end if;
end;
$$;

-- ── 1. The lines ───────────────────────────────────────────

create table if not exists private.player_stats (
  code text not null check (code ~ '^[a-z0-9]{12}$'),
  match_id text not null check (match_id ~ '^[A-Za-z0-9]{1,24}$'),
  user_id uuid not null,
  rev bigint not null default 0,
  counted boolean not null default true,
  hidden_at timestamptz,
  played_on date not null,
  team text not null default '' check (char_length(team) <= 40),
  vs text not null default '' check (char_length(vs) <= 40),
  res text not null default 'n' check (res in ('w', 'l', 't', 'n')),
  n jsonb not null check (jsonb_typeof(n) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (code, match_id, user_id)
);
alter table private.player_stats enable row level security;
revoke all on private.player_stats from public, anon, authenticated;
create index if not exists player_stats_user on private.player_stats (user_id, played_on desc);
comment on table private.player_stats is 'What a finished cricket match scored with a live link gave each player tagged with a public TapTurf profile: one row per link, match and account. Written only by public.player_stats_put (the server, from the scorecard), hidden or shown again by its player through public.player_stat_hide. No foreign key: clear an account''s rows by hand on an erasure.';

-- ── 2. What a line may hold ────────────────────────────────

create or replace function private.player_stat_int(p jsonb, k text, hi integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p -> k) = 'number'
              then least(hi::numeric, greatest(0::numeric, floor((p ->> k)::numeric)))::integer
              else 0 end;
$$;
revoke all on function private.player_stat_int(jsonb, text, integer) from public, anon, authenticated;

create or replace function private.player_stat_numbers(p jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'bi', private.player_stat_int(p, 'bi', 2),
    'bo', least(private.player_stat_int(p, 'bo', 2), private.player_stat_int(p, 'bi', 2)),
    'r', private.player_stat_int(p, 'r', 999),
    'b', private.player_stat_int(p, 'b', 999),
    'f4', private.player_stat_int(p, 'f4', 999),
    's6', private.player_stat_int(p, 's6', 999),
    'hs', least(private.player_stat_int(p, 'hs', 999), private.player_stat_int(p, 'r', 999)),
    'hso', coalesce(p -> 'hso' = 'true'::jsonb, false),
    'wi', private.player_stat_int(p, 'wi', 2),
    'wb', private.player_stat_int(p, 'wb', 999),
    'wr', private.player_stat_int(p, 'wr', 999),
    'w', private.player_stat_int(p, 'w', 20),
    'm', private.player_stat_int(p, 'm', 99),
    'bw', least(private.player_stat_int(p, 'bw', 10), private.player_stat_int(p, 'w', 20)),
    'br', private.player_stat_int(p, 'br', 999),
    'c', private.player_stat_int(p, 'c', 20),
    'st', private.player_stat_int(p, 'st', 20),
    'ro', private.player_stat_int(p, 'ro', 20),
    'pm', coalesce(p -> 'pm' = 'true'::jsonb, false)
  );
$$;
revoke all on function private.player_stat_numbers(jsonb) from public, anon, authenticated;

-- ── 3. Keeping a finished match's lines ────────────────────

create or replace function public.player_stats_put(p_key text, p_code text, p_match text, p_rev bigint, p_lines jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_live record;
  v_day date;
  v_day_start timestamptz;
  v_starter uuid;
  v_ids uuid[] := array[]::uuid[];
  v_new boolean;
  v_n integer := 0;
  v_told integer := 0;
  v_num jsonb;
  v_say text;
  r record;
begin
  if not private.live_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_code is null or p_code !~ '^[a-z0-9]{12}$' or p_match is null or p_match !~ '^[A-Za-z0-9]{1,24}$'
     or p_rev is null or p_rev < 1 or p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) > 40 then
    return jsonb_build_object('r', 'bad');
  end if;

  select m.status, m.rev, m.updated_at, m.match into v_live from public.live_matches m where m.code = p_code;
  -- Only the finished cricket match this link holds right now.
  if not found or v_live.status <> 'done' or v_live.match is null or jsonb_typeof(v_live.match) <> 'object'
     or (v_live.match ->> 'kind') is not distinct from 'board'
     or coalesce(nullif(v_live.match ->> 'id', ''), 'match') <> p_match then
    return jsonb_build_object('r', 'gone');
  end if;
  -- The link has taken another write since: that write sends its own lines.
  if v_live.rev <> p_rev then
    return jsonb_build_object('r', 'stale');
  end if;

  v_day := (v_live.updated_at at time zone 'Asia/Kolkata')::date;
  v_day_start := (now() at time zone 'Asia/Kolkata')::date::timestamp at time zone 'Asia/Kolkata';
  select s.user_id into v_starter from private.live_link_starts s where s.code = p_code;

  for r in
    select distinct on (who.user_id) who.user_id, x.line
      from (select e.line, e.i
              from jsonb_array_elements(p_lines) with ordinality as e(line, i)
             where jsonb_typeof(e.line) = 'object' and (e.line ->> 'u') ~ '^[a-z][a-z0-9_]{2,19}$') x
      join lateral (
        select coalesce(
          (select n.user_id from public.usernames n where n.username = x.line ->> 'u'),
          (select h.user_id from public.username_history h where h.username = x.line ->> 'u')
        ) as user_id
      ) who on who.user_id is not null
      join public.usernames cur on cur.user_id = who.user_id and cur.taggable
     order by who.user_id, x.i
  loop
    v_new := not exists (select 1 from private.player_stats s where s.code = p_code and s.match_id = p_match and s.user_id = r.user_id);
    -- Nobody plays more than this in a day: past it, a new match is not kept for that player.
    if v_new and (select count(*) from private.player_stats s where s.user_id = r.user_id and s.played_on = v_day) >= 12 then
      continue;
    end if;
    v_num := private.player_stat_numbers(r.line);
    insert into private.player_stats as s (code, match_id, user_id, rev, counted, played_on, team, vs, res, n)
    values (p_code, p_match, r.user_id, p_rev, true, v_day,
            left(btrim(coalesce(r.line ->> 'team', '')), 40),
            left(btrim(coalesce(r.line ->> 'vs', '')), 40),
            case when r.line ->> 'res' in ('w', 'l', 't') then r.line ->> 'res' else 'n' end,
            v_num)
    on conflict (code, match_id, user_id) do update
      set rev = excluded.rev, counted = true, team = excluded.team, vs = excluded.vs, res = excluded.res, n = excluded.n, updated_at = now();
    v_ids := v_ids || r.user_id;
    v_n := v_n + 1;

    -- Told once, in the app, with numbers only. Never the one who is scoring it, and 3 a day at most.
    if v_new and r.user_id is distinct from v_starter
       and (select count(*) from public.notifications x where x.user_id = r.user_id and x.type = 'stats_added' and x.created_at >= v_day_start) < 3 then
      begin
        v_say := concat_ws(', ',
          case when (v_num ->> 'bi')::integer > 0 then (v_num ->> 'r') || ' off ' || (v_num ->> 'b') end,
          case when (v_num ->> 'wb')::integer > 0 then (v_num ->> 'w') || '/' || (v_num ->> 'wr') end,
          case when (v_num ->> 'c')::integer > 0 then (v_num ->> 'c') || case when (v_num ->> 'c')::integer = 1 then ' catch' else ' catches' end end);
        insert into public.notifications (user_id, type, title, message, metadata, is_read)
        values (r.user_id, 'stats_added', 'A match was added to your cricket stats',
                'You were tagged in a cricket match scored on TapTurf' || case when v_say <> '' then ' (' || v_say || ')' else '' end
                  || '. It now counts on your stats. Not you? Take it out under Matches on your Me tab.',
                jsonb_build_object('about', 'stats'), false);
        v_told := v_told + 1;
      exception when others then
        raise warning 'player_stats_put: notice not written: %', sqlerrm;
      end;
    end if;
  end loop;

  -- A player whose tag is off this match by now is not counted for it any more.
  update private.player_stats s
     set counted = false, rev = p_rev, updated_at = now()
   where s.code = p_code and s.match_id = p_match and s.counted and not (s.user_id = any (v_ids));

  return jsonb_build_object('r', 'ok', 'n', v_n, 'told', v_told);
end;
$$;
revoke all on function public.player_stats_put(text, text, text, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.player_stats_put(text, text, text, bigint, jsonb) to anon;
comment on function public.player_stats_put(text, text, text, bigint, jsonb) is 'Server key only (the live write key): keeps what a finished cricket match on a live link gave each player tagged with a public profile, one line per player, written over when the match is sent again; a player no longer tagged stops being counted. A player whose line is new is told once in the app, numbers only.';

-- ── 4. A player's own lines ────────────────────────────────

create or replace function public.player_stats_of(p_key text, p_user_id uuid)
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
  return jsonb_build_object('r', 'ok', 'rows', coalesce((
    select jsonb_agg(x.j order by x.played_on desc, x.updated_at desc, x.code, x.match_id)
      from (select s.played_on, s.updated_at, s.code, s.match_id,
                   s.n || jsonb_build_object('code', s.code, 'match', s.match_id, 'on', to_char(s.played_on, 'YYYY-MM-DD'),
                                             'team', s.team, 'vs', s.vs, 'res', s.res, 'hidden', s.hidden_at is not null) as j
              from private.player_stats s
             where s.user_id = p_user_id and s.counted
             order by s.played_on desc, s.updated_at desc, s.code, s.match_id
             limit 500) x
  ), '[]'::jsonb));
end;
$$;
revoke all on function public.player_stats_of(text, uuid) from public, anon, authenticated;
grant execute on function public.player_stats_of(text, uuid) to anon;
comment on function public.player_stats_of(text, uuid) is 'Server key only (the account key): one account''s own counted lines of finished cricket matches, the newest 500, for their stats (lib/stats/career.ts). Never another account''s, never an id of anyone.';

create or replace function public.player_stat_hide(p_key text, p_user_id uuid, p_code text, p_match text, p_hide boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_hide is null or p_code is null or p_code !~ '^[a-z0-9]{12}$'
     or p_match is null or p_match !~ '^[A-Za-z0-9]{1,24}$' then
    return jsonb_build_object('r', 'bad');
  end if;
  update private.player_stats s
     set hidden_at = case when p_hide then coalesce(s.hidden_at, now()) else null end
   where s.code = p_code and s.match_id = p_match and s.user_id = p_user_id and s.counted;
  get diagnostics v_rows = row_count;
  return jsonb_build_object('r', case when v_rows > 0 then 'ok' else 'none' end);
end;
$$;
revoke all on function public.player_stat_hide(text, uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.player_stat_hide(text, uuid, text, text, boolean) to anon;
comment on function public.player_stat_hide(text, uuid, text, text, boolean) is 'Server key only (the account key): a player takes one match out of their own cricket stats, or counts it again. Only their own line, only one that is counted.';

-- ── 5. A finished match scored again ───────────────────────

create or replace function private.player_stats_on_reopen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    update private.player_stats s
       set counted = false, updated_at = now()
     where s.code = new.code and s.counted
       and s.match_id = coalesce(nullif(new.match ->> 'id', ''), 'match');
  exception when others then
    raise warning 'player_stats_on_reopen: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function private.player_stats_on_reopen() from public, anon, authenticated;

create or replace trigger live_matches_stats_reopen
  after update of status on public.live_matches
  for each row
  when (old.status = 'done' and new.status = 'live')
  execute function private.player_stats_on_reopen();
