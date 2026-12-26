/**
 * The 3D over reel's sound (the site owner, 24 Dec 2026: "can you add sounds"): made in the browser, nothing
 * recorded or downloaded, every sound synthesised in an OfflineAudioContext from noise and oscillators, at the times
 * the picture has them (cues from components/live/reel3d/over3d.ts), so it is the same every time for the same over.
 * A turf at night: a small crowd's murmur and the crickets of the night, footsteps on the run-up, the arm's whoosh,
 * the ball on the turf, the bat (a crack for a big hit, a tock for a block), the net taking a six, the glove, the
 * stumps; the crowd's ooh, cheer and claps, a dhol after a six, a hit on each card, a short sting of music on the
 * title and the end card. Replays are slower and lower, as a slow motion replay sounds.
 */

export type Cue =
  | { at: number; k: "step"; gain?: number }
  | { at: number; k: "whoosh"; gain?: number; ms?: number; low?: boolean }
  | { at: number; k: "bounce"; gain?: number }
  | { at: number; k: "crack"; power: number; slow?: boolean }
  | { at: number; k: "tock"; slow?: boolean }
  | { at: number; k: "net"; gain?: number }
  | { at: number; k: "glove"; gain?: number }
  | { at: number; k: "stumps" }
  | { at: number; k: "cheer"; ms: number; gain: number }
  | { at: number; k: "ooh"; ms: number }
  | { at: number; k: "claps"; ms: number; gain?: number }
  | { at: number; k: "dhol"; ms: number }
  | { at: number; k: "sting"; big?: boolean }
  | { at: number; k: "music"; ms: number };

const SR = 48000;

/** A seeded noise, so the sound track is the same every time. */
function noise(ctx: BaseAudioContext, seconds: number, seed: number): AudioBuffer {
  const b = ctx.createBuffer(1, Math.ceil(seconds * SR), SR);
  const d = b.getChannelData(0);
  let x = seed * 2654435761 || 1;
  for (let i = 0; i < d.length; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    d[i] = ((x >>> 0) / 4294967296) * 2 - 1;
  }
  return b;
}

/**
 * The whole sound track. Made in windows of 20 seconds (each with 8 seconds before it, so a sound that started just
 * before carries on): an offline context keeps every node it was given to the end of its render, so one context for
 * a four minute package would carry thousands of finished sounds' filters along and take minutes. Joined, then the
 * loudest moment set just under full scale.
 */
export async function renderSound(cues: readonly Cue[], totalMs: number): Promise<AudioBuffer> {
  const WIN = 20_000;
  const PRE = 8_000;
  const total = Math.ceil((totalMs / 1000) * SR);
  const L = new Float32Array(total);
  const R = new Float32Array(total);
  for (let w0 = 0; w0 < totalMs; w0 += WIN) {
    const w1 = Math.min(totalMs, w0 + WIN);
    const from = Math.max(0, w0 - PRE);
    const part = await renderWindow(
      cues.filter((c) => c.at >= from && c.at < w1).map((c) => ({ ...c, at: c.at - from })),
      from,
      w1 - from,
    );
    const skip = Math.round(((w0 - from) / 1000) * SR);
    const at = Math.round((w0 / 1000) * SR);
    const n = Math.min(total - at, part.length - skip);
    L.set(part.getChannelData(0).subarray(skip, skip + n), at);
    R.set(part.getChannelData(1).subarray(skip, skip + n), at);
  }
  let peak = 0;
  for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  if (peak > 0) {
    const k = 0.92 / peak;
    for (let i = 0; i < total; i++) {
      L[i] *= k;
      R[i] *= k;
    }
  }
  const buf = new AudioBuffer({ length: total, numberOfChannels: 2, sampleRate: SR });
  buf.copyToChannel(L, 0);
  buf.copyToChannel(R, 1);
  return buf;
}

