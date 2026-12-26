/**
 * Plays a TapTurf Minis story (lib/minis/story.ts) on a canvas: any frame at any time, so the video can be drawn in
 * parallel parts and any moment can be previewed; the sound's cues on the same clock (overSound renders them).
 */
import type { Cue } from "../live/reel3d/overSound";
import type { MiniStory } from "../../lib/minis/story";
// The site owner's drawing, kept in its own plain JavaScript.
import { miniStudio } from "./film";

type Studio = { step: (kind: string, time: number, data: unknown, o: { from?: number; len: number; bug?: boolean; wipeIn: boolean; wipeOut: boolean }) => void };

export function playStory(ctx: CanvasRenderingContext2D, makeCanvas: (w: number, h: number) => HTMLCanvasElement, story: MiniStory, teams: { a: string; b: string }) {
  // The studio's caps carry each team's first letter: team a in blue, team b in orange, whoever bats.
  const studio = miniStudio(ctx, makeCanvas, { home: teams.a, away: teams.b }) as Studio;
  const starts: number[] = [];
  let at = 0;
  for (const s of story.steps) {
    starts.push(at);
    at += s.ms;
  }
  const cues: Cue[] = story.steps.flatMap((s, i) => s.cues.map((c) => ({ ...c, at: starts[i] + c.at })));
  // A lime wipe where a new moment (or card) starts, and where a six jumps from the net to its celebration.
  const wipes = story.steps.map((s, i) => i > 0 && (story.steps[i - 1].group !== s.group || (s.kind === "six" && s.from === 8.8)));
  const draw = (ms: number) => {
    let i = 0;
    while (i + 1 < starts.length && starts[i + 1] <= ms) i++;
    const s = story.steps[i];
    studio.step(s.kind, (ms - starts[i]) / 1000, s.data, { from: s.from, len: s.ms / 1000, bug: s.bug, wipeIn: wipes[i], wipeOut: !!wipes[i + 1] });
  };
  return { totalMs: at, draw, cues };
}

/** The film's four fonts (public/minis/, SIL Open Font License): loaded once, before anything is drawn. */
let fonts: Promise<void> | null = null;
export function loadMiniFonts(): Promise<void> {
  if (typeof FontFace === "undefined" || typeof document === "undefined") return Promise.resolve();
  fonts ??= Promise.all(
    ["Sans", "Bold", "Narrow", "Sport"].map(async (f) => {
      const face = await new FontFace(f, `url(/minis/${f}.woff)`, { weight: "700" }).load();
      document.fonts.add(face);
    }),
  ).then(
    () => undefined,
    () => {
      fonts = null;
    },
  );
  return fonts;
}
