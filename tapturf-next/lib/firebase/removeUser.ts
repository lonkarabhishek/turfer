/**
 * Removing a phone sign-in's own record at Firebase Authentication, with
 * that sign-in's own ID token (the Identity Toolkit's accounts:delete; no
 * admin key is held anywhere in TapTurf). Used when an account asks to be
 * deleted (lib/account/closeRoutes.ts): the record holds the phone number,
 * so it should not outlive the account.
 *
 * Firebase refuses when the sign-in is not recent; then the record stays
 * and the caller notes it for the team to remove by hand. A later sign-in
 * with the same number simply makes a new record. Never throws.
 */

const ENDPOINT = "https://identitytoolkit.googleapis.com/v1/accounts:delete";

/** The web app's Firebase key: public, the same one the browser uses (lib/firebase/client.ts). */
const apiKey = () => process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyDQE1iEsJXZqqHLJw5WrtjkD5A0vwpvwxY";

export type RemoveFirebaseUser = (idToken: string) => Promise<boolean>;

/** true: the record is gone (or was not there). false: it is still there, or we could not tell. */
export async function removeFirebaseUser(idToken: string, fetchImpl: typeof fetch = (input, init) => fetch(input, init), timeoutMs = 6_000): Promise<boolean> {
  try {
    const res = await fetchImpl(`${ENDPOINT}?key=${encodeURIComponent(apiKey())}`, {
      method: "POST",
      // The key may be limited to this site's pages; say which site is asking.
      headers: { "Content-Type": "application/json", Referer: "https://www.tapturf.in/" },
      body: JSON.stringify({ idToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) return true;
    let message = "";
    try {
      message = String(((await res.json()) as { error?: { message?: unknown } })?.error?.message ?? "");
    } catch {
      /* not JSON */
    }
    // Already gone counts as gone.
    if (message.startsWith("USER_NOT_FOUND")) return true;
    console.warn("account: the Firebase sign-in record was not removed", res.status, message.slice(0, 60));
    return false;
  } catch (e) {
    console.warn("account: the Firebase sign-in record was not removed", (e as Error)?.name ?? "error");
    return false;
  }
}
