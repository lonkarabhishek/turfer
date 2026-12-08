import { importedProblem, readCricheroesLink, readImportedNumbers, type ImportMethod, type ImportedNumbers } from "./imported";

// The routes of a player's self-declared CricHeroes numbers, for
// app/api/me/stats/import. Who is asking, the database calls and the
// screenshot reader come in as deps (lib/stats/deps.ts wires the real
// ones), so the tests call none of them. Relative imports only
// (npm run test:stats).

/** PUT /api/me/stats/import body. link: whatever was pasted (the server finds the profile link in it), or blank. */
export type ImportSaveBody = { link?: string | null; numbers: unknown; method?: ImportMethod; agree: boolean };
export type ImportSaveResponse = { ok: true; link: string | null } | { error: "bad" | "link" | "agree" | "limit" | "unavailable"; message?: string };
/** POST /api/me/stats/import/read body: up to three screenshots, base64. */
export type ImportReadBody = { shots: { media: string; data: string }[] };
export type ImportReadResponse = { numbers: Partial<ImportedNumbers> & { hsno: boolean } } | { error: "bad" | "nothing" | "unreadable" | "limit" | "unavailable" };

export type ReadShot = { media: "image/jpeg" | "image/png" | "image/webp"; data: string };
export type ShotsAnswer = { ok: Partial<ImportedNumbers> & { hsno: boolean } } | { nothing: true } | { unreadable: true } | { down: true };

export type ImportDeps = {
  /** The verified caller's account, or the reply to send instead. */
  who: (req: Request, kind: "read" | "write") => Promise<{ userId: string } | { reply: Response }>;
  save: (userId: string, link: string | null, numbers: ImportedNumbers, method: ImportMethod) => Promise<"ok" | "bad" | "limit" | "none" | "unavailable">;
  clear: (userId: string) => Promise<"ok" | "none" | "unavailable">;
  /** Counts one read for the account today; limit: no more today. */
  note: (userId: string) => Promise<"ok" | "limit" | "unavailable">;
  /** Whether screenshots can be read at all right now (the reader is set up). */
  ready: () => boolean;
  shots: (shots: readonly ReadShot[]) => Promise<ShotsAnswer>;
};

export const SHOTS_MAX = 3;
/** One screenshot's bytes at most, after the browser made it small. */
export const SHOT_MAX_BYTES = 450_000;
const SAVE_MAX_CHARS = 4_000;
/** Three screenshots as base64 and a little room. */
const READ_MAX_CHARS = Math.ceil((SHOT_MAX_BYTES * 4) / 3) * SHOTS_MAX + 2_000;

const PRIVATE = { "Cache-Control": "private, no-store" };
const json = (body: object, status = 200): Response => Response.json(body, { status, headers: PRIVATE });

async function bodyOf(req: Request, max: number): Promise<unknown | undefined> {
  try {
    const text = await req.text();
    return text.length <= max ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}

/** PUT /api/me/stats/import: save my own set. The source is always CricHeroes; nothing else can be said. */
export async function putImport(req: Request, deps: ImportDeps): Promise<Response> {
  const who = await deps.who(req, "write");
  if ("reply" in who) return who.reply;
  const raw = await bodyOf(req, SAVE_MAX_CHARS);
  const o = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : null) as Record<string, unknown> | null;
  if (!o) return json({ error: "bad" } satisfies ImportSaveResponse, 400);
  // Their own word, said so: nothing is saved without it.
  if (o.agree !== true) return json({ error: "agree" } satisfies ImportSaveResponse, 400);
  const numbers = readImportedNumbers(o.numbers);
  if (!numbers) return json({ error: "bad" } satisfies ImportSaveResponse, 400);
  const problem = importedProblem(numbers);
  if (problem) return json({ error: "bad", message: problem } satisfies ImportSaveResponse, 400);
  const pasted = typeof o.link === "string" ? o.link.trim().slice(0, 600) : "";
  const link = pasted ? readCricheroesLink(pasted) : null;
  // Something was pasted that is no CricHeroes player profile: said, never saved as no link.
  if (pasted && !link) return json({ error: "link" } satisfies ImportSaveResponse, 400);
  const method: ImportMethod = o.method === "screenshot" ? "screenshot" : "typed";
  let r: Awaited<ReturnType<ImportDeps["save"]>>;
  try {
    r = await deps.save(who.userId, link, numbers, method);
  } catch {
    r = "unavailable";
  }
  if (r === "ok") return json({ ok: true, link } satisfies ImportSaveResponse);
  if (r === "limit") return json({ error: "limit" } satisfies ImportSaveResponse, 429);
  if (r === "bad") return json({ error: "bad" } satisfies ImportSaveResponse, 400);
  return json({ error: "unavailable" } satisfies ImportSaveResponse, 503);
}

