set local lock_timeout = '5s';

-- What people do after a Cricket Toss (the site owner, 1 Dec 2026: "track
-- the conversion funnel from toss completion to sharing, other tool usage,
-- registrations and match creation"). The toss page counts a finished toss,
-- and each later step taken in the same browser tab within the hour, once
-- for that toss (lib/tools/tossFunnel.ts): the result shared, another tool
-- opened from the toss, the scorer opened from it, a match started, an
-- account made, a game hosted.
--
-- What is kept is one number per step per India day. Nothing says who: no
-- account, no device tag, no network address, no time of day. So there is
-- nothing here to clear when an account goes, and nothing a row could be
-- joined to.
--
-- Additive and safe to run twice. Replaced: none. The app works before this
-- file: the route finds no function and counts nothing, and the admin's
-- table is simply absent.
--
-- Table (schema private, RLS on, no policy, no grant; only the two
-- functions below touch it):
--   private.toss_funnel_days   day (India's date), step (toss, share, tool,
--     scorer, signup, match, game), n (how many that day).
--
-- 1. The count (POST /api/tools/funnel, lib/tools/funnelRoute.ts, which
--    checks the body, the page it came from and a limit per network first):
--      public.toss_funnel_add(p_key, p_step): server key only
--        (private.account_key_ok; anything but a plain yes is refused).
--        {r: ok} once counted; {r: bad} for a step that is not one;
--        {r: capped} past 200000 of one step in one India day, so the
--        numbers cannot be run up without end; {r: unavailable} without the
--        key.
--
-- 2. The admin's "After a toss" table (app/admin/tools/page.tsx through
--    lib/queries/adminTools.ts; the site owner only: public._is_site_owner,
--    anything but a plain yes is refused with 42501):
--      public.admin_toss_funnel(p_firebase_token, p_days): jsonb {days,
--        since, today, totals: {toss, share, tool, scorer, signup, match,
--        game}, daily: [{day, toss, share, tool, scorer, signup, match,
--        game}]}, the last p_days India days today included (1 to 90, 30
--        when not given), the newest day first.

create table if not exists private.toss_funnel_days (
  day date not null,
  step text not null check (step in ('toss', 'share', 'tool', 'scorer', 'signup', 'match', 'game')),
  n integer not null default 0 check (n >= 0),
  primary key (day, step)
);

alter table private.toss_funnel_days enable row level security;
revoke all on private.toss_funnel_days from public, anon, authenticated;
comment on table private.toss_funnel_days is 'How many times each step after a Cricket Toss happened on each India day: one number a step a day, nothing about who. Written only by public.toss_funnel_add.';

create or replace function public.toss_funnel_add(p_key text, p_step text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_step_day constant integer := 200000;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_n integer;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_step is null or p_step not in ('toss', 'share', 'tool', 'scorer', 'signup', 'match', 'game') then
    return jsonb_build_object('r', 'bad');
  end if;
  insert into private.toss_funnel_days as d (day, step, n)
  values (v_today, p_step, 1)
  on conflict (day, step) do update set n = d.n + 1 where d.n < max_step_day
  returning d.n into v_n;
  if v_n is null then
    return jsonb_build_object('r', 'capped');
  end if;
  return jsonb_build_object('r', 'ok');
end;
$$;

revoke all on function public.toss_funnel_add(text, text) from public, anon, authenticated;
-- The route's server calls it with the app's anon key and the server key (p_key), as slot_ask_add; the key is the gate.
grant execute on function public.toss_funnel_add(text, text) to anon;
comment on function public.toss_funnel_add(text, text) is 'Server key only: adds one to today''s count of a step after a Cricket Toss (toss, share, tool, scorer, signup, match, game). ok, bad, capped (200000 a step a day) or unavailable. Keeps nothing about who.';

create or replace function public.admin_toss_funnel(p_firebase_token text default null, p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 90);
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_since date;
begin
  if public._is_site_owner(p_firebase_token) is not true then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  v_since := v_today - (v_days - 1);
  return jsonb_build_object(
    'days', v_days,
    'since', v_since,
    'today', v_today,
    'totals', (
      select jsonb_build_object(
        'toss', coalesce(sum(d.n) filter (where d.step = 'toss'), 0),
        'share', coalesce(sum(d.n) filter (where d.step = 'share'), 0),
        'tool', coalesce(sum(d.n) filter (where d.step = 'tool'), 0),
        'scorer', coalesce(sum(d.n) filter (where d.step = 'scorer'), 0),
        'signup', coalesce(sum(d.n) filter (where d.step = 'signup'), 0),
        'match', coalesce(sum(d.n) filter (where d.step = 'match'), 0),
        'game', coalesce(sum(d.n) filter (where d.step = 'game'), 0))
        from private.toss_funnel_days d
       where d.day between v_since and v_today),
    'daily', coalesce((
      select jsonb_agg(x.row order by x.day desc)
        from (
          select d.day,
                 jsonb_build_object(
                   'day', d.day,
                   'toss', coalesce(sum(d.n) filter (where d.step = 'toss'), 0),
                   'share', coalesce(sum(d.n) filter (where d.step = 'share'), 0),
                   'tool', coalesce(sum(d.n) filter (where d.step = 'tool'), 0),
                   'scorer', coalesce(sum(d.n) filter (where d.step = 'scorer'), 0),
                   'signup', coalesce(sum(d.n) filter (where d.step = 'signup'), 0),
                   'match', coalesce(sum(d.n) filter (where d.step = 'match'), 0),
                   'game', coalesce(sum(d.n) filter (where d.step = 'game'), 0)) as row
            from private.toss_funnel_days d
           where d.day between v_since and v_today
           group by d.day) x), '[]'::jsonb));
end;
$$;

revoke all on function public.admin_toss_funnel(text, integer) from public, anon, authenticated;
-- As public.admin_tool_weeks: callable with the app's keys; the site owner check inside is the gate.
grant execute on function public.admin_toss_funnel(text, integer) to anon, authenticated;
comment on function public.admin_toss_funnel(text, integer) is 'Site owner only: how many times each step after a Cricket Toss happened in the last p_days India days (1 to 90), in all and day by day. Counts only.';
