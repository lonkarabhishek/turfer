import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TournamentFollow } from "@/components/tournament/TournamentFollow";
import {
  knownTournament,
  loadTournamentPage,
  tournamentPageMetadata,
} from "@/lib/tournament/page";

// A live tournament's page. Each open is one function call; the data comes
// from the cached read (lib/tournament/server.ts), so a page view is not a
// database read. User-made: never indexed, never in the sitemap, and never
// generateStaticParams here.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return tournamentPageMetadata((await params).code);
}

export default async function TournamentPage({ params }: Props) {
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
  return <TournamentFollow key={code} code={code} initial={data} />;
}
