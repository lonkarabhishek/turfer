import { NextResponse } from "next/server";
import { PRIVATE_HEADERS, readSmallJson } from "@/lib/account/server";
import { isUuid } from "@/lib/games/payload";
import { liveSigner } from "@/lib/live/server";
import { squadChange, squadFor } from "@/lib/ready/invites.server";
import type { SquadResult } from "@/lib/ready/squads";

// The regulars of a repeat game (lib/ready/squads.ts), for the signed-in
// caller alone (Authorization: Bearer; the server works out the account).
//   GET  -> the host: { on, host: true, active, max, squad, can }; anyone
//           else: { on, host: false, mine }.
//   POST { add: ref } | { remove: ref } -> the host changes the regulars.
//   POST { leave: true }                -> a regular leaves, for good.

const STATUS: Record<SquadResult["r"], number> = { ok: 200, no: 409, many: 409, limit: 429, away: 409, closed: 409, gone: 404, not_host: 403, bad: 400, off: 503, unavailable: 503, login: 401, slow: 429 };
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: PRIVATE_HEADERS });

async function who(req: Request): Promise<{ userId: string } | { reply: NextResponse }> {
  const signer = await liveSigner(req);
  if ("unavailable" in signer) return { reply: reply({ r: "unavailable" }, 503) };
  if (!("ok" in signer)) return { reply: reply({ r: "login" }, 401) };
  return { userId: signer.ok.userId };
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await who(req);
  if ("reply" in me) return me.reply;
  const { id } = await ctx.params;
  if (!isUuid(id)) return reply({ error: "not_found" }, 404);
  const r = await squadFor(me.userId, id.toLowerCase());
  if ("error" in r) return reply(r, r.error === "not_found" ? 404 : r.error === "slow" ? 429 : 503);
  return reply(r);
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await who(req);
  if ("reply" in me) return me.reply;
  const { id } = await ctx.params;
  const body = await readSmallJson(req, 500);
  if (!isUuid(id) || !body) return reply({ r: "bad" }, 400);
  const r = await squadChange(me.userId, id.toLowerCase(), body);
  return reply(r, STATUS[r.r]);
}
