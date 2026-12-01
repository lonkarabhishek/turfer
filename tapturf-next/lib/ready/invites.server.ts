import { accountRpcIfThere } from "../account/server";
import { windowCounter } from "../limits";
import {
  isNoWhy,
  isRef,
  parseInvited,
  parseMyInvite,
  parsePastPlayers,
  parseReadyPlayers,
  parseWhy,
  type AnswerResult,
  type FillResponse,
  type MineResponse,
  type SendResult,
} from "./invites";
import { SQUAD_MAX, parseCandidates, parseSquad, type SquadResponse, type SquadResult } from "./squads";

/**
 * Server side of invitations to a game (lib/ready/invites.ts;
 * supabase/migrations/20261211_game_invites.sql): always for the caller
 * whose sign-in the route verified. The database decides who is the host
 * and every limit; this only shapes the answers and keeps one account
 * from hammering the lists. Before the migration the functions are
 * missing: asked again only after a minute per instance. Never throws.
 * Relative imports only (npm run test:ready).
 */

const MISSING_FOR_MS = 60_000;
let missingUntil = 0;
export function forgetInvitesMissing(): void {
  missingUntil = 0;
  squadMissingUntil = 0;
}

/** Per account, per instance: list reads a minute, invitations and answers in 10 minutes. */
const reads = windowCounter(30, 60_000, Date.now);
const sends = windowCounter(30, 10 * 60_000, Date.now);
const answers = windowCounter(30, 10 * 60_000, Date.now);

const num = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 0);
const missing = (now: number) => {
  missingUntil = now + MISSING_FOR_MS;
};

export type InvitesRead = FillResponse | MineResponse | { error: "not_found" | "slow" | "unavailable" };

/**
 * What a game page reads of its invitations. The host: both lists and
 * everyone invited, in one answer. Anyone else: only their own
 * invitation, while it waits.
 */
export async function invitesFor(userId: string, gameId: string, now = Date.now()): Promise<InvitesRead> {
  if (now < missingUntil) return { on: false, host: false, mine: null };
  if (!reads(userId)) return { error: "slow" };
  const args = { p_user_id: userId, p_game_id: gameId };
  const first = await accountRpcIfThere("game_invites_for", args);
  if ("missing" in first) {
    missing(now);
    return { on: false, host: false, mine: null };
  }
  if ("unavailable" in first) return { error: "unavailable" };
  if (first.data.r === "gone" || first.data.r === "bad") return { error: "not_found" };
  if (first.data.r !== "ok") return { error: "unavailable" };
  if (first.data.host !== true) return { on: true, host: false, mine: parseMyInvite(first.data.mine) };

  const [ready, past] = await Promise.all([accountRpcIfThere("ready_players_for", args), accountRpcIfThere("game_past_players_for", args)]);
  if ("missing" in ready || "missing" in past || "unavailable" in ready || "unavailable" in past || ready.data.r !== "ok" || past.data.r !== "ok") return { error: "unavailable" };
  // The past list is open whenever the game takes invitations; the ready list can also be shut by the sport or the city.
  return {
    on: true,
    host: true,
    open: past.data.open === true,
    why: past.data.open === true ? parseWhy(ready.data.why) : parseWhy(past.data.why),
    spots: num(past.data.spots),
    waiting: num(first.data.waiting),
    left: num(first.data.left),
    ready: parseReadyPlayers(ready.data.players),
    past: parsePastPlayers(past.data.players),
    invites: parseInvited(first.data.invites),
  };
}

/** The host invites one player by the handle one of their lists gave. */
export async function sendInviteFor(userId: string, gameId: string, kind: unknown, ref: unknown, now = Date.now()): Promise<SendResult> {
  if (now < missingUntil) return { r: "off" };
  if ((kind !== "ready" && kind !== "past") || !isRef(ref)) return { r: "bad" };
  if (!sends(userId)) return { r: "slow" };
  const res = await accountRpcIfThere("game_invite_send", { p_user_id: userId, p_game_id: gameId, p_kind: kind, p_ref: ref.toLowerCase() });
  if ("missing" in res) {
    missing(now);
    return { r: "off" };
  }
  if ("unavailable" in res) return { r: "unavailable" };
  const d = res.data;
  switch (d.r) {
    case "ok":
      return { r: "ok", waiting: num(d.waiting), left: num(d.left) };
    case "no":
      return isNoWhy(d.why) ? { r: "no", why: d.why } : { r: "unavailable" };
    case "closed":
    case "full":
    case "away":
    case "many":
    case "limit":
    case "bad":
    case "not_host":
    case "gone":
      return { r: d.r };
    default:
      return { r: "unavailable" };
  }
}

