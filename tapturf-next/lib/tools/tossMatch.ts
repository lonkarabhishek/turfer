// Relative imports only (none), so the tools' tests run this (lib/tools/tossMatch.test.ts).

/**
 * What the Cricket Toss does beyond the flip (the site owner, 1 Dec 2026:
 * "Keep the existing quick toss experience completely frictionless"). All
 * of it is optional and none of it stands between a visitor and the coin:
 * Match Mode (two team names and who calls, so the result reads "Titans
 * won the toss and chose to bat"), the words that are shared, the
 * hand-off that starts the Live Cricket Scorer with the same teams and who
 * bats first, and the coin's look. Pure: no clock, no storage, no network
 * here. (A list of recent tosses, a random batting order and links to
 * other tools were on the result screen for a day; the site owner, 2 Dec
 * 2026, of a screenshot of them: "these arent needed".)
 */

export type TossSide = "heads" | "tails";
export type TossPick = "bat" | "bowl";
export type TeamKey = "a" | "b";
/** Match Mode: the two sides, and which of them calls. */
export type TossTeams = { a: string; b: string; caller: TeamKey };
export type TossRecord = {
  /** When the coin landed (ms). */
  at: number;
  face: TossSide;
  call: TossSide;
  /** What the winner chose, once they have. */
  pick: TossPick | null;
  /** Null for a quick toss. */
  teams: TossTeams | null;
};

export const NAME_MAX = 24;
const oneLine = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
/** A team's name as shown: the one typed, or "Team A" / "Team B". */
export const teamName = (teams: TossTeams, k: TeamKey): string => oneLine(teams[k]).slice(0, NAME_MAX) || (k === "a" ? "Team A" : "Team B");
const other = (k: TeamKey): TeamKey => (k === "a" ? "b" : "a");

/** The caller called it right. */
export const callerWon = (r: Pick<TossRecord, "face" | "call">): boolean => r.face === r.call;
/** Which team won the toss (Match Mode), or null for a quick toss. */
export const winnerOf = (r: TossRecord): TeamKey | null => (r.teams ? (callerWon(r) ? r.teams.caller : other(r.teams.caller)) : null);
/** Which team bats first, once the winner has chosen. */
export function battingFirst(r: TossRecord): TeamKey | null {
  const w = winnerOf(r);
  if (!w || !r.pick) return null;
  return r.pick === "bat" ? w : other(w);
}

/** "Titans won the toss and chose to bat." / "Titans won the toss." / a quick toss: "You won the toss and chose to bat." */
export function decisionLine(r: TossRecord): string {
  const w = winnerOf(r);
  if (r.teams && w) return `${teamName(r.teams, w)} won the toss${r.pick ? ` and chose to ${r.pick}` : ""}.`;
  if (callerWon(r)) return `You won the toss${r.pick ? ` and chose to ${r.pick}` : ""}.`;
  return "You lost the toss.";
}

/** "Titans called heads. It's heads." / "Called heads. It's tails." */
export function callLine(r: TossRecord): string {
  const who = r.teams ? `${teamName(r.teams, r.teams.caller)} called` : "Called";
  return `${who} ${r.call}. It's ${r.face}.`;
}

export const TOSS_URL = "https://www.tapturf.in/tools/cricket-toss";

/** The toss as a WhatsApp message: bold where WhatsApp shows bold. */
export function tossShareText(r: TossRecord, link: string = TOSS_URL): string {
  return [...(r.teams ? [`Toss: ${teamName(r.teams, "a")} vs ${teamName(r.teams, "b")}`] : ["Coin toss"]), callLine(r), `*${decisionLine(r)}*`, `Flipped on TapTurf: ${link}`].join("\n");
}

/** What the share picture says (components/tools/toss/drawTossCard.ts). */
export type TossCard = { eyebrow: string; face: string; headline: string; line: string; match: string | null; footer: string; fileName: string };
export function tossCardOf(r: TossRecord): TossCard {
  const w = winnerOf(r);
  const bats = battingFirst(r);
  return {
    eyebrow: "THE TOSS",
    face: r.face.toUpperCase(),
    headline: r.teams && w ? `${teamName(r.teams, w)} won the toss` : callerWon(r) ? "Called it right" : "Called it wrong",
    line: r.teams && bats ? `${teamName(r.teams, bats)} bat first` : r.pick && callerWon(r) ? `Chose to ${r.pick}` : callLine(r),
    match: r.teams ? `${teamName(r.teams, "a")} vs ${teamName(r.teams, "b")}` : null,
    footer: "Flipped on TapTurf · tapturf.in/tools/cricket-toss",
    fileName: "tapturf-toss.png",
  };
}

