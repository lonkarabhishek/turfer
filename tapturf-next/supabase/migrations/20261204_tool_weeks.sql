set local lock_timeout = '5s';

-- Weekly returning tool users, for the admin (30 Nov 2026).
--
-- Why. The site owner: "Track weekly returning tool users."
--
-- Nothing new is collected. Every use of a free tool has been one row in
-- private.tool_use_log since 27 Oct 2026 (20261027_tool_users.sql): when,
-- the tool, started or finished, and who: the TapTurf account when the
-- browser sent a sign-in the server verified, else the browser's random
-- device tag, which a browser keeps only after Accept on the cookie
-- banner. This file adds one read that counts those rows week by week.
--
-- New, one function:
--   public.admin_tool_weeks(p_firebase_token, p_weeks default 12)
--     For the site owner only (public._is_site_owner, and anything but a
--     plain yes is refused). One row for each of the last p_weeks weeks
--     (1 to 52), this week first. A week is India's, Monday to Sunday.
--       week_start      the Monday
--       signed, guests  how many different accounts, and how many
--                       different device tags, used a tool that week
--       signed_back,    of those, how many had also used a tool the week
--       guests_back     before: the weekly returning users
--       signed_before,  of those, how many had used a tool in any
--       guests_before   earlier week since the log began
--       uses            uses started that week, by anyone
--       untagged        of those, the ones with neither an account nor
--                       a device tag (a guest who did not accept
--                       cookies): nobody can say whether they came back
--     Counts only. No account id, name, device tag or city is returned.
--   What it cannot see, which the admin's page says: a guest is the same
--   guest only while their browser keeps its tag (cookies accepted, site
--   data not cleared), and the tag starts over on every sign-in and
--   sign-out, so someone who signs in is a new person to this count that
--   week.
--
-- Read and left as it is: private.tool_use_log. No table, column, index,
-- trigger, policy or job is made; no function from before is made again;
-- nothing is written. The log had a few thousand rows on 30 Nov 2026 and
-- this is read only when the site owner opens the admin's Tools page.
--
-- Needs 20261006_user_logins.sql (the site owner check) and
-- 20261027_tool_users.sql (it refuses to run without them). Written
-- without the destructive SQL keywords and without a backslash. Safe to
-- run again. Before it is applied the admin's page shows no weekly table
-- and everything else on it is as it was.
-- Test: scripts/sql-tests/tool_weeks.check.mjs (PGlite).

do $$
begin
  if to_regclass('private.tool_use_log') is null
     or to_regprocedure('public._is_site_owner(text)') is null then
    raise exception 'tool_weeks needs 20261006_user_logins.sql and 20261027_tool_users.sql first';
  end if;
end;
$$;

create or replace function public.admin_tool_weeks(p_firebase_token text default null, p_weeks integer default 12)
returns table (
  week_start date,
  signed integer,
  guests integer,
  signed_back integer,
  guests_back integer,
  signed_before integer,
  guests_before integer,
  uses integer,
  untagged integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_weeks constant integer := least(greatest(coalesce(p_weeks, 12), 1), 52);
  -- This India week's Monday.
  v_this constant date := date_trunc('week', now() at time zone 'Asia/Kolkata')::date;
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  with u as (
    -- Each use with its India week and who it was: an account, else a device tag, else nobody that can be told apart.
    select date_trunc('week', t.used_at at time zone 'Asia/Kolkata')::date as wk,
           case when t.user_id is not null then 'u:' || t.user_id::text
                when t.device is not null then 'd:' || t.device end as who,
           t.user_id is not null as is_signed,
           t.event
      from private.tool_use_log t
  ), pw as (
    -- One row per person and week.
    select u.who, u.wk, bool_or(u.is_signed) as is_signed
      from u
     where u.who is not null
     group by u.who, u.wk
  ), firsts as (
    select pw.who, min(pw.wk) as first_wk from pw group by pw.who
  ), weeks as (
    select (v_this - 7 * g.n)::date as wk from generate_series(0, v_weeks - 1) as g(n)
  )
  select w.wk,
         (select count(*) from pw p where p.wk = w.wk and p.is_signed)::integer,
         (select count(*) from pw p where p.wk = w.wk and not p.is_signed)::integer,
         (select count(*) from pw p where p.wk = w.wk and p.is_signed
             and exists (select 1 from pw q where q.who = p.who and q.wk = w.wk - 7))::integer,
         (select count(*) from pw p where p.wk = w.wk and not p.is_signed
             and exists (select 1 from pw q where q.who = p.who and q.wk = w.wk - 7))::integer,
         (select count(*) from pw p join firsts f on f.who = p.who where p.wk = w.wk and p.is_signed and f.first_wk < w.wk)::integer,
         (select count(*) from pw p join firsts f on f.who = p.who where p.wk = w.wk and not p.is_signed and f.first_wk < w.wk)::integer,
         (select count(*) from u where u.wk = w.wk and u.event = 'started')::integer,
         (select count(*) from u where u.wk = w.wk and u.event = 'started' and u.who is null)::integer
    from weeks w
   order by w.wk desc;
end;
$$;

revoke all on function public.admin_tool_weeks(text, integer) from public;
grant execute on function public.admin_tool_weeks(text, integer) to anon, authenticated;
comment on function public.admin_tool_weeks(text, integer) is 'Site owner only: for each of the last p_weeks India weeks (Monday to Sunday, this week first), how many different accounts and device tags used a free tool, how many of them also did the week before and in any earlier week, and the uses started. Counts only.';