/** The invited caller's answer. */
export async function answerInviteFor(userId: string, gameId: string, answer: unknown, now = Date.now()): Promise<AnswerResult> {
  if (now < missingUntil) return { r: "off" };
  if (answer !== "yes" && answer !== "no") return { r: "bad" };
  if (!answers(userId)) return { r: "slow" };
  const res = await accountRpcIfThere("game_invite_answer", { p_user_id: userId, p_game_id: gameId, p_yes: answer === "yes" });
  if ("missing" in res) {
    missing(now);
    return { r: "off" };
  }
  if ("unavailable" in res) return { r: "unavailable" };
  const d = res.data;
  switch (d.r) {
    case "ok":
      return { r: "ok", status: d.status === "yes" ? "yes" : "no", current_players: typeof d.current_players === "number" ? d.current_players : null };
    case "full":
    case "closed":
    case "gone":
    case "bad":
      return { r: d.r };
    default:
      return { r: "unavailable" };
  }
}

/* ---------------- regulars of a repeat (lib/ready/squads.ts; 20261212_game_squads.sql) ---------------- */

const squadWrites = windowCounter(60, 10 * 60_000, Date.now);
/** The regulars' functions are a later file than the invitations': one missing never turns the other off. */
let squadMissingUntil = 0;

/** A repeat's regulars: the host reads them and who could be added; anyone else only whether they are one. */
export async function squadFor(userId: string, seriesId: string, now = Date.now()): Promise<SquadResponse | { error: "not_found" | "slow" | "unavailable" }> {
  if (now < squadMissingUntil) return { on: false, host: false, mine: false };
  if (!reads(userId)) return { error: "slow" };
  const res = await accountRpcIfThere("game_squad_for", { p_user_id: userId, p_series_id: seriesId });
  if ("missing" in res) {
    squadMissingUntil = now + MISSING_FOR_MS;
    return { on: false, host: false, mine: false };
  }
  if ("unavailable" in res) return { error: "unavailable" };
  const d = res.data;
  if (d.r === "gone" || d.r === "bad") return { error: "not_found" };
  if (d.r !== "ok") return { error: "unavailable" };
  if (d.host !== true) return { on: true, host: false, mine: d.mine === true };
  return { on: true, host: true, active: d.active === true, max: num(d.max) || SQUAD_MAX, squad: parseSquad(d.squad), can: parseCandidates(d.can) };
}

/** The host adds or takes off a regular, or a regular leaves. */
export async function squadChange(userId: string, seriesId: string, body: Record<string, unknown>, now = Date.now()): Promise<SquadResult> {
  if (now < squadMissingUntil) return { r: "off" };
  const keys = Object.keys(body);
  if (keys.length !== 1) return { r: "bad" };
  const [key] = keys;
  if (!squadWrites(userId)) return { r: "slow" };
  let res;
  if (key === "leave" && body.leave === true) res = await accountRpcIfThere("game_squad_leave", { p_user_id: userId, p_series_id: seriesId });
  else if ((key === "add" || key === "remove") && isRef(body[key])) res = await accountRpcIfThere(key === "add" ? "game_squad_add" : "game_squad_remove", { p_user_id: userId, p_series_id: seriesId, p_ref: (body[key] as string).toLowerCase() });
  else return { r: "bad" };
  if ("missing" in res) {
    squadMissingUntil = now + MISSING_FOR_MS;
    return { r: "off" };
  }
  if ("unavailable" in res) return { r: "unavailable" };
  const d = res.data;
  switch (d.r) {
    case "ok":
      return { r: "ok" };
    case "no":
      return d.why === "own" || d.why === "left" || d.why === "cool" ? { r: "no", why: d.why } : { r: "unavailable" };
    case "limit":
    case "many":
    case "away":
    case "closed":
    case "gone":
    case "not_host":
    case "bad":
      return { r: d.r };
    default:
      return { r: "unavailable" };
  }
}
