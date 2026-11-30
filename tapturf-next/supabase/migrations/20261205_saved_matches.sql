set local lock_timeout = '5s';

-- Match history kept with an account (30 Nov 2026).
--
-- Why. The site owner: "Can we also Offer optional registration to save
-- match history and player statistics."
--
-- Until now a match scored with the Live Cricket Scorer or the Live
-- Scoreboard lived in the browser that scored it: the newest 25 on that
-- phone, gone with its site data. Signing in stays optional and the tools
-- work exactly as before without it. For someone who is signed in, a
-- finished match is now also kept with their account, so their history
-- and the players' numbers are on any phone they sign in on.
--
-- What is kept, per match: a compact scorecard (the card), never the ball
-- by ball match. The app's server builds it from the match the browser
-- sends, with the scorer's own engine (lib/matches/saved.ts): the two
-- sides, the result and the score line, and for cricket each innings'
-- total with every batter's and bowler's numbers; for a scoreboard the
-- score, the sets and the players' lines. Names are whatever the scorer
-- typed. Shown to that account alone.
--
-- New.
--   private.saved_matches: one row per account and match.
--     user_id, match_id (the match's own id on the phone that scored it),
--     tool (cricket or board), status (live or done), played_at (when the
--     match was started), card (jsonb, 24000 bytes at most), saved_at,
--     updated_at, hidden_at. Row level security on, no policy, no grant.
--     No foreign key to public.users, as the other private per-account
--     tables: on an account erasure, clear its rows here by hand with its
--     other rows.
--   public.match_save(p_key, p_user_id, p_match_id, p_tool, p_status,
--     p_played_at, p_card): jsonb
--     The account key, else {r: unavailable}. {r: bad} for anything
--     malformed, a card that is no object or too big, or an account that
--     does not exist. {r: removed} when that account took this match off
--     its history (it is never put back by a later save). {r: full} at
--     300 matches kept. Else it keeps the card, new or again, and answers
--     {r: ok}.
--   public.matches_saved(p_key, p_user_id, p_limit default 200): jsonb
--     {r: ok, total, list}: that account's own matches still kept, the
--     one played last first, 300 at most, each id, tool, status,
--     played_at, updated_at and card. Never another account's.
--   public.match_saved_remove(p_key, p_user_id, p_match_id): jsonb
--     Takes one match off that account's history: its card is cleared at
--     once and the row stays as a marker, so the phone that still has the
--     match does not put it back. {r: ok}, or {r: gone} when there is no
--     such match kept.
--   All three are security definer with an empty search_path, executable
--   by anon and authenticated as public.live_links_mine is: the account
--   key is the gate, only the Next server holds it, and it passes the
--   account it verified from the caller's own sign-in.
--
-- Read and left as it is: public.users (whether the account exists). No
-- table from before is altered and no function from before is made again.
--
-- Needs 20261021_accounts_usernames.sql (the account key). Written
-- without the destructive SQL keywords and without a backslash; nothing
-- is removed. No trigger, no job. Safe to run again.
-- The app works before this file: saving answers "not available yet",
-- the scorers and the Me tab are as they were.
-- Test: scripts/sql-tests/saved_matches.check.mjs (PGlite).

do $$
begin
  if to_regprocedure('private.account_key_ok(text)') is null
     or to_regclass('public.users') is null then
    raise exception 'saved_matches needs 20261021_accounts_usernames.sql first';
  end if;
end;
$$;

create table if not exists private.saved_matches (
  user_id uuid not null,
  -- The match's own id on the phone that scored it ("m..." a cricket match, "b..." a scoreboard).
  match_id text not null check (match_id ~ '^[A-Za-z0-9]{1,24}$'),
  tool text not null check (tool in ('cricket', 'board')),
  status text not null check (status in ('live', 'done')),
  played_at timestamptz not null,
  -- The compact scorecard; null once the account took the match off its history.
  card jsonb check (card is null or (jsonb_typeof(card) = 'object' and octet_length(card::text) <= 24000)),
  saved_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  hidden_at timestamptz,
  primary key (user_id, match_id),
  constraint saved_matches_card_or_hidden check ((card is null) = (hidden_at is not null))
);
alter table private.saved_matches enable row level security;
revoke all on private.saved_matches from public, anon, authenticated;
create index if not exists saved_matches_user_played_idx on private.saved_matches (user_id, played_at desc) where hidden_at is null;
comment on table private.saved_matches is 'Match history kept with an account: one compact scorecard per account and match scored while signed in. Shown to that account alone. No foreign key: clear an erased account''s rows by hand.';

create or replace function public.match_save(
  p_key text,
  p_user_id uuid,
  p_match_id text,
  p_tool text,
  p_status text,
  p_played_at timestamptz,
  p_card jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hidden timestamptz;
  v_found boolean;
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null
     or p_match_id is null or p_match_id !~ '^[A-Za-z0-9]{1,24}$'
     or p_tool is null or p_tool not in ('cricket', 'board')
     or p_status is null or p_status not in ('live', 'done')
     or p_played_at is null
     or p_played_at < timestamptz '2020-01-01' or p_played_at > now() + interval '1 day'
     or p_card is null or jsonb_typeof(p_card) <> 'object' or octet_length(p_card::text) > 24000
     or not exists (select 1 from public.users u where u.id = p_user_id) then
    return jsonb_build_object('r', 'bad');
  end if;

  select s.hidden_at, true into v_hidden, v_found
    from private.saved_matches s
   where s.user_id = p_user_id and s.match_id = p_match_id;
  if v_found and v_hidden is not null then
    return jsonb_build_object('r', 'removed');
  end if;
  if v_found is not true
     and (select count(*) from private.saved_matches s where s.user_id = p_user_id and s.hidden_at is null) >= 300 then
    return jsonb_build_object('r', 'full');
  end if;

  insert into private.saved_matches as s (user_id, match_id, tool, status, played_at, card)
  values (p_user_id, p_match_id, p_tool, p_status, p_played_at, p_card)
  on conflict (user_id, match_id) do update
     set tool = excluded.tool, status = excluded.status, played_at = excluded.played_at, card = excluded.card, updated_at = now()
   where s.hidden_at is null;
  return jsonb_build_object('r', 'ok');
end;
$$;

create or replace function public.matches_saved(p_key text, p_user_id uuid, p_limit integer default 200)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit constant integer := least(greatest(coalesce(p_limit, 200), 1), 300);
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null then
    return jsonb_build_object('r', 'bad');
  end if;
  return jsonb_build_object(
    'r', 'ok',
    'total', (select count(*) from private.saved_matches s where s.user_id = p_user_id and s.hidden_at is null),
    'list', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.match_id, 'tool', x.tool, 'status', x.status, 'played_at', x.played_at, 'updated_at', x.updated_at, 'card', x.card)
                       order by x.played_at desc, x.match_id)
        from (select s.match_id, s.tool, s.status, s.played_at, s.updated_at, s.card
                from private.saved_matches s
               where s.user_id = p_user_id and s.hidden_at is null
               order by s.played_at desc, s.match_id
               limit v_limit) x), '[]'::jsonb));
