import type { NextResponse } from "next/server";
import { accountError, accountReply, caller } from "./route";
import { accountRpcIfThere, createAccountLimiter, readSmallJson, resolveAccount } from "./server";

/**
 * The switch for the morning app reminder to mark the day's free hours (20270201_slot_push.sql; the site owner, 28 Dec
 * 2026: "for owners, send out daily notifications through app for them to add their slots availability"). For the
 * signed-in caller alone, as the other account routes. GET and PATCH /api/account/slot-push answer
 * { owner, on }: owner says whether the account runs a turf (only they see the switch). Before the file is applied the
 * functions are not there and the answer is { ready: false }, so the switch is simply not shown.
 */
export type SlotPushResponse = { ready: true; owner: boolean; on: boolean } | { ready: false };

const allowRead = createAccountLimiter(60);
const allowWrite = createAccountLimiter(20);

async function who(req: Request, allow: (req: Request) => boolean): Promise<{ userId: string } | { reply: NextResponse }> {
  const c = await caller(req, allow);
  if ("reply" in c) return c;
  const r = await resolveAccount(c.id);
  if ("unavailable" in r) return { reply: accountError("unavailable") };
  if ("r" in r) return { reply: accountError(r.r === "new" || r.r === "name" ? "new" : "unavailable") };
  return { userId: r.ok.id };
}

/** The function's answer as the route's, or null when it is not one. Pure. */
export function slotPushOf(data: unknown): SlotPushResponse | null {
  const d = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  if (!d || d.r !== "ok" || typeof d.owner !== "boolean" || typeof d.on !== "boolean") return null;
  return { ready: true, owner: d.owner, on: d.on };
}

async function answer(fn: string, args: Record<string, unknown>): Promise<NextResponse> {
  const res = await accountRpcIfThere(fn, args);
  if ("missing" in res) return accountReply({ ready: false } satisfies SlotPushResponse);
  if ("unavailable" in res) return accountError("unavailable");
  const out = slotPushOf(res.data);
  return out ? accountReply(out) : accountError("bad");
}

export async function getSlotPush(req: Request): Promise<NextResponse> {
  const w = await who(req, allowRead);
  if ("reply" in w) return w.reply;
  return answer("slot_push_pref", { p_user_id: w.userId });
}

/** PATCH { on: boolean }. */
export async function patchSlotPush(req: Request): Promise<NextResponse> {
  const w = await who(req, allowWrite);
  if ("reply" in w) return w.reply;
  const body = await readSmallJson(req, 200);
  if (!body || Object.keys(body).length !== 1 || typeof body.on !== "boolean") return accountError("bad");
  return answer("slot_push_pref_set", { p_user_id: w.userId, p_on: body.on });
}
