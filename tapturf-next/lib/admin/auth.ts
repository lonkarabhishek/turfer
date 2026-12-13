import { cookies } from "next/headers";
import { requestServerClient } from "@/lib/supabase/server";
import { perKey } from "@/lib/supabase/oneClient";
import { verifyFirebaseIdToken } from "@/lib/firebase/verifyIdToken";
import { ADMIN_EMAILS, ADMIN_PHONES, indianPhone10 } from "@/lib/admin/owner";
import { hasSessionCookie } from "@/lib/auth/callback";
import { PROJECT_REF } from "@/lib/auth/googleCallback";
import { sessionEnded } from "@/lib/auth/ended";

// Who the site owner is (the email and the number) lives in lib/admin/owner.ts, shared with the traffic counter.
export { ADMIN_EMAILS, ADMIN_PHONES, indianPhone10 };

/** Cookie holding the phone user's Firebase ID token (about 1 hour). */
export const ADMIN_TOKEN_COOKIE = "tt_fid";

/**
 * Returns true if the currently-signed-in user is the site owner.
 * Runs server-side only.
 *
 * Two paths, matching how people actually sign in on TapTurf:
 *
 * 1) Google OAuth. Supabase auth cookies are HTTP-only and signed by
 *    Supabase; we round-trip via getUser() and check the email.
 *
 * 2) Phone OTP. No Supabase session, so the browser hands us its
 *    Firebase ID token and we verify Google's signature and the phone.
 *
 * Either path returning true unlocks /admin.
 *
 * Asked once per request (the page and every read in it, or a route
 * handler, share the answer), with the request's one Supabase client: its
 * getUser() is the request's single token refresh, and every admin read
 * after it uses the refreshed session (lib/supabase/oneClient.ts).
 */
export async function isAdmin(): Promise<boolean> {
  return (await adminAccess()).allowed;
}

/**
 * The same check, with one more fact for the pages: `ended` when this
 * browser sent a Google session that Supabase says is over (ended from
 * another device, lib/auth/ended.ts). The page then sends the person to
 * log in again instead of "Page not found" (components/admin/AdminGate.tsx).
 * Never true for someone who simply is not signed in, and it grants nothing.
 */
export async function adminAccess(): Promise<AdminAccess> {
  return checkOnce(await cookies());
}

export type AdminAccess = { allowed: boolean; ended: boolean };

const checkOnce = perKey<object, Promise<AdminAccess>>(() => checkAdmin());

async function checkAdmin(): Promise<AdminAccess> {
  let ended = false;
  const hadSession = async () => hasSessionCookie((await cookies()).getAll().map((c) => c.name), PROJECT_REF);
  // Path 1: Google OAuth via Supabase.
  try {
    const supabase = await requestServerClient();
    const { data, error } = await supabase.auth.getUser();
    if (error && sessionEnded(error) && (await hadSession())) ended = true;
    const email = data?.user?.email?.toLowerCase().trim();
    // Only a Google sign-in counts: the app signs in by email through Google alone.
    const providers = (data?.user?.app_metadata as { providers?: unknown } | undefined)?.providers;
    const google = Array.isArray(providers) && providers.includes("google");
    if (email && google && ADMIN_EMAILS.map((e) => e.toLowerCase()).includes(email)) {
      return { allowed: true, ended: false };
    }
    // Not user_metadata.phone: users can set that themselves.
  } catch (e) {
    // try the phone path; a refresh that found no session is the same "ended"
    try {
      if (sessionEnded(e) && (await hadSession())) ended = true;
    } catch {
      /* ignore */
    }
  }

  // Path 2: phone OTP, proven by a Firebase ID token in the `tt_fid`
  // cookie (written by AdminGate on /admin). The token is signed by
  // Google and carries the phone number Firebase verified, so it can't
  // be forged. The old `tt_uid` cookie (a users.id) is NOT trusted here:
  // users rows are publicly readable, so any id is easy to find.
  try {
    const jar = await cookies();
    const claims = await verifyFirebaseIdToken(jar.get(ADMIN_TOKEN_COOKIE)?.value);
    const phone = indianPhone10(claims?.phone_number);
    if (phone && ADMIN_PHONES.includes(phone)) return { allowed: true, ended: false };
  } catch {
    // fall through
  }

  return { allowed: false, ended };
}
