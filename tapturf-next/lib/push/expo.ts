import { notificationPayload, type PushNotificationRow } from "./payload";

// Push to the TapTurf phone app through Expo's push service (pure: no
// network, tested in expo.test.ts, npm run test:push). The server side is
// lib/push/expoServer.ts and supabase/migrations/20270111_expo_push.sql.

/** Expo's send endpoint. */
export const EXPO_SEND_URL = "https://exp.host/--/api/v2/push/send";

const TOKEN_RE = /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{10,200}\]$/;

export type ExpoPlatform = "ios" | "android";

/** The body of POST /api/push/expo, or which field is wrong. */
export function parseExpoToken(body: Record<string, unknown> | null): { ok: { token: string; platform: ExpoPlatform } } | { bad: "token" | "platform" } {
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  if (!TOKEN_RE.test(token)) return { bad: "token" };
  const platform = body?.platform;
  if (platform !== "ios" && platform !== "android") return { bad: "platform" };
  return { ok: { token, platform } };
}

export type ExpoTarget = { id: string; token: string };

/** One message per phone: the same title, text and page the web push sends. */
export function expoMessages(n: PushNotificationRow, targets: ExpoTarget[]) {
  const p = notificationPayload(n);
  return targets.map((t) => ({
    to: t.token,
    title: p.title,
    body: p.body,
    data: { url: p.url },
    sound: "default" as const,
    channelId: "default",
    priority: n.type === "game_request" || n.type === "game_request_accepted" ? ("high" as const) : ("default" as const),
  }));
}

export type ExpoResult = "ok" | "gone" | "failed";

/**
 * Expo's answer, one ticket per message in the order sent: ok, gone
 * (DeviceNotRegistered: that phone's token is no longer valid) or failed.
 * Anything not understood is failed.
 */
export function expoResults(targets: ExpoTarget[], answer: unknown): { id: string; result: ExpoResult }[] {
  const data = (answer as { data?: unknown } | null)?.data;
  const tickets = Array.isArray(data) ? data : [];
  return targets.map((t, i) => {
    const tk = tickets[i] as { status?: unknown; details?: { error?: unknown } } | undefined;
    if (tk?.status === "ok") return { id: t.id, result: "ok" };
    if (tk?.status === "error" && tk.details?.error === "DeviceNotRegistered") return { id: t.id, result: "gone" };
    return { id: t.id, result: "failed" };
  });
}
