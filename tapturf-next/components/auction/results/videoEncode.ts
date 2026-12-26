/**
 * Turns frames drawn on a canvas into an MP4, in the browser, with nothing sent anywhere. The way first tried is the
 * browser's own video encoder (WebCodecs: Chrome and Android, Safari 16.4 and later): H.264 frames packed into an
 * MP4 by mp4-muxer (MIT, fetched only when a video is made), as fast as the phone can draw them. Where that is
 * missing, the canvas is recorded as MP4 in real time (MediaRecorder, where the browser records MP4), which takes
 * as long as the video runs. With neither, it says so ("unsupported") and the sheet offers the posters instead.
 */

import { aacChunkMeta } from "@/lib/video/aacConfig";

export type MadeVideo = {
  blob: Blob;
  mime: string;
  how: "encoder" | "recorder";
};
export type MakeOpts = {
  canvas: HTMLCanvasElement;
  fps: number;
  totalMs: number;
  bitrate: number;
  /** Draws the frame at ms on the canvas. */
  draw: (ms: number) => void;
  onProgress: (part: number) => void;
  signal: AbortSignal;
  /**
   * A sound track, already made (an OfflineAudioContext's buffer), from 0 ms with the frames. Optional: the auction
   * video and the tournament reel have none. AAC where the browser encodes it (every player plays it), else Opus;
   * where it encodes neither but records MP4, the video is recorded in real time with the sound (a TapTurf Mini: the
   * site owner, 26 Dec 2026, "PLEASE ADD SOUND AS WELL"); with neither, it is made silent.
   */
  audio?: AudioBuffer;
  /**
   * For the real-time way with a sound track: an AudioContext made and resumed in the tap that started the video
   * (iOS Safari starts one only from a tap). Without one, one is made here.
   */
  audioContext?: AudioContext;
};

/** The audio codec to use, or null: AAC first, then Opus. */
async function pickAudio(sampleRate: number, channels: number): Promise<{ codec: string; mux: "aac" | "opus" } | null> {
  if (typeof AudioEncoder === "undefined" || typeof AudioData === "undefined") return null;
  for (const c of [
    { codec: "mp4a.40.2", mux: "aac" as const },
    { codec: "opus", mux: "opus" as const },
  ]) {
    try {
      const r = await AudioEncoder.isConfigSupported({ codec: c.codec, sampleRate, numberOfChannels: channels, bitrate: 160_000 });
      if (r.supported) return c;
    } catch {
      /* the next one */
    }
  }
  return null;
}

export class VideoUnsupported extends Error {}

/**
 * How a video with a sound track gets its sound here: the encoder's (fast), the real-time recorder's (as long as the
 * video runs), or null (the video would be silent). Ask before offering the button, to say which.
 */
export async function soundWay(sampleRate: number, channels: number): Promise<"encoder" | "recorder" | null> {
  if (await pickAudio(sampleRate, channels)) return "encoder";
  return recorderType(true) ? "recorder" : null;
}

/** H.264 profiles to try, the best first (High, Main, Baseline); VP9 last, for a browser that has no H.264 encoder. */
const CODECS: { codec: string; mux: "avc" | "vp9" }[] = [
  { codec: "avc1.640028", mux: "avc" },
  { codec: "avc1.4d0028", mux: "avc" },
  { codec: "avc1.42001f", mux: "avc" },
  { codec: "vp09.00.31.08", mux: "vp9" },
];

const pause = () => new Promise<void>((r) => setTimeout(r, 0));

async function pickCodec(
  width: number,
  height: number,
  bitrate: number,
  fps: number,
): Promise<{ codec: string; mux: "avc" | "vp9" } | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined")
    return null;
  for (const c of CODECS) {
    try {
      const r = await VideoEncoder.isConfigSupported({
        codec: c.codec,
        width,
        height,
        bitrate,
        framerate: fps,
        ...(c.mux === "avc" ? { avc: { format: "avc" as const } } : {}),
      });
      if (r.supported) return c;
    } catch {
      /* the next one */
    }
  }
  return null;
}

