import qrcode from "qrcode-generator";

// Relative imports only, so the tools' tests run this (lib/qr/qr.test.ts).

/**
 * A QR code of a link (the site owner, 1 Dec 2026: "QR codes for live
 * scoreboards"): the squares of the code, worked out on the phone by
 * qrcode-generator (MIT, no network), and the one SVG path that draws them.
 * Shown where a live score link or a tournament link is shared
 * (components/ui/QrToggle.tsx), so people at the ground scan the scorer's
 * phone instead of waiting for a message.
 */

/** White squares around the code, on every side: what a scanner needs. */
export const QUIET = 4;
/** Longer than any TapTurf link; a longer text is no QR code here. */
export const QR_MAX_CHARS = 300;

export type QrMatrix = { size: number; dark: boolean[] };

/** The squares for a text: medium error correction, the smallest code that fits. Null for no text or one too long. */
export function qrMatrix(text: string): QrMatrix | null {
  if (typeof text !== "string" || !text || text.length > QR_MAX_CHARS) return null;
  try {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const size = qr.getModuleCount();
    const dark: boolean[] = [];
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) dark.push(qr.isDark(r, c));
    return { size, dark };
  } catch {
    return null;
  }
}

/** The side of the whole picture in squares, quiet zone included. */
export const qrSide = (m: QrMatrix): number => m.size + QUIET * 2;

/** One SVG path for every dark square, each row's runs joined, in squares (viewBox 0 0 side side). */
export function qrPath(m: QrMatrix): string {
  let d = "";
  for (let r = 0; r < m.size; r++) {
    let c = 0;
    while (c < m.size) {
      if (!m.dark[r * m.size + c]) {
        c++;
        continue;
      }
      let run = 1;
      while (c + run < m.size && m.dark[r * m.size + c + run]) run++;
      d += `M${c + QUIET} ${r + QUIET}h${run}v1h-${run}z`;
      c += run;
    }
  }
  return d;
}

/** "tapturf.in/live/abc": a link as people read it. */
export const shortLink = (url: string): string => url.replace(/^https?:\/\/(www\.)?/, "");

/** A file name for the saved picture: "tapturf-qr-royals-vs-kings.png". */
export function qrFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `tapturf-qr${slug ? `-${slug}` : ""}.png`;
}

export const QR_COPY = {
  show: "Show QR code",
  hide: "Hide QR code",
  save: "Save QR image",
  saved: "Saved to your downloads",
  failed: "Couldn't make the QR code.",
  loading: "Making the QR code…",
} as const;
