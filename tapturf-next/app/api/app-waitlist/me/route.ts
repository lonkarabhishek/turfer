import { liveSigner } from "@/lib/live/server";
import { getMine } from "@/lib/appWaitlist/route";

// GET /api/app-waitlist/me: whether the caller is on the app's waitlist: their account (Authorization: Bearer, as
// every account route) or the referral code their device kept (?code=), with their platform, Founding Player state
// and how many joined on their link (a count, never who). For that person alone: private, never stored by a cache.

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return getMine(req, { who: liveSigner });
}
