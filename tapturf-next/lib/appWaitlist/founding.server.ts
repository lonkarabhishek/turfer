import { accountRpcIfThere } from "@/lib/account/server";
import { profileOwner } from "@/lib/profile/server";

/**
 * Whether a public profile's player is a Founding Player: on the app's
 * waitlist with their account, joined before the app launched
 * (public.app_founding, 20270108_app_waitlist.sql). A yes or no for the
 * profile page's own render, which is cached a minute; nothing else about
 * the waitlist is read. False before the migration is applied (the
 * database is asked again only after a minute per instance) and whenever
 * the read fails: the profile then simply has no badge. Server only.
 */

let offUntil = 0;

export async function loadFounding(username: string): Promise<boolean> {
  if (Date.now() < offUntil) return false;
  try {
    const owner = await profileOwner(username);
    if (!("ok" in owner) || !owner.ok) return false;
    const res = await accountRpcIfThere("app_founding", { p_user_id: owner.ok });
    if ("missing" in res) {
      offUntil = Date.now() + 60_000;
      return false;
    }
    return "data" in res && res.data.founding === true;
  } catch {
    return false;
  }
}