async function withEncoder(
  o: MakeOpts,
  pick: { codec: string; mux: "avc" | "vp9" },
): Promise<MadeVideo> {
  const { Muxer, ArrayBufferTarget } = await import("mp4-muxer");
  const { width, height } = o.canvas;
  const target = new ArrayBufferTarget();
  const audio = o.audio ?? null;
  const aPick = audio ? await pickAudio(audio.sampleRate, audio.numberOfChannels) : null;
  const muxer = new Muxer({
    target,
    video: { codec: pick.mux, width, height, frameRate: o.fps },
    ...(audio && aPick ? { audio: { codec: aPick.mux, sampleRate: audio.sampleRate, numberOfChannels: audio.numberOfChannels } } : {}),
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });
  let failed: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      failed = e;
    },
  });
  encoder.configure({
    codec: pick.codec,
    width,
    height,
    bitrate: o.bitrate,
    framerate: o.fps,
    ...(pick.mux === "avc" ? { avc: { format: "avc" as const } } : {}),
  });
  const frames = Math.ceil((o.totalMs / 1000) * o.fps);
  const step = 1_000_000 / o.fps;
  try {
    for (let i = 0; i < frames; i++) {
      if (o.signal.aborted) throw new DOMException("stopped", "AbortError");
      if (failed) throw failed;
      o.draw((i * 1000) / o.fps);
      const frame = new VideoFrame(o.canvas, {
        timestamp: Math.round(i * step),
        duration: Math.round(step),
      });
      encoder.encode(frame, { keyFrame: i % (o.fps * 2) === 0 });
      frame.close();
      // Keep the encoder's queue short, and let the page breathe so the progress shows.
      while (encoder.encodeQueueSize > 6)
        await new Promise<void>((r) => setTimeout(r, 4));
      if (i % 6 === 0) {
        o.onProgress(i / frames);
        await pause();
      }
    }
    await encoder.flush();
    if (failed) throw failed;
    if (audio && aPick) await encodeAudio(audio, aPick, muxer);
    muxer.finalize();
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
  o.onProgress(1);
  return {
    blob: new Blob([target.buffer], { type: "video/mp4" }),
    mime: "video/mp4",
    how: "encoder",
  };
}

/** The whole sound track into the file, in chunks of 1024 samples (planar float). */
async function encodeAudio(buf: AudioBuffer, pick: { codec: string; mux: "aac" | "opus" }, muxer: { addAudioChunk: (c: EncodedAudioChunk, m?: EncodedAudioChunkMetadata) => void }): Promise<void> {
  let failed: unknown = null;
  // AAC's setup bytes are ours, never the encoder's: Safari 26's are wrong and made an iPhone Mini silent (lib/video/aacConfig.ts).
  const meta = (m?: EncodedAudioChunkMetadata) => (pick.mux === "aac" ? aacChunkMeta(m, buf.sampleRate, buf.numberOfChannels) : m);
  const enc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, meta(m)), error: (e) => (failed = e) });
  enc.configure({ codec: pick.codec, sampleRate: buf.sampleRate, numberOfChannels: buf.numberOfChannels, bitrate: 160_000 });
  const ch = buf.numberOfChannels;
  const chans = Array.from({ length: ch }, (_, i) => buf.getChannelData(i));
  const N = 1024;
  try {
    for (let at = 0; at < buf.length; at += N) {
      if (failed) throw failed;
      const n = Math.min(N, buf.length - at);
      const planar = new Float32Array(n * ch);
      for (let c = 0; c < ch; c++) planar.set(chans[c].subarray(at, at + n), c * n);
      const data = new AudioData({ format: "f32-planar", sampleRate: buf.sampleRate, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round((at / buf.sampleRate) * 1_000_000), data: planar });
      enc.encode(data);
      data.close();
      if (enc.encodeQueueSize > 32) await new Promise<void>((r) => setTimeout(r, 2));
    }
    await enc.flush();
    if (failed) throw failed;
  } finally {
    if (enc.state !== "closed") enc.close();
  }
}

