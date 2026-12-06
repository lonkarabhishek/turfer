import type { FixturesPage } from "@/lib/tournament/fixturesImage";

/**
 * One "Share fixtures" picture: a 1080x1350 portrait card for WhatsApp,
 * drawn on the phone from lib/tournament/fixturesImage.ts (no server copy,
 * works offline, and the phone's own fonts draw any script a name is typed
 * in). Dark with the green band, as the session card and the Player of the
 * Match card are (drawSessionCard.ts, drawPotmCard.ts, whose fitText,
 * roundRect and clip these are); the foot is the certificate's: what it is
 * on the left, the tournament's own address on the right.
 *
 * Each match is a row of two lines: the two sides with the day and time on
 * the right, then the match's name and, once played, its result. Nothing
 * runs past its room: a line is measured, made a little smaller, then cut
 * with an ellipsis; two long team names are each cut so both still show.
 * A picture with few matches draws them larger, up to half as large again.
 */

export const FIXTURES_W = 1080;
export const FIXTURES_H = 1350;

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, "Helvetica Neue", Arial, "Noto Sans", "Noto Sans Devanagari", sans-serif';
const DARK = "#1D1D1F";
const GREEN = "#16A34A";
const LIGHT_GREEN = "#86EFAC";
const GOLD = "#F5C451";
const WHITE = "#FFFFFF";
const SOFT = "rgba(255,255,255,0.72)";
const MUTED = "rgba(255,255,255,0.55)";
const PANEL = "rgba(255,255,255,0.07)";

const PAD = 64;
/** Where the list starts and ends: under the masthead, clear of the foot. */
const LIST_TOP = 268;
const LIST_BOTTOM = 1216;
/** A match's row at its smallest (twelve to a picture) and at its largest; a heading takes half a row. */
const ROW_MIN = 79;
const ROW_MAX = 118;

