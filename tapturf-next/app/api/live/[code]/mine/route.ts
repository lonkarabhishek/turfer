import { NextResponse } from "next/server";
import { PRIVATE_HEADERS } from "@/lib/account/server";
import { verifyLiveCode } from "@/lib/live/codes";
import { liveMine, stopLiveMine } from "@/lib/live/remove.server";
import type { LiveMineResponse } from "@/lib/live/remove";
import { createLiveLimiter, liveIpHash, liveSigner, liveWriteKey, purgeLive } from "@/lib/live/server";

// One live scorecard, for the account that started it (lib/live/remove.ts).
//   GET    -> { mine, can }: is this scorecard the signed-in caller's, and
//             does it still show a score. The scorecard page asks once per
//             tab, only for someone signed in whose phone holds no key for
//             the link.
//   DELETE -> turn the link off as that account, from any phone: what
//             DELETE /api/live/<code> does with the link's secret. 200
//             { ok }, 403 forbidden (not theirs), 410 gone (already off),
//             503 remove_off (before 20270106_live_stop_mine.sql).
// Authorization: Bearer, as every account route: the server works out the
// account, the browser never names one. For that person alone: private,
// never stored by a cache.

type Ctx = { params: Promise<{ code: string }> };

const limits = createLiveLimiter();
const STATUS: Record<"forbidden" | "gone" | "remove_off" | "unavailable" | "slow" | "login", number> = { forbidden: 403, gone: 410, remove_off: 503, unavailable: 503, slow: 429, login: 401 };
const fail = (error: keyof typeof STATUS) => NextResponse.json({ error }, { status: STATUS[error], headers: PRIVATE_HEADERS });

async function caller(req: Request, code: string): Promise<{ userId: string } | { fail: NextResponse }> {
  const key = liveWriteKey();
  if (!key) return { fail: fail("unavailable") };
  if (!verifyLiveCode(code, key)) return { fail: NextResponse.json({ error: "not_found" }, { status: 404, headers: PRIVATE_HEADERS }) };
  // A stop's own allowance per network, before the sign-in is checked.
  if (!limits.stop(liveIpHash(req, key))) return { fail: fail("slow") };
  const who = await liveSigner(req);
  if ("unavailable" in who) return { fail: fail("unavailable") };
  if (!("ok" in who)) return { fail: fail("login") };
  return { userId: who.ok.userId };
}

export async function GET(req: Request, { params }: Ctx) {
  const { code } = await params;
  const who = await caller(req, code);
  if ("fail" in who) return who.fail;
  const body: LiveMineResponse | null = await liveMine(code, who.userId);
  if (!body) return fail("unavailable");
  return NextResponse.json(body, { headers: PRIVATE_HEADERS });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { code } = await params;
  const who = await caller(req, code);
  if ("fail" in who) return who.fail;
  const r = await stopLiveMine(code, who.userId);
  if (r !== "ok") return fail(r);
  // Followers and every list read the link through this tag.
  purgeLive(code);
  return NextResponse.json({ ok: true }, { headers: PRIVATE_HEADERS });
}
