import { readAwardName } from "./awards";
import { MAX_TEAMS, type Settings } from "./types";

/**
 * A team's owner, and whether the owner also plays (the site owner, 7 Dec
 * 2026: "give an option to show if Owner is also a player or no, like a
 * toggle. In Auction as well as tournaments"). An auction's teams already
 * had an owner's name; a tournament's teams had none. Here the organiser
 * can give each team its owner's name and say the owner also plays. It is
 * kept in the tournament's settings as owners, team id to { name, plays },
 * so it needs no new column (the database's settings check takes a key it
 * does not name). Shown under the table on the tournament's page, and an
 * owner who plays is in that team's list of names when a match is scored.
 * A name is a name: no phone number, address or link (the awards' own
 * rule). Pure, relative imports only (npm run test:tournament).
 */
export type TeamOwner = { name: string; plays: boolean; u?: string };
/**
 * u: the owner's TapTurf username, picked by the organiser (the site owner, 13 Dec 2026, asked about it by name:
 * "Go ahead with all"). Kept in the same settings, so still no new column. It is never shown as stored: every read
 * the server serves goes through the live links' own tag check (lib/live/tags.ts, public.live_tags_check), which
 * drops the username of anyone who turned "Let others find and tag me" off and turns an old username into the
 * current one (ownerTagNames, withOwnerTags below).
 */
const USERNAME = /^[a-z][a-z0-9_]{2,19}$/;
export const OWNER_NAME_MAX = 30;

export const OWNER_COPY = {
  label: "Owner's name",
  optional: "optional",
  toggle: "The owner also plays",
  toggleSub: "Shown on the tournament's page, and the owner's name is in this team's list when a match is scored.",
  badName: "Type the owner's name only: no phone number, email or link.",
  needsName: "Type the owner's name first.",
  title: "Team owners",
  owner: "Owner",
  plays: "also plays",
} as const;

/** A name as typed, tidied; "" when it is not one. */
export const readOwnerName = (x: unknown): string => readAwardName(x).slice(0, OWNER_NAME_MAX).trim();

/** What was stored, read whole: team ids (1 to 16) to a name and a yes or no; null for none. */
export function readOwners(x: unknown): Record<string, TeamOwner> | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const out: Record<string, TeamOwner> = {};
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    if (!/^([1-9]|1[0-6])$/.test(k) || Number(k) > MAX_TEAMS) continue;
    if (!v || typeof v !== "object" || Array.isArray(v)) continue;
    const name = readOwnerName((v as Record<string, unknown>).name);
    if (!name) continue;
    const u = (v as Record<string, unknown>).u;
    out[k] = { name, plays: (v as Record<string, unknown>).plays === true, ...(typeof u === "string" && USERNAME.test(u) ? { u } : {}) };
  }
  return Object.keys(out).length ? out : null;
}

/** A team's owner, or null when it has none named. */
export function ownerOf(settings: Pick<Settings, "owners">, team: number | null): TeamOwner | null {
  return team === null ? null : (settings.owners?.[String(team)] ?? null);
}

/** The settings with one team's owner set; null (or no name) takes the owner away. */
export function withOwner(settings: Settings, team: number, owner: TeamOwner | null): Settings {
  const { owners, ...rest } = settings;
  const next = { ...(owners ?? {}) };
  const name = owner ? readOwnerName(owner.name) : "";
  if (name) next[String(team)] = { name, plays: owner?.plays === true, ...(owner?.u && USERNAME.test(owner.u) ? { u: owner.u } : {}) };
  else delete next[String(team)];
  return Object.keys(next).length ? { ...rest, owners: next } : rest;
}

/** Every owner's username, once each (for the server's tag check). */
export function ownerTagNames(settings: Pick<Settings, "owners">): string[] {
  return [...new Set(Object.values(settings.owners ?? {}).flatMap((o) => (o.u ? [o.u] : [])))];
}

/** The settings with each owner's username as the check says it is now: the current name, or none at all. */
export function withOwnerTags<S extends Pick<Settings, "owners">>(settings: S, current: Map<string, string>): S {
  if (!settings.owners) return settings;
  const owners: Record<string, TeamOwner> = {};
  for (const [k, o] of Object.entries(settings.owners)) {
    const { u, ...rest } = o;
    const now = u ? current.get(u) : undefined;
    owners[k] = now ? { ...rest, u: now } : rest;
  }
  return { ...settings, owners };
}

/** "Owner: Asha, also plays" / "Owner: Asha". */
export const ownerLine = (o: TeamOwner): string => `${OWNER_COPY.owner}: ${o.name}${o.plays ? `, ${OWNER_COPY.plays}` : ""}`;

/**
 * A team's names for scoring with its owner among them when the owner plays: the owner first, never twice (a name
 * already on the list, any case, stays where it is).
 */
export function namesWithOwner(names: readonly string[], owner: TeamOwner | null): string[] {
  if (!owner || !owner.plays || names.some((n) => n.trim().toLowerCase() === owner.name.toLowerCase())) return [...names];
  return [owner.name, ...names];
}