end;
$$;

create or replace function public.match_saved_remove(p_key text, p_user_id uuid, p_match_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.account_key_ok(p_key) then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_user_id is null or p_match_id is null or p_match_id !~ '^[A-Za-z0-9]{1,24}$' then
    return jsonb_build_object('r', 'bad');
  end if;
  update private.saved_matches s
     set card = null, hidden_at = now(), updated_at = now()
   where s.user_id = p_user_id and s.match_id = p_match_id and s.hidden_at is null;
  if not found then
    return jsonb_build_object('r', 'gone');
  end if;
  return jsonb_build_object('r', 'ok');
end;
$$;

revoke all on function public.match_save(text, uuid, text, text, text, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function public.matches_saved(text, uuid, integer) from public, anon, authenticated;
revoke all on function public.match_saved_remove(text, uuid, text) from public, anon, authenticated;
-- As public.live_links_mine: the Next server calls them with the app's anon key and the account key (p_key); the key is the gate.
grant execute on function public.match_save(text, uuid, text, text, text, timestamptz, jsonb) to anon, authenticated;
grant execute on function public.matches_saved(text, uuid, integer) to anon, authenticated;
grant execute on function public.match_saved_remove(text, uuid, text) to anon, authenticated;
comment on function public.match_save(text, uuid, text, text, text, timestamptz, jsonb) is 'Account key only: keeps one match''s compact scorecard with an account (new, or again). unavailable, bad, removed (that account took it off its history), full (300 kept) or ok.';
comment on function public.matches_saved(text, uuid, integer) is 'Account key only: that account''s own kept matches, the one played last first, 300 at most: id, tool, status, played_at, updated_at, card. Never another account''s.';
comment on function public.match_saved_remove(text, uuid, text) is 'Account key only: takes one match off that account''s history. Its card is cleared and the row stays as a marker so it is not saved again. ok or gone.';
