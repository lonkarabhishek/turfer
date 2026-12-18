"use client";

import { useSyncExternalStore } from "react";
import { gaEvent } from "@/lib/analytics/ga";
import { ARRIVAL_KEY, ASK_AGAIN_MS, DEVICE_KEY, NO_DEVICE, QUIET_ATTR, appleVisitor, deviceQuiet, mergeArrival, readArrival, stateFromJson, stateOn, toArrival, toDevice, type AppState, type Arrival, type Device, type MineReply, type Step } from "@/lib/appWaitlist/waitlist";

/**
 * What the browser keeps and reads for the app's waitlist
 * (lib/appWaitlist/waitlist.ts has every rule):
 *
 * - This device's note (localStorage DEVICE_KEY): whether someone joined
 *   here, their own referral code and platform, and when the announcement
 *   was closed. First-party, never sent anywhere but as the person's own
 *   code in their own link. Read through useSyncExternalStore with a
 *   server snapshot, so the first render is the server's. With storage
 *   blocked nothing is remembered and nothing fails.
 * - Where the visitor came from (sessionStorage ARRIVAL_KEY): read once
 *   on the app's page and sent only with a join.
 * - The shared state (GET /api/app-waitlist, the same for everyone, kept
 *   five minutes by the CDN): asked once per tab, and only where a page
 *   wants it.
 * - A step's count (POST /api/app-waitlist/event, counts only) and, with
 *   cookie consent, the same step as a Google Analytics event.
 */

const listeners = new Set<() => void>();
let cached: { raw: string | null; device: Device } = { raw: null, device: NO_DEVICE };

function rawDevice(): string | null {
  try {
    return window.localStorage.getItem(DEVICE_KEY);
  } catch {
    return null;
  }
}

function snapshot(): Device {
  const raw = rawDevice();
  if (raw !== cached.raw) cached = { raw, device: toDevice(raw) };
  return cached.device;
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === DEVICE_KEY || e.key === null) l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/** This device's note; NO_DEVICE on the server and for the first render. */
export function useDevice(): Device {
  return useSyncExternalStore(subscribe, snapshot, () => NO_DEVICE);
}

/** Whether this browser is an iPhone's, an iPad's, or Safari: the bar is then the App Store's (false on the server and in the first render; the page's CSS already shows the right words). */
const IS_APPLE = typeof navigator === "undefined" ? false : appleVisitor(navigator.userAgent);
export function useAppleVisitor(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => IS_APPLE,
    () => false,
  );
}

/** When this page's script started, the clock the announcement's "closed lately" goes by (0 on the server and in the first render). */
const LOADED_AT = typeof window === "undefined" ? 0 : Date.now();
export function useLoadedAt(): number {
  return useSyncExternalStore(
    () => () => {},
    () => LOADED_AT,
    () => 0,
  );
}

/** Whether the browser has taken over from the server's HTML (false in the first render, so nothing the device knows is drawn too early). */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

export function saveDevice(patch: Partial<Device>): void {
  const next = { ...snapshot(), ...patch };
  try {
    window.localStorage.setItem(DEVICE_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: remembered for this page only */
    cached = { raw: cached.raw, device: next };
  }
  markQuiet(next);
  listeners.forEach((l) => l());
}

/** The mark on <html> that hides the announcement bar (app/globals.css), kept in step with the device's note. */
function markQuiet(d: Device): void {
  try {
    if (deviceQuiet(d, Date.now(), IS_APPLE)) document.documentElement.setAttribute(QUIET_ATTR, "1");
    else document.documentElement.removeAttribute(QUIET_ATTR);
  } catch {
    /* no document */
  }
}

/** Reads the page's own address once and keeps the first arrival of the tab. */
export function noteArrival(): Arrival {
  const now = readArrival(window.location.search, document.referrer || null, window.location.host);
  let first: Arrival | null = null;
  try {
    first = toArrival(window.sessionStorage.getItem(ARRIVAL_KEY));
  } catch {
    /* no storage */
  }
  const kept = mergeArrival(first, now);
  try {
    window.sessionStorage.setItem(ARRIVAL_KEY, JSON.stringify(kept));
  } catch {
    /* no storage */
  }
  return kept;
}

/** One step: TapTurf's own count (no identifier), and the same event to Google Analytics only with cookie consent. */
export function sendStep(step: Step, params: Record<string, unknown> = {}): void {
  try {
    void fetch("/api/app-waitlist/event", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step }), keepalive: true }).catch(() => {});
  } catch {
    /* counting is never in the way */
  }
  gaEvent(`app_waitlist_${step}`, params);
}

