import type { StatRow } from "./career";
import type { Imported } from "./imported";

// The player's own stats routes, for app/api/me/stats. Who is asking and
// both database calls come in as deps (lib/stats/deps.ts wires the real
// ones: the passport routes' verified caller, lib/stats/server.ts), so the
// tests call neither. Relative imports only (npm run test:stats).

/**
 * GET /api/me/stats. rows null: stats are not available (before the database file, or the read failed).
 * imported: the player's self-declared CricHeroes numbers (lib/stats/imported.ts): null for none, left out when
 * that part is not available.
 */
export type StatsResponse = { rows: StatRow[] | null; imported?: Imported | null };
/** POST /api/me/stats body: take one match out of my stats (hide true) or count it again. */
export type StatsHideBody = { code: string; match: string; hide: boolean };
export type StatsHideResponse = { ok: true } | { error: "bad" | "none" | "unavailable" };

export type StatsDeps = {
  /** The verified caller's account, or the reply to send instead (signed out, too many tries, can't check). */
  who: (req: Request, kind: "read" | "write") => Promise<{ userId: string } | { reply: Response }>;
  rows: (userId: string) => Promise<StatRow[] | null>;
  /** The account's own self-declared set: null for none, undefined when it can't be said. */
  imported?: (userId: string) => Promise<Imported | null | undefined>;
  hide: (userId: string, code: string, match: string, hide: boolean) => Promise<"ok" | "none" | "bad" | "unavailable">;
};

const PRIVATE = { "Cache-Control": "private, no-store" };
const STATUS = { bad: 400, none: 404, unavailable: 503 } as const;
const MAX_BODY = 300;

const json = (body: object, status = 200): Response => Response.json(body, { status, headers: PRIVATE });

/** GET /api/me/stats: the signed-in player's own lines, newest first. */
export async function getStats(req: Request, deps: StatsDeps): Promise<Response> {
  const who = await deps.who(req, "read");
  if ("reply" in who) return who.reply;
  const [rows, imported] = await Promise.all([
    deps.rows(who.userId).catch(() => null),
    deps.imported ? deps.imported(who.userId).catch(() => undefined) : Promise.resolve(undefined),
  ]);
  return json((imported === undefined ? { rows } : { rows, imported }) satisfies StatsResponse);
}

/** A hide body, or null: a live code, the scorer's match id and a real boolean. */
export function readHideBody(raw: unknown): StatsHideBody | null {
  const o = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  if (typeof o.code !== "string" || !/^[a-z0-9]{12}$/.test(o.code)) return null;
  if (typeof o.match !== "string" || !/^[a-z0-9]{1,24}$/i.test(o.match)) return null;
  if (typeof o.hide !== "boolean") return null;
  return { code: o.code, match: o.match, hide: o.hide };
}

/** POST /api/me/stats: take a match out of my stats, or count it again. Only ever the caller's own line. */
export async function postStats(req: Request, deps: StatsDeps): Promise<Response> {
  const who = await deps.who(req, "write");
  if ("reply" in who) return who.reply;
  let body: StatsHideBody | null = null;
  try {
    const text = await req.text();
    body = text.length <= MAX_BODY ? readHideBody(JSON.parse(text)) : null;
  } catch {
    body = null;
  }
  if (!body) return json({ error: "bad" } satisfies StatsHideResponse, STATUS.bad);
  let r: "ok" | "none" | "bad" | "unavailable";
  try {
    r = await deps.hide(who.userId, body.code, body.match, body.hide);
  } catch {
    r = "unavailable";
  }
  return r === "ok" ? json({ ok: true } satisfies StatsHideResponse) : json({ error: r } satisfies StatsHideResponse, STATUS[r]);
}
