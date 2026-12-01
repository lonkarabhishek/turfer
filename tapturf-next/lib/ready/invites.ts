import { areaWords, bandWords, dayLabel, dayWords, isReadyBand, type ReadyBand } from "./ready";

/**
 * Invitations to a game (the site owner, 1 Dec 2026: "Existing game hosts can
 * discover available players and invite them to fill vacant spots. Players
 * can accept or decline invitations ... Protect player privacy and prevent
 * invitation spam", and for repeats "previous participant invitations";
 * supabase/migrations/20261211_game_invites.sql, 20261212_game_squads.sql).
 *
 * Only the host of a game that is open, not started and has a spot free
 * reads the two lists: players who said they are ready in the game's city
 * and sport, and people who played in the host's earlier games. A ready
 * player is a first name and last initial with their localities and
 * timings, and no photo (a photo's address is on the player's public row,
 * so it would name the account); someone from the host's own earlier
 * lineups, which are public, has their photo too. Never a number or a
 * username. An
 * invitation holds no spot and is one in-app notification; "I'm in" makes
 * the player a player at once while a spot is free.
 *
 * Pure: the shapes, the strict parses, the limits (the migration's) and
 * every word a person reads. No "book" in any form, no invented number.
 */

/** The same numbers as the migration (private.invite_*). */
export const INVITE_LIMITS = { waiting: 10, hostDay: 20, playerDay: 3, hostPlayerWeek: 2, coolDays: 14, pastDays: 180, list: 30, invited: 40 } as const;

export type InviteSource = "ready" | "past" | "squad";
/** No photo: its address would name the account. */
export type ReadyPlayer = { ref: string; name: string; areas: string[]; from: string; to: string; bands: ReadyBand[]; fits: boolean; near: boolean };
export type PastPlayer = { ref: string; name: string; photo: string | null; games: number; last: string; series: boolean };
export type Invited = { name: string; photo: string | null; status: "pending" | "yes" | "no"; source: InviteSource; at: string };
export type FillWhy = "closed" | "full" | "sport" | "city" | null;

/** What the host's card reads in one call. on false: the database has no invitations yet. */
export type FillResponse = {
  on: boolean;
  host: true;
  open: boolean;
  why: FillWhy;
  spots: number;
  waiting: number;
  left: number;
  ready: ReadyPlayer[];
  past: PastPlayer[];
  invites: Invited[];
};
export type MyInvite = { source: InviteSource; by: string };
export type MineResponse = { on: boolean; host: false; mine: MyInvite | null };

export type NoWhy = "own" | "gone" | "joined" | "asked" | "tagged" | "declined" | "invited" | "cool" | "waiting" | "often" | "busy";
export type SendResult =
  | { r: "ok"; waiting: number; left: number }
  | { r: "no"; why: NoWhy }
  | { r: "closed" | "full" | "away" | "many" | "limit" | "off" | "unavailable" | "login" | "bad" | "not_host" | "gone" | "slow" };
export type AnswerResult = { r: "ok"; status: "yes" | "no"; current_players: number | null } | { r: "full" | "closed" | "gone" | "off" | "unavailable" | "login" | "bad" | "slow" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isRef = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const text = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() && v.length <= max ? v : null);
const photoOf = (v: unknown): string | null => (typeof v === "string" && /^https:\/\//.test(v) && v.length <= 600 ? v : null);
const count = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 0);
const SOURCES: readonly string[] = ["ready", "past", "squad"];
const WHYS: readonly string[] = ["own", "gone", "joined", "asked", "tagged", "declined", "invited", "cool", "waiting", "often", "busy"];
export const isNoWhy = (v: unknown): v is NoWhy => typeof v === "string" && WHYS.includes(v);

/** The ready list as the routes send it: these keys only, 30 at most. */
export function parseReadyPlayers(raw: unknown): ReadyPlayer[] {
  if (!Array.isArray(raw)) return [];
  const out: ReadyPlayer[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    const name = text(o.name, 40);
    if (!isRef(o.ref) || !name || typeof o.from !== "string" || !DAY.test(o.from) || typeof o.to !== "string" || !DAY.test(o.to)) continue;
    out.push({
      ref: o.ref,
      name,
      areas: Array.isArray(o.areas) ? o.areas.filter((a): a is string => typeof a === "string" && a.length <= 40).slice(0, 3) : [],
      from: o.from,
      to: o.to,
      bands: Array.isArray(o.bands) ? o.bands.filter(isReadyBand) : [],
      fits: o.fits === true,
      near: o.near === true,
    });
    if (out.length >= INVITE_LIMITS.list) break;
  }
  return out;
}

/** The earlier players' list as the routes send it. */
export function parsePastPlayers(raw: unknown): PastPlayer[] {
  if (!Array.isArray(raw)) return [];
  const out: PastPlayer[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    const name = text(o.name, 40);
    if (!isRef(o.ref) || !name || typeof o.last !== "string" || !DAY.test(o.last)) continue;
    out.push({ ref: o.ref, name, photo: photoOf(o.photo), games: Math.max(count(o.games), 1), last: o.last, series: o.series === true });
    if (out.length >= INVITE_LIMITS.list) break;
  }
  return out;
}

/** Everyone invited to a game, as its host reads them. */
export function parseInvited(raw: unknown): Invited[] {
  if (!Array.isArray(raw)) return [];
  const out: Invited[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    const name = text(o.name, 40);
    if (!name || (o.status !== "pending" && o.status !== "yes" && o.status !== "no") || typeof o.source !== "string" || !SOURCES.includes(o.source) || typeof o.at !== "string") continue;
    out.push({ name, photo: photoOf(o.photo), status: o.status, source: o.source as InviteSource, at: o.at });
    if (out.length >= INVITE_LIMITS.invited) break;
  }
  return out;
}

