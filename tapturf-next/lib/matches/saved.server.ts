import { accountRpcIfThere } from "../account/server";
import { windowCounter } from "../limits";
import { SAVED_LIST_MAX, SAVED_MAX, playerStats, toSavedMatches, type SaveResult, type SavedResponse } from "./saved";
import { savedCardOf } from "./savedCard";

/**
 * Server side of the match history kept with an account
 * (lib/matches/saved.ts; private.saved_matches,
 * supabase/migrations/20261205_saved_matches.sql): always for the caller
 * whose sign-in the route verified, never an account the browser names.
 * Never throws.
 */

/** A database without the functions (before the migration) is asked again only after this long, per instance. */
const MISSING_FOR_MS = 60_000;
let missingUntil = 0;

/** Saves per account in 10 minutes, per instance: a phone's whole backlog (25 a tool) and then some. */
const saves = windowCounter(80, 10 * 60_000, Date.now);

/**
 * Keep one finished match with the account: the compact scorecard the
 * server builds from the match the browser sent (savedCardOf), never the
 * match itself.
 */
export async function saveMatchFor(userId: string, raw: unknown, now = Date.now()): Promise<SaveResult> {
  if (now < missingUntil) return "off";
  if (!saves(userId)) return "slow";
  const built = savedCardOf(raw);
  if (!built) return "bad";
  if (built.status !== "done") return "not_finished";
  const res = await accountRpcIfThere("match_save", {
    p_user_id: userId,
    p_match_id: built.id,
    p_tool: built.tool,
    p_status: built.status,
    p_played_at: new Date(Math.min(built.playedAt, now)).toISOString(),
    p_card: built.card,
  });
  if ("missing" in res) {
    missingUntil = now + MISSING_FOR_MS;
    return "off";
  }
  if ("unavailable" in res) return "unavailable";
  const r = res.data.r;
  return r === "ok" || r === "full" || r === "removed" || r === "bad" ? r : "unavailable";
}

/** The account's history (the newest SAVED_LIST_MAX with their scorecards), how many are kept in all, and the players' numbers across every one kept. */
export async function savedMatchesFor(userId: string, now = Date.now()): Promise<SavedResponse> {
  const none: SavedResponse = { list: null, total: 0, stats: [] };
  if (now < missingUntil) return none;
  const res = await accountRpcIfThere("matches_saved", { p_user_id: userId, p_limit: SAVED_MAX });
  if ("missing" in res) {
    missingUntil = now + MISSING_FOR_MS;
    return none;
  }
  if ("unavailable" in res || res.data.r !== "ok") return none;
  const all = toSavedMatches(res.data.list);
  const total = typeof res.data.total === "number" && Number.isInteger(res.data.total) ? Math.max(res.data.total, all.length) : all.length;
  return { list: all.slice(0, SAVED_LIST_MAX), total, stats: playerStats(all) };
}

/** Take one match off the account's history. gone: there was none kept. */
export async function removeSavedFor(userId: string, id: string): Promise<"ok" | "gone" | "off" | "unavailable"> {
  if (!/^[A-Za-z0-9]{1,24}$/.test(id)) return "gone";
  const res = await accountRpcIfThere("match_saved_remove", { p_user_id: userId, p_match_id: id });
  if ("missing" in res) return "off";
  if ("unavailable" in res) return "unavailable";
  return res.data.r === "ok" ? "ok" : res.data.r === "gone" || res.data.r === "bad" ? "gone" : "unavailable";
}