/** One window of the track: its cues (times from the window's start), the bed at its place in the whole (fromMs). */
async function renderWindow(cues: readonly Cue[], fromMs: number, totalMs: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil((totalMs / 1000) * SR), SR);
  const off = fromMs / 1000;
  const N = noise(ctx, 4, 7);
  const master = ctx.createDynamicsCompressor();
  master.threshold.value = -14;
  master.ratio.value = 4;
  const out = ctx.createGain();
  out.gain.value = 0.9;
  master.connect(out).connect(ctx.destination);
  const s = (ms: number) => ms / 1000;
  const T = totalMs / 1000;

  const env = (g: GainNode, at: number, a: number, peak: number, hold: number, rel: number) => {
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + a);
    g.gain.setValueAtTime(peak, at + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, at + a + hold + rel);
  };
  const pan = (v: number) => {
    const p = ctx.createStereoPanner();
    p.pan.value = v;
    p.connect(master);
    return p;
  };
  const center = pan(0);
  const noiseSrc = (at: number, dur: number, offset = 0, rate = 1) => {
    const src = ctx.createBufferSource();
    src.buffer = N;
    src.loop = true;
    src.playbackRate.value = rate;
    src.start(at, offset % 3.5, dur + 0.05);
    return src;
  };
  const filter = (type: BiquadFilterType, f: number, q = 0.7) => {
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  };
  const tone = (at: number, type: OscillatorType, f0: number, f1: number, dur: number, peak: number, dest: AudioNode = center) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
    const g = ctx.createGain();
    env(g, at, 0.003, peak, 0, dur);
    o.connect(g).connect(dest);
    o.start(at);
    o.stop(at + dur + 0.05);
  };
  const burst = (at: number, dur: number, peak: number, chain: AudioNode[], dest: AudioNode = center, attack = 0.002, offset = 0, rate = 1) => {
    const src = noiseSrc(at, dur + attack, offset, rate);
    const g = ctx.createGain();
    env(g, at, attack, peak, 0, dur);
    let n: AudioNode = src;
    for (const c of chain) {
      n.connect(c);
      n = c;
    }
    n.connect(g).connect(dest);
  };

  // The bed: a small crowd's murmur, and the night's crickets.
  {
    const src = noiseSrc(0, T, 0.3);
    const bp = filter("bandpass", 650, 0.6);
    const lp = filter("lowpass", 2200);
    const g = ctx.createGain();
    g.gain.value = 0.14;
    for (let t = 0; t < T; t += 0.7) g.gain.linearRampToValueAtTime(0.11 + ((Math.sin((t + off) * 1.7) + 1) / 2) * 0.08, t);
    src.connect(bp).connect(lp).connect(g).connect(center);
    for (let t = 0.4; t < T; t += 0.9) {
      for (let k = 0; k < 3; k++) {
        const at = t + k * 0.05 + (Math.sin((t + off) * 13) + 1) * 0.08;
        tone(at, "sine", 4600, 4500, 0.03, 0.014, pan(-0.6));
        tone(at + 0.31, "sine", 4300, 4200, 0.03, 0.012, pan(0.6));
      }
    }
  }

  for (const c of cues) {
    const at = s(c.at);
    if (at >= T) continue;
    if (c.k === "step") {
      tone(at, "sine", 110, 60, 0.07, 0.11 * (c.gain ?? 1));
      burst(at, 0.04, 0.05 * (c.gain ?? 1), [filter("lowpass", 500)]);
    } else if (c.k === "whoosh") {
      const dur = s(c.ms ?? 260);
      const src = noiseSrc(at, dur, 1.1);
      const bp = filter("bandpass", c.low ? 300 : 500, 1.4);
      bp.frequency.setValueAtTime(c.low ? 250 : 400, at);
      bp.frequency.exponentialRampToValueAtTime(c.low ? 1200 : 2800, at + dur * 0.7);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.22 * (c.gain ?? 1), at + dur * 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      src.connect(bp).connect(g).connect(center);
    } else if (c.k === "bounce") {
      tone(at, "sine", 160, 70, 0.08, 0.16 * (c.gain ?? 1));
      burst(at, 0.05, 0.08 * (c.gain ?? 1), [filter("lowpass", 900)]);
    } else if (c.k === "crack") {
      // Willow on ball: a sharp click, a ringing knock and a body.
      const p = c.power;
      const sl = c.slow ? 0.55 : 1;
      burst(at, 0.018 / sl, 0.55 * p, [filter("highpass", 2500 * sl)], center, 0.001, 0.2, sl);
      burst(at, 0.12 / sl, 0.9 * p, [filter("bandpass", 1500 * sl, 9)], center, 0.001, 0.7, sl);
      tone(at, "triangle", 520 * sl, 300 * sl, 0.09 / sl, 0.35 * p);
      tone(at, "sine", 180 * sl, 90 * sl, 0.12 / sl, 0.3 * p);
      if (c.slow) {
        // A long tail, as slow motion replays have.
        burst(at + 0.02, 0.9, 0.12, [filter("bandpass", 900, 3)], center, 0.05, 1.4, 0.6);
      }
    } else if (c.k === "tock") {
      const sl = c.slow ? 0.6 : 1;
      burst(at, 0.07 / sl, 0.4, [filter("bandpass", 950 * sl, 6)], center, 0.001, 0.9, sl);
      tone(at, "sine", 260 * sl, 140 * sl, 0.08, 0.2);
    } else if (c.k === "net") {
      burst(at, 0.5, 0.28 * (c.gain ?? 1), [filter("bandpass", 3200, 0.9)], pan(-0.2), 0.004, 2.1);
      for (let k = 0; k < 5; k++) tone(at + 0.04 + k * 0.07, "square", 900 + k * 120, 700, 0.03, 0.025, pan(0.3));
      tone(at, "sine", 90, 50, 0.18, 0.12);
    } else if (c.k === "glove") {
      tone(at, "sine", 140, 60, 0.09, 0.3);
      burst(at, 0.05, 0.2, [filter("lowpass", 1400)]);
    } else if (c.k === "stumps") {
      for (let k = 0; k < 6; k++) burst(at + k * 0.045, 0.07, 0.3 - k * 0.04, [filter("bandpass", 1300 + k * 300, 7)], pan(k % 2 ? 0.2 : -0.2), 0.001, k * 0.3);
    } else if (c.k === "cheer" || c.k === "ooh") {
      // A crowd: noise through voice-like bands, rising and falling, with whistles and claps on a cheer.
      const dur = s(c.ms);
      const ooh = c.k === "ooh";
      const gainPeak = ooh ? 0.22 : 0.55 * (c.k === "cheer" ? c.gain : 1);
      for (const [f, q, pv] of ooh
        ? ([
            [420, 3, -0.3],
            [780, 3, 0.3],
          ] as const)
        : ([
            [700, 1.2, -0.4],
            [1250, 1.4, 0.4],
            [2300, 1.6, 0],
          ] as const)) {
        const src = noiseSrc(at, dur, f / 1000);
        const bp = filter("bandpass", f, q);
        if (ooh) {
          bp.frequency.setValueAtTime(f * 0.8, at);
          bp.frequency.linearRampToValueAtTime(f * 1.25, at + dur);
        }
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(gainPeak, at + (ooh ? dur * 0.85 : 0.25));
        g.gain.setValueAtTime(gainPeak, at + (ooh ? dur * 0.9 : dur * 0.45));
        g.gain.exponentialRampToValueAtTime(0.001, at + dur);
        src.connect(bp).connect(g).connect(pan(pv));
      }
      if (!ooh) {
        for (let k = 0; k < 3; k++) tone(at + 0.3 + k * 0.45, "sine", 1700 + k * 200, 2600, 0.35, 0.05, pan(k % 2 ? 0.5 : -0.5));
        const n = Math.floor(dur * 9);
        for (let k = 0; k < n; k++) burst(at + 0.2 + (k / 9) * (1 + ((k * 37) % 10) / 40), 0.03, 0.12 * c.gain, [filter("bandpass", 1800 + ((k * 53) % 7) * 150, 1.2)], pan(((k * 29) % 9) / 9 - 0.5), 0.001, k * 0.11);
      }
    } else if (c.k === "claps") {
      const n = Math.floor(s(c.ms) * 8);
      for (let k = 0; k < n; k++) burst(at + k / 8 + ((k * 41) % 10) / 120, 0.03, 0.1 * (c.gain ?? 1), [filter("bandpass", 1600 + ((k * 31) % 6) * 180, 1.3)], pan(((k * 17) % 9) / 9 - 0.5), 0.001, k * 0.13);
    } else if (c.k === "dhol") {
      // "Dha" and "tin": a low drum with a slap, the high skin answering, at 150 beats a minute.
      const beat = 60 / 150 / 2;
      const pattern = "D.tD.tD.D.ttD.t.";
      for (let k = 0; k < Math.floor(s(c.ms) / beat); k++) {
        const ch = pattern[k % pattern.length];
        const t0 = at + k * beat;
        if (ch === "D") {
          tone(t0, "sine", 120, 55, 0.25, 0.42);
          burst(t0, 0.04, 0.12, [filter("bandpass", 1400, 2)]);
        } else if (ch === "t") {
          tone(t0, "sine", 330, 260, 0.1, 0.16, pan(0.25));
          burst(t0, 0.03, 0.1, [filter("highpass", 3000)], pan(0.25));
        }
      }
    } else if (c.k === "sting") {
      // A riser into a low boom.
      // (Never before the window's own start: a sting right at it has a shorter riser.)
      const rise = Math.min(0.35, at);
      if (rise > 0.02) burst(at - rise, rise, 0.18, [filter("highpass", 1200)], center, rise * 0.9, 3);
      tone(at, "sine", c.big ? 70 : 90, 38, c.big ? 0.9 : 0.6, c.big ? 0.55 : 0.4);
      tone(at, "triangle", 220, 110, 0.25, 0.12);
    } else if (c.k === "music") {
      // A short title sting: a chord that swells and a beat under it.
      const dur = s(c.ms);
      for (const [f, pv] of [
        [130.81, -0.3],
        [164.81, 0.3],
        [196.0, 0],
        [261.63, 0.15],
      ] as const) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = f;
        const lp = filter("lowpass", 700, 0.8);
        lp.frequency.setValueAtTime(400, at);
        lp.frequency.linearRampToValueAtTime(1800, at + dur * 0.5);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.045, at + 0.6);
        g.gain.setValueAtTime(0.045, at + dur - 0.8);
        g.gain.linearRampToValueAtTime(0, at + dur);
        o.connect(lp).connect(g).connect(pan(pv));
        o.start(at);
        o.stop(at + dur + 0.1);
      }
      const beat = 60 / 100;
      for (let t = at + 0.2; t < at + dur - 0.3; t += beat / 2) {
        const i = Math.round((t - at - 0.2) / (beat / 2));
        if (i % 2 === 0) tone(t, "sine", 120, 45, 0.22, 0.4);
        burst(t + beat / 4, 0.03, 0.05, [filter("highpass", 7000)]);
        if (i % 4 === 2) burst(t, 0.12, 0.12, [filter("bandpass", 1800, 0.8)]);
      }
    }
  }
  return ctx.startRendering();
}
