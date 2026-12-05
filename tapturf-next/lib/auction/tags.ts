/**
 * A player on an auction's list who is tagged with a TapTurf profile: the
 * profile's username, its best medal (an id in lib/profile/medals.ts) and
 * how many medals it has. Served only for a profile that is public right
 * now (public.auction_tags, 20261218_auction_tags.sql), by player id.
 * Pure, relative imports only (npm run test:auction).
 */
export type PlayerTag = { u: string; medal: string | null; medals: number };
export type PlayerTags = Record<number, PlayerTag>;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** What the database answered, read whole: anything that is not a tag is left out. */
export function toTags(v: unknown): PlayerTags {
  const out: PlayerTags = {};
  if (!Array.isArray(v)) return out;
  for (const t of v) {
    if (!isObj(t)) continue;
    const p = t.p;
    if (typeof p !== "number" || !Number.isSafeInteger(p) || p < 1 || p > 5000) continue;
    if (typeof t.u !== "string" || !/^[a-z][a-z0-9_]{2,19}$/.test(t.u)) continue;
    const medal = typeof t.m === "string" && /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(t.m) && t.m.length <= 32 ? t.m : null;
    const n = typeof t.n === "number" && Number.isSafeInteger(t.n) && t.n >= 0 && t.n <= 99 ? t.n : 0;
    out[p] = { u: t.u, medal, medals: medal ? Math.max(1, n) : 0 };
  }
  return out;
}

/** The same shape again from a route's JSON ({ "<player id>": { u, medal, medals } }). */
export function readTags(v: unknown): PlayerTags {
  const out: PlayerTags = {};
  if (!isObj(v)) return out;
  for (const [id, t] of Object.entries(v)) {
    if (!/^[0-9]{1,4}$/.test(id) || !isObj(t)) continue;
    const one = toTags([{ p: Number(id), u: t.u, m: t.medal, n: t.medals }]);
    if (one[Number(id)]) out[Number(id)] = one[Number(id)];
  }
  return out;
}
