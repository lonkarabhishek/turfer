import type { NextResponse } from "next/server";
import { accountError, accountReply, caller } from "./route";
import { accountRpcIfThere, createAccountLimiter, readSmallJson, resolveAccount } from "./server";

/**
 * Blocking and reporting another player (20270112_user_blocks.sql), as the
 * verified caller, for the app and the website alike:
 *   GET    /api/account/blocks                          -> { blocks: [{ id, name, photo, u, at }] }
 *   POST   /api/account/blocks  { id | username }       -> { id, blocked: true }
 *   DELETE /api/account/blocks  { id | username }       -> { id, blocked: false }
 *   POST   /api/account/report  { id | username, reason, note?, context?, block? } -> { ok: true, blocked }
 * reason: abuse | spam | fake | unsafe | other; note up to 300 characters;
 * context: profile | request | game | tag | other.
 * Refusals: 400 bad, 404 missing (nobody by that id or username), 409
 * not_allowed with reason self, 429 limit (200 blocks, 10 reports a day),
 * 503 unavailable (also before the database file is applied: { ready: false }).
 * Relative imports only (npm run test:account).
 */

const allowRead = createAccountLimiter(60);
const allowWrite = createAccountLimiter(20);

export const REPORT_REASONS = ["abuse", "spam", "fake", "unsafe", "other"] as const;
export const REPORT_CONTEXTS = ["profile", "request", "game", "tag", "other"] as const;
const USERNAME = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (x: unknown): x is string => typeof x === "string" && UUID.test(x);

async function who(req: Request, allow: (req: Request) => boolean): Promise<{ userId: string } | { reply: NextResponse }> {
  const c = await caller(req, allow);
  if ("reply" in c) return c;
  const r = await resolveAccount(c.id);
  if ("unavailable" in r) return { reply: accountError("unavailable") };
  if ("r" in r) return { reply: accountError(r.r === "new" || r.r === "name" ? "new" : "unavailable") };
  return { userId: r.ok.id };
}

/** Whom a body names: an account id or a username, exactly one. */
export function targetOf(body: Record<string, unknown> | null): { id: string | null; username: string | null } | null {
  if (!body) return null;
  const id = typeof body.id === "string" && isUuid(body.id) ? body.id.toLowerCase() : null;
  const username = typeof body.username === "string" && USERNAME.test(body.username.replace(/^@/, "")) ? body.username.replace(/^@/, "").toLowerCase() : null;
  if ((id === null) === (username === null)) return null;
  return { id, username };
}

/** A report's fields, checked as the database checks them; null for anything else. */
export function reportOf(body: Record<string, unknown> | null): { reason: string; note: string | null; context: string | null; block: boolean } | null {
  if (!body) return null;
  const reason = body.reason;
  if (typeof reason !== "string" || !(REPORT_REASONS as readonly string[]).includes(reason)) return null;
  const rawNote = body.note === undefined || body.note === null ? "" : body.note;
  if (typeof rawNote !== "string") return null;
  const note = rawNote.replace(/\s+/g, " ").trim();
  if (note.length > 300) return null;
  const context = body.context === undefined || body.context === null ? null : body.context;
  if (context !== null && (typeof context !== "string" || !(REPORT_CONTEXTS as readonly string[]).includes(context))) return null;
  if (body.block !== undefined && typeof body.block !== "boolean") return null;
  return { reason, note: note || null, context: context as string | null, block: body.block === true };
}

function refused(r: unknown): NextResponse {
  switch (r) {
    case "missing":
      return accountReply({ missing: true }, "bad");
    case "self":
      return accountReply({ reason: "self" }, "not_allowed");
    case "limit":
      return accountError("limit");
    default:
      return accountError("bad");
  }
}

export async function getBlocks(req: Request): Promise<NextResponse> {
  const w = await who(req, allowRead);
  if ("reply" in w) return w.reply;
  const res = await accountRpcIfThere("user_blocks_mine", { p_user_id: w.userId });
  if ("missing" in res) return accountReply({ ready: false }, "unavailable");
  if ("unavailable" in res) return accountError("unavailable");
  if (res.data.r !== "ok") return refused(res.data.r);
  return accountReply({ blocks: Array.isArray(res.data.blocks) ? res.data.blocks : [] });
}

export async function setBlock(req: Request, on: boolean): Promise<NextResponse> {
  const w = await who(req, allowWrite);
  if ("reply" in w) return w.reply;
  const t = targetOf(await readSmallJson(req, 500));
  if (!t) return accountError("bad");
  const res = await accountRpcIfThere("user_block_set", { p_user_id: w.userId, p_target: t.id, p_username: t.username, p_on: on });
  if ("missing" in res) return accountReply({ ready: false }, "unavailable");
  if ("unavailable" in res) return accountError("unavailable");
  if (res.data.r !== "ok") return refused(res.data.r);
  return accountReply({ id: res.data.id, blocked: res.data.blocked === true });
}

export async function postReport(req: Request): Promise<NextResponse> {
  const w = await who(req, allowWrite);
  if ("reply" in w) return w.reply;
  const body = await readSmallJson(req, 2_000);
  const t = targetOf(body);
  const r = reportOf(body);
  if (!t || !r) return accountError("bad");
  const res = await accountRpcIfThere("user_report_add", {
    p_user_id: w.userId,
    p_target: t.id,
    p_username: t.username,
    p_reason: r.reason,
    p_note: r.note,
    p_context: r.context,
    p_block: r.block,
  });
  if ("missing" in res) return accountReply({ ready: false }, "unavailable");
  if ("unavailable" in res) return accountError("unavailable");
  if (res.data.r !== "ok") return refused(res.data.r);
  return accountReply({ ok: true, blocked: res.data.blocked === true });
}
