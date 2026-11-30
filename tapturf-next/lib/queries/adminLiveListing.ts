import { cache } from "react";
import { ownerRead } from "@/lib/admin/db";
import { readAllPages, type Section } from "@/lib/admin/section";
import { toVisibility, type VisibilityRow } from "@/lib/admin/liveListing";

/**
 * Where each live match and tournament stands on TapTurf's lists
 * (lib/admin/liveListing.ts), through admin_live_visibility() with the
 * site owner check and the visitor's own session and Firebase token. One
 * row for each with a choice recorded or taken off; the rest are public.
 * Before 20261206_live_takedown.sql it says not set up. Once per render.
 * Never throws.
 */
export const getLiveVisibility = cache(async (): Promise<Section<Map<string, VisibilityRow>>> => {
  const s = await ownerRead("admin_live_visibility", ({ supabase, token }, signal) =>
    readAllPages<Record<string, unknown>>((from, to) => supabase.rpc("admin_live_visibility", { p_firebase_token: token }).range(from, to).abortSignal(signal), "admin_live_visibility"),
  );
  return s.ok ? { ok: true, data: toVisibility(s.data) } : s;
});
