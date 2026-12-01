set local lock_timeout = '5s';

-- The Cricket Toss page's own counts (the site owner, 1 Dec 2026, starting
-- one ad on that page: "Track toss completion rates and engagement with
-- other tools before and after introducing ads"). Run after
-- 20261209_toss_funnel.sql, whose table this does not touch.
--
-- Three numbers per India day (lib/tools/tossPage.ts says when the page
-- sends each):
--   view   the page was opened (once a page load)
--   first  a toss was finished on it (the first of that page load)
--   ad     an ad was asked for in its slot (once a page load; only after
--          Accept on the cookie banner, with the ads switch on)
-- So a day's completion rate is first of view; the days ads ran are the
-- days with an "ad" count; and what people did after a toss (shared it,
-- opened another tool, started scoring) is already in
-- private.toss_funnel_days. The admin's page puts the two side by side and
-- compares the days before the first ad with the days since.
--
-- What is kept is one number per count per India day. Nothing says who: no
-- account, no tag of any kind, no network address, no time of day.
--
-- Additive and safe to run twice. Replaced: none. The app works before
-- this file: the route finds no function and counts nothing, and the
-- admin's table is simply absent.
--
-- Table (schema private, RLS on, no policy, no grant):
--   private.toss_page_days   day (India's date), what (view, first, ad), n.
--
-- Functions:
--   public.toss_page_add(p_key, p_what)   server key only (anything but a
--     plain yes is refused). {r: ok}, {r: bad} for a count that is not one,
--     {r: capped} past 500000 of one count in one India day.
--   public.admin_toss_page(p_firebase_token, p_days default 60)   site
--     owner only: {days, since, today, daily: [{day, view, first, ad}]},
--     the newest day first, 1 to 120 days.

create table if not exists private.toss_page_days (
  day date not null,
  what text not null check (what in ('view', 'first', 'ad')),
  n integer not null default 0 check (n >= 0),
  primary key (day, what)
);

alter table private.toss_page_days enable row level security;
revoke all on private.toss_page_days from public, anon, authenticated;
comment on table private.toss_page_days is 'The Cricket Toss page, per India day: how many times it was opened, a first toss was finished on it, and an ad was asked for in its slot. One number each, nothing about who. Written only by public.toss_page_add.';

create or replace function public.toss_page_add(p_key text, p_what text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_day constant integer := 500000;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_n integer;
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  if p_what is null or p_what not in ('view', 'first', 'ad') then
    return jsonb_build_object('r', 'bad');
  end if;
  insert into private.toss_page_days as d (day, what, n)
  values (v_today, p_what, 1)
  on conflict (day, what) do update set n = d.n + 1 where d.n < max_day
  returning d.n into v_n;
  if v_n is null then
    return jsonb_build_object('r', 'capped');
  end if;
  return jsonb_build_object('r', 'ok');
end;
$$;

revoke all on function public.toss_page_add(text, text) from public, anon, authenticated;
grant execute on function public.toss_page_add(text, text) to anon;
comment on function public.toss_page_add(text, text) is 'Server key only: adds one to today''s count of the Cricket Toss page being opened (view), a first toss finished on it (first) or an ad asked for in its slot (ad). ok, bad, capped or unavailable.';

create or replace function public.admin_toss_page(p_firebase_token text default null, p_days integer default 60)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 60), 1), 120);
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
    'daily', coalesce((
      select jsonb_agg(x.row order by x.day desc)
        from (
          select d.day,
                 jsonb_build_object(
                   'day', d.day,
                   'view', coalesce(sum(d.n) filter (where d.what = 'view'), 0),
                   'first', coalesce(sum(d.n) filter (where d.what = 'first'), 0),
                   'ad', coalesce(sum(d.n) filter (where d.what = 'ad'), 0)) as row
            from private.toss_page_days d
           where d.day between v_since and v_today
           group by d.day) x), '[]'::jsonb));
end;
$$;

revoke all on function public.admin_toss_page(text, integer) from public, anon, authenticated;
grant execute on function public.admin_toss_page(text, integer) to anon, authenticated;
comment on function public.admin_toss_page(text, integer) is 'Site owner only: the Cricket Toss page day by day for the last p_days India days (1 to 120): opened, a first toss finished, an ad asked for. Counts only.';
