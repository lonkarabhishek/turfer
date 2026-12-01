// Relative imports only (none), so the tools' tests run this (lib/tools/tossMatch.test.ts).

/**
 * What the Cricket Toss does beyond the flip (the site owner, 1 Dec 2026:
 * "Keep the existing quick toss experience completely frictionless"). All
 * of it is optional and none of it stands between a visitor and the coin:
 * Match Mode (two team names and who calls, so the result reads "Titans
 * won the toss and chose to bat"), the words that are shared, the last
 * tosses kept on this phone, the hand-off that starts the Live Cricket
 * Scorer with the same teams and who bats first, a random batting order,
 * and the coin's look. Pure: no clock, no storage, no network here.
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

// ── The last tosses, on this phone ──────────────────────────────────────

export const HISTORY_KEY = "tapturf_toss_history_v1";
export const HISTORY_MAX = 20;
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

/** The kept list read back, newest first; anything that is not a toss is left out, junk is an empty list. */
export function parseHistory(raw: string | null | undefined): TossRecord[] {
  if (!raw || raw.length > 20_000) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.map(toRecord).filter((r): r is TossRecord => r !== null).slice(0, HISTORY_MAX) : [];
  } catch {
    return [];
  }
}

/** The list with this toss first. The same toss again (its bat or bowl chosen since) takes the place of its earlier copy. */
export const withToss = (list: readonly TossRecord[], r: TossRecord): TossRecord[] => [r, ...list.filter((x) => x.at !== r.at)].slice(0, HISTORY_MAX);

/** "2 min ago", "3 h ago", "yesterday", "4 days ago", then the date. */
export function agoWords(at: number, now: number): string {
  const min = Math.max(0, Math.floor((now - at) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  if (d === 1) return "yesterday";
  if (d < 7) return `${d} days ago`;
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(new Date(at));
}

/** A history row: "Titans won the toss and chose to bat." over "Titans vs Strikers · heads · 2 h ago". */
export function historyLines(r: TossRecord, now: number): { main: string; sub: string } {
  return { main: decisionLine(r), sub: [r.teams ? `${teamName(r.teams, "a")} vs ${teamName(r.teams, "b")}` : null, r.face, agoWords(r.at, now)].filter(Boolean).join(" · ") };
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

// ── A random batting order ──────────────────────────────────────────────

export const ORDER_MAX = 15;

/** The names typed, one a line or comma separated: each once, at most fifteen. */
export function orderNames(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/\r?\n|,/)) {
    const n = oneLine(raw).slice(0, NAME_MAX);
    const k = n.toLowerCase();
    if (!n || seen.has(k)) continue;
    seen.add(k);
    out.push(n);
    if (out.length >= ORDER_MAX) break;
  }
  return out;
}

/** A fair shuffle (Fisher-Yates). rand: a number from 0 up to but not 1, as Math.random gives. */
export function shuffled<T>(items: readonly T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rand() * (i + 1)));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** "Batting order\n1. Asha\n2. Ravi" with the team's name when there is one. */
export const orderText = (names: readonly string[], team?: string | null): string => [`Batting order${team ? `: ${team}` : ""}`, ...names.map((n, i) => `${i + 1}. ${n}`), `Shuffled on TapTurf: ${TOSS_URL}`].join("\n");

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
  history: "Recent tosses",
  historyNote: "Kept on this phone only.",
  clear: "Clear",
  order: "Random batting order",
  orderHint: "Names, one per line",
  shuffle: "Shuffle",
  reshuffle: "Shuffle again",
  copyOrder: "Copy order",
  copied: "Copied",
  coin: "Coin",
  buzz: "Buzz when it lands",
  shortcut: "Use the toss often? Add TapTurf to your home screen.",
  shortcutCta: "Add to home screen",
} as const;
