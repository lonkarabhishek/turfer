import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ToolPage } from "@/components/tools/ToolPage";
import { LiveScoreboard } from "@/components/tools/LiveScoreboard";
import { SportBoardLinks } from "@/components/tools/SportBoardLinks";
import { toolBySlug, TOOLS_BASE } from "@/lib/tools/registry";
import { SPORT_BOARDS, sportBoardBySlug } from "@/lib/tools/sportBoards";
import { DEFAULT_OG_IMAGE, OG_BASE, ROBOTS_INDEX, TWITTER_CARD } from "@/lib/seo/defaults";

// One page for each sport the Live Scoreboard scores (lib/tools/sportBoards.ts): the same scoreboard, opened on that
// sport, with that sport's own words. Only these slugs exist; every other /tools/<name> is its own folder or a 404.
export const dynamicParams = false;
export function generateStaticParams() {
  return SPORT_BOARDS.map((b) => ({ board: b.slug }));
}

// As the Live Scoreboard's own page: read at build, and without the key the page does not mention live links.
const LIVE_LINKS = Boolean(process.env.LIVE_WRITE_KEY);
const base = toolBySlug("live-scoreboard")!;

export async function generateMetadata({ params }: { params: Promise<{ board: string }> }): Promise<Metadata> {
  const b = sportBoardBySlug((await params).board);
  if (!b) return {};
  const url = `${TOOLS_BASE}/${b.slug}`;
  return {
    title: { absolute: b.title },
    description: b.description,
    alternates: { canonical: url },
    robots: ROBOTS_INDEX,
    openGraph: { ...OG_BASE, title: b.title, description: b.description, url, images: [DEFAULT_OG_IMAGE] },
    twitter: TWITTER_CARD,
  };
}

export default async function Page({ params }: { params: Promise<{ board: string }> }) {
  const b = sportBoardBySlug((await params).board);
  if (!b) notFound();
  const follow = {
    q: "Can others follow the score?",
    a: "Yes. Turn on a live link when you set up the match, or later from Share live score, and send it to the group on WhatsApp. You log in once to turn it on, with Google or your phone. Anyone with the link sees the score straight away.",
  };
  return (
    <>
      <ToolPage
        tool={{ slug: b.slug, name: b.name, h1: b.name, related: b.related }}
        intro={b.intro}
        explainer={b.how.map((h) => ({ title: h.title, body: <p>{h.body}</p> }))}
        faq={LIVE_LINKS ? [follow, ...b.faq] : b.faq}
      >
        <LiveScoreboard cta={base.cta} liveLinks={LIVE_LINKS} sport={b.sport} />
      </ToolPage>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pb-10 -mt-4">
        <SportBoardLinks except={b.slug} heading="Scoring another sport?" />
      </div>
    </>
  );
}
