import { NextResponse } from "next/server";
import { PRIVATE_HEADERS, readSmallJson } from "@/lib/account/server";
import { isUuid } from "@/lib/games/payload";
import { liveSigner } from "@/lib/live/server";
import { answerInviteFor, invitesFor, sendInviteFor } from "@/lib/ready/invites.server";
import type { AnswerResult, SendResult } from "@/lib/ready/invites";

// Invitations to a game (lib/ready/invites.ts), for the signed-in caller
// alone (Authorization: Bearer; the server works out the account). Private.
//   GET  -> the host: { on, host: true, open, why, spots, waiting, left,
//           ready, past, invites }: the players ready to play in the game's
//           city and sport, the people from their earlier games, and
//           everyone invited. Anyone else: { on, host: false, mine }: their
//           own invitation while it waits.
//   POST { kind: "ready" | "past", ref } -> the host invites one player.
//   POST { answer: "yes" | "no" }        -> the invited player's answer.

const SEND_STATUS: Record<SendResult["r"], number> = { ok: 200, no: 409, closed: 409, full: 409, away: 409, many: 429, limit: 429, slow: 429, off: 503, unavailable: 503, login: 401, bad: 400, not_host: 403, gone: 404 };
const ANSWER_STATUS: Record<AnswerResult["r"], number> = { ok: 200, full: 409, closed: 409, gone: 404, slow: 429, off: 503, unavailable: 503, login: 401, bad: 400 };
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
  const r = await invitesFor(me.userId, id.toLowerCase());
  if ("error" in r) return reply(r, r.error === "not_found" ? 404 : r.error === "slow" ? 429 : 503);
  return reply(r);
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await who(req);
  if ("reply" in me) return me.reply;
  const { id } = await ctx.params;
  const body = await readSmallJson(req, 500);
  if (!isUuid(id) || !body) return reply({ r: "bad" }, 400);
  if ("answer" in body) {
    const a = Object.keys(body).length === 1 ? await answerInviteFor(me.userId, id.toLowerCase(), body.answer) : ({ r: "bad" } as const);
    return reply(a, ANSWER_STATUS[a.r]);
  }
  const s = Object.keys(body).every((k) => k === "kind" || k === "ref") ? await sendInviteFor(me.userId, id.toLowerCase(), body.kind, body.ref) : ({ r: "bad" } as const);
  return reply(s, SEND_STATUS[s.r]);
}
