/**
 * The arcade game's sounds, made on the phone from noise and a few tones
 * (nothing to download): the bat, breaking glass, a clay pot, the car
 * alarm, the uncle, a slipper in the air and one landing. Made inside a
 * tap so the browser lets it play; quiet on purpose, and off with one
 * button (components/arcade/SmashGame.tsx).
 */
export type SmashSound = {
  bat(): void;
  glass(golden: boolean): void;
  pot(): void;
  alarm(): void;
  shout(stage: number): void;
  miss(): void;
  whoosh(): void;
  ouch(): void;
  combo(mult: number): void;
  fanfare(): void;
  close(): void;
};

export function createSmashSound(): SmashSound | null {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  let ctx: AudioContext;
  try {
    ctx = new AC();
  } catch {
    return null;
  }
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  const ready = () => {
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx.state !== "closed";
  };

  /** A burst of noise through a filter, fading out. */
  const noise = (len: number, type: BiquadFilterType, freq: number, vol: number, delay = 0, q = 1) => {
    if (!ready()) return;
    const t0 = ctx.currentTime + delay;
    const n = Math.max(1, Math.floor(ctx.sampleRate * len));
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const src = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    src.buffer = buf;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.value = vol;
    src.connect(f).connect(g).connect(master);
    src.start(t0);
  };

  /** One tone gliding from a to b. */
  const tone = (type: OscillatorType, a: number, b: number, len: number, vol: number, delay = 0) => {
    if (!ready()) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(a, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, b), t0 + len);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(g).connect(master);
    o.start(t0);
    o.stop(t0 + len + 0.02);
  };

  return {
    bat() {
      noise(0.04, "bandpass", 900, 0.5);
      tone("sine", 180, 70, 0.07, 0.35);
    },
    glass(golden) {
      noise(0.22, "highpass", 3200, 0.55, 0.05);
      for (const [f, d] of [[2600, 0.06], [3400, 0.1], [4300, 0.15]] as const) tone("triangle", f * (golden ? 1.25 : 1), f * 0.7, 0.12, 0.08, d);
    },
    pot() {
      noise(0.16, "lowpass", 700, 0.7, 0.05);
      tone("sine", 240, 90, 0.12, 0.25, 0.05);
    },
    alarm() {
      for (let i = 0; i < 8; i++) tone("square", i % 2 ? 880 : 1180, i % 2 ? 880 : 1180, 0.16, 0.05, 0.08 + i * 0.18);
    },
    shout(stage) {
      // A grumble that climbs as he gets crosser.
      const base = 150 + stage * 35;
      tone("sawtooth", base, base * 1.5, 0.14, 0.12);
      tone("sawtooth", base * 1.4, base * 0.9, 0.18, 0.12, 0.13);
    },
    miss() {
      noise(0.05, "lowpass", 400, 0.3, 0.05);
    },
    whoosh() {
      noise(0.3, "bandpass", 1200, 0.18, 0, 0.7);
    },
    ouch() {
      noise(0.09, "lowpass", 900, 0.8);
      tone("square", 220, 110, 0.25, 0.14);
    },
    combo(mult) {
      const f = 520 + mult * 90;
      tone("triangle", f, f, 0.08, 0.14);
      tone("triangle", f * 1.5, f * 1.5, 0.12, 0.14, 0.08);
    },
    fanfare() {
      for (const [f, d] of [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.32]] as const) tone("triangle", f, f, 0.16, 0.14, d);
    },
    close() {
      ctx.close().catch(() => {});
    },
  };
}
