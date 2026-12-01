import { NextResponse } from "next/server";
import { PRIVATE_HEADERS, readSmallJson } from "@/lib/account/server";
import { liveSigner } from "@/lib/live/server";
import { readyMineFor, readyOffFor, readySetFor } from "@/lib/ready/server";
import type { ReadySetResponse } from "@/lib/ready/ready";

// Ready to Play, for the signed-in caller alone (lib/ready/ready.ts;
// Authorization: Bearer, as every account route; the server works out the
// account, the browser never names one). Private, never stored by a cache.
//   GET    -> { ready, last, on }: what they set, while it still counts;
//             on false: the database has no Ready to Play yet.
//   POST   { city, sports, areas, from, to, bands } -> { r, ready? , field? }
//   DELETE -> { r }: no longer ready.

const STATUS: Record<ReadySetResponse["r"], number> = { ok: 200, bad: 400, limit: 429, off: 503, unavailable: 503, login: 401 };

async function who(req: Request): Promise<{ userId: string } | { reply: NextResponse }> {
  const signer = await liveSigner(req);
  if ("unavailable" in signer) return { reply: NextResponse.json({ r: "unavailable" }, { status: 503, headers: PRIVATE_HEADERS }) };
  if (!("ok" in signer)) return { reply: NextResponse.json({ r: "login" }, { status: 401, headers: PRIVATE_HEADERS }) };
  return { userId: signer.ok.userId };
}

export async function GET(req: Request) {
  const me = await who(req);
  if ("reply" in me) return me.reply;
  return NextResponse.json(await readyMineFor(me.userId), { headers: PRIVATE_HEADERS });
}

export async function POST(req: Request) {
  const me = await who(req);
  if ("reply" in me) return me.reply;
  const body = await readSmallJson(req);
  const answer: ReadySetResponse = body ? await readySetFor(me.userId, body) : { r: "bad" };
  return NextResponse.json(answer, { status: STATUS[answer.r], headers: PRIVATE_HEADERS });
}

export async function DELETE(req: Request) {
  const me = await who(req);
  if ("reply" in me) return me.reply;
  const r = await readyOffFor(me.userId);
  return NextResponse.json({ r }, { status: r === "ok" ? 200 : 503, headers: PRIVATE_HEADERS });
}
