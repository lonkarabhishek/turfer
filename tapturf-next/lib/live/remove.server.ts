import { accountRpcIfThere } from "../account/server";
import { toMine, toStopped, type LiveMineResponse } from "./remove";

/**
 * Server side of deleting a live scorecard as the account that started
 * it (lib/live/remove.ts): public.live_match_stop_mine
 * (supabase/migrations/20270106_live_stop_mine.sql), called with the
 * account key for the verified caller, never an account the browser
 * named. Only GET and DELETE /api/live/<code>/mine call these.
 */

/** Before the migration the function is not there: asked again only after a minute per instance. */
let missingUntil = 0;
const MISSING_FOR_MS = 60_000;

async function ask(code: string, userId: string, apply: boolean): Promise<Record<string, unknown> | "off" | "unavailable"> {
  if (Date.now() < missingUntil) return "off";
  const res = await accountRpcIfThere("live_match_stop_mine", { p_code: code, p_user_id: userId, p_apply: apply });
  if ("missing" in res) {
    missingUntil = Date.now() + MISSING_FOR_MS;
    return "off";
  }
  return "unavailable" in res ? "unavailable" : res.data;
}

/** Is this scorecard the caller's, and is there a score to take away? null: could not be asked. */
export async function liveMine(code: string, userId: string): Promise<LiveMineResponse | null> {
  const data = await ask(code, userId, false);
  if (data === "off") return { mine: false, can: false, off: true };
  return data === "unavailable" ? null : toMine(data);
}

/** Turn the caller's own link off. remove_off: the database has no such function yet. */
export async function stopLiveMine(code: string, userId: string): Promise<"ok" | "gone" | "forbidden" | "remove_off" | "unavailable"> {
  const data = await ask(code, userId, true);
  if (data === "off") return "remove_off";
  return data === "unavailable" ? "unavailable" : (toStopped(data) ?? "unavailable");
}