/** Shrink the font until the text fits the width. */
function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, weight = "700", min = 24): number {
  let s = size;
  for (;;) {
    ctx.font = `${weight} ${s}px ${FONT}`;
    if (ctx.measureText(text).width <= maxWidth || s <= min) return s;
    s -= 2;
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Cut a line with an ellipsis until it fits at the font that is set. Whole characters, never half of one. */
function clip(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && ctx.measureText(`${chars.join("").trimEnd()}…`).width > maxWidth) chars.pop();
  return `${chars.join("").trimEnd()}…`;
}

/** "Titans v Kings" in the room it has: when it is too long each name is cut, the shorter one giving the longer its spare room. */
function sidesText(ctx: CanvasRenderingContext2D, home: string, versus: string, away: string, maxWidth: number): string {
  const sep = ` ${versus} `;
  const whole = `${home}${sep}${away}`;
  if (ctx.measureText(whole).width <= maxWidth) return whole;
  const room = Math.max(0, maxWidth - ctx.measureText(sep).width);
  const half = room / 2;
  const h = ctx.measureText(home).width;
  const a = ctx.measureText(away).width;
  return `${clip(ctx, home, a < half ? room - a : half)}${sep}${clip(ctx, away, h < half ? room - h : half)}`;
}

export function drawFixtures(canvas: HTMLCanvasElement, p: FixturesPage): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  canvas.width = FIXTURES_W;
  canvas.height = FIXTURES_H;
  const W = FIXTURES_W - PAD * 2;
  const right = FIXTURES_W - PAD;

  ctx.fillStyle = DARK;
  ctx.fillRect(0, 0, FIXTURES_W, FIXTURES_H);
  // A soft floodlight from the top corner, and the green band.
  const glow = ctx.createRadialGradient(right, 0, 20, right, 0, 620);
  glow.addColorStop(0, "rgba(22,163,74,0.34)");
  glow.addColorStop(1, "rgba(22,163,74,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, FIXTURES_W, 640);
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, 0, FIXTURES_W, 14);
  ctx.textBaseline = "alphabetic";

  // The masthead: what it is, which picture of how many, the tournament's name, its format's line.
  ctx.textAlign = "right";
  let markerW = 0;
  if (p.marker) {
    ctx.fillStyle = SOFT;
    ctx.font = `700 28px ${FONT}`;
    ctx.fillText(p.marker, right, 92);
    markerW = ctx.measureText(p.marker).width + 24;
  }
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD;
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText(clip(ctx, p.eyebrow, W - markerW), PAD, 92);
  ctx.fillStyle = WHITE;
  const ts = fitText(ctx, p.title, W, 66, "900", 34);
  ctx.font = `900 ${ts}px ${FONT}`;
  ctx.fillText(clip(ctx, p.title, W), PAD, 172);
  if (p.detail) {
    ctx.fillStyle = LIGHT_GREEN;
    const ds = fitText(ctx, p.detail, W, 30, "600", 24);
    ctx.font = `600 ${ds}px ${FONT}`;
    ctx.fillText(clip(ctx, p.detail, W), PAD, 222);
  }

  // The list. Rows grow to fill a picture with few matches, up to ROW_MAX.
  const units = p.items.reduce((n, x) => n + (x.kind === "heading" ? 0.5 : 1), 0);
  const row = Math.max(ROW_MIN, Math.min(ROW_MAX, Math.floor((LIST_BOTTOM - LIST_TOP) / Math.max(1, units))));
  const k = row / ROW_MIN;
  const px = (n: number) => Math.round(n * k);
  const inset = px(22);
  let y = LIST_TOP;
  for (const x of p.items) {
    if (y + (x.kind === "heading" ? row / 2 : row) > LIST_BOTTOM + 1) break;
    if (x.kind === "heading") {
      ctx.fillStyle = LIGHT_GREEN;
      ctx.font = `800 ${px(23)}px ${FONT}`;
      ctx.fillText(clip(ctx, x.text.toUpperCase(), W - 8), PAD + 4, y + px(29));
      y += row / 2;
      continue;
    }
    const panelH = row - px(8);
    ctx.fillStyle = PANEL;
    roundRect(ctx, PAD, y, W, panelH, px(16));
    ctx.fill();
    const inner = W - inset * 2;
    // Line one: the day and time on the right, the two sides in the room that leaves.
    let whenW = 0;
    if (x.when) {
      ctx.textAlign = "right";
      ctx.fillStyle = SOFT;
      ctx.font = `600 ${px(25)}px ${FONT}`;
      const when = clip(ctx, x.when, inner * 0.45);
      ctx.fillText(when, right - inset, y + px(31));
      whenW = ctx.measureText(when).width + px(20);
      ctx.textAlign = "left";
    }
    const sidesRoom = inner - whenW;
    ctx.fillStyle = WHITE;
    const ss = fitText(ctx, `${x.home} ${p.versus} ${x.away}`, sidesRoom, px(32), "800", px(27));
    ctx.font = `800 ${ss}px ${FONT}`;
    ctx.fillText(sidesText(ctx, x.home, p.versus, x.away, sidesRoom), PAD + inset, y + px(32));
    // Line two: the match's name, then its result once it has one.
    ctx.fillStyle = MUTED;
    ctx.font = `600 ${px(23)}px ${FONT}`;
    const name = clip(ctx, x.name, x.result ? inner * 0.5 : inner);
    const lead = x.result ? `${name} · ` : name;
    ctx.fillText(lead, PAD + inset, y + px(60));
    if (x.result) {
      const leadW = ctx.measureText(lead).width;
      ctx.fillStyle = LIGHT_GREEN;
      ctx.font = `700 ${px(23)}px ${FONT}`;
      ctx.fillText(clip(ctx, x.result, inner - leadW), PAD + inset + leadW, y + px(60));
    }
    y += row;
  }

  // The foot: what it is, and the tournament's own address to follow it.
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(PAD, FIXTURES_H - 112, W, 2);
  ctx.font = `700 27px ${FONT}`;
  ctx.textAlign = "right";
  ctx.fillStyle = LIGHT_GREEN;
  const link = clip(ctx, p.link, W);
  ctx.fillText(link, right, FIXTURES_H - PAD);
  const linkW = ctx.measureText(link).width;
  ctx.textAlign = "left";
  // The TapTurf dot, then the words, in the room the address leaves.
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.arc(PAD + 9, FIXTURES_H - PAD - 9, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = SOFT;
  ctx.fillText(clip(ctx, p.footer, Math.max(0, W - linkW - 60)), PAD + 30, FIXTURES_H - PAD);
  return true;
}
