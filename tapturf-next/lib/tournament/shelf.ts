import type { LocalTournament } from "./planned";

/**
 * More than one tournament on a phone (the site owner, 7 Dec 2026, of the
 * Cricket Tournament Manager with one tournament open and only "Reset"
 * beside it: "Why is there no create a new tournament or manage your
 * current tournaments etc etc here?"). The tool still works on one
 * tournament at a time (tapturf_tournament_v1); the others wait here, in
 * the same browser (tapturf_tournaments_saved_v1), newest first. "New
 * tournament" puts the open one aside instead of clearing it, and any one
 * put aside can be opened again, which puts the open one aside in turn.
 * A tournament is told apart by when it was started. Nothing leaves the
 * phone. Pure, relative imports only (npm run test:tournament).
 */
export const SHELF_KEY = "tapturf_tournaments_saved_v1";
/** The most tournaments kept aside; the oldest drops off past it. */
export const SHELF_MAX = 12;

/** The list with this tournament on it (in place of an older copy of itself), newest first, SHELF_MAX at most. */
export function shelve(list: readonly LocalTournament[], t: LocalTournament): LocalTournament[] {
  return [t, ...list.filter((x) => x.startedAt !== t.startedAt)].sort((a, b) => b.startedAt - a.startedAt).slice(0, SHELF_MAX);
}

/** One taken off the list to be opened: the list without it, and the one picked (null when it is not there). */
export function unshelve(list: readonly LocalTournament[], startedAt: number): { list: LocalTournament[]; picked: LocalTournament | null } {
  const picked = list.find((x) => x.startedAt === startedAt) ?? null;
  return { list: picked ? list.filter((x) => x.startedAt !== startedAt) : [...list], picked };
}

const FORMAT_WORD: Record<LocalTournament["format"], string> = { bilateral: "Series", tri: "Tri-series", roundrobin: "Round robin" };
const things = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const SHELF_COPY = {
  title: "Your tournaments on this phone",
  fresh: "New tournament",
  open: "Open",
  now: "Open now",
  remove: "Delete",
  note: "Kept in this browser, not in your account.",
  liveLead: "Tournaments you run live are on the Me tab, under Matches.",
  liveLink: "See them",
  untitled: "Untitled tournament",
} as const;

export const shelfName = (t: Pick<LocalTournament, "name">) => t.name.trim() || SHELF_COPY.untitled;
/** "Tri-series · 3 teams · 2 results · started 5 Dec": what a row says under the name. */
export function shelfLine(t: LocalTournament): string {
  const day = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(new Date(t.startedAt));
  return `${FORMAT_WORD[t.format]} · ${things(t.teams.length, "team")} · ${t.matches.length === 0 ? "no results yet" : things(t.matches.length, "result")} · started ${day}`;
}
/** Said once after "New tournament": the one that was open is not lost. */
export const keptLine = (t: Pick<LocalTournament, "name">) => `${shelfName(t)} is kept under "${SHELF_COPY.title}". Open it again any time.`;
/** Asked before one is deleted for good. */
export const removeAsk = (t: Pick<LocalTournament, "name">) => `Delete ${shelfName(t)} from this phone? Its results go with it.`;
