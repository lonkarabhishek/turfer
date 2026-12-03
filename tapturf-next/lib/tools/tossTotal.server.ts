import { accountRpcIfThere } from "../account/server";
import { parseTotal, type TossTotal } from "./tossTotal";

/**
 * The toss total, read for everyone at once (lib/tools/tossTotal.ts;
 * public.toss_total, 20261214_toss_total.sql). One copy per server
 * instance, kept TOSS_TOTAL_FRESH_S seconds and then read again (never
 * served stale), in front of which the CDN keeps the route's answer the
 * same few seconds: so a toss shows for everyone within about half a
 * minute, and the database is read a few times a minute at most however
 * many people have the Cricket Toss page open. Before the migration the
 * function is missing: asked again after a minute per instance, and the
 * page shows nothing. A read that failed is thrown, never kept as a number.
 */

export const TOSS_TOTAL_FRESH_S = 10;

let kept: { total: TossTotal; at: number } | null = null;
let asking: Promise<TossTotal | null> | null = null;
let offUntil = 0;

async function read(now: number): Promise<TossTotal | null> {
  const res = await accountRpcIfThere("toss_total", {});
  if ("missing" in res) {
    offUntil = now + 60_000;
    return null;
  }
  const total = "data" in res && res.data.r === "ok" ? parseTotal(res.data) : null;
  if (!total) throw new Error("toss total read failed");
  kept = { total, at: now };
  return total;
}

/** The total, or null before the migration. Throws when the read failed. Requests that arrive together share one read. */
export async function tossTotalNow(now = Date.now()): Promise<TossTotal | null> {
  if (now < offUntil) return null;
  if (kept && now - kept.at < TOSS_TOTAL_FRESH_S * 1000) return kept.total;
  if (!asking) {
    asking = read(now).finally(() => {
      asking = null;
    });
  }
  return asking;
}
