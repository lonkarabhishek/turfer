import { NextResponse } from "next/server";
import { appSignInTarget } from "@/lib/account/appSignIn";

// GET /api/auth/app?u=<Supabase sign-in address> -> 302 to it: the TapTurf app's sign-in starts on tapturf.in, so
// iPhone's sheet says "tapturf.in" (lib/account/appSignIn.ts has the rules). Anything else: a plain 400.
export function GET(req: Request) {
  const u = new URL(req.url).searchParams.get("u");
  const to = appSignInTarget(u, process.env.NEXT_PUBLIC_SUPABASE_URL);
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" };
  if (!to) return NextResponse.json({ error: "bad" }, { status: 400, headers });
  return NextResponse.redirect(to, { status: 302, headers });
}
