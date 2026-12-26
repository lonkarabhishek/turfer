/**
 * The AAC setup bytes an MP4 needs for its sound track, built here rather than taken from the browser's encoder.
 *
 * Why: Safari's AAC AudioEncoder (iOS and macOS 26) hands back a wrong decoderConfig.description (WebKit bug 302253,
 * open since November 2025: for 48 kHz it reads as object type 0, 22050 Hz, no channels). mp4-muxer copies the
 * encoder's description into the file's esds box, and an MP4 with those bytes plays with no sound anywhere: the site
 * owner's iPhone Mini of 26 Dec 2026 was silent on the page and when saved ("Bro there is no sound", "Saved video
 * too"). The frames themselves are good AAC-LC; only the description is wrong. So for AAC the description is always
 * ours, from the sample rate and channels the encoder was set up with. Pure.
 */

/** MPEG-4 audio sample rates by index (ISO 14496-3, Table 1.18). */
const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

/** AAC-LC's AudioSpecificConfig (ISO 14496-3, 1.6.2.1): object type 2, the rate's index, the channel layout. */
export function aacLcConfig(sampleRate: number, channels: number): Uint8Array {
  const index = RATES.indexOf(sampleRate);
  if (index < 0) throw new RangeError(`AAC: no index for ${sampleRate} Hz`);
  if (!Number.isInteger(channels) || channels < 1 || channels > 7) throw new RangeError(`AAC: ${channels} channels`);
  // 5 bits object type, 4 bits rate index, 4 bits channels, 3 bits zero.
  const bits = (2 << 11) | (index << 7) | (channels << 3);
  return new Uint8Array([bits >> 8, bits & 0xff]);
}

/** The metadata to hand the muxer with an AAC chunk: the encoder's own, with the description replaced by ours. */
export function aacChunkMeta<M extends { decoderConfig?: { description?: unknown } }>(meta: M | undefined, sampleRate: number, channels: number): M | undefined {
  if (!meta?.decoderConfig) return meta;
  return { ...meta, decoderConfig: { ...meta.decoderConfig, description: aacLcConfig(sampleRate, channels) } };
}
