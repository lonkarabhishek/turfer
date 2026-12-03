import { unstable_cache } from "next/cache";
import { accountRpcIfThere } from "../account/server";
import { parseTotal, type TossTotal } from "./tossTotal";

/**
 * The toss total, read for everyone at once (lib/tools/tossTotal.ts;
 * public.toss_total, 20261214_toss_total.sql): one shared copy in Next's
 * data cache, so the database is read at most once a minute however many
 * people have the Cricket Toss page open. Before the migration the function
 * is missing: asked again after a minute per instance, and the page shows
 * nothing. A read that failed is thrown, never kept as a number.
 */

export const TOSS_TOTAL_FRESH_S = 60;

class TotalOff extends Error {}
let offUntil = 0;

const cached = unstable_cache(
  async (): Promise<TossTotal> => {
    const res = await accountRpcIfThere("toss_total", {});
    if ("missing" in res) {
      offUntil = Date.now() + 60_000;
      throw new TotalOff();
    }
    const total = "data" in res && res.data.r === "ok" ? parseTotal(res.data) : null;
    if (!total) throw new Error("toss total read failed");
    return total;
  },
  ["toss-total-v1"],
  { revalidate: TOSS_TOTAL_FRESH_S },
);

/** The total, or null before the migration. Throws when the read failed. */
export async function tossTotalNow(): Promise<TossTotal | null> {
  if (Date.now() < offUntil) return null;
  try {
    return await cached();
  } catch (e) {
    if (e instanceof TotalOff) return null;
    throw e;
  }
}
