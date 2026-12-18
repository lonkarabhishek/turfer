import { accountRpcIfThere } from "../account/server";
import { profileOwner } from "../profile/server";
import { careerOf, careersByKind, hasCareer, type Career } from "./career";
import type { MatchKind } from "../cricket/kind";
import { readImported, type ImportMethod, type Imported, type ImportedNumbers } from "./imported";
import { readStatRowsOf } from "./server";

/**
 * Server side of a player's self-declared CricHeroes numbers
 * (lib/stats/imported.ts has the rules; 20261230_player_imports.sql
 * keeps the set). Before that file is applied every function here finds
 * no database function and answers "not there", and nothing about
 * CricHeroes shows anywhere. Never throws.
 */

/** A database without the functions is asked again only after a minute, per instance. */
const MISSING_WAIT_MS = 60_000;
let offUntil = 0;

/** The account's own set. null: it has none (or took it off). undefined: not available (before the file, or the read failed). */
export async function readImportOf(userId: string): Promise<Imported | null | undefined> {
  if (Date.now() < offUntil) return undefined;
  const r = await accountRpcIfThere("player_import_of", { p_user_id: userId });
  if ("missing" in r) {
    offUntil = Date.now() + MISSING_WAIT_MS;
    return undefined;
  }
  if (!("data" in r) || r.data.r !== "ok") return undefined;
  return r.data.import == null ? null : readImported(r.data.import);
}

export type SaveResult = "ok" | "bad" | "limit" | "none" | "unavailable";

/** Save the player's own set, written over the one before. */
export async function saveImport(userId: string, link: string | null, numbers: ImportedNumbers, method: ImportMethod): Promise<SaveResult> {
  // Only what was given travels: the database leaves the rest out the same way.
  const given = Object.fromEntries(Object.entries(numbers).filter(([, v]) => v !== null && v !== false));
  const r = await accountRpcIfThere("player_import_set", { p_user_id: userId, p_link: link, p_numbers: given, p_method: method });
  if (!("data" in r)) return "unavailable";
  const a = r.data.r;
  return a === "ok" || a === "bad" || a === "limit" || a === "none" ? a : "unavailable";
}

/** Take the player's own set off. none: there was none showing. */
export async function clearImport(userId: string): Promise<"ok" | "none" | "unavailable"> {
  const r = await accountRpcIfThere("player_import_clear", { p_user_id: userId });
  if (!("data" in r)) return "unavailable";
  return r.data.r === "ok" || r.data.r === "none" ? r.data.r : "unavailable";
}

/** Count one screenshot read for this account today, before the pictures are read. limit: no more today. */
export async function noteImportRead(userId: string): Promise<"ok" | "limit" | "unavailable"> {
  const r = await accountRpcIfThere("player_import_read_note", { p_user_id: userId });
  if (!("data" in r)) return "unavailable";
  return r.data.r === "ok" || r.data.r === "limit" ? r.data.r : "unavailable";
}

/**
 * The cricket numbers on a public profile (/u/<username>), from one look
 * at whose profile it is: the totals scored on TapTurf (never a match
 * they took out, and totals alone) and the self-declared set, each null
 * when there is nothing to show or it could not be read. Only for a
 * username whose profile is public now. The profile shows without what
 * is missing.
 */
export async function loadPublicCricket(username: string): Promise<{ career: Career | null; imported: Imported | null; careerByKind?: { kind: MatchKind; career: Career }[] }> {
  const none = { career: null, imported: null };
  try {
    const owner = await profileOwner(username);
    if (!("ok" in owner) || !owner.ok) return none;
    const [rows, imported] = await Promise.all([readStatRowsOf(owner.ok), readImportOf(owner.ok)]);
    const career = rows ? careerOf(rows) : null;
    const byKind = rows && hasCareer(career) ? careersByKind(rows) : undefined;
    return { career: hasCareer(career) ? career : null, imported: imported ?? null, ...(byKind ? { careerByKind: byKind } : {}) };
  } catch (e) {
    console.warn("stats: public cricket read failed", e);
    return none;
  }
}
