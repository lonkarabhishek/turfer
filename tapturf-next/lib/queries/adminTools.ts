import { cache } from "react";
import { toTossFunnel, type TossFunnel } from "@/lib/tools/funnel";
import { pageRows, toTossPage, type PageRow } from "@/lib/tools/tossPageStats";
import { ownerRead } from "@/lib/admin/db";
import { readAllPages, rowsOf, type Reason, type Section } from "@/lib/admin/section";
import { toAdminLiveLink, toLiveViews, withViews, type AdminLiveLink, type LiveViews } from "@/lib/admin/live";
import { summarizeToolUsage, type CountedTool, type LiveRow, type ToolUsage, type UseRow } from "@/lib/tools/usage";
import type { ToolActivityRow, ToolCountRow, ToolUserRow, WhoFilter } from "@/lib/tools/users";
import { liveStatusAt } from "@/lib/live/types";
import { WEEKS_SHOWN, toToolWeeks, type ToolWeek, type ToolWeekRow } from "@/lib/tools/weeks";

export type { ToolUsage };

export type ToolUsersResult =
  | { ok: true; rows: ToolUserRow[]; counts: ToolCountRow[]; activity: ToolActivityRow[] }
  | { ok: false; reason: Reason };

/**
 * Who used the free tools and what they used (logged from 27 Oct 2026,
 * supabase/migrations/20261027_tool_users.sql), for /admin/tools, in three
 * bounded reads at once: the newest people (at most `people`, one row
 * each with their tools; for one tool and signed in or guests when asked,
 * admin_tool_users), how many people and uses each tool has
 * (admin_tool_counts, for the filters and totals), and the latest uses
 * (admin_tool_activity). Site owner only, with the visitor's own session
 * and Firebase token. Says why when it can't read; never throws.
 */
export async function getToolUsers(tool: CountedTool | null, who: WhoFilter, people = 300, recent = 100): Promise<ToolUsersResult> {
  const p_who = who === "all" ? null : who;
  const [users, counts, activity] = await Promise.all([
    ownerRead("admin_tool_users", async ({ supabase, token }, signal) =>
      rowsOf<ToolUserRow>(await supabase.rpc("admin_tool_users", { p_firebase_token: token, p_tool: tool, p_who, p_limit: people }).abortSignal(signal), "admin_tool_users"),
    ),
    ownerRead("admin_tool_counts", async ({ supabase, token }, signal) =>
      rowsOf<ToolCountRow>(await supabase.rpc("admin_tool_counts", { p_firebase_token: token, p_who }).abortSignal(signal), "admin_tool_counts"),
    ),
    ownerRead("admin_tool_activity", async ({ supabase, token }, signal) =>
      rowsOf<ToolActivityRow>(await supabase.rpc("admin_tool_activity", { p_firebase_token: token, p_tool: tool, p_who, p_limit: recent }).abortSignal(signal), "admin_tool_activity"),
    ),
  ]);
  if (!users.ok) return users;
  if (!counts.ok) return counts;
  if (!activity.ok) return activity;
  return { ok: true, rows: users.data, counts: counts.data, activity: activity.data };
}

/**
 * Weekly returning tool users (lib/tools/weeks.ts): for each of the last
 * 12 India weeks, how many people used a free tool and how many of them
 * had also used one the week before, through admin_tool_weeks() (site
 * owner only, 20261204_tool_weeks.sql; counts only). null when it can't be
 * read, before that file is applied too: the page then shows no weekly
 * table and is otherwise as it was. Never throws.
 */
export const getToolWeeks = cache(async (): Promise<ToolWeek[] | null> => {
  const s = await ownerRead("admin_tool_weeks", async ({ supabase, token }, signal) =>
    rowsOf<ToolWeekRow>(await supabase.rpc("admin_tool_weeks", { p_firebase_token: token, p_weeks: WEEKS_SHOWN }).abortSignal(signal), "admin_tool_weeks"),
  );
  return s.ok ? toToolWeeks(s.data) : null;
});

/**
 * What people did after a Cricket Toss (lib/tools/funnel.ts): each step's count for the last 30 India days, through
 * admin_toss_funnel() (the site owner only, 20261209_toss_funnel.sql; counts only). null when it can't be read, before
 * that file is applied too: the page then shows no funnel table and is otherwise as it was. Never throws.
 */
export const getTossFunnel = cache(async (): Promise<TossFunnel | null> => {
  const s = await ownerRead("admin_toss_funnel", async ({ supabase, token }, signal) => {
    const { data, error } = await supabase.rpc("admin_toss_funnel", { p_firebase_token: token, p_days: 30 }).abortSignal(signal);
    if (error) throw error;
    return data as unknown;
  });
  return s.ok ? toTossFunnel(s.data) : null;
});

/**
 * The Cricket Toss page day by day for the last 60 India days (20261213_toss_page.sql: opened, a first toss
 * finished, an ad asked for), with the toss funnel's counts for the same days beside them (shared, another
 * tool or the scorer opened). Null when the page's counts can't be read (before that file is applied too):
 * the admin then shows no such table. The funnel's side is zeros when only it can't be read. Never throws.
 */
