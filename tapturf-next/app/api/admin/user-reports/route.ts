import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { ownerDb } from "@/lib/admin/db";
import {
  parseAct,
  toReports,
  toSuspended,
  type ReportActAnswer,
  type ReportsAnswer,
} from "@/lib/admin/userReports";

// Admin only: players reported from the app (components/admin/UserReports.tsx; public.admin_user_reports in
// 20270112_user_blocks.sql). GET: the newest 200 and who is suspended now (null before 20270118_user_reports_act.sql).
// POST { id, status }: mark one report new, seen or acted. POST { user, suspend, note?, report? }: suspend or lift one
// account. Every database function checks the site owner again. The reporter is never in an answer. Private, no-store;
// a failure logs the function's name and the error code only.

export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "private, no-store" };
const missing = (code: string | undefined) =>
  code === "PGRST202" || code === "42883";
const json = (body: ReportsAnswer | ReportActAnswer, status = 200) =>
  NextResponse.json(body, { status, headers: PRIVATE });

export async function GET() {
  if (!(await isAdmin())) return json({ ok: false, error: "forbidden" }, 403);
  const { supabase, token } = await ownerDb();
  const [reports, suspensions] = await Promise.all([
    supabase.rpc("admin_user_reports", {
      p_firebase_token: token,
      p_limit: 200,
    }),
    supabase.rpc("admin_account_suspensions", { p_firebase_token: token }),
  ]);
  const { data, error } = reports;
  if (error) {
    if (missing(error.code)) return json({ ok: false, error: "not_set_up" });
    if (error.code === "42501")
      return json({ ok: false, error: "forbidden" }, 403);
    console.warn("user reports admin: admin_user_reports failed", error.code);
    return json({ ok: false, error: "unavailable" }, 503);
  }
  if (suspensions.error && !missing(suspensions.error.code))
    console.warn(
      "user reports admin: admin_account_suspensions failed",
      suspensions.error.code,
    );
  const rows = toReports(data);
  const suspended = suspensions.error ? null : toSuspended(suspensions.data);
  return rows
    ? json({ ok: true, rows, suspended })
    : json({ ok: false, error: "unavailable" }, 502);
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return json({ ok: false, error: "forbidden" }, 403);
  const act = parseAct(await req.json().catch(() => null));
  if (!act) return json({ ok: false, error: "bad" }, 400);
  const { supabase, token } = await ownerDb();
  const { data, error } =
    "status" in act
      ? await supabase.rpc("admin_user_report_set", {
          p_firebase_token: token,
          p_id: act.id,
          p_status: act.status,
        })
      : await supabase.rpc("admin_account_suspend", {
          p_firebase_token: token,
          p_user_id: act.user,
          p_on: act.suspend,
          p_note: act.note,
          p_report: act.report,
        });
  if (error) {
    if (missing(error.code))
      return json({ ok: false, error: "not_set_up" }, 503);
    if (error.code === "42501")
      return json({ ok: false, error: "forbidden" }, 403);
    console.warn(
      "user reports admin: act failed",
      "status" in act ? "admin_user_report_set" : "admin_account_suspend",
      error.code,
    );
    return json({ ok: false, error: "unavailable" }, 503);
  }
  const r = "status" in act ? data : (data as { r?: unknown } | null)?.r;
  if (r === "ok") return json({ ok: true });
  if (r === "gone" || r === "self" || r === "missing")
    return json({ ok: false, error: r }, r === "gone" ? 404 : 409);
  return json({ ok: false, error: "bad" }, 400);
}
