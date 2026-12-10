/**
 * Deleting a live scorecard from its own page (the site owner, 10 Dec
 * 2026: "Give an option to delete live scoring cards for the organiser
 * easily in the scorecard itself"). Whoever started the link sees
 * "Delete" on /live/<code> and one confirm step:
 *
 *  - the phone that made the link holds its secret (the scoring tools'
 *    own store), and deletes with it, signed in or not: DELETE
 *    /api/live/<code> { secret }, the "Turn off live link" the tools
 *    always had;
 *  - the same person on another phone, signed in to the account the link
 *    was started with, deletes as that account: DELETE
 *    /api/live/<code>/mine (public.live_match_stop_mine,
 *    supabase/migrations/20270106_live_stop_mine.sql). The page asks
 *    GET /api/live/<code>/mine whether the scorecard is theirs, once per
 *    tab and scorecard, only for someone signed in whose phone holds no
 *    key for it.
 *
 * Deleting is that turn-off and nothing more: the match is cleared from
 * TapTurf's server at once, the link says it was turned off, and it
 * leaves the Live page and the Me tab. The scoring tool on the phone
 * that scored it keeps its own copy. A tournament keeps the result the
 * match gave it. Nobody but its starter is ever offered it.
 *
 * Pure: every word, and the answers read back without trusting them.
 * Relative imports only (npm run test:live).
 */

export const liveMineUrl = (code: string) => `/api/live/${code}/mine`;

/** GET /api/live/<code>/mine. off: the database has no such function yet. */
export type LiveMineResponse = { mine: boolean; can: boolean; off?: true };
/** DELETE /api/live/<code>/mine, and DELETE /api/live/<code> with the secret. */
export type LiveRemoveError = "login" | "forbidden" | "gone" | "slow" | "remove_off" | "unavailable" | "network";

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);

/** public.live_match_stop_mine's answer when only asked; null when it is not one. */
export function toMine(data: unknown): { mine: boolean; can: boolean } | null {
  const o = obj(data);
  if (!o || o.r !== "ok" || typeof o.mine !== "boolean") return null;
  return { mine: o.mine, can: o.mine && o.can === true };
}

/** ...and when told to stop: ok (stopped now), gone (theirs, nothing left to stop), forbidden (not theirs); null when it is not an answer. */
export function toStopped(data: unknown): "ok" | "gone" | "forbidden" | null {
  const o = obj(data);
  if (!o || o.r !== "ok" || typeof o.mine !== "boolean") return null;
  if (!o.mine) return "forbidden";
  return o.stopped === true ? "ok" : "gone";
}

/** The route's GET body as the page reads it; anything else is "not theirs". */
export function readMine(body: unknown): LiveMineResponse {
  const o = obj(body);
  const mine = o?.mine === true;
  return { mine, can: mine && o?.can === true, ...(o?.off === true ? { off: true as const } : {}) };
}

/** What a delete answered, from the HTTP status and body of either route. */
export function readRemoved(status: number, body: unknown): "ok" | LiveRemoveError {
  const o = obj(body);
  if (status === 200 && o?.ok === true) return "ok";
  const e = typeof o?.error === "string" ? o.error : "";
  if (e === "login" || status === 401) return "login";
  // Already off counts as done for the person deleting it: there is nothing left on TapTurf.
  if (e === "gone") return "gone";
  if (e === "forbidden") return "forbidden";
  if (e === "slow" || e === "limit") return "slow";
  if (e === "remove_off") return "remove_off";
  return "unavailable";
}

/** What the scorecard is, for the words: its two sides, whether it is over, cricket or a board, and its tournament match if it is one. */
export type RemoveWhat = {
  status: "live" | "done";
  cricket: boolean;
  /** "Match 3", "Final": the tournament page's own name for it. */
  tournament: { name: string; match: string; hasResult: boolean } | null;
};

export const REMOVE_LIVE_COPY = {
  /** The strip on the scorecard, for its starter alone. */
  yours: "You started this scorecard.",
  open: "Delete",
  openSays: "Delete this scorecard",
  title: "Delete this scorecard?",
  confirm: "Delete scorecard",
  deleting: "Deleting…",
  keep: "Keep it",
  close: "Close",
  /** After it is done, in place of the scorecard. */
  doneTitle: "Scorecard deleted",
  doneBody: "It is off TapTurf. Anyone who opens this link is told it was turned off.",
  toMatches: { label: "My matches", href: "/dashboard?tab=matches" },
  toTournament: "Back to the tournament",
  errors: {
    login: "Sign in again to delete it.",
    forbidden: "Only whoever started this scorecard can delete it.",
    gone: "It was already off TapTurf.",
    slow: "Too many tries just now. Wait a minute and try again.",
    remove_off: "Deleting from another phone isn't available yet. Turn the live link off from the phone that scored it.",
    unavailable: "Couldn't delete it just now. Try again.",
    network: "You're offline. Try again when you're back online.",
  } satisfies Record<LiveRemoveError, string>,
} as const;

/**
 * What deleting THIS scorecard does, said plainly before the tap: the
 * first line is the headline, the rest follow as a list. Nothing here
 * promises more than a turned-off link does.
 */
export function removeLiveLines(w: RemoveWhat): string[] {
  const lines = [
    w.status === "live" ? "The live score stops at once and the scorecard comes off TapTurf." : "The scorecard comes off TapTurf at once.",
    "It leaves the Live page and your Me tab, and this link will say it was turned off.",
  ];
  if (w.tournament) {
    lines.push(
      w.tournament.hasResult
        ? `${w.tournament.match} of ${w.tournament.name} keeps its result. Its scorecard, and what the tournament's leaderboard and Ask TapTurf read from it, go.`
        : `${w.tournament.match} of ${w.tournament.name} is left without a scorecard. You can score it again from the tournament.`,
    );
  }
  if (w.cricket && w.status === "done") lines.push("Runs and wickets it already added to tagged players' stats stay.");
  lines.push("The match stays in the scoring tool on the phone that scored it.", "It can't be undone.");
  return lines;
}
