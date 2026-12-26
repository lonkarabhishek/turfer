/**
 * The AAC setup bytes written into a video's sound track (lib/video/aacConfig.ts): the standard ones for AAC-LC, and
 * never the wrong ones Safari's encoder hands back (WebKit bug 302253), which made an iPhone Mini silent.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { aacChunkMeta, aacLcConfig } from "./aacConfig";

test("AAC-LC setup bytes for the rates and channels a video uses", () => {
  assert.deepEqual([...aacLcConfig(48000, 2)], [0x11, 0x90]);
  assert.deepEqual([...aacLcConfig(48000, 1)], [0x11, 0x88]);
  assert.deepEqual([...aacLcConfig(44100, 2)], [0x12, 0x10]);
  assert.deepEqual([...aacLcConfig(44100, 1)], [0x12, 0x08]);
  assert.throws(() => aacLcConfig(12345, 2), RangeError);
  assert.throws(() => aacLcConfig(48000, 0), RangeError);
});

test("Safari's wrong description is replaced, everything else of the encoder's kept", () => {
  // As WebKit bug 302253 reports for 48 kHz: object type 0, rate index 7 (22050 Hz), 0 channels.
  const safari = { decoderConfig: { codec: "mp4a.40.2", sampleRate: 48000, numberOfChannels: 2, description: new Uint8Array([0x03, 0x80]) } };
  const fixed = aacChunkMeta(safari, 48000, 2)!;
  assert.deepEqual([...(fixed.decoderConfig.description as Uint8Array)], [0x11, 0x90]);
  assert.equal(fixed.decoderConfig.codec, "mp4a.40.2");
  assert.equal(fixed.decoderConfig.sampleRate, 48000);
  assert.deepEqual([...safari.decoderConfig.description], [0x03, 0x80], "the encoder's own object is not changed");
  // Chrome's (already right) comes out the same; a chunk without a config passes as it came.
  const chrome = { decoderConfig: { codec: "mp4a.40.2", description: new Uint8Array([0x11, 0x90]) } };
  assert.deepEqual([...(aacChunkMeta(chrome, 48000, 2)!.decoderConfig.description as Uint8Array)], [0x11, 0x90]);
  assert.equal(aacChunkMeta(undefined, 48000, 2), undefined);
  assert.deepEqual(aacChunkMeta({}, 48000, 2), {});
});
