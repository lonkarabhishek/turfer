set local lock_timeout = '5s';

-- City counts, kept: public.city_turf_counts answers from a small table.
--
-- Why. On 29 Nov 2026 the database stalled for four and a half hours, and
-- the read of public.city_turf_counts is what it spends the most time on.
-- pg_stat_statements from 11 Nov to 29 Nov (read with a SELECT): PostgREST's
-- read of the view as anon ran 26,752 times, 338 ms on average, 9,054 s in
-- all, the first of every statement by total time, with 2,968 buffer hits a
-- call. The view counts and sorts every active turf on every read (4,201
-- rows on 29 Nov, by an index scan that visits the wide rows one by one:
-- 3,281 buffer hits and 10.9 ms on an idle database, measured with explain
-- analyze on 29 Nov; the 338 ms is the same read while other reads run,
-- which is when pages ask for it). Its answer only changes when a turf is
-- added, taken off, moved to another city or given another point.
--
-- What it does.
--   * private.city_counts keeps the view's answer, one row a city (232 on
--     29 Nov): city, n, lat, lng, the types the view has. A city that loses
--     its last active turf keeps its row with n = 0 (no row is ever taken
--     out) and the view leaves it out.
--   * private.city_counts_live is the view as it was, word for word: the
--     answer worked out from public.turfs.
--   * private.city_counts_refresh() writes that answer into the table (only
--     the rows that changed) and notes what it was built from. The job
--     'city-counts' runs it every minute; it does nothing on a minute when
--     nothing changed and the copy is under 5 minutes old (it reads one row and
--     the list marks: 4 buffer hits in the check).
--   * public.city_turf_counts, the same four columns in the same order and
--     types (city text, n integer, lat double precision, lng double
--     precision), now answers from the kept table while that copy is known
--     to be current, and from public.turfs itself, exactly as before, the
--     moment it is not. Only one of the two is ever run (a one-time filter;
--     the check reads the plan).
--
-- How the view knows the copy is current (private.city_counts_check). Every
-- write that can change a count already leaves a mark: the trigger
-- turfs_mark_cache_dirty (private.mark_turf_dirty, 20261025_turf_claimed.sql)
-- notes list:<city> in private.cache_list_dirty, with the time and the
-- transaction, for an active turf added, an active turf taken out, and any
-- change of a list column (city, is_active, lat and lng are list columns)
-- on a turf that is or was active. The mark commits with the write. The
-- copy remembers the marks it was built from (a sum of hashes over each
-- key, its last_at as a number and its transaction, so a session's time
-- zone or date style changes nothing, and a transaction that commits late
-- with an early time is still seen). The copy is current when all of:
--   the marks are the ones it was built from;
--   it was built in the last 10 minutes;
--   it names at least one city (an empty copy is never the answer);
--   private.city_counts_state.off is false.
-- A list post of waiting keys only stamps posted_at, which is not part of
-- the marks, so such a post never sends a read to the table. (A build that
-- finds a write no trigger saw moves last_at on the keys it queues: reads
-- go to the table until the job's next minute, as after any write.)
--
-- How far behind a count can be.
--   * A write the trigger sees (every write made the usual way): not at all.
--     From its commit the view answers from public.turfs, as before this
--     file, until the job has taken it in (its next minute), so a page that
--     is rebuilt because of that write always reads the new count.
--   * A write made with the trigger switched off (a bulk fix): until the
--     next refresh, which comes at most 5 minutes after the last one plus
--     the job's minute, so 6 minutes; and never more than 10 minutes, even
--     with the job stopped, because the view stops using a copy older than
--     that. (The list pages themselves pick such a write up within the hour,
--     private.flush_lists' hourly build.)
--
-- What a read costs after this: the state row, the list marks (225 rows on
-- 3 pages on 29 Nov) and the kept table (232 rows), each read whole, twice
-- for the marks (once per arm): about a dozen buffer hits in place of 3,281
-- (13 against about 4,230 in the check, with 4,200 turfs in 230 cities).
-- What the job costs: nothing to speak of on a quiet minute; one run of the
-- old query (10.9 ms on an idle database) on a minute after a turf changed,
-- and once every 5 minutes at most otherwise.
--
-- Replaced: the view public.city_turf_counts only (create or replace, so
-- its owner and its grants stay: postgres, with anon, authenticated and
-- service_role reading it). Its definition before this file is the one in
-- 20261028_city_centroids.sql; on production on 29 Nov 2026, read with a
-- SELECT:
--   md5(pg_get_viewdef('public.city_turf_counts'::regclass, true))
--     4a061c74fd7c495b33717ba5bfe816b7
-- and pg_class.reloptions null (no security_invoker; none is set here). The
-- guard below refuses to run on any other definition. No function is
-- replaced. New: private.city_counts_refresh(boolean), md5(prosrc)
--   8ab92f75d7c7d4b0d2322e4f069fec5f
-- Row level security: the view runs as its owner, as before (postgres, who
-- owns public.turfs and passes its policies), so anon reads every active
-- city through it and nothing in schema private directly.
--
-- Nothing else changes: no table is altered, no trigger is added to
-- public.turfs, no function of the cache queue is touched, and the app
-- reads the view as it did (it works before and after this file).
--
-- To switch it off, any of these (none takes a row away):
--   * at once, the view answers from public.turfs on every read as before:
--       update private.city_counts_state set off = true where id;
--     and on again with off = false (the job fills the table on its next
--     minute, or run: select private.city_counts_refresh(true);).
--   * stop the job; within 10 minutes the view answers from public.turfs:
--       select cron.unschedule('city-counts');
--   * the old view back for good: run the "create or replace view
--     public.city_turf_counts" statement of 20261028_city_centroids.sql.
--     The two tables, the two helper views and the function can stay.
-- To look at it after applying:
--   select ok from private.city_counts_check;   -- true within a minute
--   select off, built_at from private.city_counts_state;
--   select md5(p.prosrc) from pg_proc p
--    where p.oid = 'private.city_counts_refresh(boolean)'::regprocedure;
--
-- Safe to run again: everything is "if not exists" or "create or replace",
-- the job is made only when no job has its name, and a second run leaves
-- the switch as it was set. Check: scripts/sql-tests/city_counts_fast.check.mjs.

-- ── 0. Refuse to run without what it stands on ─────────────

do $$
declare
  v_view regclass := to_regclass('public.city_turf_counts');
  v_path constant text := current_setting('search_path');
  v_def  text;
begin
  if to_regnamespace('private') is null
     or to_regclass('public.turfs') is null
     or v_view is null
     or to_regclass('private.cache_list_dirty') is null
     or to_regprocedure('private.mark_turf_dirty()') is null
     or to_regprocedure('pg_catalog.hashtextextended(text,bigint)') is null
     -- By its arguments: pg_cron has two functions of this name, and a bare name that is shared reads as none.
     or to_regprocedure('cron.schedule(text,text,text)') is null
     or to_regclass('cron.job') is null
     or (select count(*) from information_schema.columns c
          where c.table_schema = 'public' and c.table_name = 'turfs'
            and (c.column_name::text, c.data_type::text) in (('city', 'text'), ('is_active', 'boolean'), ('lat', 'double precision'), ('lng', 'double precision'))) <> 4
     or (select count(*) from information_schema.columns c
          where c.table_schema = 'private' and c.table_name = 'cache_list_dirty'
            and (c.column_name::text, c.data_type::text) in (('key', 'text'), ('last_at', 'timestamp with time zone'), ('marked_xid', 'xid8'))) <> 3 then
    raise exception 'city counts: apply 20261020_cache_queue.sql, 20261025_turf_claimed.sql, 20261026_cache_list_cap.sql and 20261028_city_centroids.sql first, with pg_cron on';
  end if;
  -- The marks this file reads are the trigger's: without it (or with it switched off) every count would run up to 10 minutes behind.
  if not exists (
    select 1 from pg_trigger t
     where t.tgrelid = to_regclass('public.turfs') and t.tgname = 'turfs_mark_cache_dirty'
       and not t.tgisinternal and t.tgenabled <> 'D'
       and t.tgfoid = to_regprocedure('private.mark_turf_dirty()')) then
    raise exception 'city counts: the trigger turfs_mark_cache_dirty on public.turfs is missing or switched off';
  end if;
  if (select array_agg(c.column_name::text || ' ' || c.data_type::text order by c.ordinal_position)
        from information_schema.columns c
       where c.table_schema = 'public' and c.table_name = 'city_turf_counts')
     is distinct from array['city text', 'n integer', 'lat double precision', 'lng double precision'] then
    raise exception 'city counts: public.city_turf_counts does not have the columns city, n, lat, lng (20261028_city_centroids.sql)';
  end if;
  if (select c.reloptions from pg_class c where c.oid = v_view) is not null then
    raise exception 'city counts: public.city_turf_counts has options set; this file expects none';
  end if;
  -- Read with public alone on the search path, as the md5 above was (the
  -- text names a table by its schema only when the path does not reach it),
  -- then the path is put back.
  perform set_config('search_path', 'public', true);
  v_def := pg_get_viewdef(v_view, true);
  perform set_config('search_path', v_path, true);
  if md5(v_def) <> '4a061c74fd7c495b33717ba5bfe816b7' and position('city_counts_check' in v_def) = 0 then
    raise exception 'city counts: public.city_turf_counts is not the definition this file starts from (20261028_city_centroids.sql), its md5 is %', md5(v_def);
  end if;
end;
$$;

-- ── 1. The kept answer ─────────────────────────────────────

-- One row a city, the view's own columns. n = 0: the city has no active
-- turf now (its row stays; the view leaves it out).
create table if not exists private.city_counts (
  city text primary key,
  n    integer not null check (n >= 0),
  lat  double precision,
  lng  double precision
);
revoke all on private.city_counts from public, anon, authenticated;

-- One row: the switch, the marks the copy was built from, and when.
create table if not exists private.city_counts_state (
  id       boolean primary key default true check (id),
  -- true: the view answers from public.turfs on every read, and the job does nothing.
  off      boolean not null default false,
  mark     text,
  built_at timestamptz
);
revoke all on private.city_counts_state from public, anon, authenticated;
insert into private.city_counts_state (id) values (true) on conflict do nothing;

-- ── 2. The answer from the table itself ────────────────────

-- public.city_turf_counts as 20261028_city_centroids.sql made it, word for word.
create or replace view private.city_counts_live as
select
  city,
  count(*)::integer as n,
  (percentile_cont(0.5) within group (order by lat) filter (where lat between 6 and 37 and lng between 68 and 98))::double precision as lat,
  (percentile_cont(0.5) within group (order by lng) filter (where lat between 6 and 37 and lng between 68 and 98))::double precision as lng
from public.turfs
where is_active and city is not null and city <> ''
group by city;
revoke all on private.city_counts_live from public, anon, authenticated;

-- ── 3. Is the kept answer current? ─────────────────────────

-- One row: mark, the list marks as they stand (how many, and the sum of a
-- hash of each key with its last_at as seconds and its transaction: no
-- order, so three pages read whole), and ok, whether the kept copy may
-- answer (see the header; a copy with no city never does). Built-in
-- functions only, so the public view's readers need nothing granted in
-- this schema.
create or replace view private.city_counts_check as
select
  m.mark,
  coalesce((
    select not s.off
       and s.mark = m.mark
       and s.built_at > now() - interval '10 minutes'
       and exists (select 1 from private.city_counts k where k.n > 0)
      from private.city_counts_state s
     where s.id), false) as ok
from (
  select count(*)::text || ':' || coalesce(sum(pg_catalog.hashtextextended(
           d.key || ' ' || extract(epoch from d.last_at)::text || ' ' || coalesce(d.marked_xid::text, ''), 0)), 0)::text as mark
    from private.cache_list_dirty d
) m;
revoke all on private.city_counts_check from public, anon, authenticated;

-- ── 4. The refresh ─────────────────────────────────────────

-- Writes the table's answer into private.city_counts when the list marks
-- moved since the last build, when that build is 5 minutes old, or when
-- asked to (p_force). True when it built. The marks are read before the
-- counts: a write that commits in between is in the counts, the remembered
-- marks are the older ones, and the next run builds once more (and the view
-- answers from the table meanwhile). One statement reads the turfs once
-- and writes only the rows that differ; a city no longer in the answer is
-- set to n = 0.
create or replace function private.city_counts_refresh(p_force boolean default false)
returns boolean
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
declare
  v_state private.city_counts_state;
  v_mark  text;
begin
  select * into v_state from private.city_counts_state where id for update;
  if not found or v_state.off then
    return false;
  end if;
  select c.mark into v_mark from private.city_counts_check c;
  if not coalesce(p_force, false)
     and v_state.mark is not distinct from v_mark
     and v_state.built_at > now() - interval '5 minutes' then
    return false;
  end if;

  with live as materialized (
    select l.city, l.n, l.lat, l.lng from private.city_counts_live l
  ),
  put as (
    insert into private.city_counts as k (city, n, lat, lng)
    select l.city, l.n, l.lat, l.lng from live l
    on conflict (city) do update
      set n = excluded.n, lat = excluded.lat, lng = excluded.lng
      where (k.n, k.lat, k.lng) is distinct from (excluded.n, excluded.lat, excluded.lng)
    returning 1
  )
  update private.city_counts k
     set n = 0, lat = null, lng = null
   where k.n > 0
     and not exists (select 1 from live l where l.city = k.city);

  update private.city_counts_state set mark = v_mark, built_at = now() where id;
  return true;
end;
$$;
revoke all on function private.city_counts_refresh(boolean) from public, anon, authenticated;

-- The first build, before the view reads the table (when the switch is on).
select private.city_counts_refresh(true);

-- ── 5. The view ────────────────────────────────────────────

-- The same columns, names, order and types. Exactly one arm runs: the kept
-- rows while private.city_counts_check says ok, else the table's own answer.
create or replace view public.city_turf_counts as
select k.city, k.n, k.lat, k.lng
  from private.city_counts k
 where k.n > 0
   and (select c.ok from private.city_counts_check c)
union all
select l.city, l.n, l.lat, l.lng
  from private.city_counts_live l
 where not (select c.ok from private.city_counts_check c);

-- As before (create or replace keeps the grants; said again so a reader of this file sees them).
grant select on public.city_turf_counts to anon, authenticated, service_role;

-- ── 6. The job ─────────────────────────────────────────────

-- Every minute, as flush-lists is, with its own statement limit. Made only
-- when there is no job of that name: a second run makes no second job, and
-- one stopped by hand stays stopped.
do $$
begin
  if not exists (select 1 from cron.job j where j.jobname = 'city-counts') then
    perform cron.schedule('city-counts', '* * * * *', $job$set statement_timeout = '10s'; select private.city_counts_refresh()$job$);
  end if;
end;
$$;
