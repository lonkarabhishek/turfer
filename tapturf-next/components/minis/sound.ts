/**
 * A TapTurf Minis story's sound track: the six's own sound track (public/minis/six.mp3, from the site owner's file)
 * under every step of a six, the synthesized crowd, bat and stumps of the live highlights (overSound) for the rest.
 * Without the six's track (it failed to load) every step has its synthesized cues.
 */
import { renderSound, type Cue } from "../live/reel3d/overSound";
import type { MiniStory } from "../../lib/minis/story";

/** How much the synthesized sounds are lifted to sit with the six's track (about +7 dB). */
const LIFT = 2.2;

export async function storySound(story: MiniStory, sixTrack: AudioBuffer | null): Promise<AudioBuffer> {
  const starts: number[] = [];
  let total = 0;
  for (const s of story.steps) {
    starts.push(total);
    total += s.ms;
  }
  const cues: Cue[] = story.steps.flatMap((s, i) => (sixTrack && s.track ? [] : s.cues.map((c) => ({ ...c, at: starts[i] + c.at }))));
  const base = await renderSound(cues, total);
  if (!sixTrack) return base;
  const ctx = new OfflineAudioContext(2, base.length, base.sampleRate);
  // The synthesized sounds sit about 10 dB under the six's track (measured on a whole match): lift them, and keep
  // both under a limiter so a cheer on a cheer never clips.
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
  const under = ctx.createBufferSource();
  under.buffer = base;
  under.connect(lift);
  under.start(0);
  story.steps.forEach((s, i) => {
    if (!s.track) return;
    const at = starts[i] / 1000;
    const len = Math.min(s.ms / 1000, sixTrack.duration - s.track.from);
    if (len <= 0.1) return;
    // A short fade in and out, so a slice of the track never starts or stops on a click.
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(1, at + 0.03);
    gain.gain.setValueAtTime(1, at + len - 0.06);
    gain.gain.linearRampToValueAtTime(0, at + len);
    gain.connect(limit);
    const slice = ctx.createBufferSource();
    slice.buffer = sixTrack;
    slice.connect(gain);
    slice.start(at, s.track.from, len);
  });
  return ctx.startRendering();
}
