/**
 * A Google sign-in that was ended somewhere else (the site owner, 13 Dec
 * 2026: signing out in the phone app ended his website sign-in too, and
 * /admin answered "Page not found" in a browser that still looked signed
 * in). Supabase keeps a sign-in as a session; a sign-out "everywhere" from
 * any device removes every session of that account at once. The browser
 * that was left behind still holds its token for up to an hour, so it
 * looks signed in while the server refuses it.
 *
 * sessionEnded says whether an error from Supabase means exactly that: the
 * session is gone for good. Never true for a slow network or a server
 * fault, and the caller must also know there was a session to begin with
 * (a visitor who never signed in gets the same "no session" answer).
 * Pure, relative imports only (npm run test:account).
 */

const ENDED_CODES = ["session_not_found", "session_expired", "refresh_token_not_found", "refresh_token_already_used"] as const;

export function sessionEnded(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const { name, code } = e as { name?: unknown; code?: unknown };
  // What the library makes of the server's session_not_found.
  if (name === "AuthSessionMissingError") return true;
  return typeof code === "string" && (ENDED_CODES as readonly string[]).includes(code);
}

/** /login?error=ended: the line above the buttons, and the toast on any other page. */
export const ENDED_ERROR = "ended";
export const ENDED_TEXT = "Your login on this device has ended. Log in again to carry on.";

/** Where a page sends someone whose sign-in ended, to come back to `next` after logging in. */
export const endedLoginPath = (next: string) => `/login?next=${encodeURIComponent(next)}&error=${ENDED_ERROR}`;
