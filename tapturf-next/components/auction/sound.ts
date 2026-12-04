"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * The room's sounds, made on the device (no files): the hammer, a bid, the
 * clock's last seconds, a player coming up. Off until someone turns them
 * on (a browser plays nothing before a tap anyway); the choice is kept on
 * the device under SOUND_KEY and never sent.
 */

export const SOUND_KEY = "tapturf_auction_sound_v1";

type Ctx = AudioContext;
let ctx: Ctx | null = null;

function audio(): Ctx | null {
  if (typeof window === "undefined") return null;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(c: Ctx, at: number, from: number, to: number, dur: number, gain: number, type: OscillatorType = "sine") {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(c.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** A knock on wood: a short burst of filtered noise over a low thump. */
function knock(c: Ctx, at: number, gain: number) {
  const len = Math.floor(c.sampleRate * 0.09);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = 900;
  f.Q.value = 0.9;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(c.destination);
  src.start(at);
  tone(c, at, 190, 70, 0.16, gain * 0.9, "triangle");
}

export type SoundName = "gavel" | "sold" | "unsold" | "bid" | "tick" | "open";

export function playSound(name: SoundName): void {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.01;
  switch (name) {
    case "gavel":
      knock(c, t, 0.7);
      knock(c, t + 0.2, 0.7);
      knock(c, t + 0.52, 1);
      break;
    case "sold":
      knock(c, t, 1);
      // A short rising three-note call.
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(c, t + 0.18 + i * 0.11, f, f, i === 3 ? 0.5 : 0.16, 0.22, "triangle"));
      break;
    case "unsold":
      knock(c, t, 0.8);
      tone(c, t + 0.16, 330, 220, 0.28, 0.2, "sine");
      tone(c, t + 0.42, 247, 165, 0.42, 0.2, "sine");
      break;
    case "bid":
      tone(c, t, 880, 1320, 0.09, 0.16, "square");
      break;
    case "tick":
      tone(c, t, 1000, 1000, 0.045, 0.12, "sine");
      break;
    case "open":
      tone(c, t, 392, 392, 0.12, 0.16, "triangle");
      tone(c, t + 0.12, 587.33, 587.33, 0.22, 0.16, "triangle");
      break;
  }
}

/** Whether this device plays the room's sounds, and the switch. Turning it on plays a knock (which also wakes the browser's audio). */
export function useSound(): { on: boolean; toggle: () => void; play: (name: SoundName) => void } {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let kept = false;
    try {
      kept = window.localStorage.getItem(SOUND_KEY) === "1";
    } catch {
      /* storage blocked: off */
    }
    // Asked after the page is drawn, so the server's HTML and the first frame agree.
    const t = setTimeout(() => setOn(kept), 0);
    return () => clearTimeout(t);
  }, []);
  const toggle = useCallback(() => {
    setOn((was) => {
      const now = !was;
      try {
        window.localStorage.setItem(SOUND_KEY, now ? "1" : "0");
      } catch {
        /* storage blocked: for this page only */
      }
      if (now) playSound("gavel");
      return now;
    });
  }, []);
  const play = useCallback(
    (name: SoundName) => {
      if (on) playSound(name);
    },
    [on],
  );
  return { on, toggle, play };
}