/** DELETE /api/me/stats/import: take my own set off. Nothing to take off is still fine. */
export async function deleteImport(req: Request, deps: ImportDeps): Promise<Response> {
  const who = await deps.who(req, "write");
  if ("reply" in who) return who.reply;
  let r: "ok" | "none" | "unavailable";
  try {
    r = await deps.clear(who.userId);
  } catch {
    r = "unavailable";
  }
  return r === "unavailable" ? json({ error: "unavailable" }, 503) : json({ ok: true });
}

const MEDIA = new Set(["image/jpeg", "image/png", "image/webp"]);

/** The screenshots of a read body, or null: one to three, each a known picture type, base64, within the size. */
export function readShotsBody(raw: unknown): ReadShot[] | null {
  const list = (raw as { shots?: unknown } | null)?.shots;
  if (!Array.isArray(list) || list.length < 1 || list.length > SHOTS_MAX) return null;
  const out: ReadShot[] = [];
  for (const x of list) {
    const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    if (typeof o.media !== "string" || !MEDIA.has(o.media)) return null;
    if (typeof o.data !== "string" || o.data.length < 200 || !/^[A-Za-z0-9+/]+={0,2}$/.test(o.data)) return null;
    if (Math.floor((o.data.length * 3) / 4) > SHOT_MAX_BYTES) return null;
    out.push({ media: o.media as ReadShot["media"], data: o.data });
  }
  return out;
}

/**
 * POST /api/me/stats/import/read: read the numbers off my screenshots,
 * as a first draft of the form. Nothing is saved and no picture is kept.
 * The day's count is taken before the pictures are read (each read costs
 * money), and only for a body that is one.
 */
export async function postImportRead(req: Request, deps: ImportDeps): Promise<Response> {
  const who = await deps.who(req, "write");
  if ("reply" in who) return who.reply;
  const shots = readShotsBody(await bodyOf(req, READ_MAX_CHARS));
  if (!shots) return json({ error: "bad" } satisfies ImportReadResponse, 400);
  if (!deps.ready()) return json({ error: "unavailable" } satisfies ImportReadResponse, 503);
  let noted: "ok" | "limit" | "unavailable";
  try {
    noted = await deps.note(who.userId);
  } catch {
    noted = "unavailable";
  }
  if (noted === "limit") return json({ error: "limit" } satisfies ImportReadResponse, 429);
  if (noted !== "ok") return json({ error: "unavailable" } satisfies ImportReadResponse, 503);
  let a: ShotsAnswer;
  try {
    a = await deps.shots(shots);
  } catch {
    a = { down: true };
  }
  if ("ok" in a) return json({ numbers: a.ok } satisfies ImportReadResponse);
  if ("nothing" in a) return json({ error: "nothing" } satisfies ImportReadResponse, 422);
  if ("unreadable" in a) return json({ error: "unreadable" } satisfies ImportReadResponse, 422);
  return json({ error: "unavailable" } satisfies ImportReadResponse, 503);
}