// ── What this phone keeps ───────────────────────────────────────────────

/** Where the list of earlier tosses was kept until 2 Dec 2026. Nothing is written there now: the toss page clears it. */
export const HISTORY_KEY = "tapturf_toss_history_v1";
/** Match Mode's team names, so the next toss starts with them. */
export const TEAMS_KEY = "tapturf_toss_teams_v1";

const isSide = (v: unknown): v is TossSide => v === "heads" || v === "tails";
const isTeam = (v: unknown): v is TeamKey => v === "a" || v === "b";

export function toTeams(v: unknown): TossTeams | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.a !== "string" || typeof o.b !== "string" || !isTeam(o.caller)) return null;
  return { a: oneLine(o.a).slice(0, NAME_MAX), b: oneLine(o.b).slice(0, NAME_MAX), caller: o.caller };
}

export function toRecord(v: unknown): TossRecord | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.at !== "number" || !Number.isFinite(o.at) || o.at <= 0 || !isSide(o.face) || !isSide(o.call)) return null;
  const teams = o.teams == null ? null : toTeams(o.teams);
  if (o.teams != null && !teams) return null;
  return { at: o.at, face: o.face, call: o.call, pick: o.pick === "bat" || o.pick === "bowl" ? o.pick : null, teams };
}

// ── Starting the Live Cricket Scorer from the toss ──────────────────────

/** Kept for the one tab, for the few minutes between the toss and the scorer's setup. */
export const HANDOFF_KEY = "tapturf_toss_handoff_v1";
export const HANDOFF_MAX_MS = 30 * 60_000;
export type TossHandoff = { teamA: string; teamB: string; first: TeamKey | null; at: number };

/** What the scorer is handed: the two names and who bats first. Null for a quick toss with nothing to carry. */
export function handoffOf(r: TossRecord, now: number): TossHandoff | null {
  if (!r.teams) return null;
  return { teamA: teamName(r.teams, "a"), teamB: teamName(r.teams, "b"), first: battingFirst(r), at: now };
}

/** The hand-off the scorer finds, or null: not one, or older than half an hour. */
export function readHandoff(raw: string | null | undefined, now: number): TossHandoff | null {
  if (!raw || raw.length > 600) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== "object" || typeof o.teamA !== "string" || typeof o.teamB !== "string" || typeof o.at !== "number") return null;
    if (now - o.at > HANDOFF_MAX_MS || now < o.at - 60_000) return null;
    const teamA = oneLine(o.teamA).slice(0, NAME_MAX);
    const teamB = oneLine(o.teamB).slice(0, NAME_MAX);
    if (!teamA || !teamB) return null;
    return { teamA, teamB, first: isTeam(o.first) ? o.first : null, at: o.at };
  } catch {
    return null;
  }
}

/** "From your toss: Titans bat first." */
export const handoffNote = (h: TossHandoff): string => (h.first ? `From your toss: ${h.first === "a" ? h.teamA : h.teamB} bat first.` : `From your toss: ${h.teamA} vs ${h.teamB}.`);

// ── A toss for a tournament's match ─────────────────────────────────────

/**
 * "Toss" on a tournament match's card (the site owner, 7 Dec 2026: "at a start of a new match, give a toss option
 * and link it"): the toss opens with the match's two teams, and once the coin has landed "Start scoring" opens the
 * scorer for that very match, with who bats first. Only which match it is rides in the toss page's address (t: the
 * tournament's code; f: the fixture), so a reload keeps it; the two teams' names never do: the toss reads them from
 * what "Score live" keeps on this phone for the scorer (lib/tournament/store.ts), the first listed as Team A.
 */
export type TossFor = { a: string; b: string; tournament: string; fixture: number };
export type TossMatchRef = Pick<TossFor, "tournament" | "fixture">;
export const TOSS_PATH = "/tools/cricket-toss";
export const SCORER_PATH = "/tools/cricket-live-scorer";

