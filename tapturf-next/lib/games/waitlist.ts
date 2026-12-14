import type { NextResponse } from "next/server";
import { accountError, accountReply, caller } from "../account/route";
import { accountRpcIfThere, createAccountLimiter, resolveAccount } from "../account/server";
import { isUuid } from "./payload";

/**
 * A full game's waitlist (20270113_game_waitlist.sql), as the verified caller:
 *   GET    /api/games/<id>/waitlist  -> { mine: "waiting" | "told" | null, place, waiting }
 *   POST   /api/games/<id>/waitlist  -> the same, after joining the line
 *   DELETE /api/games/<id>/waitlist  -> the same, after leaving it
 * Refusals (409 not_allowed with a reason): own, closed, joined, pending (a request already waits), open (the
 * game has a spot: ask to join instead), blocked, long (50 waiting). 404 gone. Before the database file:
 * 503 with { ready: false }. Being told a spot opened is not a place in the game: the player then asks to join
 * as always, and the host says yes or no.
 */

const allowRead = createAccountLimiter(60);
const allowWrite = createAccountLimiter(20);

export type WaitlistState = { mine: "waiting" | "told" | null; place: number; waiting: number };

export function waitlistOf(d: Record<string, unknown>): WaitlistState {
  const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? Math.floor(x) : 0);
  return { mine: d.mine === "waiting" || d.mine === "told" ? d.mine : null, place: n(d.place), waiting: n(d.waiting) };
}

const REFUSED = new Set(["own", "closed", "joined", "pending", "open", "blocked", "long"]);

async function run(req: Request, gameId: string, fn: string, allow: (req: Request) => boolean): Promise<NextResponse> {
  const c = await caller(req, allow);
  if ("reply" in c) return c.reply;
  const r = await resolveAccount(c.id);
  if ("unavailable" in r) return accountError("unavailable");
  if ("r" in r) return accountError(r.r === "new" || r.r === "name" ? "new" : "unavailable");
  if (!isUuid(gameId)) return accountError("bad");
  const res = await accountRpcIfThere(fn, { p_user_id: r.ok.id, p_game_id: gameId.toLowerCase() });
  if ("missing" in res) return accountReply({ ready: false }, "unavailable");
  if ("unavailable" in res) return accountError("unavailable");
  const d = res.data;
  if (d.r === "ok") return accountReply(waitlistOf(d));
  if (d.r === "gone") return accountReply({ reason: "gone" }, "bad");
  if (typeof d.r === "string" && REFUSED.has(d.r)) return accountReply({ reason: d.r }, "not_allowed");
  return accountError("bad");
}

export const getWaitlist = (req: Request, gameId: string) => run(req, gameId, "game_waitlist_state", allowRead);
export const joinWaitlist = (req: Request, gameId: string) => run(req, gameId, "game_waitlist_join", allowWrite);
export const leaveWaitlist = (req: Request, gameId: string) => run(req, gameId, "game_waitlist_leave", allowWrite);
