import type { Chapter } from "./waitlist";

/**
 * Real screens of the app on its page (/app).
 *
 * Two words from the site owner decide this file. 11 Dec 2026: "Bro dont
 * include current screenshots pls / Those are still under building so dont
 * expose them rn", so the page went out with drawings only. 12 Dec 2026:
 * "Can you include now the real screenshots of the app from ios version",
 * so a screen may now be shown, and only one he supplied from the iPhone
 * build: never a render of the web build, a mock-up or a picture made here.
 *
 * One entry per picture. The file lives in public/app/shots and is named
 * here, nowhere else: the page asks shotOf() and draws the phone's frame
 * round what it gets, or the chapter's drawing when there is no entry, so a
 * chapter without a picture looks as it always did. `alt` says what the
 * screen shows, in the page's own plain words (it is read out, and it is
 * what a search engine is told the picture is). The tests check that every
 * entry has its file, every file has its entry and no component names a
 * picture file itself (npm run test:app).
 *
 * Pure, relative imports only.
 */

/**
 * Where a picture can stand: the hero's three phones (the middle one, and
 * the two leaning at its sides), or one chapter's phone. A hero side with
 * no picture keeps the drawing it always had (SIDE_ART).
 */
export type ShotKey = Chapter["art"] | "hero" | "hero-left" | "hero-right";
export type Shot = { src: string; alt: string };

/** The folder the pictures are served from, under public/. */
export const SHOTS_DIR = "/app/shots";

/** The drawing each hero side falls back to. */
export const SIDE_ART: Record<"hero-left" | "hero-right", Chapter["art"]> = { "hero-left": "auction", "hero-right": "live" };

/**
 * The screens he sent on 12 Dec 2026, from the iPhone build: Home in dark
 * and in light, Games, Turfs (the list) and Tools. Each file is his
 * screenshot made 780 px wide, with no metadata, and with one thing painted
 * out in the screen's own background colour: the development build's round
 * blue settings button, which floats over every screen of a test build and
 * is no part of the app. Nothing else in a picture is changed. Left out, and
 * why: the Turfs map (it shows where the phone was), the Me tab (it shows
 * the admin's own turf count), and three where that button sat over a real
 * control. On 13 Dec he sent seven more: the cricket scorer is on the Live
 * scores chapter. The tournament and auction screens show other real
 * people, so he was asked, and answered "Tournament yes, auction no": his
 * own Tri-Series screen (names, no faces) is on the Tournaments chapter;
 * the auction screens (names with face photos of another league's
 * players) are not used, and that chapter keeps its drawing. The Intellinum
 * final and two more scorer screens were not needed.
 */
const HOME: Shot = { src: `${SHOTS_DIR}/home.webp`, alt: "The app's Home screen: the game you are hosting, quick actions, your streak, and your games, Turfers and medals." };
const GAMES: Shot = { src: `${SHOTS_DIR}/games.webp`, alt: "The app's Games screen: pickup games day by day, each with its time, turf, spots left and price." };
const TURFS: Shot = { src: `${SHOTS_DIR}/turfs.webp`, alt: "The app's Turfs screen: turfs near you, each with a photo, its distance, area, rating and price per hour." };

export const APP_SHOTS: Partial<Record<ShotKey, Shot>> = {
  hero: HOME,
  "hero-left": GAMES,
  "hero-right": TURFS,
  turfs: TURFS,
  games: GAMES,
  // 13 Dec 2026, his second batch: the cricket scorer in play (sample teams and nicknames; the same button painted out).
  live: { src: `${SHOTS_DIR}/live.webp`, alt: "The app's cricket scorer: the score, both batters, the bowler, this over's balls, and one tap for each run or a wicket." },
  // His own Tri-Series, on his word for the people named on it ("Tournament yes, auction no", 13 Dec 2026).
  tournament: { src: `${SHOTS_DIR}/tournament.webp`, alt: "The app's tournament screen: a tri-series with its champions, and its awards for the MVP and the leading batter, bowler and fielder." },
  players: { src: `${SHOTS_DIR}/players.webp`, alt: "The app's Home screen in light mode: a weekly streak, and counts of games, Turfers and medals." },
  tools: { src: `${SHOTS_DIR}/tools.webp`, alt: "The app's Tools screen: Score a match, and favourites such as Player auctions, Host a tournament and Cricket scorer." },
};

export const shotOf = (k: ShotKey): Shot | null => APP_SHOTS[k] ?? null;
/** Whether the page shows any real screen at all (its small print under the story says so). */
export const hasShots = (): boolean => Object.keys(APP_SHOTS).length > 0;
