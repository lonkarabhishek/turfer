/**
 * Plays a scoreboard sport's Mini (lib/minis/boardStory.ts) on a canvas, as play.ts plays a cricket one: any frame at
 * any time, and the sound's cues on the same clock.
 */
import type { Cue } from "../live/reel3d/overSound";
import type { BoardStory } from "../../lib/minis/boardStory";
import { boardStudio } from "./boardFilm";

type Studio = { step: (kind: string, time: number, data: unknown, o: { len: number; wipeIn: boolean; wipeOut: boolean }) => void };

export function playBoardStory(ctx: CanvasRenderingContext2D, makeCanvas: (w: number, h: number) => HTMLCanvasElement, story: BoardStory) {
  const studio = boardStudio(ctx, makeCanvas, story.steps[0]?.data.match ?? {}) as Studio;
  const starts: number[] = [];
  let at = 0;
  for (const s of story.steps) {
    starts.push(at);
    at += s.ms;
  }
  const cues: Cue[] = story.steps.flatMap((s, i) => s.cues.map((c) => ({ ...c, at: starts[i] + c.at })));
  // A lime wipe where each new moment starts.
  const wipes = story.steps.map((s, i) => i > 0 && story.steps[i - 1].group !== s.group);
  const draw = (ms: number) => {
    let i = 0;
    while (i + 1 < starts.length && starts[i + 1] <= ms) i++;
    const s = story.steps[i];
    studio.step(s.kind, (ms - starts[i]) / 1000, s.data, { len: s.ms / 1000, wipeIn: wipes[i], wipeOut: !!wipes[i + 1] });
  };
  return { totalMs: at, draw, cues };
}
