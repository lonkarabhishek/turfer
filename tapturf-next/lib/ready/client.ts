import { call, type GetToken } from "../games/client";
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
