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

/** Where a picture can stand: the hero's middle phone, or one chapter's phone. */
export type ShotKey = Chapter["art"] | "hero";
export type Shot = { src: string; alt: string };

/** The folder the pictures are served from, under public/. */
export const SHOTS_DIR = "/app/shots";

export const APP_SHOTS: Partial<Record<ShotKey, Shot>> = {};

export const shotOf = (k: ShotKey): Shot | null => APP_SHOTS[k] ?? null;
/** Whether the page shows any real screen at all (its small print under the story says so). */
export const hasShots = (): boolean => Object.keys(APP_SHOTS).length > 0;
