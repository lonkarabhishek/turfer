import { toDue, toEffects, type CloseEffects, type Closing } from "./close";
import { accountRpcIfThere } from "./server";

/**
 * The database side of deleting an account (lib/account/close.ts has the
 * rule; supabase/migrations/20270111_account_close.sql the functions).
 * Each call is a server-key function that takes the verified account's id.
 * A database without the file answers { off: true }: the routes say so
 * plainly and change nothing.
 */

type Off = { off: true };
type Unavailable = { unavailable: true };

export type CloseCheck =
  | { ok: { can: true; closing: Closing | null; effects: CloseEffects } }
  | { ok: { can: false } }
  | { r: "bad" }
  | Off
  | Unavailable;

export async function closeCheck(userId: string): Promise<CloseCheck> {
  const res = await accountRpcIfThere("account_close_check", { p_user_id: userId });
  if ("missing" in res) return { off: true };
  if ("unavailable" in res) return res;
  const d = res.data;
  if (d.r !== "ok") return d.r === "bad" ? { r: "bad" } : { unavailable: true };
  if (d.can !== true) return { ok: { can: false } };
  const due = d.state === "waiting" ? toDue(d.due) : null;
  return { ok: { can: true, closing: due ? { due } : null, effects: toEffects(d.plan) } };
}

export type CloseAsk = { ok: { due: string; calledOff: number } } | { r: "team" | "bad" } | Off | Unavailable;

export async function closeRequest(userId: string, via: "web" | "app"): Promise<CloseAsk> {
  const res = await accountRpcIfThere("account_close_request", { p_user_id: userId, p_via: via });
  if ("missing" in res) return { off: true };
  if ("unavailable" in res) return res;
  const d = res.data;
  if (d.r === "team" || d.r === "bad") return { r: d.r };
  const due = d.r === "ok" ? toDue(d.due) : null;
  if (!due) return { unavailable: true };
  forget(userId);
  return { ok: { due, calledOff: typeof d.off === "number" && d.off > 0 ? Math.floor(d.off) : 0 } };
}

export type CloseKeep = { ok: { was: boolean } } | { r: "bad" } | Off | Unavailable;

export async function closeKeep(userId: string): Promise<CloseKeep> {
  const res = await accountRpcIfThere("account_close_keep", { p_user_id: userId });
  if ("missing" in res) return { off: true };
  if ("unavailable" in res) return res;
  if (res.data.r !== "ok") return res.data.r === "bad" ? { r: "bad" } : { unavailable: true };
  forget(userId);
  return { ok: { was: res.data.was === true } };
}

/** Notes (fb: its id there) or clears (null) a phone sign-in record that could not be removed at Firebase. Never throws. */
export async function closeNote(userId: string, fb: string | null): Promise<void> {
  await accountRpcIfThere("account_close_note", { p_user_id: userId, p_fb: fb });
}

// ── Whether an account waits, for the profile read (GET and POST /api/account/me). ──
// Asked beside every profile read, so the usual answer ("no") is remembered for a minute per account on this
// instance, and a database without the function is not asked again for ten. A "yes" is never remembered: Keep
// shows at once everywhere. So an account that asks to be deleted on one instance can read "no" on another for
// up to a minute; the Keep screen then shows on the next read.
const NONE_MS = 60_000;
const OFF_MS = 10 * 60_000;
const MAX = 2_000;
const none = new Map<string, number>();
let offUntil = 0;

function forget(userId: string) {
  none.delete(userId);
}

/** For tests. */
export function resetClosingMemo() {
  none.clear();
  offUntil = 0;
}

export async function closingOf(userId: string, now: number = Date.now()): Promise<Closing | null> {
  if (now < offUntil) return null;
  const until = none.get(userId);
  if (until && now < until) return null;
  const res = await accountRpcIfThere("account_close_state", { p_user_id: userId });
  if ("missing" in res) {
    offUntil = now + OFF_MS;
    return null;
  }
  // Could not ask: say nothing this time, and ask again next time.
  if ("unavailable" in res) return null;
  const due = res.data.state === "waiting" ? toDue(res.data.due) : null;
  if (due) return { due };
  if (none.size >= MAX) none.clear();
  none.set(userId, now + NONE_MS);
  return null;
}
