import { accountRpcIfThere } from "../account/server";
import { derive } from "../cricket/scoring";
import { isLiveBoard, sanitizeLive } from "../live/match";
import { liveWriteClient, liveWriteKey } from "../live/server";
import { profileOwner } from "../profile/server";
import { careerOf, hasCareer, readStatRows, type Career, type StatRow } from "./career";
import { statLines } from "./lines";

/**
 * Server side of a player's cricket stats (lib/stats/career.ts says what
 * counts; 20261229_player_stats.sql keeps the lines). Before that file is
 * applied every function here finds no database function, keeps nothing
 * and answers "not there", and no page shows stats. Never throws.
 */

const missingFn = (code: string | undefined) => code === "PGRST202" || code === "42883";

/** A database without player_stats_put is said once, then left alone 10 minutes per instance. */
let putOffUntil = 0;

/**
 * After the live scorecard route took a write of a finished cricket
 * match: what it gave each tagged player, kept (or written over, when the
 * match was sent before). Sent for every finished match, tagged players
 * or none, so a match whose last tag was taken off stops counting. Run
 * it after the reply.
 */
export async function recordPlayerStats(liveCode: string, match: unknown, rev: number): Promise<void> {
  const key = liveWriteKey();
  if (!key || Date.now() < putOffUntil) return;
  try {
    const m = sanitizeLive(match);
    if (!m || isLiveBoard(m)) return;
    const view = derive(m);
    if (view.status !== "done") return;
    const { data, error } = await liveWriteClient().rpc("player_stats_put", { p_key: key, p_code: liveCode, p_match: m.id, p_rev: rev, p_lines: statLines(view) });
    if (error) {
      if (missingFn(error.code)) putOffUntil = Date.now() + 10 * 60_000;
      else console.warn("stats: put failed", liveCode, error.code, error.message);
      return;
    }
    const r = (data ?? {}) as { r?: unknown };
    // gone and stale are ordinary: the link moved on between the write and this call.
    if (r.r !== "ok" && r.r !== "gone" && r.r !== "stale") console.warn("stats: unexpected put answer", liveCode, data);
  } catch (e) {
    console.warn("stats: put threw", liveCode, e);
  }
}

/** A database without player_stats_of is asked again only after a minute, per instance. */
const READ_MISSING_WAIT_MS = 60_000;
let readOffUntil = 0;

/**
 * One account's own lines, the newest first, the ones they took out
 * among them (marked). null: not available (before the file, or the read
 * failed).
 */
export async function readStatRowsOf(userId: string): Promise<StatRow[] | null> {
  if (Date.now() < readOffUntil) return null;
  const r = await accountRpcIfThere("player_stats_of", { p_user_id: userId });
  if ("missing" in r) {
    readOffUntil = Date.now() + READ_MISSING_WAIT_MS;
    return null;
  }
  if (!("data" in r) || r.data.r !== "ok") return null;
  return readStatRows(r.data.rows);
}

export type HideResult = "ok" | "none" | "bad" | "unavailable";

/** The player takes one match out of their own stats, or counts it again. */
export async function hideStatRow(userId: string, code: string, match: string, hide: boolean): Promise<HideResult> {
  const r = await accountRpcIfThere("player_stat_hide", { p_user_id: userId, p_code: code, p_match: match, p_hide: hide });
  if (!("data" in r)) return "unavailable";
  return r.data.r === "ok" || r.data.r === "none" || r.data.r === "bad" ? r.data.r : "unavailable";
}

/**
 * The totals on a public profile (/u/<username>): only for a username
 * whose profile is public now, never a match they took out, and totals
 * alone (no match, side or day leaves here). null: nothing to show, or
 * it could not be read; the profile then shows without them.
 */
export async function loadPublicCareer(username: string): Promise<Career | null> {
  try {
    if (Date.now() < readOffUntil) return null;
    const owner = await profileOwner(username);
    if (!("ok" in owner) || !owner.ok) return null;
    const rows = await readStatRowsOf(owner.ok);
    if (!rows) return null;
    const career = careerOf(rows);
    return hasCareer(career) ? career : null;
  } catch (e) {
    console.warn("stats: public career read failed", e);
    return null;
  }
}
