import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { ownerTokenRpc } from "@/lib/admin/db";
import { parseCorpSetBody, toCorpList, type CorpListAnswer, type CorpSetAnswer } from "@/lib/admin/corporateRequests";

// Admin only: the turf requests offices sent from /corporate-turf-booking (components/admin/CorporateRequests.tsx;
// 20270101_corporate_requests.sql). GET: the list, the new ones first, 200 at most. POST { id, status }: marks one
// new, working, done or declined. The site owner only: isAdmin() here, and the database functions check the caller
// again. A row is what someone typed (a name, an email and a number among it), so every answer is private, no-store,
// and a failure logs the function's name and the error code only. Before the file is applied: 200
// { ok: false, error: "not_set_up" }.

export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "private, no-store" };
const missing = (code: string | undefined) => code === "PGRST202" || code === "42883";
const json = (body: CorpListAnswer | CorpSetAnswer, status = 200) => NextResponse.json(body, { status, headers: PRIVATE });
const forbidden = (data: unknown) => !!data && typeof data === "object" && (data as { error?: unknown }).error === "forbidden";

export async function GET() {
  if (!(await isAdmin())) return json({ ok: false, error: "forbidden" }, 403);
  const { data, error } = await (await ownerTokenRpc())("admin_corporate_requests", { p_limit: 200 });
  if (error) {
    if (missing(error.code)) return json({ ok: false, error: "not_set_up" });
    console.warn("corporate requests admin: admin_corporate_requests failed", error.code);
    return json({ ok: false, error: "unavailable" }, 503);
  }
  if (forbidden(data)) return json({ ok: false, error: "forbidden" }, 403);
  const list = toCorpList(data);
  return list ? json({ ok: true, list }) : json({ ok: false, error: "unavailable" }, 502);
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return json({ ok: false, error: "forbidden" }, 403);
  const body = parseCorpSetBody(await req.json().catch(() => null));
  if (!body) return json({ ok: false, error: "bad" }, 400);
  const { data, error } = await (await ownerTokenRpc())("admin_corporate_request_set", { p_id: body.id, p_status: body.status });
  if (error) {
    if (missing(error.code)) return json({ ok: false, error: "not_set_up" }, 503);
    console.warn("corporate requests admin: admin_corporate_request_set failed", error.code);
    return json({ ok: false, error: "unavailable" }, 503);
  }
  if (forbidden(data)) return json({ ok: false, error: "forbidden" }, 403);
  const r = (data as { r?: unknown } | null)?.r;
  if (r === "none") return json({ ok: false, error: "gone" }, 404);
  if (r !== "ok") return json({ ok: false, error: "bad" }, 400);
  return json({ ok: true, status: body.status });
}
