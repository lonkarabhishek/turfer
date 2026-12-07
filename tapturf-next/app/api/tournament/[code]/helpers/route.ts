import { NextResponse } from "next/server";
import { liveIpHash, readLiveBody } from "@/lib/live/server";
import { verifyTournamentCode } from "@/lib/tournament/codes";
import { isHelperRole, type HelperError, type HelpersList } from "@/lib/tournament/helpers";
import { addTournamentHelper, createTournamentLimiter, setTournamentHelper, tournamentHelpers, tournamentKey } from "@/lib/tournament/server";
import { TOURNAMENT_SECRET_RE } from "@/lib/tournament/types";

// A tournament's managers and scorers (lib/tournament/helpers.ts), for its
// organiser alone: every call carries the organiser's own secret, and a
// helper's secret is refused by the database (forbidden).
//   POST { secret, do: "list" }                    -> { list, max }
//   POST { secret, do: "add", username, role }     -> { list, max } after it
//   POST { secret, do: "set", n, role | "none" }   -> { list, max } after it
// error: bad (400), forbidden (403), none (404: no public profile of that
// name), self (409: the organiser's own account), limit (409: eight at a
// time), gone (410), slow (429), off (503: before
// 20261225_tournament_helpers.sql), unavailable (503).

type Ctx = { params: Promise<{ code: string }> };
type Answer = HelpersList | { error: HelperError | "off" };

const limits = createTournamentLimiter();
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const STATUS: Record<string, number> = { bad: 400, forbidden: 403, none: 404, self: 409, limit: 409, gone: 410, slow: 429, off: 503, unavailable: 503 };

export async function POST(req: Request, { params }: Ctx) {
  const reply = (body: Answer) => NextResponse.json(body, { status: "error" in body ? (STATUS[body.error] ?? 503) : 200, headers: NO_STORE });
  const key = tournamentKey();
  if (!key) return reply({ error: "unavailable" });
  const { code } = await params;
  if (!verifyTournamentCode(code, key)) return reply({ error: "gone" });
  if (!limits.change(liveIpHash(req, key))) return reply({ error: "slow" });
  const read = await readLiveBody(req, 1_000);
  const b = ("body" in read && read.body && typeof read.body === "object" ? read.body : {}) as Record<string, unknown>;
  const secret = b.secret;
  if (typeof secret !== "string" || !TOURNAMENT_SECRET_RE.test(secret)) return reply({ error: "bad" });

  if (b.do === "add") {
    const username = typeof b.username === "string" ? b.username.trim().replace(/^@/, "").toLowerCase() : "";
    if (!/^[a-z0-9_]{3,20}$/.test(username) || !isHelperRole(b.role)) return reply({ error: "bad" });
    const done = await addTournamentHelper(code, secret, username, b.role);
    if ("error" in done) return reply(done);
  } else if (b.do === "set") {
    const role = b.role === "none" || isHelperRole(b.role) ? b.role : null;
    if (typeof b.n !== "number" || !Number.isInteger(b.n) || b.n < 1 || b.n > 40 || !role) return reply({ error: "bad" });
    const done = await setTournamentHelper(code, secret, b.n, role);
    if ("error" in done) return reply(done);
  } else if (b.do !== "list") {
    return reply({ error: "bad" });
  }
  return reply(await tournamentHelpers(code, secret));
}
