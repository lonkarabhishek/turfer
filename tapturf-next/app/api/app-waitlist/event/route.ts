import { postEvent } from "@/lib/appWaitlist/route";

// POST /api/app-waitlist/event { step }: one more for today's count of a step on the app's page or its announcement
// (view, cta, start, share, copy, announce_click, announce_close). Counts only: no account, cookie, IP or device tag
// is read or stored. A bot, a prefetch or another site's page is not counted. Always 204.

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return postEvent(req);
}
