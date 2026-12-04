import { AUCTION_CODE_RE, AUCTION_SECRET_RE, OWNER_TOKEN_RE } from "./types";

/**
 * What this browser keeps about auctions, in localStorage under
 * AUCTIONS_KEY: for an auction it runs, the secret that lets it (and its
 * name, for lists); for one where it bids for a team, that team's link
 * token, so the owner's page still works after the link's own address is
 * tidied. Nothing else. Pure but for the storage wrappers at the end
 * (which never throw); relative imports only (npm run test:auction).
 */

export const AUCTIONS_KEY = "tapturf_auctions_v1";
export const STORE_MAX = 30;

export type DeskEntry = { secret: string; name: string; at: number };
export type OwnerEntry = { token: string; at: number };
export type Store = { v: 1; desk: Record<string, DeskEntry>; owner: Record<string, OwnerEntry> };

const newest = <T extends { at: number }>(all: Record<string, T>): Record<string, T> =>
  Object.fromEntries(
    Object.entries(all)
      .sort((x, y) => y[1].at - x[1].at)
      .slice(0, STORE_MAX),
  );

/** The record as stored; anything malformed is left out, never thrown. */
export function readStore(raw: string | null): Store {
  const out: Store = { v: 1, desk: {}, owner: {} };
  if (!raw) return out;
  try {
    const o = JSON.parse(raw) as { desk?: unknown; owner?: unknown };
    const each = (v: unknown, fn: (code: string, e: Record<string, unknown>) => void) => {
      if (!v || typeof v !== "object") return;
      for (const [code, e] of Object.entries(v as Record<string, unknown>)) if (AUCTION_CODE_RE.test(code) && e && typeof e === "object") fn(code, e as Record<string, unknown>);
    };
    const at = (e: Record<string, unknown>) => (typeof e.at === "number" && Number.isFinite(e.at) ? e.at : 0);
    each(o?.desk, (code, e) => {
      if (typeof e.secret === "string" && AUCTION_SECRET_RE.test(e.secret)) out.desk[code] = { secret: e.secret, name: typeof e.name === "string" ? e.name.slice(0, 60) : "", at: at(e) };
    });
    each(o?.owner, (code, e) => {
      if (typeof e.token === "string" && OWNER_TOKEN_RE.test(e.token)) out.owner[code] = { token: e.token, at: at(e) };
    });
  } catch {
    /* not ours: empty */
  }
  return out;
}

export const keepDesk = (s: Store, code: string, e: DeskEntry): Store => ({ ...s, desk: newest({ ...s.desk, [code]: e }) });
export const keepOwner = (s: Store, code: string, e: OwnerEntry): Store => ({ ...s, owner: newest({ ...s.owner, [code]: e }) });

/** The token in an owner's link (#t=<32 hex>), or null. */
export function tokenFromHash(hash: string): string | null {
  const m = /(?:^#|&)t=([0-9a-f]{32})(?:&|$)/.exec(hash);
  return m ? m[1] : null;
}

/* ------------------------------------------------------------------ */
/* Storage (browser only; never throws)                                */
/* ------------------------------------------------------------------ */

export function loadStore(): Store {
  try {
    return readStore(window.localStorage.getItem(AUCTIONS_KEY));
  } catch {
    return readStore(null);
  }
}

function save(s: Store): boolean {
  try {
    window.localStorage.setItem(AUCTIONS_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

/** 64 hex characters from the browser's own random source. */
export function newSecret(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export const saveDesk = (code: string, secret: string, name: string): boolean => save(keepDesk(loadStore(), code, { secret, name, at: Date.now() }));
export const deskSecret = (code: string): string | null => loadStore().desk[code]?.secret ?? null;
export const saveOwner = (code: string, token: string): boolean => save(keepOwner(loadStore(), code, { token, at: Date.now() }));
export const ownerToken = (code: string): string | null => loadStore().owner[code]?.token ?? null;
