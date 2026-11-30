/**
 * Where a live match or a tournament stands on TapTurf's lists, for the
 * admin's Live links and Tournaments tables, and the site owner's button
 * to take one off (asked "Do you want an admin take-down button for
 * public matches and tournaments?", 30 Nov 2026: "Yes").
 *
 * Three standings. Public: on the Live page (and a tournament on its
 * turf's page) while it is fresh, which is everything its host did not
 * make private (lib/live/visibility.ts). Private: its host's choice, on
 * no list. Taken off: the site owner's, on no list whatever its host
 * picks, until put back. Taken off changes nothing else: it still opens by
 * its link, its host can still score it and is not told.
 *
 * The rows are public.admin_live_visibility's and the write is
 * public.admin_live_hide (site owner only,
 * supabase/migrations/20261206_live_takedown.sql). Pure; relative imports
 * only (npm run test:live).
 */

export type ListingKind = "match" | "tournament";
export type VisibilityRow = { kind: ListingKind; code: string; listed: boolean | null; hidden: boolean; hiddenAt: string | null };
export type Listing = { state: "public" | "private" | "off"; hiddenAt: string | null };

const CODE = /^[a-z0-9]{12}$/;
const isKind = (x: unknown): x is ListingKind => x === "match" || x === "tournament";
export const listingKey = (kind: ListingKind, code: string) => `${kind}:${code}`;

/** The read's rows by kind and code; a row that is not one is left out. */
export function toVisibility(rows: unknown): Map<string, VisibilityRow> {
  const out = new Map<string, VisibilityRow>();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== "object") continue;
    const x = r as Record<string, unknown>;
    if (!isKind(x.kind) || typeof x.code !== "string" || !CODE.test(x.code)) continue;
    const hidden = x.hidden === true;
    const at = typeof x.hidden_at === "string" && Number.isFinite(Date.parse(x.hidden_at)) ? x.hidden_at : null;
    out.set(listingKey(x.kind, x.code), { kind: x.kind, code: x.code, listed: x.listed === true ? true : x.listed === false ? false : null, hidden, hiddenAt: hidden ? at : null });
  }
  return out;
}

/** Where one stands: taken off first, then its host's Private, else public (no row: never chose, public). */
export function listingOf(rows: Map<string, VisibilityRow>, kind: ListingKind, code: string): Listing {
  const r = rows.get(listingKey(kind, code));
  if (r?.hidden) return { state: "off", hiddenAt: r.hiddenAt };
  return { state: r?.listed === false ? "private" : "public", hiddenAt: null };
}

/** What the button sends, read back on the server: only a real kind, code and choice. */
export function parseHideBody(x: unknown): { kind: ListingKind; code: string; hidden: boolean } | null {
  if (!x || typeof x !== "object") return null;
  const b = x as Record<string, unknown>;
  if (!isKind(b.kind) || typeof b.code !== "string" || !CODE.test(b.code) || typeof b.hidden !== "boolean") return null;
  return { kind: b.kind, code: b.code, hidden: b.hidden };
}

export const LISTING_COPY = {
  column: "Live page",
  state: { public: "Public", private: "Private (host's choice)", off: "Taken off by you" },
  takeOff: "Take off",
  putBack: "Put back",
  sure: {
    match: "Take this match off the Live page? It still opens by its link, and whoever started it is not told.",
    tournament: "Take this tournament off the Live page and its turf's page? Its matches go with it. It still opens by its link, and its organiser is not told.",
  },
  /** Under the button once it worked. */
  done: { off: "Taken off. It leaves the lists within a couple of minutes.", back: "Put back. It shows again within a couple of minutes." },
  failed: "Couldn't do that. Reload admin and try again.",
  gone: "That one is no longer there.",
  notSetUp: "Not set up in the database yet (20261206_live_takedown.sql).",
  /** Why there is no button. */
  noAccount: "Not listed (no account)",
  nothing: "Not listed (nothing to show)",
  note: "Public: on the Live page while it is fresh, unless its host picks Private. Take off removes one from the Live page and its turf's page whatever its host picks; it still opens by its link, and nobody is told.",
} as const;
