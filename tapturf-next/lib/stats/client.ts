import type { StatRow } from "./career";
import type { ImportMethod, Imported, ImportedNumbers } from "./imported";
import type { ImportReadResponse, ImportSaveBody, ImportSaveResponse } from "./importRoutes";
import type { StatsHideBody, StatsResponse } from "./routes";

/**
 * Browser side of the player's own cricket stats (GET and POST
 * /api/me/stats): one read shared by everything on a page that shows
 * them (the Me card's row, the Matches tab, the Passport, the signed-in
 * home), kept in memory for a minute per account and never in storage.
 * A match taken out, or counted again, changes the kept copy at once and
 * tells every view. rows null: stats are not available (before the
 * database has them, or a failed read), and every view draws nothing.
 */

type Token = () => Promise<object>;

const FRESH_MS = 60_000;
/** imported: the self-declared CricHeroes set; null for none, undefined when that part is not available. */
const kept = new Map<string, { rows: StatRow[] | null; imported: Imported | null | undefined; at: number }>();
const waiting = new Map<string, Promise<StatRow[] | null>>();
const listeners = new Set<() => void>();

const tokenOf = async (getToken: Token): Promise<string | null> => {
  const t = (await getToken()) as { token?: unknown };
  return typeof t.token === "string" && t.token ? t.token : null;
};

/** What this page already knows: the rows, null (not available), or undefined (not read yet). */
export function keptMyStats(userId: string): StatRow[] | null | undefined {
  return kept.get(userId)?.rows;
}

/** Called whenever the kept copy changes; returns the way to stop. */
export function onMyStats(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The player's own rows, read at most once a minute however many views ask. Never throws. */
export function loadMyStats(userId: string, getToken: Token): Promise<StatRow[] | null> {
  const have = kept.get(userId);
  if (have && Date.now() - have.at < FRESH_MS) return Promise.resolve(have.rows);
  const running = waiting.get(userId);
  if (running) return running;
  const p = (async () => {
    let rows: StatRow[] | null = null;
    let imported: Imported | null | undefined;
    try {
      const token = await tokenOf(getToken);
      if (token) {
        const res = await fetch("/api/me/stats", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
        const body = (res.ok ? await res.json() : { rows: null }) as StatsResponse;
        rows = Array.isArray(body.rows) ? body.rows : null;
        imported = body.imported === undefined ? undefined : body.imported;
      }
    } catch {
      rows = null;
      imported = undefined;
    }
    kept.set(userId, { rows, imported, at: Date.now() });
    waiting.delete(userId);
    for (const fn of listeners) fn();
    return rows;
  })();
  waiting.set(userId, p);
  return p;
}

/** Take one match out of my stats (hide true) or count it again. True when it was saved; the kept copy follows. */
export async function hideMyStat(userId: string, getToken: Token, row: Pick<StatRow, "code" | "match">, hide: boolean): Promise<boolean> {
  try {
    const token = await tokenOf(getToken);
    if (!token) return false;
    const body: StatsHideBody = { code: row.code, match: row.match, hide };
    const res = await fetch("/api/me/stats", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
    if (!res.ok) return false;
  } catch {
    return false;
  }
  const have = kept.get(userId);
  if (have?.rows) {
    kept.set(userId, { ...have, rows: have.rows.map((r) => (r.code === row.code && r.match === row.match ? { ...r, hidden: hide } : r)) });
    for (const fn of listeners) fn();
  }
  return true;
}

/** The player's self-declared CricHeroes set this page knows: the set, null (none), or undefined (not read yet, or not available). */
export function keptMyImport(userId: string): Imported | null | undefined {
  return kept.get(userId)?.imported;
}

function keepImport(userId: string, imported: Imported | null): void {
  const have = kept.get(userId);
  kept.set(userId, { rows: have?.rows ?? null, at: have?.at ?? Date.now(), imported });
  for (const fn of listeners) fn();
}

const today = (): string => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

/** Save my own set. ok: the kept copy follows, with the link as the server read it. Else why not, in the route's words. */
export async function saveMyImport(userId: string, getToken: Token, link: string, numbers: ImportedNumbers, method: ImportMethod): Promise<ImportSaveResponse | { error: "network" }> {
  try {
    const token = await tokenOf(getToken);
    if (!token) return { error: "network" };
    const body: ImportSaveBody = { link, numbers, method, agree: true };
    const res = await fetch("/api/me/stats/import", { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
    const out = (await res.json().catch(() => ({ error: "unavailable" }))) as ImportSaveResponse;
    if ("ok" in out) keepImport(userId, { source: "cricheroes", link: out.link, method, on: today(), n: numbers });
    return "ok" in out || "error" in out ? out : { error: "unavailable" };
  } catch {
    return { error: "network" };
  }
}

/** Take my own set off. True when it is off. */
export async function clearMyImport(userId: string, getToken: Token): Promise<boolean> {
  try {
    const token = await tokenOf(getToken);
    if (!token) return false;
    const res = await fetch("/api/me/stats/import", { method: "DELETE", headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!res.ok) return false;
  } catch {
    return false;
  }
  keepImport(userId, null);
  return true;
}

/** Have my screenshots read: a first draft of the form, or why not. Nothing is saved by this. */
export async function readMyShots(getToken: Token, shots: { media: string; data: string }[]): Promise<ImportReadResponse | { error: "network" }> {
  try {
    const token = await tokenOf(getToken);
    if (!token) return { error: "network" };
    const res = await fetch("/api/me/stats/import/read", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ shots }), cache: "no-store" });
    const out = (await res.json().catch(() => ({ error: "unavailable" }))) as ImportReadResponse;
    return "numbers" in out || "error" in out ? out : { error: "unavailable" };
  } catch {
    return { error: "network" };
  }
}
