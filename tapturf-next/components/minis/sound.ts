/**
 * A TapTurf Minis story's sound track: TapTurf's own synthesised crowd, bat, stumps and dhol (the live highlights'
 * components/live/reel3d/overSound.ts) on every ball, the site owner's choice on 26 Dec 2026 ("Use TapTurf's sounds").
 * Lifted about 7 dB under a limiter: renderSound's levels are made for the highlights, and played alone they came out
 * quiet on a phone.
 */
import { renderSound, type Cue } from "../live/reel3d/overSound";
import type { MiniStory } from "../../lib/minis/story";

/** How much the synthesised sounds are lifted (about +7 dB), under the limiter. */
const LIFT = 2.2;

/** Any Mini's steps: the cricket Mini's (lib/minis/story.ts) and the scoreboard sports' (lib/minis/boardStory.ts). */
export async function storySound(story: { steps: readonly { ms: number; cues: readonly Cue[] }[] } | MiniStory): Promise<AudioBuffer> {
  const cues: Cue[] = [];
  let total = 0;
  for (const s of story.steps) {
    for (const c of s.cues) cues.push({ ...c, at: total + c.at });
    total += s.ms;
  }
  const base = await renderSound(cues, total);
  const ctx = new OfflineAudioContext(2, base.length, base.sampleRate);
  // A cheer on a cheer never clips.
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -8;
  limit.knee.value = 6;
  limit.ratio.value = 6;
  limit.attack.value = 0.003;
  limit.release.value = 0.2;
  limit.connect(ctx.destination);
  const lift = ctx.createGain();
  lift.gain.value = LIFT;
  lift.connect(limit);
  const src = ctx.createBufferSource();
  src.buffer = base;
  src.connect(lift);
  src.start(0);
  return ctx.startRendering();
}
