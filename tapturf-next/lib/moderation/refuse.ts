import { NextResponse } from "next/server";

import { ABUSE_ERROR, ABUSE_MESSAGE, abuseHit } from "./abuse";

/**
 * The routes' side of the abuse word check (lib/moderation/abuse.ts): the
 * reply for a body that trips it, before anything reaches the database,
 * which checks again (20270127_abuse_filter.sql) and has the last word.
 *
 * The reply is 400 with `reason: "abusive_text"` (what the website's pages
 * read) and the sentence itself as `error` (what the app shows: it shows an
 * error longer than a code as it is, so even an app from before this reads it).
 */

/** Every string in a value: itself, an array's items, an object's values, nested; 4000 at most. */
export function textsIn(v: unknown, out: string[] = [], depth = 0): string[] {
  if (out.length >= 4000 || depth > 12) return out;
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) for (const x of v) textsIn(x, out, depth + 1);
  else if (v && typeof v === "object") for (const x of Object.values(v)) textsIn(x, out, depth + 1);
  return out;
}

/** True when any string in the value trips the check. */
export function abuseInValue(v: unknown): boolean {
  for (const t of textsIn(v)) if (abuseHit(t)) return true;
  return false;
}

export const abuseBody = () => ({ error: ABUSE_MESSAGE, reason: ABUSE_ERROR });

export function abuseResponse(): NextResponse {
  return NextResponse.json(abuseBody(), { status: 400, headers: { "Cache-Control": "private, no-store" } });
}

/** The reply to send instead, or null when every string in the value passes. */
export function abuseReply(v: unknown): NextResponse | null {
  return abuseInValue(v) ? abuseResponse() : null;
}

/** Whether a database error is the triggers' refusal ("abusive_text"), for a route to answer it in words. */
export function isAbuseError(e: unknown): boolean {
  const m = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : typeof e === "string" ? e : "";
  return m.includes(ABUSE_ERROR);
}

const LIVE_EVENT_TEXT = ["name", "fielder", "player", "teamA", "teamB", "title", "venue"] as const;

/**
 * A live scorecard's typed text: its setup, and the names in the newest 30 entries of its ball by ball list. Each
 * save sends the whole match; the newest entries are what a save adds, and a match scored before the check (an old
 * name in an early entry) can still be scored on. The database reads the entries added since the last save.
 */
export function abuseInLive(match: unknown): boolean {
  const m = (match && typeof match === "object" ? match : {}) as { setup?: unknown; events?: unknown };
  if (abuseInValue(m.setup)) return true;
  if (!Array.isArray(m.events)) return false;
  for (const e of m.events.slice(-30)) {
    if (!e || typeof e !== "object") continue;
    const ev = e as Record<string, unknown>;
    for (const k of LIVE_EVENT_TEXT) if (abuseInValue(ev[k])) return true;
  }
  return false;
}
