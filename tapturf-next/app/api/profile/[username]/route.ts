import { NextResponse } from "next/server";
import { createAccountLimiter } from "@/lib/account/server";
import { loadFounding } from "@/lib/appWaitlist/founding.server";
import { profileApiAnswer } from "@/lib/profile/profileApi";
import { loadPublicPassport, readPublicProfile } from "@/lib/profile/publicProfile";
import { loadPublicCricket } from "@/lib/stats/importServer";

// GET /api/profile/<username>: the public profile page as JSON, for the
// TapTurf app (lib/profile/profileApi.ts says what it answers and why).
// Read only; the CDN keeps each answer a minute.

const allow = createAccountLimiter(120);

export async function GET(req: Request, { params }: { params: Promise<{ username: string }> }) {
  if (!allow(req)) return NextResponse.json({ error: "slow" }, { status: 429, headers: { "Cache-Control": "no-store" } });
  const { username } = await params;
  const a = await profileApiAnswer(username, { read: readPublicProfile, passport: loadPublicPassport, cricket: loadPublicCricket, founding: loadFounding });
  return NextResponse.json(a.body, { status: a.status, headers: a.headers });
}
