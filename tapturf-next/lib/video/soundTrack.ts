/**
 * Whether a finished MP4 has a sound track: its movie box names an audio handler ('soun'). The box sits at the
 * file's start when the encoder made it (mp4-muxer's fastStart) and at its end when the browser recorded it, so the
 * first and last part are looked at, never the whole file. A Mini without its sound used to be offered as done
 * (the site owner's iPhone, 26 Dec 2026: the speaker greyed out in Photos); now the sheet says so plainly. Pure.
 */
const SOUN = [0x73, 0x6f, 0x75, 0x6e];

export function hasSoundHandler(bytes: Uint8Array): boolean {
  for (let i = 0; i + 4 <= bytes.length; i++) {
    if (bytes[i] === SOUN[0] && bytes[i + 1] === SOUN[1] && bytes[i + 2] === SOUN[2] && bytes[i + 3] === SOUN[3]) {
      // A handler box: 'hdlr', version and flags, pre_defined, then the handler type.
      if (i >= 12 && bytes[i - 12] === 0x68 && bytes[i - 11] === 0x64 && bytes[i - 10] === 0x6c && bytes[i - 9] === 0x72) return true;
    }
  }
  return false;
}

/** How much of each end of the file is looked at. */
export const SOUND_LOOK_BYTES = 2 * 1024 * 1024;

/**
 * Whether an AAC sound track's setup bytes (the AudioSpecificConfig in its 'esds' box) name a real stream: an object
 * type and a channel count. Safari 26's encoder gave object type 0 and no channels (WebKit bug 302253), and a file
 * with those bytes is silent everywhere. A file with no 'esds' (no AAC, say Opus) passes.
 */
export function aacSetupOk(bytes: Uint8Array): boolean {
  for (let i = 0; i + 4 <= bytes.length; i++) {
    if (bytes[i] !== 0x65 || bytes[i + 1] !== 0x73 || bytes[i + 2] !== 0x64 || bytes[i + 3] !== 0x73) continue;
    // The decoder specific info: tag 5, a length (1 to 4 bytes, high bit carries on), then the setup bytes.
    for (let j = i + 4; j < Math.min(bytes.length - 3, i + 80); j++) {
      if (bytes[j] !== 0x05) continue;
      let k = j + 1;
      let len = 0;
      for (let n = 0; n < 4 && k < bytes.length; n++, k++) {
        len = (len << 7) | (bytes[k] & 0x7f);
        if (!(bytes[k] & 0x80)) break;
      }
      k++;
      if (len < 2 || k + 2 > bytes.length) continue;
      const objectType = bytes[k] >> 3;
      const channels = (bytes[k + 1] >> 3) & 0x0f;
      return objectType > 0 && channels > 0;
    }
    return false;
  }
  return true;
}

/** A finished video's sound, from the first and last part of its bytes: there, and playable. */
export function soundOk(head: Uint8Array, tail: Uint8Array): boolean {
  return (hasSoundHandler(head) || hasSoundHandler(tail)) && aacSetupOk(head) && aacSetupOk(tail);
}
