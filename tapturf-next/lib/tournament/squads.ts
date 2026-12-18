import { readAwardName } from "./awards";
import { MAX_TEAMS, type Settings } from "./types";

/**
 * A team's players, typed by the organiser (the site owner, 18 Dec 2026:
 * "on website when someone starts a tournament they are nto able to add
 * players to the teams. Fix it asap"). Until now a tournament's teams got
 * players only from a player auction; without one, every match's names
 * were typed again in the scorer. Here the organiser gives each team its
 * players once: they show as Squads on the tournament's page, and fill the
 * scorer's name lists when a match is scored live.
 *
 * Kept in the tournament's settings as squads, team id to a list of names,
 * as the team owners are (owners.ts), so it needs no new column: the
 * database's settings check takes a key it does not name. What it does
 * hold is the whole settings to SETTINGS_ROOM bytes, so a save that would
 * pass it is refused here first, in plain words (fitsRoom).
 *
 * A name is a name: no phone number, address or link (the awards' own
 * rule). These are names the organiser typed, not accounts: nothing about
 * them reaches anyone's profile or stats. Pure, relative imports only
 * (npm run test:tournament).
 */

export const SQUAD_MAX = 20;
export const SQUAD_NAME_MAX = 24;
/** The database holds a tournament's settings to 4000 bytes (20261227_tournament_settings_room.sql); a little is left spare. */
export const SETTINGS_ROOM = 3900;

export const SQUAD_COPY = {
  label: "Players",
  optional: "optional",
  hint: `One per line, or commas. Up to ${SQUAD_MAX}.`,
  placeholder: "Rohan Patil\nImran Shaikh\nAsha Rao",
  note: "They show under Squads on the tournament's page, and fill in this team's names when a match is scored live.",
  badName: (line: string) => `"${line}" is not a name. Type names only: no phone number, email or link.`,
  tooMany: `A team's list holds ${SQUAD_MAX} players at most.`,
  noRoom: "That is more names than this tournament can keep. Shorten the lists a little (first names are enough), then save again.",
  title: "Squads",
  sub: "Added by the organiser.",
  count: (n: number) => `${n} ${n === 1 ? "player" : "players"}`,
  rowNone: "Name, short code, owner and players",
  created: "Add each team's players under Manage: tap a team.",
} as const;

/** A name as typed, tidied; "" when it is not one. */
export const readSquadName = (x: unknown): string => readAwardName(x).slice(0, SQUAD_NAME_MAX).trim();

/** One team's names, each once (whatever the case), in the order given, SQUAD_MAX at most. */
function tidy(list: readonly unknown[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const x of list) {
    const name = readSquadName(x);
    const k = name.toLowerCase();
    if (!name || seen.has(k)) continue;
    seen.add(k);
    out.push(name);
    if (out.length >= SQUAD_MAX) break;
  }
  return out;
}

/** What was stored, read whole: team ids (1 to 16) to their names; null for none. */
export function readSquads(x: unknown): Record<string, string[]> | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    if (!/^([1-9]|1[0-6])$/.test(k) || Number(k) > MAX_TEAMS || !Array.isArray(v)) continue;
    const names = tidy(v);
    if (names.length) out[k] = names;
  }
  return Object.keys(out).length ? out : null;
}

/** A team's players as the organiser typed them; none when it has no list. */
export function squadOf(settings: Pick<Settings, "squads">, team: number | null): string[] {
  return team === null ? [] : (settings.squads?.[String(team)] ?? []);
}

/** Whether any team has players typed. */
export const hasSquads = (settings: Pick<Settings, "squads">): boolean => Object.values(settings.squads ?? {}).some((l) => l.length > 0);

/**
 * What the Players box holds, read: the names, or the first line that is
 * no name, or that there are too many. An empty box is an empty list.
 */
export function readSquadText(text: string): { ok: string[] } | { error: string } {
  const lines = text
    .split(/[\n,;]+/)
    .map((l) => l.replace(/^\s*\d{1,2}\s*[.)]\s*/, "").trim())
    .filter(Boolean);
  for (const line of lines) if (!readSquadName(line)) return { error: SQUAD_COPY.badName(line.slice(0, 30)) };
  const names = tidy(lines);
  const distinct = new Set(lines.map((l) => readSquadName(l).toLowerCase())).size;
  return distinct > SQUAD_MAX ? { error: SQUAD_COPY.tooMany } : { ok: names };
}

/**
 * The settings with one team's players set; an empty list takes them away.
 * The squads key is always there afterwards, empty when no team has any:
 * a save that names the key is one that means to change it (payload.ts
 * keepSquads), and the server keeps no empty one.
 */
export function withSquad(settings: Settings, team: number, names: readonly string[]): Settings {
  const next = { ...(settings.squads ?? {}) };
  const list = tidy(names);
  if (list.length) next[String(team)] = list;
  else delete next[String(team)];
  return { ...settings, squads: next };
}

/**
 * How long the database will find these settings: jsonb written as text
 * puts a space after every colon and comma, and counts bytes, not letters.
 */
export function storedBytes(v: unknown): number {
  if (v === null || v === undefined) return 4;
  if (typeof v === "string") return new TextEncoder().encode(JSON.stringify(v)).length;
  if (typeof v === "number" || typeof v === "boolean") return String(v).length;
  if (Array.isArray(v)) return 2 + v.reduce((n: number, x) => n + storedBytes(x), 0) + Math.max(0, v.length - 1) * 2;
  const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
  return 2 + entries.reduce((n, [k, x]) => n + storedBytes(k) + 2 + storedBytes(x), 0) + Math.max(0, entries.length - 1) * 2;
}

/** Whether the settings fit what the database keeps. */
export const fitsRoom = (settings: Settings): boolean => storedBytes(settings) <= SETTINGS_ROOM;

/**
 * A settings change from a page or an app that does not know squads (it
 * sends the settings whole, without the key): the squads already kept stay.
 * One that names the key, even empty, is taken as it is.
 */
export function keepSquads(next: Settings, sent: unknown, stored: Pick<Settings, "squads"> | null): Settings {
  const named = !!sent && typeof sent === "object" && Object.prototype.hasOwnProperty.call(sent, "squads");
  if (named || !stored?.squads || !hasSquads(stored)) return next;
  return { ...next, squads: stored.squads };
}
