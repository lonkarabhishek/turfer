/** lib/video/soundTrack.ts: a sound track is found by its handler box, and a file without one is not called sound. */
import assert from "node:assert/strict";
import test from "node:test";

import { hasSoundHandler } from "./soundTrack";

const hdlr = (type: string) => {
  const name = new TextEncoder().encode("handler\0");
  const b = new Uint8Array(8 + 4 + 4 + 4 + 12 + name.length);
  const v = new DataView(b.buffer);
  v.setUint32(0, b.length);
  b.set(new TextEncoder().encode("hdlr"), 4);
  b.set(new TextEncoder().encode(type), 16);
  b.set(name, 32);
  return b;
};
const join = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

test("a movie with a sound handler has sound; one with only video does not", () => {
  const noise = new Uint8Array(500).map((_, i) => (i * 37) % 251);
  assert.equal(hasSoundHandler(join(noise, hdlr("vide"), hdlr("soun"), noise)), true);
  assert.equal(hasSoundHandler(join(noise, hdlr("vide"), noise)), false);
  // The four letters alone, outside a handler box (say in the picture data), are not a sound track.
  assert.equal(hasSoundHandler(join(noise, new TextEncoder().encode("xxxxsoun"), hdlr("vide"))), false);
  assert.equal(hasSoundHandler(new Uint8Array(0)), false);
});

test("the AAC setup bytes in a real file: ours pass, Safari's wrong ones do not", async () => {
  const { aacSetupOk, soundOk } = await import("./soundTrack");
  // An esds box as mp4-muxer writes it, around the two setup bytes.
  const esds = (asc: number[]) =>
    new Uint8Array([0, 0, 0, 39, 0x65, 0x73, 0x64, 0x73, 0, 0, 0, 0, 0x03, 0x80, 0x80, 0x80, 22, 0, 1, 0, 0x04, 0x80, 0x80, 0x80, 20, 64, 21, 0, 0, 0, 0, 1, 0xfc, 0x17, 0, 1, 0xfc, 0x17, 0x05, 0x80, 0x80, 0x80, asc.length, ...asc, 0x06, 1, 2]);
  assert.equal(aacSetupOk(esds([0x11, 0x90])), true, "AAC-LC, 48 kHz, stereo");
  assert.equal(aacSetupOk(esds([0x03, 0x80])), false, "object type 0, no channels (WebKit bug 302253)");
  assert.equal(aacSetupOk(new Uint8Array([1, 2, 3])), true, "no AAC at all (Opus has no esds)");
  const sound = new Uint8Array([0, 0, 0, 33, 0x68, 0x64, 0x6c, 0x72, 0, 0, 0, 0, 0, 0, 0, 0, 0x73, 0x6f, 0x75, 0x6e]);
  const both = (a: Uint8Array, b: Uint8Array) => new Uint8Array([...a, ...b]);
  assert.equal(soundOk(both(sound, esds([0x11, 0x90])), new Uint8Array(0)), true);
  assert.equal(soundOk(both(sound, esds([0x03, 0x80])), new Uint8Array(0)), false);
  assert.equal(soundOk(esds([0x11, 0x90]), new Uint8Array(0)), false, "setup bytes but no sound track");
});
