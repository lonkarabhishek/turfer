import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { LiveFollow } from "@/components/live/LiveFollow";
import { verifyLiveCode } from "@/lib/live/codes";
import { sanitizeLive } from "@/lib/live/match";
import { getLiveForPage, liveWriteKey } from "@/lib/live/server";
import { getLiveTournament } from "@/lib/tournament/server";
import type { LiveGetResponse } from "@/lib/live/types";

// A live scorecard's page with its Make a Mini sheet open (the phone app's "Make a Mini", the site owner, 26 Dec 2026:
// "AND ADD THE BUTTONS LINK IN THE APP TOO"). /video/ is under no rule of the app's links (lib/appLinks/aasa.ts
// WEB_ONLY_PREFIX), so a phone keeps it in its browser, where the Mini is made; never redirect it to /live/<code>,
// which the app claims. The same read as app/live/[code]/page.tsx (kept in step by hand: a page can export nothing
// else). User-made: never indexed, never in the sitemap, and never generateStaticParams here.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ code: string }> };

const known = (code: string): boolean => {
  const key = liveWriteKey();
  return !!key && verifyLiveCode(code, key);
};

const load = cache(async (code: string): Promise<{ initial: LiveGetResponse | null; at: number }> => {
  try {
    const row = await getLiveForPage(code);
    if (!row) return { initial: { status: "waiting", match: null, rev: 0, updatedAt: null }, at: Date.now() };
    const match = row.match == null ? null : sanitizeLive(row.match);
    return { initial: { status: row.status, match, rev: row.rev, updatedAt: row.updated_at }, at: Date.now() };
  } catch (e) {
    console.warn("mini page: read failed", code, e);
    return { initial: null, at: Date.now() };
  }
});

export async function generateMetadata(): Promise<Metadata> {
  // The layout's template adds " | TapTurf".
  return { title: "Make a Mini", robots: { index: false, follow: true } };
}

export default async function MiniVideoPage({ params }: Props) {
  const { code } = await params;
  if (!known(code)) notFound();
  const [{ initial, at }, tournament] = await Promise.all([load(code), getLiveTournament(code)]);
  return <LiveFollow key={code} code={code} initial={initial} serverNow={at} tournament={tournament} openMini />;
}