export const getTossPage = cache(async (): Promise<PageRow[] | null> => {
  const [page, funnel] = await Promise.all([
    ownerRead("admin_toss_page", async ({ supabase, token }, signal) => {
      const { data, error } = await supabase.rpc("admin_toss_page", { p_firebase_token: token, p_days: 60 }).abortSignal(signal);
      if (error) throw error;
      return data as unknown;
    }),
    ownerRead("admin_toss_funnel_60", async ({ supabase, token }, signal) => {
      const { data, error } = await supabase.rpc("admin_toss_funnel", { p_firebase_token: token, p_days: 60 }).abortSignal(signal);
      if (error) throw error;
      return data as unknown;
    }),
  ]);
  const p = page.ok ? toTossPage(page.data) : null;
  if (!p) return null;
  return pageRows(p, funnel.ok ? (toTossFunnel(funnel.data)?.daily ?? null) : null);
});

/**
 * How much the free tools are used, for the admin: live scoreboard links
 * (public.live_matches, by day and status) and the counted uses of every
 * tool (private.tool_uses, counted since 26 Oct 2026). Through
 * admin_live_matches() and admin_tool_uses(), which answer only the site
 * owner, with the visitor's own session and Firebase token. A part that
 * can't be read is null; never throws.
 */

export const getToolUsage = cache(async (): Promise<ToolUsage> => {
  const read = async <T,>(fn: string): Promise<T[] | null> => {
    const s = await ownerRead(fn, ({ supabase, token }, signal) =>
      readAllPages<T>((from, to) => supabase.rpc(fn, { p_firebase_token: token }).range(from, to).abortSignal(signal), fn),
    );
    return s.ok ? s.data : null;
  };
  const [liveRows, useRows] = await Promise.all([read<LiveRow>("admin_live_matches"), read<UseRow>("admin_tool_uses")]);
  return summarizeToolUsage(liveRows, useRows);
});

export type { AdminLiveLink };

export const LIVE_FILTERS = {
  all: "All links",
  live: "Live now",
  closed: "Closed (idle)",
  done: "Finished",
  stopped: "Stopped or expired",
} as const;
export type LiveFilter = keyof typeof LIVE_FILTERS;

/**
 * A link's status as the admin shows it (liveStatusAt): a live one with no
 * update for 2 hours is "closed", not live, though the database still says
 * live (20261029_live_idle_close.sql works it out the same way).
 */
export function adminLiveStatus(l: Pick<AdminLiveLink, "status" | "updated_at">, now: number): string {
  return liveStatusAt(l.status, Date.parse(l.updated_at), now);
}

/**
 * Live links newest first, with who started each (admin_live_links2,
 * owner only), every one or the first `limit`, leaving out links with
 * fewer than `minWrites` writes. Before 20261029_live_link_starts.sql is
 * applied that read is not there: the links come from admin_live_links,
 * every starter "Not recorded", filtered here from a few more rows.
 */
async function readLiveLinks(limit: number | null, minWrites = 0): Promise<Section<AdminLiveLink[]>> {
  const read = (fn: string, args: Record<string, unknown>, n: number | null) =>
    ownerRead(fn, async ({ supabase, token }, signal): Promise<Record<string, unknown>[]> =>
      n === null
        ? readAllPages<Record<string, unknown>>((from, to) => supabase.rpc(fn, { p_firebase_token: token, ...args }).range(from, to).abortSignal(signal), fn)
        : rowsOf<Record<string, unknown>>(await supabase.rpc(fn, { p_firebase_token: token, ...args }).range(0, n - 1).abortSignal(signal), fn),
    );
  let s = await read("admin_live_links2", minWrites ? { p_min_writes: minWrites } : {}, limit);
  if (!s.ok && s.reason === "not_set_up") s = await read("admin_live_links", {}, limit === null || !minWrites ? limit : limit + 20);
  if (!s.ok) return s;
  const links = s.data.map(toAdminLiveLink).filter((l) => l.writes >= minWrites);
  return { ok: true, data: limit === null ? links : links.slice(0, limit) };
}

/**
 * How many times each live link was viewed, by code (admin_live_views,
 * owner only, 20261101_live_views.sql), kept after the hourly job clears a
 * match. null when it can't be read, before that file is applied too: the
 * list and the tile then show no views, never 0.
 */
export const getLiveViews = cache(async (): Promise<Map<string, LiveViews> | null> => {
  const s = await ownerRead("admin_live_views", ({ supabase, token }, signal) =>
    readAllPages<Record<string, unknown>>((from, to) => supabase.rpc("admin_live_views", { p_firebase_token: token }).range(from, to).abortSignal(signal), "admin_live_views"),
  );
  return s.ok ? toLiveViews(s.data) : null;
});

/** Every live scoreboard link, newest first, with its starter and views; or why it can't be read. */
export async function getAdminLiveLinks(filter: LiveFilter = "all", now = Date.now()): Promise<Section<AdminLiveLink[]>> {
  const [s, views] = await Promise.all([readLiveLinks(null), getLiveViews()]);
  if (!s.ok) return s;
  const links = withViews(s.data, views);
  if (filter === "all") return { ok: true, data: links };
  return { ok: true, data: links.filter((r) => (filter === "stopped" ? r.status === "stopped" || r.status === "expired" : adminLiveStatus(r, now) === filter)) };
}

/**
 * The newest live link that went live and who started it, for the admin
 * home (null: none yet). A stop marker (turned off before its first send,
 * no write, no starter) never stands in for it.
 */
export const getLatestLiveLink = cache(async (): Promise<Section<AdminLiveLink | null>> => {
  const s = await readLiveLinks(1, 1);
  return s.ok ? { ok: true, data: s.data[0] ?? null } : s;
});
