import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TournamentFollow } from "@/components/tournament/TournamentFollow";
import {
  knownTournament,
  loadTournamentPage,
  tournamentPageMetadata,
} from "@/lib/tournament/page";

// A tournament's page with its highlights reel sheet open (the phone app's "Make a highlights reel", the site owner,
// 24 Dec 2026: "When i opened the link it opened the link in the app back", "make sure that the button of highlight
// reel is clicked when going to the web"). /video/ is under no rule of the app's links (apple-app-site-association,
// the app's Android intent filters), so a phone keeps it in its browser, where the reel is made; never redirect it to
// /tournament/<code>, which the app claims. The same page, read and head as the tournament's own (lib/tournament/page.ts).
// User-made: never indexed, never in the sitemap, and never generateStaticParams here.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return tournamentPageMetadata((await params).code, "Highlights reel");
}

export default async function TournamentVideoPage({ params }: Props) {
  const { code } = await params;
  if (!knownTournament(code)) notFound();
  const data = await loadTournamentPage(code);
  if (data === null) notFound();
  if (data === "unavailable") {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-primary-900 mb-2">
          The tournament will be back in a moment
        </h1>
        <p className="text-primary-600">
          We could not load it just now. Pull down to refresh, or try again in a
          minute.
        </p>
      </div>
    );
  }
  return <TournamentFollow key={code} code={code} initial={data} openReel />;
}
