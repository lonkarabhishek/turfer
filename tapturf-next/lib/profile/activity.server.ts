import { unstable_cache } from "next/cache";
import { accountRpcIfThere } from "../account/server";
import { NO_ACTIVITY, toActivity, type ProfileActivity } from "./activity";
import { profileOwner } from "./server";

/**
 * GET /api/profile/<username>/activity: what a public profile runs (lib/profile/activity.ts). The account behind a
 * public username (public.profile_owner), then public.profile_activity, which asks again whether the profile is public.
 * Kept a minute per username, since "Scoring now" goes stale. Before 20270131_profile_activity.sql is applied the
 * function is not there and the answer is no activity, quietly.
 */
async function readActivity(username: string): Promise<ProfileActivity | "unavailable"> {
  const owner = await profileOwner(username);
  if ("unavailable" in owner) return "unavailable";
  if (!("ok" in owner) || !owner.ok) return NO_ACTIVITY;
  const r = await accountRpcIfThere("profile_activity", { p_user_id: owner.ok });
  if ("missing" in r) return NO_ACTIVITY;
  if ("unavailable" in r) return "unavailable";
  if (r.data.r !== "ok") return NO_ACTIVITY;
  return toActivity(r.data);
}

export async function profileActivity(username: string): Promise<ProfileActivity | "unavailable"> {
  if (!/^[a-z][a-z0-9_]{2,19}$/.test(username)) return NO_ACTIVITY;
  try {
    return await unstable_cache(
      async () => {
        const a = await readActivity(username);
        if (a === "unavailable") throw new Error("activity unavailable");
        return a;
      },
      ["profile-activity", username],
      { revalidate: 60 },
    )();
  } catch {
    return "unavailable";
  }
}
