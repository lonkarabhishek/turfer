import { postSettings } from "@/lib/appWaitlist/admin.server";

// Admin only: one app waitlist setting { name, value } (the announcement, the counter's threshold, the store links, the
// day's cap, when Founding Players close). Private, never cached.
export const dynamic = "force-dynamic";

export function POST(req: Request) {
  return postSettings(req);
}
