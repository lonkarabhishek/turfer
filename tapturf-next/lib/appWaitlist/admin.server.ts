import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { ownerDb } from "@/lib/admin/db";
import { emailConfig } from "@/lib/email/send";
import { SITE_URL } from "@/lib/seo/defaults";
import { csvOf, parseSendBody, parseSetBody, toRows, toTotals, type AdminError, type Row, type RowsAnswer, type SendAnswer, type SetAnswer, type TotalsAnswer } from "./admin";
import { launchMail, sendLaunchMail, storeUrlOk } from "./mail";

/**
 * The admin's App waitlist routes (/api/admin/app-waitlist...; the site
 * owner only: isAdmin here, and every database function checks
 * public._is_site_owner again). Every answer is private, no-store: rows
 * carry names and addresses. A failure logs the function's name and the
 * error code only, never a row. Before 20270108_app_waitlist.sql is
 * applied: 200 { ok: false, error: "not_set_up" }.
 *
 * The launch emails go only from postSend, which runs only when the site
 * owner presses Send and types the word: one batch a press (the database
 * hands over 20 at most and never past the day's cap), each sent through
 * Resend with a gap, then reported back so nobody is emailed twice.
 */

const PRIVATE = { "Cache-Control": "private, no-store" };
const missing = (code: string | undefined) => code === "PGRST202" || code === "42883";
const json = (body: TotalsAnswer | RowsAnswer | SetAnswer | SendAnswer, status = 200) => NextResponse.json(body, { status, headers: PRIVATE });
const refuse = (error: { code?: string }, fn: string) => {
  if (missing(error.code)) return json({ ok: false, error: "not_set_up" });
  if (error.code === "42501") return json({ ok: false, error: "forbidden" }, 403);
  console.warn(`app waitlist admin: ${fn} failed`, error.code);
  return json({ ok: false, error: "unavailable" }, 503);
};
const forbidden = () => json({ ok: false, error: "forbidden" }, 403);

/** Resend takes two requests a second. */
const SEND_GAP_MS = 550;
const BATCH = 20;
const PAGE = 500;
const EXPORT_MAX = 20_000;

export async function getTotals(): Promise<NextResponse> {
  if (!(await isAdmin())) return forbidden();
  const { supabase, token } = await ownerDb();
  const { data, error } = await supabase.rpc("admin_app_waitlist", { p_firebase_token: token });
  if (error) return refuse(error, "admin_app_waitlist");
  const totals = toTotals(data);
  return totals ? json({ ok: true, totals }) : json({ ok: false, error: "unavailable" }, 502);
}

export async function getRows(req: Request): Promise<NextResponse> {
  if (!(await isAdmin())) return forbidden();
  const q = new URL(req.url).searchParams;
  const offset = Math.max(0, Math.min(1_000_000, Number(q.get("offset")) || 0));
  const { supabase, token } = await ownerDb();
  const { data, error } = await supabase.rpc("admin_app_waitlist_rows", { p_firebase_token: token, p_q: (q.get("q") ?? "").slice(0, 80) || null, p_limit: 50, p_offset: offset });
  if (error) return refuse(error, "admin_app_waitlist_rows");
  const list = toRows(data);
  return list ? json({ ok: true, list }) : json({ ok: false, error: "unavailable" }, 502);
}

/** Everyone on the list as a CSV file, the newest first. */
export async function getExport(): Promise<Response> {
  if (!(await isAdmin())) return forbidden();
  const { supabase, token } = await ownerDb();
  const rows: Row[] = [];
  for (let offset = 0; offset < EXPORT_MAX; offset += PAGE) {
    const { data, error } = await supabase.rpc("admin_app_waitlist_rows", { p_firebase_token: token, p_q: null, p_limit: PAGE, p_offset: offset });
    if (error) return refuse(error, "admin_app_waitlist_rows");
    const list = toRows(data);
    if (!list) return json({ ok: false, error: "unavailable" }, 502);
    rows.push(...list.rows);
    if (list.rows.length < PAGE) break;
  }
  const day = new Date(Date.now() + 5.5 * 60 * 60_000).toISOString().slice(0, 10);
  return new Response(csvOf(rows), { headers: { ...PRIVATE, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="tapturf-app-waitlist-${day}.csv"`, "X-Robots-Tag": "noindex" } });
}

export async function postSettings(req: Request): Promise<NextResponse> {
  if (!(await isAdmin())) return forbidden();
  const body = parseSetBody(await req.json().catch(() => null));
  if (!body) return json({ ok: false, error: "bad" }, 400);
  const { supabase, token } = await ownerDb();
  const { data, error } = await supabase.rpc("admin_app_waitlist_set", { p_firebase_token: token, p_name: body.name, p_value: body.value });
  if (error) return refuse(error, "admin_app_waitlist_set");
  return data === "ok" ? json({ ok: true }) : json({ ok: false, error: "bad" }, 400);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function postSend(req: Request): Promise<NextResponse> {
  if (!(await isAdmin())) return forbidden();
  const body = parseSendBody(await req.json().catch(() => null));
  if (!body) return json({ ok: false, error: "bad" }, 400);
  // Where this deployment sends no email, nothing is claimed: nobody is marked as told who was not.
  const cfg = emailConfig();
  if (!cfg.ok) return json({ ok: false, error: "no_mail" as AdminError });
  const { supabase, token } = await ownerDb();
  const { data, error } = await supabase.rpc("admin_app_waitlist_send_claim", { p_firebase_token: token, p_platform: body.platform, p_limit: BATCH, p_retry: body.retry });
  if (error) return refuse(error, "admin_app_waitlist_send_claim");
  const d = (data ?? {}) as { r?: unknown; url?: unknown; list?: unknown };
  if (d.r === "no_url") return json({ ok: false, error: "no_url" });
  if (d.r === "capped") return json({ ok: true, sent: 0, failed: 0, capped: true });
  const url = typeof d.url === "string" ? d.url : "";
  const list = Array.isArray(d.list) ? (d.list as { id?: unknown; to?: unknown; name?: unknown; token?: unknown }[]) : [];
  if (d.r !== "ok" || !storeUrlOk(body.platform, url)) return json({ ok: false, error: "unavailable" }, 502);
  const sent: string[] = [];
  const failed: string[] = [];
  for (const [i, p] of list.entries()) {
    if (typeof p.id !== "string" || typeof p.to !== "string" || typeof p.token !== "string") continue;
    if (i > 0) await wait(SEND_GAP_MS);
    const mail = launchMail({ platform: body.platform, to: p.to, name: typeof p.name === "string" ? p.name : null, storeUrl: url, site: SITE_URL, token: p.token });
    const ok = await sendLaunchMail({ apiKey: cfg.apiKey, base: cfg.base, from: cfg.from, replyTo: cfg.replyTo }, mail, body.platform, `app-launch-${body.platform}-${p.id}`);
    (ok ? sent : failed).push(p.id);
  }
  if (sent.length || failed.length) {
    const done = await supabase.rpc("admin_app_waitlist_send_done", { p_firebase_token: token, p_platform: body.platform, p_sent: sent, p_failed: failed });
    if (done.error) console.warn("app waitlist admin: admin_app_waitlist_send_done failed", done.error.code);
  }
  return json({ ok: true, sent: sent.length, failed: failed.length, capped: false });
}
