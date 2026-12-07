import { revalidateTag, unstable_cache } from "next/cache";
import { liveWriteClient, liveWriteKey } from "../live/server";
import { createReadOnlyClient } from "../supabase/server";
import { asLogoError, readLogoV, type LogoError, type LogoKind } from "./logo";

/**
 * Server side of an auction's and a tournament's logo (lib/logo/logo.ts,
 * 20261228_event_logos.sql): its version beside the page's own read, the
 * picture's bytes for the route that serves it, and the organiser's set
 * and clear. Every database call carries the live write key, as every
 * auction and tournament call does. Relative imports only.
 */

const missingFn = (code: string | undefined) => code === "PGRST202" || code === "42883";

/** Before the migration the functions are not there: left alone a minute per instance. */
let offUntil = 0;
const off = (now: number) => now < offUntil;
const noteOff = (now: number) => {
  offUntil = now + 60_000;
};

/**
 * A logo's version, straight from the database: 0 for none. null: it
 * could not be asked (no key, or a database from before the migration).
 * Throws on a read that failed, so the data cache keeps its last copy.
 */
async function readVersion(kind: LogoKind, code: string): Promise<number | null> {
  const key = liveWriteKey();
  if (!key || off(Date.now())) return null;
  const { data, error } = await createReadOnlyClient().rpc("event_logo_v", { p_key: key, p_kind: kind, p_code: code });
  if (error) {
    if (missingFn(error.code)) {
      noteOff(Date.now());
      return null;
    }
    throw new Error(`logo version read failed: ${error.code} ${error.message}`);
  }
  return readLogoV(data);
}

/**
 * The same from Next's data cache, beside the auction's or the
 * tournament's own copy: a minute, under that copy's own tag
 * (`auction:<code>`, `tournament:<code>`), so a logo change, which purges
 * the tag, shows at the next read. fresh: past the shared copy (the
 * organiser's read right after a change). Never throws: a failed read is
 * null, and the page shows no logo that time.
 */
export async function logoVersion(kind: LogoKind, code: string, fresh = false): Promise<number | null> {
  try {
    if (fresh) return await readVersion(kind, code);
    return await unstable_cache(() => readVersion(kind, code), ["event-logo-v", kind, code], { revalidate: 60, tags: [`${kind}:${code}`] })();
  } catch (e) {
    console.warn("logo: version read failed", kind, code, e);
    return null;
  }
}

/** The picture's bytes while it shows, or null. "unavailable": it could not be read just now. */
export async function logoImage(kind: LogoKind, code: string): Promise<{ mime: string; bytes: Buffer; v: number } | null | "unavailable"> {
  const key = liveWriteKey();
  if (!key) return "unavailable";
  if (off(Date.now())) return null;
  try {
    const { data, error } = await createReadOnlyClient().rpc("event_logo", { p_key: key, p_kind: kind, p_code: code });
    if (error) {
      if (missingFn(error.code)) {
        noteOff(Date.now());
        return null;
      }
      return "unavailable";
    }
    const d = data as { mime?: unknown; data?: unknown; v?: unknown } | null;
    if (!d || typeof d.mime !== "string" || typeof d.data !== "string" || readLogoV(d.v) < 1) return null;
    return { mime: d.mime, bytes: Buffer.from(d.data, "base64"), v: readLogoV(d.v) };
  } catch {
    return "unavailable";
  }
}

function purge(kind: LogoKind, code: string): void {
  try {
    revalidateTag(`${kind}:${code}`, { expire: 0 });
  } catch (e) {
    console.warn(`revalidateTag(${kind}:${code}) failed`, e);
  }
}

type Changed = { ok: true; v: number } | { error: LogoError };

async function change(kind: LogoKind, code: string, fn: "event_logo_set" | "event_logo_clear", args: Record<string, string>): Promise<Changed> {
  const key = liveWriteKey();
  if (!key) return { error: "unavailable" };
  try {
    const { data, error } = await liveWriteClient().rpc(fn, { p_key: key, p_kind: kind, p_code: code, ...args });
    if (error) {
      if (missingFn(error.code)) return { error: "off" };
      console.warn("logo: change failed", kind, code, fn, error.code, error.message);
      return { error: "unavailable" };
    }
    const d = (data ?? {}) as { r?: unknown; v?: unknown };
    if (d.r !== "ok") return { error: asLogoError(d.r) };
    // Every copy that carries the version is the auction's or the tournament's own: purged with it.
    purge(kind, code);
    if (fn === "event_logo_clear") return { ok: true, v: 0 };
    // A set always answers the new version; without one the logo's address is not known.
    return readLogoV(d.v) > 0 ? { ok: true, v: readLogoV(d.v) } : { error: "unavailable" };
  } catch (e) {
    console.warn("logo: change threw", kind, code, fn, e);
    return { error: "unavailable" };
  }
}

/** The organiser sets the logo: the picture as the route read it (lib/auction/payload.ts readImage). */
export const setLogo = (kind: LogoKind, code: string, secret: string, img: { mime: string; data: string }): Promise<Changed> =>
  change(kind, code, "event_logo_set", { p_secret: secret, p_mime: img.mime, p_data: img.data });

/** The organiser takes it off. */
export const clearLogo = (kind: LogoKind, code: string, secret: string): Promise<Changed> => change(kind, code, "event_logo_clear", { p_secret: secret });
