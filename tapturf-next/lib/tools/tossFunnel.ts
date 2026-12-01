import { gaEvent } from "../analytics/ga";
import { FUNNEL_STEPS, type FunnelStep } from "./tossMatch";

/**
 * What people do after a toss (the site owner, 1 Dec 2026: "track the
 * conversion funnel from toss completion to sharing, other tool usage,
 * registrations and match creation"). A finished toss leaves one note in
 * this tab (sessionStorage, gone when the tab closes): when it landed and
 * which later steps were already counted for it. A later step in the same
 * tab within the hour is then counted once for that toss: the result
 * shared, another tool opened from the toss, the scorer opened from it, a
 * match started, an account made, a game hosted.
 *
 * Each count is sent as the step's name and nothing else to
 * POST /api/tools/funnel (lib/tools/funnelRoute.ts), which adds one to
 * that step's number for the India day: no account, no device tag, no
 * cookie, so it is counted with or without the cookie banner's Accept, as
 * page views are. The same step also goes to Google Analytics, which
 * itself only runs after Accept.
 */

export const AFTER_TOSS_KEY = "tt_after_toss_v1";
/** A step counts for a toss only this long after it. */
export const AFTER_TOSS_MS = 60 * 60_000;

export type FunnelNote = { at: number; done: FunnelStep[] };

const isStep = (v: unknown): v is FunnelStep => (FUNNEL_STEPS as readonly unknown[]).includes(v);

export function readNote(raw: string | null | undefined): FunnelNote | null {
  if (!raw || raw.length > 300) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== "object" || typeof o.at !== "number" || !Number.isFinite(o.at) || !Array.isArray(o.done)) return null;
    return { at: o.at, done: o.done.filter(isStep) };
  } catch {
    return null;
  }
}

/**
 * What a step does to the tab's note, and whether it is counted: a toss
 * always is and starts a fresh note; any other step only within the hour
 * after a toss, and once for that toss.
 */
export function funnelNext(note: FunnelNote | null, step: FunnelStep, now: number): { note: FunnelNote | null; count: boolean } {
  if (step === "toss") return { note: { at: now, done: [] }, count: true };
  if (!note || now - note.at > AFTER_TOSS_MS || now < note.at || note.done.includes(step)) return { note, count: false };
  return { note: { at: note.at, done: [...note.done, step] }, count: true };
}

/** Counts a step, if it follows a toss in this tab. Never throws and never waits. */
export function funnelStep(step: FunnelStep, now: number = Date.now()): void {
  if (typeof window === "undefined") return;
  let note: FunnelNote | null = null;
  try {
    note = readNote(window.sessionStorage.getItem(AFTER_TOSS_KEY));
  } catch {
    // Storage blocked: a toss is still counted, the steps after it cannot be tied to it.
  }
  const next = funnelNext(note, step, now);
  if (!next.count) return;
  try {
    if (next.note) window.sessionStorage.setItem(AFTER_TOSS_KEY, JSON.stringify(next.note));
  } catch {
    if (step !== "toss") return;
  }
  gaEvent("toss_funnel", { step });
  try {
    void fetch("/api/tools/funnel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step }), keepalive: true }).catch(() => {});
  } catch {
    // Nothing to do: the count is best effort.
  }
}
