import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { ownerDb } from "@/lib/admin/db";

// The admin's "Accounts being deleted" card (components/admin/AccountClosures.tsx). The site owner only: isAdmin()
// here, and the database functions check the caller again (20270111_account_close.sql, admin_account_closures and
// admin_account_closure_done). GET: how many accounts wait, were kept and were erased, and the rows to look at,
// with what is left for the team to finish by hand. POST { id }: that is done for one erased account. Before the
// file is applied GET answers 200 { ok: false, error: "not_set_up" }.

export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "private, no-store" };
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: HEADERS });
const missing = (code: string | undefined) => code === "PGRST202" || code === "42883";

export async function GET() {
  if (!(await isAdmin())) return json({ ok: false, error: "forbidden" }, 403);
  try {
    const { supabase, token } = await ownerDb();
    const { data, error } = await supabase.rpc("admin_account_closures", { p_firebase_token: token });
    if (error) {
      if (missing(error.code)) return json({ ok: false, error: "not_set_up" });
      console.warn("account closures admin: read failed", error.code);
      return json({ ok: false, error: error.code === "42501" ? "forbidden" : "unavailable" }, error.code === "42501" ? 403 : 503);
    }
    return json({ ok: true, data });
  } catch (e) {
    console.warn("account closures admin: read failed", e instanceof Error ? e.name : "error");
    return json({ ok: false, error: "unavailable" }, 503);
  }
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return json({ ok: false, error: "forbidden" }, 403);
  let id: unknown;
  try {
    id = ((await req.json()) as { id?: unknown })?.id;
  } catch {
    id = null;
  }
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return json({ ok: false, error: "bad" }, 400);
  try {
    const { supabase, token } = await ownerDb();
    const { data, error } = await supabase.rpc("admin_account_closure_done", { p_firebase_token: token, p_user_id: id });
    if (error) return json({ ok: false, error: error.code === "42501" ? "forbidden" : "unavailable" }, error.code === "42501" ? 403 : 503);
    return json({ ok: (data as { ok?: unknown } | null)?.ok === true });
  } catch {
    return json({ ok: false, error: "unavailable" }, 503);
  }
}
