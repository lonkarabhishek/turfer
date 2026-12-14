/**
 * Universal links for the TapTurf iPhone app (the site owner, 14 Dec 2026: "Yes to all 3", universal links first).
 * Served at /.well-known/apple-app-site-association (app/.well-known/apple-app-site-association/route.ts) as JSON.
 * A tapturf.in link to one of these pages opens the app for someone who has it, and the page as always for
 * everyone else; nothing on the pages changes. The app opens each kind itself: a turf by its slug, a game by
 * its words and code (lib/utils/gamePath.ts), a profile, a live score, a tournament, an auction. Left on the
 * website: creating a game (the app has its own), an auction's big screen and an owner's bid link (its token is
 * in the part after #, which the app's bid screen does not read from a link). Pure (npm run test:account).
 */

/** Team id and bundle id of the app (Apple Developer team 2RJ5NHFKPZ, in.tapturf.app). */
export const APP_ID = "2RJ5NHFKPZ.in.tapturf.app";

export const APP_LINK_PATHS: { "/": string; exclude?: true; comment: string }[] = [
  { "/": "/game/create", exclude: true, comment: "Host a game: the website's own form" },
  { "/": "/auction/*/screen", exclude: true, comment: "The big screen stays in a browser" },
  { "/": "/auction/*/bid", exclude: true, comment: "An owner's bid link: its token is after #" },
  { "/": "/turf/*", comment: "A turf's page" },
  { "/": "/game/*", comment: "A game's page" },
  { "/": "/u/*", comment: "A player's public profile" },
  { "/": "/live/*", comment: "A live score" },
  { "/": "/tournament/*", comment: "A tournament" },
  { "/": "/auction/*", comment: "An auction" },
];

export function appSiteAssociation() {
  return {
    applinks: {
      details: [{ appIDs: [APP_ID], components: APP_LINK_PATHS }],
    },
  };
}
