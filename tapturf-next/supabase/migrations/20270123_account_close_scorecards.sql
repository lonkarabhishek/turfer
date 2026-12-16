set local lock_timeout = '5s';

-- A closed account's live scorecards go offline (the site owner, 16 Dec 2026, agreed to this when reviewing the app's
-- privacy: a closed account's scorecards come down). Scorecards are otherwise kept until
-- their scorer turns the link off (20270121_live_keep_scorecards.sql), so without this a scorer who closes their
-- account would leave them up with nobody able to take them down.
--
-- private.account_erase (20270111_account_close.sql, not replaced here) takes the account's rows out of
-- private.live_link_starts before it marks the closure erased. So:
-- 1. private.account_close_links keeps the live link codes the account started, copied when the closure is asked
--    for (a row in private.account_closures goes to waiting).
-- 2. When the closure goes to erased, those codes and any the account still has in private.live_link_starts are
--    turned off as a stop does (match cleared, status stopped, rev moves on), so followers see the score has ended.
--    The players' stats from those matches are not touched here (account_erase already takes the account's own).
-- Keeping the account (kept) turns nothing off. A trigger error is a warning: closing an account never fails for it.
-- No function from before is replaced.

do $$
begin
  if to_regclass('private.account_closures') is null or to_regclass('private.live_link_starts') is null
     or to_regclass('public.live_matches') is null then
    raise exception 'account close scorecards: apply 20270111_account_close.sql and the live files first';
  end if;
end;
$$;

create table if not exists private.account_close_links (
  user_id uuid not null,
  code text not null,
  noted_at timestamptz not null default now(),
  primary key (user_id, code)
);
alter table private.account_close_links enable row level security;
revoke all on private.account_close_links from public, anon, authenticated;

create or replace function private.account_close_scorecards()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    if new.state = 'waiting' then
      insert into private.account_close_links (user_id, code)
      select new.user_id, l.code from private.live_link_starts l where l.user_id = new.user_id
      on conflict do nothing;
    elsif new.state = 'erased' and (tg_op = 'INSERT' or old.state is distinct from 'erased') then
      update public.live_matches m
         set match = null, status = 'stopped', rev = m.rev + 1, updated_at = now()
       where m.status in ('live', 'done')
         and m.code in (select c.code from private.account_close_links c where c.user_id = new.user_id
                        union
                        select l.code from private.live_link_starts l where l.user_id = new.user_id);
    end if;
  exception when others then
    raise warning 'account close scorecards: % not handled: %', new.user_id, sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function private.account_close_scorecards() from public, anon, authenticated;

create or replace trigger account_close_scorecards after insert or update of state on private.account_closures
  for each row execute function private.account_close_scorecards();

-- Accounts already waiting to close when this file runs: their links are noted now.
insert into private.account_close_links (user_id, code)
select l.user_id, l.code from private.live_link_starts l
  join private.account_closures c on c.user_id = l.user_id and c.state = 'waiting'
on conflict do nothing;
