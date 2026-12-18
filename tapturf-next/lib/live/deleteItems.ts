/**
 * Deleting a match, a tournament or an auction, by its scorer or organiser (the site owner, 16 Dec 2026: "Give
 * option to delete matches, tournaments etc for the scorer, organiser", "confirm twice and thrice with way like type
 * Delete to confirm delete", "Delete stats too", and "Go with all five": a tournament's matches and their stats go
 * with it, any time, at once, nothing kept to undo). supabase/migrations/20270125_delete_and_scorer.sql does it;
 * this file is the routes' rules and every word the confirm says, for the website and the app (the app copies it).
 *
 *   POST /api/live/<code>/delete, /api/tournament/<code>/delete, /api/auction/<code>/delete
 *     { secret?, apply?, confirm? } with an optional sign-in (Authorization: Bearer).
 *     apply false or left out: only asks, { ask: DeleteAsk } for the confirm.
 *     apply true: needs confirm "Delete" (typed by the person; the server checks it too), deletes at once,
 *     { done: true }.
 *   Refusals: 400 bad, 401 login (neither a secret nor a sign-in), 403 forbidden (not the scorer or organiser),
 *   404 not_found, 410 gone, 429 slow, 503 unavailable or delete_off (before the database file is applied).
 * Pure, relative imports only (npm run test:live).
 */

export type DeleteKind = "match" | "tournament" | "auction";

export const DELETE_FN: Record<DeleteKind, string> = { match: "live_match_delete", tournament: "tournament_delete", auction: "auction_delete" };

/** The word to type before the last button works. */
export const DELETE_WORD = "Delete";

const SECRET_RE = /^[0-9a-f]{64}$/;

export type DeleteBody = { secret: string | null; apply: boolean };

/** A request's body; null for anything else, and for apply without the typed word. */
export function parseDeleteBody(raw: unknown): DeleteBody | null {
  if (raw === null || raw === undefined) return { secret: null, apply: false };
  if (typeof raw !== "object" || Array.isArray(raw)) return null;
  const b = raw as Record<string, unknown>;
  if (b.secret !== undefined && b.secret !== null && (typeof b.secret !== "string" || !SECRET_RE.test(b.secret))) return null;
  if (b.apply !== undefined && typeof b.apply !== "boolean") return null;
  const apply = b.apply === true;
  if (apply && !typedDelete(b.confirm)) return null;
  return { secret: typeof b.secret === "string" ? b.secret : null, apply };
}

/** Whether the typed confirm says Delete (spaces round it and the letters' case do not matter). */
export function typedDelete(x: unknown): boolean {
  return typeof x === "string" && x.trim().toLowerCase() === DELETE_WORD.toLowerCase();
}

/** What deleting would take, for the confirm. */
export type DeleteAsk = {
  kind: DeleteKind;
  name: string | null;
  /** Players whose stats go with it (a match, or a tournament's matches). */
  players: number;
  /** A tournament's scored matches. */
  matches: number;
  /** An auction's teams. */
  teams: number;
  /** A match that is a tournament's fixture. */
  inTournament: boolean;
};

export type DeleteAnswer =
  | { error: "forbidden" | "gone" | "bad" | "unavailable" }
  | { ask: DeleteAsk }
  | { done: { players: number; lives: string[]; tournaments: string[]; auctions: string[] } };

const num = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
const codes = (x: unknown): string[] => (Array.isArray(x) ? x.filter((c): c is string => typeof c === "string" && /^[a-z0-9]{12}$/.test(c)) : []);

/** The database's answer, as the route answers it. */
export function toDeleteAnswer(kind: DeleteKind, data: unknown): DeleteAnswer {
  if (!data || typeof data !== "object") return { error: "unavailable" };
  const d = data as Record<string, unknown>;
  if (d.r === "gone") return { error: "gone" };
  if (d.r === "bad") return { error: "bad" };
  if (d.r !== "ok") return { error: "unavailable" };
  if (d.mine !== true) return { error: "forbidden" };
  if (d.done === true) {
    const t = typeof d.tournament === "string" ? [d.tournament] : [];
    return { done: { players: num(d.players), lives: codes(d.lives), tournaments: codes(kind === "auction" ? t : d.tournaments), auctions: codes(d.auctions) } };
  }
  return {
    ask: {
      kind,
      name: typeof d.name === "string" && d.name.trim() ? d.name.trim() : null,
      players: num(d.players),
      matches: num(d.matches),
      teams: num(d.teams),
      inTournament: codes(d.tournaments).length > 0,
    },
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The first confirm's title. */
export function deleteTitle(kind: DeleteKind): string {
  return kind === "match" ? "Delete this match?" : kind === "tournament" ? "Delete this tournament?" : "Delete this auction?";
}

/** What the first confirm says, from what the server answered. Never softer than what happens. */
export function deleteLines(a: DeleteAsk): string[] {
  const lines: string[] = [];
  const stats = (n: number) =>
    n > 0 ? `The stats of ${plural(n, "player", "players")} from ${a.kind === "match" ? "this match" : "these matches"} are deleted too, so ${n === 1 ? "it leaves their profile" : "they leave their profiles"}.` : null;
  if (a.kind === "match") {
    lines.push("The scorecard comes off TapTurf right away, for everyone who has the link.");
    const s = stats(a.players);
    if (s) lines.push(s);
    if (a.inTournament) lines.push("Its tournament loses this match's scorecard and result.");
  } else if (a.kind === "tournament") {
    lines.push(`${a.name ?? "The tournament"} comes off TapTurf right away: its fixtures, table, awards and ${plural(a.matches, "scored match", "scored matches")}.`);
    const s = stats(a.players);
    if (s) lines.push(s);
    lines.push("An auction linked to it stays.");
  } else {
    lines.push(`${a.name ?? "The auction"} comes off TapTurf right away: its ${plural(a.teams, "team", "teams")}, players, bids and results.`);
    lines.push("A tournament made from it stays.");
  }
  lines.push("This cannot be undone.");
  return lines;
}

/** The second confirm, where the word is typed. */
export const DELETE_TYPE_PROMPT = `Type ${DELETE_WORD} to confirm.`;

/** A refusal, in words. */
export function deleteError(e: string): string {
  switch (e) {
    case "forbidden":
      return "Only the scorer or organiser can delete this, from the phone that made it or signed in to the account that made it.";
    case "gone":
      return "It is already gone.";
    case "login":
      return "Sign in to the account that made it, or use the phone that made it.";
    case "delete_off":
      return "Deleting isn't available yet. Try again later.";
    case "slow":
      return "Too many tries. Wait a minute and try again.";
    default:
      return "Could not delete it. Check your connection and try again.";
  }
}
