/**
 * "Scored by" on a scorecard (the site owner, 16 Dec 2026: "For scores, show who is the scorer on the scorecard", and
 * "Go with all five": shown by default, with a switch for scorers to hide it). public.live_scorer
 * (20270125_delete_and_scorer.sql) names the account that started the link only when its profile is public right now
 * and its switch is on, while the scorecard shows a score: what /u/<username> already shows, nothing more.
 *   GET  /api/live/<code>/scorer      -> { scorer: { u, name, photo } | null }, shared, a minute on the CDN.
 *   GET  /api/account/scorer-name     -> { show } for the signed-in person.
 *   POST /api/account/scorer-name { show } -> { show }.
 * Pure, relative imports only (npm run test:live).
 */

export type Scorer = { u: string; name: string; photo: string | null };

const USERNAME = /^[a-z][a-z0-9_]{2,19}$/;

/** The database's answer; null for nobody to name or anything unexpected. */
export function toScorer(data: unknown): Scorer | null {
  if (!data || typeof data !== "object") return null;
  const s = (data as { scorer?: unknown }).scorer;
  if (!s || typeof s !== "object") return null;
  const { u, name, photo } = s as Record<string, unknown>;
  if (typeof u !== "string" || !USERNAME.test(u)) return null;
  const shown = typeof name === "string" && name.trim() ? name.trim().slice(0, 60) : u;
  return { u, name: shown, photo: typeof photo === "string" && /^https:\/\//.test(photo) ? photo : null };
}

/** The line on the scorecard. */
export const scoredByLine = (s: Scorer): string => `Scored by ${s.name}`;

/** The switch's words, wherever it is. */
export const SCORER_SWITCH = {
  label: "Show my name on scorecards I score",
  note: "When you score signed in and your profile is public, the scorecard says Scored by with your name and photo, linked to your profile.",
};
