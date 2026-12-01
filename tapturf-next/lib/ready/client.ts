import { call, type GetToken } from "../games/client";
import type { AnswerResult, FillResponse, MineResponse, MyInvite, SendResult } from "./invites";
import type { SquadResponse, SquadResult } from "./squads";
import type { ReadyAreasResponse, ReadyCountsResponse, ReadyDraft, ReadyMineResponse, ReadySetResponse } from "./ready";

/**
 * Browser side of Ready to Play: the signed-in player's own choice through
 * /api/ready with this device's sign-in token (never a user id), and the
 * two shared reads anyone may make (counts per city, a city's localities).
 * A failed read answers null; nothing here throws.
 */

export async function readyMine(getToken: GetToken): Promise<ReadyMineResponse | null> {
  const r = await call<ReadyMineResponse>(getToken, "/api/ready");
  return r.status === 200 && "on" in r.body ? r.body : null;
}

export async function readySet(getToken: GetToken, draft: ReadyDraft): Promise<ReadySetResponse> {
  const r = await call<ReadySetResponse>(getToken, "/api/ready", { method: "POST", body: JSON.stringify(draft) });
  if (r.status === 401) return { r: "login" };
  return "r" in r.body ? r.body : { r: "unavailable" };
}

export async function readyOff(getToken: GetToken): Promise<boolean> {
  const r = await call<{ r: string }>(getToken, "/api/ready", { method: "DELETE" });
  return r.status === 200;
}

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(path);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export const readyCounts = () => getJson<ReadyCountsResponse>("/api/ready/counts");
export const readyAreas = (city: string) => getJson<ReadyAreasResponse>(`/api/ready/areas/${encodeURIComponent(city)}`);

/* ---------------- invitations to a game (lib/ready/invites.ts) ---------------- */

const invitesPath = (gameId: string) => `/api/games/${encodeURIComponent(gameId)}/invites`;

/** The host's card: both lists and everyone invited. Null when it can't be read or the caller is not the host. */
export async function gameFill(getToken: GetToken, gameId: string): Promise<FillResponse | null> {
  const r = await call<FillResponse | MineResponse>(getToken, invitesPath(gameId));
  return r.status === 200 && "host" in r.body && r.body.host === true ? r.body : null;
}

/** The caller's own waiting invitation to a game, if any. */
export async function myInvite(getToken: GetToken, gameId: string): Promise<MyInvite | null> {
  const r = await call<FillResponse | MineResponse>(getToken, invitesPath(gameId));
  return r.status === 200 && "host" in r.body && r.body.host === false ? r.body.mine : null;
}

export async function sendInvite(getToken: GetToken, gameId: string, kind: "ready" | "past", ref: string): Promise<SendResult> {
  const r = await call<SendResult>(getToken, invitesPath(gameId), { method: "POST", body: JSON.stringify({ kind, ref }) });
  if (r.status === 401) return { r: "login" };
  return "r" in r.body ? r.body : { r: "unavailable" };
}

export async function answerInvite(getToken: GetToken, gameId: string, yes: boolean): Promise<AnswerResult> {
  const r = await call<AnswerResult>(getToken, invitesPath(gameId), { method: "POST", body: JSON.stringify({ answer: yes ? "yes" : "no" }) });
  if (r.status === 401) return { r: "login" };
  return "r" in r.body ? r.body : { r: "unavailable" };
}

/* ---------------- regulars of a repeat (lib/ready/squads.ts) ---------------- */

const squadPath = (seriesId: string) => `/api/game-series/${encodeURIComponent(seriesId)}/squad`;

/** A repeat's regulars as its host reads them; null when it can't be read or the caller is not the host. */
export async function squadOf(getToken: GetToken, seriesId: string): Promise<Extract<SquadResponse, { host: true }> | { on: false } | null> {
  const r = await call<SquadResponse>(getToken, squadPath(seriesId));
  if (r.status !== 200 || !("host" in r.body)) return null;
  if (!r.body.on) return { on: false };
  return r.body.host === true ? r.body : null;
}

export async function squadChange(getToken: GetToken, seriesId: string, change: { add: string } | { remove: string } | { leave: true }): Promise<SquadResult> {
  const r = await call<SquadResult>(getToken, squadPath(seriesId), { method: "POST", body: JSON.stringify(change) });
  if (r.status === 401) return { r: "login" };
  return "r" in r.body ? r.body : { r: "unavailable" };
}
