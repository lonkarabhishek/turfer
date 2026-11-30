import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { ownerDb } from "@/lib/admin/db";
import { parseHideBody } from "@/lib/admin/liveListing";

// Admin only. POST { kind: "match" | "tournament", code, hidden }: takes a live match or a tournament off
// TapTurf's lists (the Live page, a turf's page), or puts it back. The database function checks the site
// owner itself (public.admin_live_hide, 20261206_live_takedown.sql) and changes nothing of the match or the
// tournament: each still opens by its link. The lists are shared copies kept for under a minute, so it
// leaves or returns within a couple of minutes.

const PRIVATE = { "Cache-Control": "private, no-store" };

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "not allowed" }, { status: 403, headers: PRIVATE });
  const body = parseHideBody(await req.json().catch(() => null));
  if (!body) return NextResponse.json({ error: "kind, code and hidden are required" }, { status: 400, headers: PRIVATE });
  const { supabase, token } = await ownerDb();
  const { data, error } = await supabase.rpc("admin_live_hide", { p_firebase_token: token, p_kind: body.kind, p_code: body.code, p_hidden: body.hidden });
  if (error) {
    const missing = error.code === "PGRST202" || error.code === "42883";
    if (error.code === "42501") return NextResponse.json({ error: "not allowed" }, { status: 403, headers: PRIVATE });
    return NextResponse.json({ error: missing ? "not_set_up" : "failed" }, { status: missing ? 503 : 500, headers: PRIVATE });
  }
  if (data === "gone") return NextResponse.json({ error: "gone" }, { status: 404, headers: PRIVATE });
  if (data !== "ok") return NextResponse.json({ error: "failed" }, { status: 400, headers: PRIVATE });
  return NextResponse.json({ ok: true, hidden: body.hidden }, { headers: PRIVATE });
}
