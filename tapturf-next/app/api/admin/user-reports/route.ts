import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { ownerDb } from "@/lib/admin/db";
import { toReports, type ReportsAnswer } from "@/lib/admin/userReports";

// Admin only: players reported from the app (components/admin/UserReports.tsx; public.admin_user_reports in
// 20270112_user_blocks.sql, which checks the site owner again). GET: the newest 200. The reporter is never in the
// answer. Private, no-store; a failure logs the function's name and the error code only.

export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "private, no-store" };
const missing = (code: string | undefined) => code === "PGRST202" || code === "42883";
const json = (body: ReportsAnswer, status = 200) => NextResponse.json(body, { status, headers: PRIVATE });

export async function GET() {
  if (!(await isAdmin())) return json({ ok: false, error: "forbidden" }, 403);
  const { supabase, token } = await ownerDb();
  const { data, error } = await supabase.rpc("admin_user_reports", { p_firebase_token: token, p_limit: 200 });
  if (error) {
    if (missing(error.code)) return json({ ok: false, error: "not_set_up" });
    if (error.code === "42501") return json({ ok: false, error: "forbidden" }, 403);
    console.warn("user reports admin: admin_user_reports failed", error.code);
    return json({ ok: false, error: "unavailable" }, 503);
  }
  const rows = toReports(data);
  return rows ? json({ ok: true, rows }) : json({ ok: false, error: "unavailable" }, 502);
}
