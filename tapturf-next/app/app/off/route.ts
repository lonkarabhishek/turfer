import { getOff, postOff } from "@/lib/appWaitlist/route";

// The "Stop these emails" link in an app launch email: GET asks first with a button; POST stops them, from that
// button or a mail app's one-click unsubscribe (RFC 8058). A small page of its own with no script, as /email/off is.
// Not for search engines (noindex, and /app/off is disallowed in robots.txt). lib/appWaitlist/route.ts.

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return getOff(req);
}

export function POST(req: Request) {
  return postOff(req);
}
