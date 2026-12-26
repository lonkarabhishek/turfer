import type { Metadata } from "next";
import { verifyTournamentCode } from "@/lib/tournament/codes";
import { tournamentKey, tournamentViewForPage } from "@/lib/tournament/server";
import { formatLabel } from "@/lib/tournament/standings";
import type { TournamentGetResponse } from "@/lib/tournament/types";

/**
 * What a tournament's page reads and says in its head, shared by /tournament/<code> and /video/tournament/<code>
 * (the same page with the highlights reel open: the phone app's link, which no app-links rule covers).
 */

// Every variant stays out of search; its links are still followed.
const ROBOTS = { index: false, follow: true };

export const knownTournament = (code: string) =>
  verifyTournamentCode(code, tournamentKey());

/** null: no such tournament; "unavailable": it could not be read just now. */
export async function loadTournamentPage(
  code: string,
): Promise<TournamentGetResponse | null | "unavailable"> {
  try {
    return await tournamentViewForPage(code);
  } catch (e) {
    console.warn("tournament page: read failed", code, e);
    return "unavailable";
  }
}

/** The page's head; `what` ("Highlights reel") is added to the title of a page other than the tournament's own. */
export async function tournamentPageMetadata(
  code: string,
  what?: string,
): Promise<Metadata> {
  if (!knownTournament(code))
    return { title: "Tournament not found", robots: ROBOTS };
  const data = await loadTournamentPage(code);
  if (data === "unavailable")
    return { title: what ?? "Tournament", robots: ROBOTS };
  if (!data) return { title: "Tournament not found", robots: ROBOTS };
  const t = data.tournament;
  if (t.status === "removed")
    return { title: "Tournament taken down", robots: ROBOTS };
  // The layout's template adds " | TapTurf".
  const description = `${formatLabel(t.settings)}, ${t.teams.length} teams${t.settings.venue ? ` at ${t.settings.venue.name}` : ""}: the points table, fixtures, results and live scores.`;
  return {
    title: what ? `${t.name}: ${what}` : t.name,
    description,
    robots: ROBOTS,
    openGraph: {
      title: `${t.name} | TapTurf`,
      description,
      url: `/tournament/${code}`,
      siteName: "TapTurf",
      locale: "en_IN",
      type: "website",
      images: [
        { url: "/og-logo.png", width: 1200, height: 630, alt: "TapTurf" },
      ],
    },
  };
}
