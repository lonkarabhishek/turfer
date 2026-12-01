import { isRef } from "./invites";

/**
 * Regulars of a repeat game (the site owner, 1 Dec 2026: "regular squads,
 * reminders and replacement player discovery through Ready to Play";
 * supabase/migrations/20261212_game_squads.sql). A repeat's host keeps up
 * to 30 regulars, picked from the people of their earlier games. Three
 * days before each game of the repeat that has a spot free, the regulars
 * not in it are asked "are you in?" in the app, and reminded once the day
 * before. A regular can leave, and then that host cannot add them to any
 * of their repeats again. Pure: shapes, strict parses, words.
 */

export const SQUAD_MAX = 30;
/** The job's hours, for the words that explain it (the migration's ask_hours and remind_hours). */
export const SQUAD_ASK_DAYS = 3;

export type SquadMember = { ref: string; name: string; photo: string | null };
export type SquadCandidate = SquadMember & { games: number; series: boolean };
/** What the host's card reads. on false: the database has no regulars yet. */
export type SquadResponse = { on: boolean; host: true; active: boolean; max: number; squad: SquadMember[]; can: SquadCandidate[] } | { on: boolean; host: false; mine: boolean };
export type SquadResult = { r: "ok" } | { r: "no"; why: "own" | "left" | "cool" } | { r: "many" | "limit" | "away" | "closed" | "gone" | "not_host" | "bad" | "off" | "unavailable" | "login" | "slow" };

const photoOf = (v: unknown): string | null => (typeof v === "string" && /^https:\/\//.test(v) && v.length <= 600 ? v : null);

function member(row: unknown): SquadMember | null {
  if (!row || typeof row !== "object") return null;
  const o = row as Record<string, unknown>;
  if (!isRef(o.ref) || typeof o.name !== "string" || !o.name.trim() || o.name.length > 40) return null;
  return { ref: o.ref, name: o.name, photo: photoOf(o.photo) };
}

export function parseSquad(raw: unknown): SquadMember[] {
  return Array.isArray(raw) ? raw.map(member).filter((m): m is SquadMember => m !== null).slice(0, SQUAD_MAX) : [];
}

export function parseCandidates(raw: unknown): SquadCandidate[] {
  if (!Array.isArray(raw)) return [];
  const out: SquadCandidate[] = [];
  for (const row of raw) {
    const m = member(row);
    if (!m) continue;
    const o = row as Record<string, unknown>;
    out.push({ ...m, games: typeof o.games === "number" && Number.isInteger(o.games) && o.games > 0 ? o.games : 1, series: o.series === true });
    if (out.length >= 30) break;
  }
  return out;
}

export const SQUAD_COPY = {
  title: "Regulars",
  lead: `Your regulars are asked ${SQUAD_ASK_DAYS} days before each game whether they're in, and reminded once the day before. It holds no spot for them.`,
  manage: "Manage regulars",
  loading: "Loading regulars…",
  none: "No regulars yet.",
  count: (n: number) => `${n} of ${SQUAD_MAX}`,
  addTitle: "Add from your earlier games",
  addNone: "Nobody to add yet. People who play in your games will show here.",
  add: "Add",
  remove: (name: string) => `Remove ${name} from the regulars`,
  seriesTag: "Played this repeat",
  games: (n: number) => `${n} game${n === 1 ? "" : "s"} with you`,
  stopped: "This repeat has stopped, so it takes no new regulars.",
  failed: "That didn't go through. Check your connection and try again.",
  notYet: "Regulars aren't available yet.",
  // The regular's side.
  leave: "Leave the regulars",
  left: "You've left the regulars. You won't be asked about this host's repeat games again.",
} as const;

/** What to tell a host whose change did not go. */
export function squadProblem(r: SquadResult): string {
  switch (r.r) {
    case "ok":
      return "";
    case "no":
      return r.why === "left" ? "They left your regulars, so they can't be added again." : r.why === "cool" ? "They said they couldn't make one of your games lately. Try again in a couple of weeks." : "That's you.";
    case "many":
      return `A repeat can have ${SQUAD_MAX} regulars.`;
    case "limit":
      return "That's a lot of regulars added today. Add more tomorrow.";
    case "away":
      return "They're no longer on this list.";
    case "closed":
      return SQUAD_COPY.stopped;
    case "off":
      return SQUAD_COPY.notYet;
    case "login":
      return "Sign in again to change your regulars.";
    default:
      return SQUAD_COPY.failed;
  }
}
