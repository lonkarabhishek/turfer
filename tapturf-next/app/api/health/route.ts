import { NextResponse } from "next/server";
import { createHealthProbe } from "@/lib/health/probe";

/**
 * GET /api/health: is TapTurf's database answering right now? For an
 * uptime monitor (the site owner, 29 Nov 2026). 200 { ok: true } when one
 * tiny read of the database answered within a few seconds, else 503
 * { ok: false }, so a stalled database is noticed in minutes: the home
 * page alone would not show it, since it is served from the CDN.
 *
 * The read is one row's id from the public turfs list with the anon key,
 * straight to the database's API and not through the pages' guarded
 * client, so it says what the database does now, not what a circuit
 * remembers. lib/health/probe.ts keeps the answer per instance for a few
 * seconds, so hitting this address often costs the database almost
 * nothing. Nothing about the site or its data is in the answer. Never
 * cached by the CDN or a browser, noindex.
 */

export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

const probe = createHealthProbe(async (signal) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return false;
  const res = await fetch(`${url}/rest/v1/turfs?select=id&limit=1`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    cache: "no-store",
    signal,
  });
  return res.ok;
});

export async function GET() {
  const health = await probe.check();
  return NextResponse.json(health.ok ? { ok: true } : { ok: false }, { status: health.ok ? 200 : 503, headers: HEADERS });
}

export const HEAD = GET;
