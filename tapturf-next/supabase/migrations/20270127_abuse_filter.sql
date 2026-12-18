-- The abuse word check on what people type for others to read (Apple's App Review Guideline 1.2, "a method for
-- filtering objectionable material from being posted"; the site owner, 17 Dec 2026, before the App Store review).
--
-- The check: private.abuse_hit(text) and private.abuse_problem(text), the same list and the same reading as
-- lib/moderation/abuse.ts (lower case; look-alike digits and signs as letters; words of Latin and Devanagari
-- letters; runs of 3 or more of one letter as one; single letters in a row joined; a few stems read across two words
-- side by side). lib/moderation/abuse.cases.json runs through both. The website's routes refuse first, with a plain
-- message; these triggers have the last word, so no other path (a direct call, the app, an old client) gets past.
--
-- Where: a BEFORE INSERT OR UPDATE trigger on each table that keeps text other people read. On an update only the
-- columns that changed are read, so an old row is never refused for what it already says and nothing already stored
-- is changed or read again. A text that trips it raises 'abusive_text' and nothing is written.
--   public.games (description, sport, typed venue, confirmed names, updates), private.game_series (description,
--   confirmed names), public.game_requests (note), public.usernames (username), private.tournaments (name, settings),
--   private.tournament_teams (name), private.tournament_fixtures (result), private.auctions (name),
--   private.auction_teams (name, owner), private.auction_players (name, set, stats), public.live_matches (the
--   scorecard's setup, and the names in the ball by ball list added since the last save), public.turf_suggestions,
--   private.booking_requests (note, reason), public.reviews (comment), private.review_notes (body).
--   public.users (name) is the one that never refuses: a name that trips it is kept as "TapTurf player", because a
--   name also comes from a Google or Apple sign-in, and a sign-in must never fail on it. The website's routes still
--   refuse a typed name with the message.
-- Not here: public.turfs (the team's own data and verified owners' edits) and the Ask log (nobody else reads it).
--
-- No table, column or policy is added and no function from before is changed. No destructive keyword and no
-- backslash. Safe to run again (create or replace). To switch a table's check off:
--   alter table <table> disable trigger abuse_text_guard;
-- Test: scripts/sql-tests/abuse_filter.check.mjs (PGlite).

set local lock_timeout = '5s';

create schema if not exists private;

-- The abuse word check, as lib/moderation/abuse.ts reads it (the same list, the same steps).
-- lib/moderation/abuse.cases.json runs through both (scripts/sql-tests/abuse_filter.check.mjs).

create or replace function private.abuse_list()
returns table (o int, w text, how text)
language sql immutable parallel safe set search_path = ''
as $$
  values
    (1, 'fuck', 'inside'), (2, 'motherfuck', 'inside'), (3, 'cocksuck', 'inside'), (4, 'bitch', 'inside'), (5, 'asshole', 'inside'), (6, 'arsehole', 'inside'),
    (7, 'nigger', 'inside'), (8, 'nigga', 'inside'), (9, 'faggot', 'inside'), (10, 'dickhead', 'inside'), (11, 'shithead', 'inside'), (12, 'bullshit', 'inside'),
    (13, 'whore', 'inside'), (14, 'fukin', 'start'), (15, 'fcuk', 'start'), (16, 'bastard', 'start'), (17, 'retard', 'start'), (18, 'slut', 'start'),
    (19, 'porn', 'start'), (20, 'rapist', 'start'), (21, 'wanker', 'start'), (22, 'twat', 'start'), (23, 'fuk', 'word'), (24, 'fck', 'word'),
    (25, 'fuq', 'word'), (26, 'shit', 'word'), (27, 'shits', 'word'), (28, 'shitty', 'word'), (29, 'cunt', 'word'), (30, 'cunts', 'word'),
    (31, 'dick', 'word'), (32, 'dicks', 'word'), (33, 'pussy', 'word'), (34, 'pussies', 'word'), (35, 'fag', 'word'), (36, 'fags', 'word'),
    (37, 'rape', 'word'), (38, 'raped', 'word'), (39, 'kys', 'word'), (40, 'boobs', 'word'), (41, 'madarchod', 'inside'), (42, 'maderchod', 'inside'),
    (43, 'madharchod', 'inside'), (44, 'maadarchod', 'inside'), (45, 'madarjat', 'inside'), (46, 'behenchod', 'inside'), (47, 'bhenchod', 'inside'), (48, 'behnchod', 'inside'),
    (49, 'bhenchot', 'inside'), (50, 'benchod', 'inside'), (51, 'betichod', 'inside'), (52, 'bhosdi', 'inside'), (53, 'bhosda', 'inside'), (54, 'bhosad', 'inside'),
    (55, 'chutiy', 'inside'), (56, 'chutia', 'inside'), (57, 'chootiy', 'inside'), (58, 'chodu', 'inside'), (59, 'gaandu', 'inside'), (60, 'lavdya', 'inside'),
    (61, 'lawdya', 'inside'), (62, 'zavadya', 'inside'), (63, 'zhavadya', 'inside'), (64, 'bhadva', 'inside'), (65, 'bhadwa', 'inside'), (66, 'bhadve', 'inside'),
    (67, 'bhadwe', 'inside'), (68, 'haramkhor', 'inside'), (69, 'haraamkhor', 'inside'), (70, 'randibaaz', 'inside'), (71, 'randwa', 'inside'), (72, 'jhaatu', 'inside'),
    (73, 'jhantu', 'inside'), (74, 'laude', 'start'), (75, 'lawde', 'start'), (76, 'lavde', 'start'), (77, 'zavl', 'start'), (78, 'zhavl', 'start'),
    (79, 'jhaat', 'start'), (80, 'jhant', 'start'), (81, 'bsdk', 'word'), (82, 'bkl', 'word'), (83, 'mkc', 'word'), (84, 'chut', 'word'),
    (85, 'choot', 'word'), (86, 'lauda', 'word'), (87, 'lawda', 'word'), (88, 'lavda', 'word'), (89, 'loda', 'word'), (90, 'lodu', 'word'),
    (91, 'lund', 'word'), (92, 'gand', 'word'), (93, 'gaand', 'word'), (94, 'gandu', 'word'), (95, 'randi', 'word'), (96, 'raand', 'word'),
    (97, 'harami', 'word'), (98, 'haraami', 'word'), (99, 'katua', 'word'), (100, 'chinal', 'word'), (101, 'chhinal', 'word'), (102, 'मादरचोद', 'inside'),
    (103, 'बहनचोद', 'inside'), (104, 'बहेनचोद', 'inside'), (105, 'भेनचोद', 'inside'), (106, 'भोसडी', 'inside'), (107, 'भोसड़', 'inside'), (108, 'चूतिय', 'inside'),
    (109, 'चुतिय', 'inside'), (110, 'झवाड्या', 'inside'), (111, 'भडवा', 'inside'), (112, 'भडव्या', 'inside'), (113, 'हरामखोर', 'inside'), (114, 'लवड्या', 'inside'),
    (115, 'चूत', 'word'), (116, 'लौड़ा', 'word'), (117, 'लौडा', 'word'), (118, 'लोडा', 'word'), (119, 'लंड', 'word'), (120, 'गांडू', 'word'),
    (121, 'गांड', 'word'), (122, 'रंडी', 'word'), (123, 'हरामी', 'word')
$$;

create or replace function private.abuse_pairs()
returns table (o int, w text)
language sql immutable parallel safe set search_path = ''
as $$
  values
    (1, 'madarchod'), (2, 'maderchod'), (3, 'madharchod'), (4, 'maadarchod'), (5, 'behenchod'), (6, 'bhenchod'),
    (7, 'behnchod'), (8, 'benchod'), (9, 'betichod'), (10, 'motherfuck'), (11, 'मादरचोद'), (12, 'बहनचोद'),
    (13, 'बहेनचोद'), (14, 'भेनचोद')
$$;

-- Runs of 3 or more of one letter as one letter (step 3).
create or replace function private.abuse_squeeze(p text)
returns text
language plpgsql immutable parallel safe set search_path = ''
as $$
declare
  n int := char_length(p);
  i int := 1;
  j int;
  c text;
  r text := '';
begin
  while i <= n loop
    c := substr(p, i, 1);
    j := i;
    while j <= n and substr(p, j, 1) = c loop
      j := j + 1;
    end loop;
    r := r || case when j - i >= 3 then c else substr(p, i, j - i) end;
    i := j;
  end loop;
  return r;
end;
$$;

-- The text's words (steps 1 to 3): NFC, lower case, look-alikes as letters, split on anything but Latin and Devanagari letters, runs squeezed.
create or replace function private.abuse_words(p text)
returns text[]
language sql immutable parallel safe set search_path = ''
as $$
  select coalesce(array_agg(private.abuse_squeeze(x.t) order by x.o), '{}'::text[])
  from unnest(regexp_split_to_array(translate(lower(normalize(coalesce(p, ''), nfc)), '013457@$!', 'oieastasi'), '[^a-zऀ-ॿ]+')) with ordinality as x(t, o)
  where x.t <> ''
$$;

-- The listed word a text trips, or null (steps 4 and 5 here). The first hit by word, then by the list's order, as the JavaScript returns it.
create or replace function private.abuse_hit(p text)
returns text
language plpgsql immutable parallel safe set search_path = ''
as $$
declare
  ws text[];
  toks text[];
  t text;
  letters text := '';
  nl int := 0;
  hit text;
begin
  if p is null or p = '' then
    return null;
  end if;
  ws := private.abuse_words(p);
  toks := ws;
  foreach t in array ws || array[''] loop
    if char_length(t) = 1 then
      letters := letters || t;
      nl := nl + 1;
    else
      if nl >= 3 then
        toks := toks || letters;
      end if;
      letters := '';
      nl := 0;
    end if;
  end loop;
  select l.w into hit
  from unnest(toks) with ordinality as k(t, o)
  join private.abuse_list() l
    on (l.how = 'word' and k.t = l.w)
    or (l.how = 'start' and left(k.t, char_length(l.w)) = l.w)
    or (l.how = 'inside' and strpos(k.t, l.w) > 0)
  order by k.o, l.o
  limit 1;
  if hit is not null then
    return hit;
  end if;
  if coalesce(array_length(ws, 1), 0) < 2 then
    return null;
  end if;
  select pr.w into hit
  from generate_series(1, array_length(ws, 1) - 1) as g(i)
  join private.abuse_pairs() pr on strpos(ws[g.i] || ws[g.i + 1], pr.w) > 0
  order by g.i, pr.o
  limit 1;
  return hit;
end;
$$;

-- True when a text trips the check.
create or replace function private.abuse_problem(p text)
returns boolean
language sql immutable parallel safe set search_path = ''
as $$
  select private.abuse_hit(p) is not null
$$;

-- The same for a list of texts (names of players, teams, a series' names).
create or replace function private.abuse_in(p text[])
returns boolean
language sql immutable parallel safe set search_path = ''
as $$
  select exists (select 1 from unnest(coalesce(p, '{}'::text[])) t where private.abuse_problem(t))
$$;

-- A json value's text: a string, or any string anywhere inside an array or object.
create or replace function private.abuse_json(p jsonb)
returns boolean
language sql immutable parallel safe set search_path = ''
as $$
  select case jsonb_typeof(p)
    when 'string' then private.abuse_problem(p #>> '{}')
    when 'array' then exists (select 1 from jsonb_path_query(p, 'strict $.**') v where jsonb_typeof(v) = 'string' and private.abuse_problem(v #>> '{}'))
    when 'object' then exists (select 1 from jsonb_path_query(p, 'strict $.**') v where jsonb_typeof(v) = 'string' and private.abuse_problem(v #>> '{}'))
    else false
  end
$$;

-- The trigger: the columns named as its arguments, on an insert, or on an update where they changed.
create or replace function private.refuse_abusive_text()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  n jsonb := to_jsonb(new);
  o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  c text;
begin
  foreach c in array tg_argv loop
    if (o is null or (n -> c) is distinct from (o -> c)) and private.abuse_json(n -> c) then
      raise exception 'abusive_text' using errcode = 'P0001', detail = c;
    end if;
  end loop;
  return new;
end;
$$;

-- An account's name: kept as "TapTurf player" when it trips the check, never refused (see the header).
create or replace function private.abuse_user_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.name is not null
     and (tg_op = 'INSERT' or new.name is distinct from old.name)
     and private.abuse_problem(new.name) then
    new.name := 'TapTurf player';
  end if;
  return new;
end;
$$;

-- A live scorecard: its setup when it changed, and the names in the ball by ball entries added since the last save.
create or replace function private.refuse_abusive_live()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ns jsonb := new.match -> 'setup';
  os jsonb := case when tg_op = 'UPDATE' then old.match -> 'setup' end;
  ne jsonb := new.match -> 'events';
  seen int := 0;
begin
  if ns is distinct from os and private.abuse_json(ns) then
    raise exception 'abusive_text' using errcode = 'P0001', detail = 'setup';
  end if;
  if jsonb_typeof(ne) = 'array' then
    if tg_op = 'UPDATE' and jsonb_typeof(old.match -> 'events') = 'array' then
      seen := jsonb_array_length(old.match -> 'events');
    end if;
    if exists (
      select 1
        from jsonb_array_elements(ne) with ordinality as e(v, i)
       where e.i > seen
         and jsonb_typeof(e.v) = 'object'
         and (private.abuse_json(e.v -> 'name') or private.abuse_json(e.v -> 'fielder') or private.abuse_json(e.v -> 'player')
              or private.abuse_json(e.v -> 'teamA') or private.abuse_json(e.v -> 'teamB') or private.abuse_json(e.v -> 'title')
              or private.abuse_json(e.v -> 'venue'))
    ) then
      raise exception 'abusive_text' using errcode = 'P0001', detail = 'events';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.abuse_list(), private.abuse_pairs(), private.abuse_squeeze(text), private.abuse_words(text),
  private.abuse_hit(text), private.abuse_problem(text), private.abuse_in(text[]), private.abuse_json(jsonb),
  private.refuse_abusive_text(), private.abuse_user_name(), private.refuse_abusive_live() from public, anon, authenticated;

create or replace trigger abuse_text_guard before insert or update on public.games
  for each row execute function private.refuse_abusive_text('description', 'sport', 'venue_name', 'venue_address', 'venue_area', 'venue_city', 'confirmed_names', 'updates');
create or replace trigger abuse_text_guard before insert or update on private.game_series
  for each row execute function private.refuse_abusive_text('description', 'confirmed_names');
create or replace trigger abuse_text_guard before insert or update on public.game_requests
  for each row execute function private.refuse_abusive_text('note');
create or replace trigger abuse_text_guard before insert or update on public.usernames
  for each row execute function private.refuse_abusive_text('username');
create or replace trigger abuse_text_guard before insert or update on public.users
  for each row execute function private.abuse_user_name();
create or replace trigger abuse_text_guard before insert or update on private.tournaments
  for each row execute function private.refuse_abusive_text('name', 'settings');
create or replace trigger abuse_text_guard before insert or update on private.tournament_teams
  for each row execute function private.refuse_abusive_text('name');
create or replace trigger abuse_text_guard before insert or update on private.tournament_fixtures
  for each row execute function private.refuse_abusive_text('result');
create or replace trigger abuse_text_guard before insert or update on private.auctions
  for each row execute function private.refuse_abusive_text('name');
create or replace trigger abuse_text_guard before insert or update on private.auction_teams
  for each row execute function private.refuse_abusive_text('name', 'owner');
create or replace trigger abuse_text_guard before insert or update on private.auction_players
  for each row execute function private.refuse_abusive_text('name', 'set_name', 'stats');
create or replace trigger abuse_text_guard before insert or update on public.live_matches
  for each row execute function private.refuse_abusive_live();
create or replace trigger abuse_text_guard before insert or update on public.turf_suggestions
  for each row execute function private.refuse_abusive_text('submitter_name', 'price_notes', 'opening_hours', 'notes');
create or replace trigger abuse_text_guard before insert or update on private.booking_requests
  for each row execute function private.refuse_abusive_text('note', 'reason');
create or replace trigger abuse_text_guard before insert or update on public.reviews
  for each row execute function private.refuse_abusive_text('comment');
create or replace trigger abuse_text_guard before insert or update on private.review_notes
  for each row execute function private.refuse_abusive_text('body');
