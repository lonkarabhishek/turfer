import { accountRpcIfThere } from "../account/server";
import { windowCounter } from "../limits";
import { checkDraft, draftFrom, indiaDay, isOn, parseCounts, parseReady, type CityCount, type ReadyField, type ReadyMineResponse, type ReadySetResponse } from "./ready";

/**
 * Server side of Ready to Play (lib/ready/ready.ts;
 * supabase/migrations/20261210_ready_players.sql): always for the caller
 * whose sign-in the route verified, never an account the browser names.
 * Before the migration the functions are missing: asked again only after a
 * minute per instance, and the routes say it is not available yet. Never
 * throws. Relative imports only (npm run test:ready).
 */

const MISSING_FOR_MS = 60_000;
let missingUntil = 0;

/** For the tests: forget that the functions were missing. */
export function forgetReadyMissing(): void {
  missingUntil = 0;
}

/** Changes per account in 10 minutes, per instance (the database allows 10 an India day). */
const sets = windowCounter(12, 10 * 60_000, Date.now);

const FIELDS: readonly ReadyField[] = ["city", "sports", "areas", "bands", "when"];

/** What the caller set: ready while it still counts, last to fill the form. */
export async function readyMineFor(userId: string, now = Date.now()): Promise<ReadyMineResponse> {
  const none: ReadyMineResponse = { ready: null, last: null, on: false };
  if (now < missingUntil) return none;
  const res = await accountRpcIfThere("ready_mine", { p_user_id: userId });
  if ("missing" in res) {
    missingUntil = now + MISSING_FOR_MS;
    return none;
  }
  if ("unavailable" in res || res.data.r !== "ok") return { ...none, on: true };
  const ready = parseReady(res.data.ready);
  return { ready: ready && isOn(ready, indiaDay(now)) ? ready : null, last: parseReady(res.data.last), on: true };
}

/** The caller says they are ready: checked here as the database checks it, then kept. */
export async function readySetFor(userId: string, raw: unknown, now = Date.now()): Promise<ReadySetResponse> {
  if (now < missingUntil) return { r: "off" };
  const draft = draftFrom(raw);
  if (!draft) return { r: "bad" };
  const problem = checkDraft(draft, indiaDay(now));
  if (problem) return { r: "bad", field: problem };
  if (!sets(userId)) return { r: "limit" };
  const res = await accountRpcIfThere("ready_set", { p_user_id: userId, p_ready: draft });
  if ("missing" in res) {
    missingUntil = now + MISSING_FOR_MS;
    return { r: "off" };
  }
  if ("unavailable" in res) return { r: "unavailable" };
  const d = res.data;
  if (d.r === "ok") {
    const ready = parseReady(d.ready);
    return ready ? { r: "ok", ready } : { r: "unavailable" };
  }
  if (d.r === "bad") return FIELDS.includes(d.field as ReadyField) ? { r: "bad", field: d.field as ReadyField } : { r: "bad" };
  return d.r === "limit" ? { r: "limit" } : { r: "unavailable" };
}

/** The caller is no longer ready. */
export async function readyOffFor(userId: string, now = Date.now()): Promise<"ok" | "off" | "unavailable"> {
  if (now < missingUntil) return "off";
  const res = await accountRpcIfThere("ready_off", { p_user_id: userId });
  if ("missing" in res) {
    missingUntil = now + MISSING_FOR_MS;
    return "off";
  }
  return "unavailable" in res || res.data.r !== "ok" ? "unavailable" : "ok";
}

/** How many players are ready, per city: the one read everyone shares (lib/ready/shared.server.ts keeps it a minute). missing: before the migration; null: it could not be read. */
export async function readCounts(): Promise<CityCount[] | "missing" | null> {
  const res = await accountRpcIfThere("ready_counts", {});
  if ("missing" in res) return "missing";
  if ("unavailable" in res || res.data.r !== "ok") return null;
  return parseCounts(res.data.cities);
}

/** A city's localities, the ones with most turfs first. */
export async function readAreas(city: string): Promise<string[] | "missing" | null> {
  const res = await accountRpcIfThere("ready_areas", { p_city: city });
  if ("missing" in res) return "missing";
  if ("unavailable" in res || res.data.r !== "ok" || !Array.isArray(res.data.areas)) return null;
  return (res.data.areas as unknown[]).filter((a): a is string => typeof a === "string" && a.length >= 2 && a.length <= 40).slice(0, 80);
}
