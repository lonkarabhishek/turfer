-- The Cricket Toss page's one public number (the site owner, 3 Dec 2026: "Can we add a subtle toss
-- counter? Of all the tosses that has happened till now on tapturf and show it on the page"): how many
-- tosses have been finished on TapTurf, and the first India day one was counted.
--
-- It reads the per-day totals the tools already keep (private.tool_uses, 20261026_tool_uses.sql: one
-- number a day per tool and event, nothing about who) and adds up the finished tosses. It writes
-- nothing, makes no table and changes no function or table that exists. Server key only: the site's
-- server asks at most once a minute and gives the page the number (GET /api/tools/toss-total).
--
-- Additive: one new function. Safe to run twice.

set local lock_timeout = '5s';

create or replace function public.toss_total(p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.account_key_ok(p_key) is not true then
    return jsonb_build_object('r', 'unavailable');
  end if;
  return (
    select jsonb_build_object('r', 'ok', 'n', coalesce(sum(t.n), 0)::bigint, 'since', min(t.day))
      from private.tool_uses t
     where t.tool = 'toss' and t.event = 'finished');
end;
$$;

revoke all on function public.toss_total(text) from public, anon, authenticated;
grant execute on function public.toss_total(text) to anon;
comment on function public.toss_total(text) is 'Server key only: how many tosses have been finished on TapTurf in all (the sum of the daily totals of private.tool_uses) and the first India day one was counted. One number and one day, nothing about who.';
