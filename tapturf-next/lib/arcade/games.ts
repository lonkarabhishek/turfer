/**
 * TapTurf Arcade: quick games that play in the browser (the site owner,
 * 4 Dec 2026: "make a ridiculously simple arcade for tapturf"). One list
 * for the hub (/arcade), each game's own page and its metadata, and the
 * sitemap. A title or description here is the page's, so changing one is
 * the site owner's to approve.
 */
export type ArcadeGame = {
  slug: string;
  name: string;
  /** One line for the hub. */
  tagline: string;
  /** <title>. */
  title: string;
  /** Meta description, about 140 to 160 characters. */
  description: string;
  /** Last real change to the page (YYYY-MM-DD), for the sitemap. */
  updated: string;
};

export const ARCADE_BASE = "https://www.tapturf.in/arcade";
export const ARCADE_TITLE = "TapTurf Arcade: Free Quick Cricket Games to Play Online";
export const ARCADE_DESCRIPTION = "Quick, silly games from the gully, free in your browser with nothing to install. Start with Smash the Neighbour's Window and beat your friends' score.";

export const ARCADE_GAMES: ArcadeGame[] = [
  {
    slug: "smash-the-window",
    name: "Smash the Neighbour's Window",
    tagline: "A bat, endless tennis balls, and one very angry uncle.",
    title: "Smash the Neighbour's Window: Free Gully Cricket Game | TapTurf",
    description: "A free one-tap gully cricket game. Smash the neighbour's windows, build combos, unlock silly balls and bats, and bat away uncle's chappals. Plays in your browser.",
    updated: "2026-12-04",
  },
];

export const arcadeGame = (slug: string): ArcadeGame | undefined => ARCADE_GAMES.find((g) => g.slug === slug);
