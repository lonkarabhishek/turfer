import { NextResponse } from "next/server";
import { accountError, accountReply, caller } from "../account/route";
import { accountRpcIfThere, createAccountLimiter, PRIVATE_HEADERS, readSmallJson, resolveAccount } from "../account/server";
import { isUuid } from "../games/payload";
import { EXPO_SEND_URL, expoMessages, expoResults, parseExpoToken, type ExpoTarget } from "./expo";
import type { PushNotificationRow } from "./payload";

// Push to the phone app (Expo), for app/api/push/expo/**. The same shape as
// lib/push/server.ts (Web Push): the verified caller -> its account -> a
// server-key function that takes that account's id
// (20270111_expo_push.sql). The database asks /api/push/expo/dispatch to
// send each new notification (the notifications_expo_push trigger, with the
// revalidate secret). Expo's push service needs no key of ours; with
// EXPO_ACCESS_TOKEN set in Vercel (only if "enhanced push security" is
// turned on in the Expo project) it is sent as a bearer token. Relative
// imports only (npm run test:push).

const allowWrite = createAccountLimiter(20);

type Who = { userId: string } | { reply: NextResponse };

async function who(req: Request): Promise<Who> {
  const c = await caller(req, allowWrite);
  if ("reply" in c) return c;
  const r = await resolveAccount(c.id);
  if ("unavailable" in r) return { reply: accountError("unavailable") };
  if ("r" in r) return { reply: accountError(r.r === "new" || r.r === "name" ? "new" : "unavailable") };
  return { userId: r.ok.id };
}

const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const NOT_READY = () => accountReply({ reason: "not_ready" }, "unavailable");

/** POST /api/push/expo { token, platform }: this phone gets the caller's notifications. */
export async function postExpoRegister(req: Request): Promise<NextResponse> {
  const w = await who(req);
  if ("reply" in w) return w.reply;
  const p = parseExpoToken(await readSmallJson(req, 1_000));
  if ("bad" in p) return accountReply({ field: p.bad }, "bad");
  const res = await accountRpcIfThere("expo_push_register", { p_user_id: w.userId, p_token: p.ok.token, p_platform: p.ok.platform });
  if ("missing" in res) return NOT_READY();
  if ("unavailable" in res) return accountError("unavailable");
  return res.data.r === "ok" ? accountReply({ r: "ok", devices: num(res.data.devices) }) : accountError("bad");
}

/** DELETE /api/push/expo { token }: this phone stops getting them (sign-out, or turned off). */
export async function deleteExpoRegister(req: Request): Promise<NextResponse> {
  const w = await who(req);
  if ("reply" in w) return w.reply;
  const body = await readSmallJson(req, 1_000);
  const token = typeof body?.token === "string" && body.token.length <= 250 ? body.token : null;
  if (!token) return accountReply({ field: "token" }, "bad");
  const res = await accountRpcIfThere("expo_push_unregister", { p_user_id: w.userId, p_token: token });
  if ("missing" in res) return accountReply({ r: "ok", devices: 0 });
  if ("unavailable" in res) return accountError("unavailable");
  return res.data.r === "ok" ? accountReply({ r: "ok", devices: num(res.data.devices) }) : accountError("bad");
}

const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: PRIVATE_HEADERS });

function targetsOf(x: unknown): ExpoTarget[] {
  if (!Array.isArray(x)) return [];
  return x.filter((t): t is ExpoTarget => !!t && typeof t === "object" && isUuid((t as ExpoTarget).id) && typeof (t as ExpoTarget).token === "string");
}

function notificationOf(x: unknown): PushNotificationRow | null {
  const n = (x ?? {}) as Record<string, unknown>;
  const s = (k: string) => (typeof n[k] === "string" ? (n[k] as string) : null);
  const id = s("id"), type = s("type"), title = s("title"), message = s("message"), url = s("url");
  return id && type && title !== null && message !== null && url ? { id, type, title, message, url } : null;
}

const SEND_TIMEOUT_MS = 10_000;

/** One call to Expo for every phone (10 at most); never throws. */
export async function sendExpo(targets: ExpoTarget[], n: PushNotificationRow, env: Record<string, string | undefined> = process.env) {
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
  const token = env.EXPO_ACCESS_TOKEN?.trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const res = await fetch(EXPO_SEND_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(expoMessages(n, targets)),
      cache: "no-store",
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    const answer = await res.json().catch(() => null);
    return expoResults(targets, res.ok ? answer : null);
  } catch {
    return expoResults(targets, null);
  }
}

/** POST /api/push/expo/dispatch { id }, from the notifications_expo_push trigger with the x-revalidate-secret header. */
export async function dispatchExpo(req: Request, secretOk: (header: string | null) => Promise<boolean>): Promise<NextResponse> {
  if (!(await secretOk(req.headers.get("x-revalidate-secret")))) return json({ ok: false, error: "Unauthorized" }, 401);
  const body = await readSmallJson(req, 500);
  const id = body?.id;
  if (!isUuid(id)) return json({ ok: false, error: "Bad body" }, 400);
  const res = await accountRpcIfThere("expo_push_targets", { p_notification_id: id.toLowerCase() });
  if ("missing" in res) return json({ ok: false, reason: "not_ready" }, 503);
  if ("unavailable" in res) return json({ ok: false, reason: "unavailable" }, 503);
  const d = res.data;
  if (d.r !== "ok") return json({ ok: true, skipped: typeof d.r === "string" ? d.r : "bad" });
  const n = notificationOf(d.notification);
  if (!n || typeof d.send_id !== "string") return json({ ok: false, reason: "unavailable" }, 503);
  const results = await sendExpo(targetsOf(d.targets), n);
  const rep = await accountRpcIfThere("expo_push_report", { p_send_id: d.send_id, p_results: results });
  if (!("data" in rep) || rep.data.r !== "ok") console.warn("expo push: report answered", "data" in rep ? rep.data.r : Object.keys(rep)[0]);
  const count = (r: string) => results.filter((x) => x.result === r).length;
  return json({ ok: true, sent: count("ok"), gone: count("gone"), failed: count("failed") });
}