/** The real-time way: the canvas recorded while it plays. Only where the browser records MP4 (with sound: AAC). */
function recorderType(sound = false): string | null {
  if (
    typeof MediaRecorder === "undefined" ||
    typeof HTMLCanvasElement === "undefined" ||
    !("captureStream" in HTMLCanvasElement.prototype)
  )
    return null;
  const types = sound ? ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4"] : ["video/mp4;codecs=avc1", "video/mp4"];
  for (const t of types)
    if (MediaRecorder.isTypeSupported(t)) return t;
  return null;
}

function withRecorder(o: MakeOpts, type: string): Promise<MadeVideo> {
  return new Promise((resolve, reject) => {
    const stream = o.canvas.captureStream(o.fps);
    // The sound track, played into the recording only (never to the speaker), from the moment recording starts.
    const ac = o.audio ? (o.audioContext ?? new AudioContext()) : null;
    let sound: AudioBufferSourceNode | null = null;
    if (ac && o.audio) {
      const into = ac.createMediaStreamDestination();
      sound = ac.createBufferSource();
      sound.buffer = o.audio;
      sound.connect(into);
      into.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    }
    const rec = new MediaRecorder(stream, {
      mimeType: type,
      videoBitsPerSecond: o.bitrate,
    });
    const parts: Blob[] = [];
    let raf = 0;
    const stop = () => {
      cancelAnimationFrame(raf);
      try {
        sound?.stop();
      } catch {
        /* never started */
      }
      if (ac && !o.audioContext) void ac.close().catch(() => {});
      stream.getTracks().forEach((t) => t.stop());
    };
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onerror = () => (stop(), reject(new Error("recorder")));
    rec.onstop = () => {
      stop();
      if (o.signal.aborted)
        return reject(new DOMException("stopped", "AbortError"));
      o.onProgress(1);
      resolve({
        blob: new Blob(parts, { type: "video/mp4" }),
        mime: "video/mp4",
        how: "recorder",
      });
    };
    o.draw(0);
    rec.start(500);
    if (ac && ac.state === "suspended") void ac.resume().catch(() => {});
    sound?.start();
    const began = performance.now();
    const tick = () => {
      const ms = performance.now() - began;
      if (o.signal.aborted || ms >= o.totalMs) {
        if (rec.state !== "inactive") rec.stop();
        return;
      }
      o.draw(ms);
      o.onProgress(ms / o.totalMs);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
}

/** A picture size to try: the Reel's size first, 720p after it. */
export type VideoSize = { width: number; height: number; bitrate: number };

/** How this browser will make the video, and at which size; null when it can't (asked before the button is offered). */
export async function videoWay(
  sizes: readonly VideoSize[],
  fps: number,
): Promise<({ how: "encoder" | "recorder" } & VideoSize) | null> {
  for (const z of sizes)
    if (await pickCodec(z.width, z.height, z.bitrate, fps))
      return { how: "encoder", ...z };
  // Recording in real time draws every frame live, so it takes the smallest size.
  const small = sizes[sizes.length - 1];
  return small && recorderType() ? { how: "recorder", ...small } : null;
}

export async function makeVideo(o: MakeOpts): Promise<MadeVideo> {
  const pick = await pickCodec(
    o.canvas.width,
    o.canvas.height,
    o.bitrate,
    o.fps,
  );
  // A sound track this browser can't encode, where it can record MP4 with sound: recorded in real time, with it.
  const soundOnlyLive = !!o.audio && !(await pickAudio(o.audio.sampleRate, o.audio.numberOfChannels)) && !!recorderType(true);
  if (pick && !soundOnlyLive) return withEncoder(o, pick);
  const type = recorderType(!!o.audio);
  if (type) return withRecorder(o, type);
  throw new VideoUnsupported("no way to make a video here");
}
