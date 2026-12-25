/**
 * Universal links for the TapTurf iPhone app (the site owner, 14 Dec 2026: "Yes to all 3", universal links first).
 * Served at /.well-known/apple-app-site-association (app/.well-known/apple-app-site-association/route.ts) as JSON.
 * A tapturf.in link to one of these pages opens the app for someone who has it, and the page as always for
 * everyone else; nothing on the pages changes. The app opens each kind itself: a game by
 * its words and code (lib/utils/gamePath.ts), a profile, a live score, a tournament, an auction. Left on the
 * website: creating a game (the app has its own), an auction's big screen and an owner's bid link (its token is
 * in the part after #, which the app's bid screen does not read from a link). Pure (npm run test:account).
 */

/** Team id and bundle id of the app (Apple Developer team 2RJ5NHFKPZ, in.tapturf.app). */
export const APP_ID = "2RJ5NHFKPZ.in.tapturf.app";

/**
 * Turf pages are not in the list: a tapturf.in turf link stays in the browser (the site owner, 25 Dec 2026: "Can we
 * not open turf pages in the app please?", "1. Yes correct"). A phone holding an older copy of this file can still
 * open the app for one until it fetches this one.
 */
export const APP_LINK_PATHS: { "/": string; exclude?: true; comment: string }[] = [
  { "/": "/game/create", exclude: true, comment: "Host a game: the website's own form" },
  { "/": "/auction/*/screen", exclude: true, comment: "The big screen stays in a browser" },
  { "/": "/auction/*/bid", exclude: true, comment: "An owner's bid link: its token is after #" },
  { "/": "/game/*", comment: "A game's page" },
  { "/": "/u/*", comment: "A player's public profile" },
  { "/": "/live/*", comment: "A live score" },
  { "/": "/tournament/*", comment: "A tournament" },
  { "/": "/auction/*", comment: "An auction" },
];

/**
 * Pages the phone app sends to the browser on purpose, under a path that no rule above covers (and none ever did, so a
 * phone holding an older copy of this file keeps it in the browser too): an auction or tournament page with its
 * highlights sheet open, where the video is made (app/video/auction/[code], app/video/tournament/[code]; the site
 * owner, 24 Dec 2026: "When i opened the link it opened the link in the app back"). The app's own Android intent
 * filters (app.json) are path prefixes of the same six kinds. Never add a rule that covers /video/, and never make
 * those pages redirect to /auction/ or /tournament/: a redirect to a page the app claims opened the app on his iPhone.
 */
export const WEB_ONLY_PREFIX = "/video/";

/** Apple's pattern rule for a component's "/": `*` is any run of characters (slashes too), `?` any one. */
export function aasaMatches(pattern: string, path: string): boolean {
  const re = new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`);
  return re.test(path);
}

/** Whether a path opens the app (the first rule that matches decides, exclusions first). */
export function opensApp(path: string): boolean {
  const rule = APP_LINK_PATHS.find((c) => aasaMatches(c["/"], path));
  return !!rule && !rule.exclude;
}

export function appSiteAssociation() {
  return {
    applinks: {
      details: [{ appIDs: [APP_ID], components: APP_LINK_PATHS }],
    },
  };
}
