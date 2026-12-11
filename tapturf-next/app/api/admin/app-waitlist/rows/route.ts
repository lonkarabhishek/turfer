import { getRows } from "@/lib/appWaitlist/admin.server";

// Admin only: the people on the app waitlist, 50 at a time, searchable (?q=, ?offset=). Private, never cached.
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return getRows(req);
}
