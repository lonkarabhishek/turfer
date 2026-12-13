/**
 * The TapTurf app's sign-in start (the site owner, 13 Dec 2026: "Yes, build the tapturf.in sign-in page"). iPhone's
 * sign-in sheet names the address an app opens first ("TapTurf Wants to Use ... to Sign In"); the app opened
 * Supabase's own address, so people read hwfsbpzercuoshodmnuf.supabase.co. Now the app opens
 * https://www.tapturf.in/api/auth/app?u=<Supabase's sign-in address> and this sends the browser straight on to it.
 *
 * Only ever on to this project's Supabase sign-in (/auth/v1/authorize) for Google or Apple, and only with a return
 * address back into the app (exp:// in Expo Go, tapturf:// in the app), so it can't be used to send anyone
 * anywhere else. Supabase checks the return address against its own allowed list as before; the app's code
 * challenge (PKCE) rides along untouched. Pure, relative imports only (npm run test:account).
 */
export const APP_RETURN_SCHEMES = ["exp:", "tapturf:"] as const;

export function appSignInTarget(u: string | null, supabaseUrl: string | undefined): string | null {
  if (!u || u.length > 4000 || !supabaseUrl) return null;
  let target: URL;
  let base: URL;
  try {
    target = new URL(u);
    base = new URL(supabaseUrl);
  } catch {
    return null;
  }
  if (target.protocol !== "https:" || target.origin !== base.origin || target.pathname !== "/auth/v1/authorize") return null;
  if (target.username || target.password) return null;
  const provider = target.searchParams.get("provider");
  if (provider !== "google" && provider !== "apple") return null;
  const back = target.searchParams.get("redirect_to");
  if (!back) return null;
  let ret: URL;
  try {
    ret = new URL(back);
  } catch {
    return null;
  }
  if (!(APP_RETURN_SCHEMES as readonly string[]).includes(ret.protocol)) return null;
  return target.toString();
}
