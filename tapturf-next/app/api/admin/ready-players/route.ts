import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { ownerDb } from "@/lib/admin/db";
import { toReadyList, type ReadyAnswer } from "@/lib/admin/readyPlayers";

// Admin only: who said they are ready to play (components/admin/ReadyPlayers.tsx; 20270109_admin_ready_players.sql).
// GET: the people ready now, the latest first; ?past=1 adds the ones whose days have passed or who turned it off.
// The database function checks the site owner again (public._is_site_owner). Rows carry names, so every answer is
// private, no-store, and a failure logs the function's name and the error code only. Before the file is applied:
// 200 { ok: false, error: "not_set_up" }.

export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "private, no-store" };
const missing = (code: string | undefined) => code === "PGRST202" || code === "42883";
const json = (body: ReadyAnswer, status = 200) => NextResponse.json(body, { status, headers: PRIVATE });

export async function GET(req: Request) {
  if (!(await isAdmin())) return json({ ok: false, error: "forbidden" }, 403);
  const past = new URL(req.url).searchParams.get("past") === "1";
  const { supabase, token } = await ownerDb();
  const { data, error } = await supabase.rpc("admin_ready_players", { p_firebase_token: token, p_past: past, p_limit: 300 });
  if (error) {
    if (missing(error.code)) return json({ ok: false, error: "not_set_up" });
    if (error.code === "42501") return json({ ok: false, error: "forbidden" }, 403);
    console.warn("ready players admin: admin_ready_players failed", error.code);
    return json({ ok: false, error: "unavailable" }, 503);
  }
  const list = toReadyList(data);
  return list ? json({ ok: true, list }) : json({ ok: false, error: "unavailable" }, 502);
}