/** The caller's own waiting invitation. */
export function parseMyInvite(raw: unknown): MyInvite | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const by = text(o.by, 40);
  return by && typeof o.source === "string" && SOURCES.includes(o.source) ? { source: o.source as InviteSource, by } : null;
}

export const parseWhy = (v: unknown): FillWhy => (v === "closed" || v === "full" || v === "sport" || v === "city" ? v : null);

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "Evenings · Today to Sun 7 Dec · Baner". */
export function readyPlayerLine(p: Pick<ReadyPlayer, "areas" | "from" | "to" | "bands">, today: string, cityLabel: string): string {
  return [bandWords(p.bands), dayWords(p.from, p.to, today), areaWords(p.areas, cityLabel)].join(" · ");
}

/** "3 games with you · last on Sat 22 Nov". */
export function pastPlayerLine(p: Pick<PastPlayer, "games" | "last">): string {
  return `${plural(p.games, "game")} with you · last on ${dayLabel(p.last)}`;
}

export const INVITE_COPY = {
  title: (spots: number) => (spots > 0 ? `Fill your ${plural(spots, "open spot")}` : "Fill your spots"),
  lead: "Invite players to this game. An invite holds no spot: the first to say they're in take the open spots.",
  find: "Find players",
  loading: "Finding players…",
  readyTitle: "Ready to play",
  readyNone: "Nobody has said they're ready for this sport here right now.",
  readyHint: "Players who said they're free. You see a first name, never a photo or a number.",
  fits: "Free at this time",
  near: "Picked this locality",
  pastTitle: "Played with you before",
  pastNone: "Nobody yet. Players from your earlier games will show here.",
  seriesTag: "From this repeat",
  invite: "Invite",
  inviting: "Inviting…",
  invited: "Invited",
  sentTitle: "Invited",
  status: { pending: "Waiting", yes: "In", no: "Can't make it" } satisfies Record<Invited["status"], string>,
  left: (left: number, waiting: number) =>
    `${plural(waiting, "invite")} waiting. You can send ${left === 0 ? "no more today" : `${left} more today`}.`,
  why: {
    closed: "This game has started or is off, so nobody can be invited.",
    full: "This game is full. Raise the number of players to invite more.",
    sport: "Ready to Play doesn't cover this sport yet.",
    city: "This game is at a place TapTurf has no city for, so there are no ready players to show.",
  } satisfies Record<Exclude<FillWhy, null>, string>,
  failed: "That didn't go through. Check your connection and try again.",
  notYet: "Invites aren't available yet.",
  // The invited player's side.
  cardTitle: "You're invited",
  cardLine: (by: string) => `${by} invited you to this game. Say you're in to take a spot, while one is free.`,
  yes: "I'm in",
  no: "Can't make it",
  saidYes: "You're in. See you there.",
  saidNo: "Thanks for letting the host know.",
  full: "This game filled up before you answered. If a spot opens you can still say you're in.",
  closed: "This game has started or was called off.",
  gone: "That invite is no longer open.",
} as const;

/** What to tell a host whose invite did not go. */
export function sendProblem(r: SendResult): string {
  switch (r.r) {
    case "ok":
      return "";
    case "no":
      return (
        {
          own: "That's you.",
          gone: "That player is no longer on TapTurf.",
          joined: "They're already in this game.",
          asked: "They've already asked to join: accept their request above.",
          tagged: "You've already added them as confirmed.",
          declined: "They took themselves off this game's list.",
          invited: "They've already been invited to this game.",
          cool: `They said they couldn't make one of your games. You can invite them again ${INVITE_LIMITS.coolDays} days after that.`,
          waiting: "They haven't answered your invite to another game yet.",
          often: `You've invited them ${INVITE_LIMITS.hostPlayerWeek} times this week. Try them next week.`,
          busy: "They've had a few invites today. Try them tomorrow.",
        } satisfies Record<NoWhy, string>
      )[r.why];
    case "closed":
      return INVITE_COPY.why.closed;
    case "full":
      return INVITE_COPY.why.full;
    case "away":
      return "They're no longer on this list.";
    case "many":
      return `${INVITE_LIMITS.waiting} invites are already waiting on this game. Wait for some answers first.`;
    case "limit":
      return `You've sent ${INVITE_LIMITS.hostDay} invites in the last day. You can send more tomorrow.`;
    case "slow":
      return "That's a lot of invites at once. Give it a minute.";
    case "off":
      return INVITE_COPY.notYet;
    case "login":
      return "Sign in again to invite players.";
    default:
      return INVITE_COPY.failed;
  }
}

/** What to tell a player after their answer. done: nothing more to answer. */
export function answerText(r: AnswerResult): { text: string; done: boolean; joined: boolean } {
  switch (r.r) {
    case "ok":
      return { text: r.status === "yes" ? INVITE_COPY.saidYes : INVITE_COPY.saidNo, done: true, joined: r.status === "yes" };
    case "full":
      return { text: INVITE_COPY.full, done: false, joined: false };
    case "closed":
      return { text: INVITE_COPY.closed, done: true, joined: false };
    case "gone":
      return { text: INVITE_COPY.gone, done: true, joined: false };
    case "off":
      return { text: INVITE_COPY.notYet, done: false, joined: false };
    default:
      return { text: INVITE_COPY.failed, done: false, joined: false };
  }
}
