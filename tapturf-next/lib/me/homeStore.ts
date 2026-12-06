import { hasSignIn, signInKnown, signInToken } from "../account/client";
import type { MeHome, MeHomeResponse } from "./home";

/**
 * GET /api/me/home in the browser: read when something on the page asks
 * (wantMeHome), kept in this tab's memory for a minute and shared by the
 * signed-in home and the Me tab, so moving between them reads it once.
 * Nothing is kept in storage. The token is read quietly: a missing phone
 * sign-in only means nothing to show here, never a sign-out. Browser only.
 */

/** Read again when asked after this long. */
export const ME_HOME_FRESH_MS = 60_000;

export type MeHomeEntry = { userId: string; at: number; home: MeHome | null };

let mem: MeHomeEntry | null = null;
let inflight: { userId: string; p: Promise<void> } | null = null;
const listeners = new Set<() => void>();
const emit = () => {
  for (const l of listeners) l();
};

const shaped = (d: unknown): d is MeHomeResponse => {
  const h = (d as { home?: unknown } | null)?.home;
  if (h === null) return true;
  const x = h as Partial<MeHome> | undefined;
  return !!x && Array.isArray(x.auctions) && Array.isArray(x.contacted) && Array.isArray(x.live) && Array.isArray(x.tagged) && Array.isArray(x.tournaments);
};

async function read(userId: string): Promise<void> {
  let home: MeHome | null = null;
  try {
    if (hasSignIn() === null) await signInKnown(5_000);
    const t = await signInToken();
    if ("token" in t) {
      const res = await fetch("/api/me/home", { cache: "no-store", headers: { Authorization: `Bearer ${t.token}` } });
      const body = res.ok ? ((await res.json()) as unknown) : null;
      if (shaped(body)) home = body.home;
    }
  } catch {
    /* nothing to show this time */
  }
  mem = { userId, at: Date.now(), home };
  emit();
}

export function subscribeMeHome(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** What this tab knows for that person, or null before the first answer. */
export function meHomeOf(userId: string | null): MeHomeEntry | null {
  return userId && mem?.userId === userId ? mem : null;
}

/** Something on the page shows it: read it unless it was read in the last minute (or is on its way). */
export function wantMeHome(userId: string, freshMs = ME_HOME_FRESH_MS): void {
  if (mem?.userId === userId && Date.now() - mem.at < freshMs) return;
  if (inflight?.userId === userId) return;
  const p = read(userId).finally(() => {
    if (inflight?.p === p) inflight = null;
  });
  inflight = { userId, p };
}

/** Signed out: nothing of theirs stays in this tab. */
export function forgetMeHome(): void {
  mem = null;
  emit();
}
