import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { ownerDb } from "@/lib/admin/db";
import { parseSetBody, toRequestList, type ListingListAnswer, type ListingSetAnswer } from "@/lib/admin/listingRequests";

// Admin only: the turfs people sent from Ask TapTurf's owner answer (components/admin/ListingRequests.tsx;
// 20261208_listing_requests.sql). GET: the list, the new ones first, 200 at most. POST { id, status }: marks one
// new, added or declined. The database functions check the site owner again (public._is_site_owner). A row is what
// someone typed about a turf (its number among it), so every answer is private, no-store, and a failure logs the
// function's name and the error code only. Before the file is applied: 200 { ok: false, error: "not_set_up" }.

export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "private, no-store" };
const missing = (code: string | undefined) => code === "PGRST202" || code === "42883";
const json = (body: ListingListAnswer | ListingSetAnswer, status = 200) => NextResponse.json(body, { status, headers: PRIVATE });

export async function GET() {
  if (!(await isAdmin())) return json({ ok: false, error: "forbidden" }, 403);
  const { supabase, token } = await ownerDb();
  const { data, error } = await supabase.rpc("admin_listing_requests", { p_firebase_token: token, p_limit: 200 });
  if (error) {
    if (missing(error.code)) return json({ ok: false, error: "not_set_up" });
    if (error.code === "42501") return json({ ok: false, error: "forbidden" }, 403);
    console.warn("listing requests admin: admin_listing_requests failed", error.code);
    return json({ ok: false, error: "unavailable" }, 503);
  }
  const list = toRequestList(data);
  return list ? json({ ok: true, list }) : json({ ok: false, error: "unavailable" }, 502);
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return json({ ok: false, error: "forbidden" }, 403);
  const body = parseSetBody(await req.json().catch(() => null));
  if (!body) return json({ ok: false, error: "bad" }, 400);
  const { supabase, token } = await ownerDb();
  const { data, error } = await supabase.rpc("admin_listing_request_set", { p_firebase_token: token, p_id: body.id, p_status: body.status });
  if (error) {
    if (missing(error.code)) return json({ ok: false, error: "not_set_up" }, 503);
    if (error.code === "42501") return json({ ok: false, error: "forbidden" }, 403);
    console.warn("listing requests admin: admin_listing_request_set failed", error.code);
    return json({ ok: false, error: "unavailable" }, 503);
  }
  if (data === "gone") return json({ ok: false, error: "gone" }, 404);
  if (data !== "ok") return json({ ok: false, error: "bad" }, 400);
  return json({ ok: true, status: body.status });
}
