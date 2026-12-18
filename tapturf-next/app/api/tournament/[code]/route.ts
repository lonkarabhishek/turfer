import { abuseInValue, abuseResponse } from "@/lib/moderation/refuse";
import { NextResponse } from "next/server";
import { verifyLiveCode } from "@/lib/live/codes";
import { liveIpHash, readLiveBody } from "@/lib/live/server";
import { verifyTournamentCode } from "@/lib/tournament/codes";
import { readOp } from "@/lib/tournament/payload";
import { createTournamentLimiter, storedSettings, tournamentKey, tournamentStatus, tournamentView, updateTournament } from "@/lib/tournament/server";
import { fitsRoom, keepSquads } from "@/lib/tournament/squads";
import { TOURNAMENT_CDN_FRESH_S, TOURNAMENT_CDN_STALE_S, type PatchResponse } from "@/lib/tournament/types";

// One live tournament (lib/tournament/types.ts has the flow).
//   GET   -> TournamentGetResponse, what followers poll: the tournament and
//            the live scorecards of its fixtures scored live. Served by the
//            CDN and the data cache, so the database sees about one read
//            per change whatever the follower count.
//   PATCH { secret, op, ... } -> { ok, rev, view }: one change by the
//            organiser (lib/tournament/payload.ts readOp), and the
//            tournament as it is after it (read from the database, past
//            the shared copy), so their page needs no second read.

type Ctx = { params: Promise<{ code: string }> };

const limits = createTournamentLimiter();
/** A change is a few hundred bytes; settings with a venue under 2 KB. */
const PATCH_MAX_BYTES = 20_000;
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
// The CDN keeps a copy 5 s and serves it stale for 8 more while one request refreshes it; browsers keep nothing (the numbers: lib/tournament/types.ts).
const VIEW_HEADERS = {
  "Cache-Control": `public, max-age=0, s-maxage=${TOURNAMENT_CDN_FRESH_S}, stale-while-revalidate=${TOURNAMENT_CDN_STALE_S}, stale-if-error=60`,
  "X-Robots-Tag": "noindex",
};
// A code whose tag fails never becomes valid: a day. One that passes but has no tournament (its create failed): a minute.
const BAD_CODE_HEADERS = { "Cache-Control": "public, max-age=0, s-maxage=86400", "X-Robots-Tag": "noindex" };
const NONE_HEADERS = { "Cache-Control": "public, max-age=0, s-maxage=60", "X-Robots-Tag": "noindex" };

export async function GET(_req: Request, { params }: Ctx) {
  const { code } = await params;
  if (!verifyTournamentCode(code, tournamentKey())) return NextResponse.json({ error: "not_found" }, { status: 404, headers: BAD_CODE_HEADERS });
  try {
    const view = await tournamentView(code);
    if (!view) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NONE_HEADERS });
    return NextResponse.json(view, { headers: VIEW_HEADERS });
  } catch (e) {
    console.warn("tournament: read failed", code, e);
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  }
}

export async function PATCH(req: Request, { params }: Ctx) {
  const reply = (body: PatchResponse) => NextResponse.json(body, { status: "error" in body ? tournamentStatus(body.error) : 200, headers: NO_STORE });
  const key = tournamentKey();
  if (!key) return reply({ error: "unavailable" });
  const { code } = await params;
  if (!verifyTournamentCode(code, key)) return reply({ error: "gone" });
  if (!limits.change(liveIpHash(req, key))) return reply({ error: "slow" });
  const read = await readLiveBody(req, PATCH_MAX_BYTES);
  if ("error" in read) return reply({ error: "bad", field: "body" });
  const parsed = readOp(read.body);
  if ("error" in parsed) return reply({ error: "bad", field: parsed.field });
  const { secret } = parsed.ok;
  let op = parsed.ok.op;
  if (abuseInValue(op)) return abuseResponse();
  if (op.op === "settings") {
    // A page or an app from before team squads sends the settings whole, without them: the ones kept stay (lib/tournament/squads.ts).
    const sent = (read.body as { settings?: unknown } | null)?.settings;
    const named = !!sent && typeof sent === "object" && Object.prototype.hasOwnProperty.call(sent, "squads");
    if (!named) op = { ...op, settings: keepSquads(op.settings, sent, await storedSettings(code)) };
    // The database holds the settings to a size: said here in words the page can show.
    if (op.settings.squads && !fitsRoom(op.settings)) return reply({ error: "bad", field: "room" });
  }
  // Only a live scorecard this server minted: a made-up code is refused here.
  if (op.op === "live_link" && !verifyLiveCode(op.liveCode, key)) return reply({ error: "bad", field: "liveCode" });
  const done = await updateTournament(code, secret, op);
  if ("error" in done) return reply(done);
  let view = null;
  try {
    view = await tournamentView(code, true);
  } catch (e) {
    console.warn("tournament: read after a change failed", code, e);
  }
  return reply({ ok: true, rev: done.rev, view });
}
