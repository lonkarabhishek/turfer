import type { MatchView } from "./scoring";

// Relative imports only, so the scorer's tests run this (lib/cricket/potmCard.test.ts).

/**
 * The Player of the Match card (the site owner, 1 Dec 2026: "Shareable
 * Player of the Match cards"): what the picture says, worked out from the
 * finished match the scorer or the live score page already shows
 * (derive(match).awards.potm, the scorecard's own pick). Drawn on the
 * phone (components/tools/scorer/drawPotmCard.ts) and shared as a picture;
 * nothing is sent to TapTurf.
 */

export type PotmCard = {
  /** "PLAYER OF THE MATCH". */
  eyebrow: string;
  name: string;
  /** Up to two letters for the badge; empty when the name has no letter a badge can show. */
  initials: string;
  /** "Strikers". */
  team: string;
  /** What they did, one line each: "34* (15) with the bat", "2/12 with the ball", "1 catch". */
  stats: string[];
  /** "Strikers won by 3 wickets with 10 balls left". */
  result: string;
  /** Each innings: "Strikers 86/4 (8 ov)". */
  scores: string[];
  /** The match's own title and venue when it has them ("Sunday league · Kings Turf"). */
  title: string | null;
  footer: string;
  fileName: string;
  /** The line that goes with the picture where an app shows one. */
  shareText: string;
};

/** The scorer's quick mode names nobody: "Batter 1", "Bowler 2". Such a pick gets no card. */
const PLACEHOLDER = /^(batter|bowler|player) \d+$/i;

const initialsOf = (name: string): string => {
  const words = name.trim().split(/\s+/).filter((w) => /^[A-Za-z]/.test(w));
  return (words.length >= 2 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? "").slice(0, 2)).toUpperCase();
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);

/** The card for a finished match, or null: not over, nobody picked, or a placeholder name. */
export function potmCardOf(view: MatchView): PotmCard | null {
  const potm = view.awards.potm;
  if (view.status !== "done" || !potm) return null;
  const name = potm.name.trim();
  if (!name || PLACEHOLDER.test(name)) return null;
  // potm.text is "Name, 34* (15) and 2/12 and 1 catch": the parts after the name.
  const rest = potm.text.startsWith(`${potm.name}, `) ? potm.text.slice(potm.name.length + 2) : "";
  const stats = rest
    .split(" and ")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (/^\d+\*? \(\d+\)$/.test(p) ? `${p} with the bat` : /^\d+\/\d+$/.test(p) ? `${p} with the ball` : p));
  const team = view.teams[potm.side].name;
  const title = [view.setup.title, view.setup.venue].map((x) => (x ?? "").trim()).filter(Boolean).join(" · ") || null;
  const result = view.result?.text ?? "";
  return {
    eyebrow: "PLAYER OF THE MATCH",
    name,
    initials: initialsOf(name),
    team,
    stats,
    result,
    scores: view.innings.map((i) => i.summary),
    title,
    footer: "Scored on TapTurf · tapturf.in",
    fileName: `player-of-the-match${slug(name) ? `-${slug(name)}` : ""}.png`,
    shareText: `Player of the match: ${name} (${team})${stats.length ? `, ${rest}` : ""}.${result ? ` ${result}.` : ""}`,
  };
}

export const POTM_COPY = {
  share: "Share Player of the Match card",
  saved: "Saved the picture. Send it from your gallery.",
  failed: "Couldn't make the picture.",
} as const;
