import { USERNAME_RE } from "../account/tag";

/**
 * A squad's members who have a TapTurf profile, as a list of name and
 * username (lib/cricket/squadTags.ts tags a match's players from one).
 * Kept apart from squadTags.ts so what only carries the list (the
 * tournament's score hand-off, lib/tournament/store.ts) does not load the
 * scoring engine. Pure, relative imports only.
 */

/** One squad member who has a profile: the name as the squad has it, and the username. */
export type NameTag = { name: string; u: string };
/** A side's list at most. */
export const NAME_TAGS_MAX = 30;

/** A list of name tags read whole: a name of 1 to 40 characters and a real username; anything else is left out. */
export function readNameTags(v: unknown): NameTag[] {
  const out: NameTag[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    if (typeof o.name !== "string" || typeof o.u !== "string") continue;
    const name = o.name.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
    if (!name || name.length > 40 || !USERNAME_RE.test(o.u)) continue;
    out.push({ name, u: o.u });
    if (out.length >= NAME_TAGS_MAX) break;
  }
  return out;
}
