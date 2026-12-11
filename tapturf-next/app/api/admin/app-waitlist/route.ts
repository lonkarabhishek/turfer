import { getTotals } from "@/lib/appWaitlist/admin.server";

// Admin only: the app waitlist's totals (lib/appWaitlist/admin.server.ts). Private, never cached.
export const dynamic = "force-dynamic";

export function GET() {
  return getTotals();
}