// ── The shared state, once per tab ──
let state: AppState | null = null;
let asked = false;
const stateListeners = new Set<() => void>();
const STATE_KEY = "tapturf_app_state_v1";
/** How long a tab goes by the state it read, so moving from page to page asks once. */
const STATE_FOR_MS = 10 * 60_000;

function gotState(s: AppState): void {
  state = s;
  // The admin's switch, remembered on the device, so the bar is not drawn and then taken away on the next page.
  const on = stateOn(s);
  const d = snapshot();
  if (on === false && !deviceQuiet(d, Date.now(), IS_APPLE)) saveDevice({ offAt: Date.now() });
  else if (on === true && d.offAt !== null) saveDevice({ offAt: null });
  stateListeners.forEach((l) => l());
}

function askState(): void {
  if (asked) return;
  asked = true;
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(STATE_KEY) ?? "null") as { at?: unknown; state?: unknown } | null;
    if (kept && typeof kept.at === "number" && Date.now() - kept.at < STATE_FOR_MS && Date.now() >= kept.at) {
      gotState(stateFromJson(kept.state));
      return;
    }
  } catch {
    /* nothing kept, or not ours */
  }
  fetch("/api/app-waitlist")
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((j) => {
      const s = stateFromJson(j);
      try {
        window.sessionStorage.setItem(STATE_KEY, JSON.stringify({ at: Date.now(), state: s }));
      } catch {
        /* storage blocked */
      }
      gotState(s);
    })
    .catch(() => {
      /* the bar stays as the page drew it */
    });
}

/** The shared state, or null until it is read. `want` false: never asks. */
export function useAppState(want: boolean, seed: AppState | null = null): AppState | null {
  return useSyncExternalStore(
    (l) => {
      stateListeners.add(l);
      // After the page has settled: the read is never in the way of the page's own work.
      const t = want && !seed ? window.setTimeout(askState, 1500) : null;
      return () => {
        stateListeners.delete(l);
        if (t !== null) window.clearTimeout(t);
      };
    },
    () => seed ?? state,
    () => seed,
  );
}

// ── Whether this person is already on the list ──

type Token = () => Promise<{ token: string } | Record<string, unknown>>;

/** GET /api/app-waitlist/me for the signed-in account (a token) or for the code this device kept. null: could not be read. */
export async function readMine(token: string | null, code: string | null): Promise<MineReply | null> {
  if (!token && !code) return null;
  try {
    const res = await fetch(`/api/app-waitlist/me${token || !code ? "" : `?code=${code}`}`, { cache: "no-store", headers: token ? { Authorization: `Bearer ${token}` } : undefined });
    if (!res.ok) return null;
    const j = (await res.json()) as MineReply;
    return typeof j?.joined === "boolean" ? j : null;
  } catch {
    return null;
  }
}

const asking = new Set<string>();

/**
 * A signed-in account may have joined on another phone: asked once per
 * device and account in ASK_AGAIN_MS, and only by a page that is about to
 * show a prompt. A yes is kept on the device, so no prompt shows again.
 */
export function checkAccountJoined(userId: string, getToken: Token): void {
  const d = snapshot();
  if (d.joined || asking.has(userId)) return;
  if (d.askedFor === userId && d.askedAt !== null && Date.now() - d.askedAt < ASK_AGAIN_MS) return;
  asking.add(userId);
  void (async () => {
    const t = await getToken().catch(() => null);
    const token = t && typeof (t as { token?: unknown }).token === "string" ? (t as { token: string }).token : null;
    if (!token) return;
    const mine = await readMine(token, null);
    if (!mine) return;
    saveDevice(mine.joined ? { joined: true, code: mine.code ?? null, platform: mine.platform ?? null, account: true, founding: mine.founding === true, askedAt: Date.now(), askedFor: userId } : { askedAt: Date.now(), askedFor: userId });
  })().finally(() => asking.delete(userId));
}