export const tossHref = (m: TossMatchRef): string => `${TOSS_PATH}?t=${m.tournament}&f=${m.fixture}`;

/** The match a toss page's address names, or null: a tournament's code and a fixture's number. */
export function tossRefOf(search: string | null | undefined): TossMatchRef | null {
  if (!search) return null;
  let q: URLSearchParams;
  try {
    q = new URLSearchParams(search);
  } catch {
    return null;
  }
  const tournament = q.get("t") ?? "";
  const fixture = Number(q.get("f"));
  if (!/^[a-z0-9]{12}$/.test(tournament) || !Number.isInteger(fixture) || fixture < 1 || fixture > 9999) return null;
  return { tournament, fixture };
}

/** The toss for that match, with its two teams as this phone was handed them; null when it was handed none (the toss is then a plain one). */
export function tossForOf(ref: TossMatchRef | null, kept: { teamA: string; teamB: string } | null): TossFor | null {
  if (!ref || !kept) return null;
  const a = oneLine(kept.teamA).slice(0, 40);
  const b = oneLine(kept.teamB).slice(0, 40);
  return a && b ? { a, b, ...ref } : null;
}

/** Where "Start scoring" goes after the toss: that match in the scorer, or a plain new match. */
export const scorerHrefFor = (f: TossFor | null): string => (f ? `${SCORER_PATH}?tournament=${f.tournament}&fixture=${f.fixture}` : SCORER_PATH);

/**
 * Who bats first in a tournament match, from a toss just made for it: only when the toss's two teams are that match's
 * two (the toss shows 24 characters of a name), in the same order. Null: no toss, another match's, or no choice made.
 */
export function tossFirstFor(h: TossHandoff | null, teamA: string, teamB: string): TeamKey | null {
  if (!h || !h.first) return null;
  const same = (x: string, y: string) => oneLine(x).slice(0, NAME_MAX).toLowerCase() === oneLine(y).slice(0, NAME_MAX).toLowerCase();
  return same(h.teamA, teamA) && same(h.teamB, teamB) ? h.first : null;
}

// ── The coin's look, and a buzz when it lands ───────────────────────────

export const COINS = [
  { id: "gold", label: "Gold" },
  { id: "silver", label: "Silver" },
  { id: "turf", label: "Turf green" },
] as const;
export type CoinStyle = (typeof COINS)[number]["id"];
export const COIN_KEY = "tapturf_toss_coin_v1";
export const HAPTIC_KEY = "tapturf_toss_buzz_v1";
export const coinStyleOf = (v: unknown): CoinStyle => (COINS.some((c) => c.id === v) ? (v as CoinStyle) : "gold");
/** The buzz as the coin lands: two short taps. */
export const LAND_BUZZ = [18, 40, 28];

// ── After a toss: what was done next ────────────────────────────────────

/**
 * The steps counted after a finished toss (lib/tools/tossFunnel.ts sends
 * them): a share, a move to another tool, a sign-up, a match started. A
 * step is only ever a step's name; nothing in it says who.
 */
export const FUNNEL_STEPS = ["toss", "share", "tool", "scorer", "signup", "match", "game"] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export const TOSS_COPY = {
  matchOn: "Match Mode",
  matchHint: "Add the two teams and the result reads as theirs.",
  teamA: "Team A",
  teamB: "Team B",
  caller: "Who calls?",
  share: "Share result",
  whatsapp: "WhatsApp",
  card: "Share as picture",
  saved: "Saved the picture. Send it from your gallery.",
  failed: "Couldn't make the picture.",
  score: "Score this match live",
  scoreWith: (a: string, b: string) => `Start scoring ${a} vs ${b}`,
  scoreSub: "Ball by ball on your phone. Free, and your group can follow along.",
  /** The toss was opened from a tournament match's card. */
  forMatch: (a: string, b: string) => `Toss for ${a} v ${b}. When the coin lands, Start scoring opens this match.`,
  scoreSubMatch: "Opens this tournament match in the scorer, with who bats first.",
  /** In the scorer, for a tournament match whose toss was just made. */
  fromToss: (team: string) => `From your toss: ${team} bat first.`,
  coin: "Coin",
  buzz: "Buzz when it lands",
  shortcut: "Use the toss often? Add TapTurf to your home screen.",
  shortcutCta: "Add to home screen",
} as const;
