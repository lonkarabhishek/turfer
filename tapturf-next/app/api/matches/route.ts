import { NextResponse } from "next/server";
import { PRIVATE_HEADERS } from "@/lib/account/server";
import { liveSigner, readLiveBody } from "@/lib/live/server";
import { LIVE_MAX_BODY_BYTES } from "@/lib/live/types";
import { removeSavedFor, saveMatchFor, savedMatchesFor } from "@/lib/matches/saved.server";
import type { SaveResult } from "@/lib/matches/saved";

// Match history kept with an account (lib/matches/saved.ts). Signing in is
// optional: the scorers work without it, and nothing here is asked of a
// guest. For the signed-in caller alone (Authorization: Bearer, as every
// account route; the server works out the account, the browser never names
// one): private, never stored by a cache.
//   GET    -> { list, total, stats }: the newest kept matches with their
//             scorecards, how many are kept, and each named player's
//             numbers across all of them. list null: it can't be read
//             right now (before 20261205_saved_matches.sql too).
//   POST   { match } -> { r }: keep one finished match. The server builds
//             the compact scorecard from the match with the scorer's own
//             engine and keeps only that, never the ball by ball match.
//   DELETE ?id= -> { r }: take one match off the history.

const STATUS: Record<SaveResult | "gone", number> = { ok: 200, login: 401, off: 503, full: 409, removed: 409, not_finished: 409, bad: 400, slow: 429, unavailable: 503, gone: 404 };
const reply = (r: SaveResult | "gone") => NextResponse.json({ r }, { status: STATUS[r], headers: PRIVATE_HEADERS });

async function who(req: Request): Promise<{ userId: string } | { reply: NextResponse }> {
  const signer = await liveSigner(req);
  if ("unavailable" in signer) return { reply: reply("unavailable") };
  if (!("ok" in signer)) return { reply: reply("login") };
  return { userId: signer.ok.userId };
}

export async function GET(req: Request) {
  const me = await who(req);
  if ("reply" in me) return me.reply;
  return NextResponse.json(await savedMatchesFor(me.userId), { headers: PRIVATE_HEADERS });
}

export async function POST(req: Request) {
  const me = await who(req);
  if ("reply" in me) return me.reply;
  const read = await readLiveBody(req, LIVE_MAX_BODY_BYTES);
  if ("error" in read) return reply("bad");
  const match = (read.body as { match?: unknown } | null)?.match;
  return reply(await saveMatchFor(me.userId, match));
}

export async function DELETE(req: Request) {
  const me = await who(req);
  if ("reply" in me) return me.reply;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  return reply(await removeSavedFor(me.userId, id));
}
