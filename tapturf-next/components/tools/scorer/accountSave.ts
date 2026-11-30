import type { SaveResult } from "../../../lib/matches/saved";
import type { LiveToken } from "./live";

/**
 * Keeping a finished match with the signed-in account (lib/matches/saved.ts):
 * the scorers call keepFinished from their own save, and the Me tab's
 * "save from this phone" calls saveToAccount for each match. Nothing here
 * runs for a guest, and nothing is ever awaited by the scorer: a match is
 * scored and kept on the phone exactly as before, whatever happens here.
 *
 * What was kept is noted on this device so the same match is not sent
 * again on every save: SAVED_NOTE_KEY, localStorage, the match's id on
 * this phone against a short signature (the account, the result line and
 * how many events the match has), the newest 80. Nothing else, and never
 * sent anywhere.
 */
export const SAVED_NOTE_KEY = "tapturf_saved_matches_v1";
const NOTES_KEPT = 80;
/** After an answer that says the history is not there (or full), nothing more is sent for this long. */
const QUIET_MS = 10 * 60_000;

type Notes = Record<string, string>;

/** What a match looked like when it was kept: for this account, with this result and this many events. */
export function savedSig(userId: string, headline: string, events: number): string {
  return `${userId}:${events}:${headline}`.slice(0, 200);
}

export function readNotes(raw: string | null): Notes {
  try {
    const x: unknown = raw ? JSON.parse(raw) : null;
    if (!x || typeof x !== "object" || Array.isArray(x)) return {};
    const out: Notes = {};
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) if (/^[A-Za-z0-9]{1,24}$/.test(k) && typeof v === "string" && v.length <= 200) out[k] = v;
    return out;
  } catch {
    return {};
  }
}

/** The notes with this match's signature first, the newest NOTES_KEPT kept. */
export function withNote(notes: Notes, id: string, sig: string): Notes {
  const rest = Object.entries(notes).filter(([k]) => k !== id);
  return Object.fromEntries([[id, sig] as const, ...rest].slice(0, NOTES_KEPT));
}

function loadNotes(): Notes {
  try {
    return readNotes(localStorage.getItem(SAVED_NOTE_KEY));
  } catch {
    return {};
  }
}

function note(id: string, sig: string) {
  try {
    localStorage.setItem(SAVED_NOTE_KEY, JSON.stringify(withNote(loadNotes(), id, sig)));
  } catch {
    /* storage blocked: it may be sent again, and the server keeps it in place */
  }
}

/** Whether this match, as it stands, is already kept for this account (by this device's notes). */
export function keptAlready(id: string, sig: string): boolean {
  return loadNotes()[id] === sig;
}

/** POST the match. The server builds and keeps the compact scorecard; the answer says what became of it. */
export async function saveToAccount(match: unknown, token: () => Promise<LiveToken>): Promise<SaveResult> {
  let t: LiveToken;
  try {
    t = await token();
  } catch {
    return "unavailable";
  }
  if (!("token" in t)) return "none" in t ? "login" : "unavailable";
  try {
    const res = await fetch("/api/matches", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", Authorization: `Bearer ${t.token}` }, body: JSON.stringify({ match }) });
    const r = ((await res.json().catch(() => null)) as { r?: unknown } | null)?.r;
    return typeof r === "string" && RESULTS.has(r) ? (r as SaveResult) : "unavailable";
  } catch {
    return "unavailable";
  }
}
const RESULTS = new Set<string>(["ok", "login", "off", "full", "removed", "not_finished", "bad", "slow", "unavailable"] satisfies SaveResult[]);

/** Whether an answer settles the match as it stands: kept, or never to be kept (taken off the history, or not a match the server reads). */
export function settles(r: SaveResult): boolean {
  return r === "ok" || r === "removed" || r === "bad";
}

const out = new Set<string>();
let quietUntil = 0;

/**
 * From a scorer's own save: a finished match of someone signed in that is
 * not kept yet as it stands goes to their account, in the background.
 * Returns at once; nothing is shown and nothing waits on it. A guest, a
 * match still being played, and a match already kept do nothing at all.
 */
export function keepFinished(o: { userId: string | null | undefined; id: string; status: "live" | "done"; headline: string; events: number; match: unknown; token: () => Promise<LiveToken>; now?: number }): void {
  const now = o.now ?? Date.now();
  if (!o.userId || o.status !== "done" || now < quietUntil) return;
  const sig = savedSig(o.userId, o.headline, o.events);
  const key = `${o.id}:${sig}`;
  if (out.has(key) || keptAlready(o.id, sig)) return;
  out.add(key);
  void saveToAccount(o.match, o.token)
    .then((r) => {
      if (settles(r)) note(o.id, sig);
      // No history in the database yet, or it is full: leave it be for a while. The Me tab says full and offers the rest.
      else if (r === "off" || r === "full") quietUntil = Date.now() + QUIET_MS;
    })
    .finally(() => out.delete(key));
}

/** After a save made elsewhere (the Me tab's "save from this phone"): note it, so the scorer does not send it again. */
export function noteKept(id: string, sig: string): void {
  note(id, sig);
}
