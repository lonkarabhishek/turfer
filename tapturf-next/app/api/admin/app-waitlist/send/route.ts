import { postSend } from "@/lib/appWaitlist/admin.server";

// Admin only: sends one batch of launch emails for one platform { platform, confirm: "SEND", retry? }. Nothing else
// in TapTurf sends them: no job, no deploy, no page load. Up to 20 a press, with a gap between sends.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export function POST(req: Request) {
  return postSend(req);
}
