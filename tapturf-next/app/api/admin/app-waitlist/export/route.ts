import { getExport } from "@/lib/appWaitlist/admin.server";

// Admin only: everyone on the app waitlist as a CSV file. Private, never cached.
export const dynamic = "force-dynamic";

export function GET() {
  return getExport();
}
