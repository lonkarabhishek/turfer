import type { TossCard } from "@/lib/tools/tossMatch";

/**
 * The toss result as a picture: a 1080x1350 portrait card drawn on the
 * phone from lib/tools/tossMatch.ts tossCardOf (no server copy, works
 * offline, the phone's own fonts draw any script a team is named in). Dark
 * with the green band, as the scorer's cards are; a gold coin carries the
 * face. fitText and clip as drawSessionCard.ts.
 */

export const TOSS_W = 1080;
export const TOSS_H = 1350;

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, "Helvetica Neue", Arial, "Noto Sans", "Noto Sans Devanagari", sans-serif';
const DARK = "#1D1D1F";
const GREEN = "#16A34A";
const LIGHT_GREEN = "#86EFAC";
const GOLD = "#F5C451";

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, weight = "700", min = 28): number {
  let s = size;
  for (;;) {
    ctx.font = `${weight} ${s}px ${FONT}`;
    if (ctx.measureText(text).width <= maxWidth || s <= min) return s;
    s -= 2;
  }
}

function clip(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}...`).width > maxWidth) t = t.slice(0, -1);
  return `${t.trimEnd()}...`;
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

export function drawTossCard(canvas: HTMLCanvasElement, c: TossCard): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  canvas.width = TOSS_W;
  canvas.height = TOSS_H;
  const pad = 72;
  const W = TOSS_W - pad * 2;
  const mid = TOSS_W / 2;

  ctx.fillStyle = DARK;
  ctx.fillRect(0, 0, TOSS_W, TOSS_H);
  const glow = ctx.createRadialGradient(mid, 470, 30, mid, 470, 560);
  glow.addColorStop(0, "rgba(245,196,81,0.26)");
  glow.addColorStop(1, "rgba(245,196,81,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, TOSS_W, 1000);
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, 0, TOSS_W, 14);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = GOLD;
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(c.eyebrow, mid, pad + 54);
  if (c.match) {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    const ms = fitText(ctx, c.match, W, 44, "700", 28);
    ctx.font = `700 ${ms}px ${FONT}`;
    ctx.fillText(clip(ctx, c.match, W), mid, pad + 122);
  }

  // The coin: a gold disc with a rim, the face written on it.
  const cy = 480;
  const r = 215;
  const disc = ctx.createRadialGradient(mid - 70, cy - 80, 30, mid, cy, r);
  disc.addColorStop(0, "#FBE7A8");
  disc.addColorStop(0.6, "#E9B949");
  disc.addColorStop(1, "#B98522");
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(mid, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = "rgba(120,80,10,0.55)";
  ctx.beginPath();
  ctx.arc(mid, cy, r - 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#5A3E08";
  ctx.font = `900 92px ${FONT}`;
  ctx.textBaseline = "middle";
  ctx.fillText(c.face, mid, cy + 6);
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = "#FFFFFF";
  const hs = fitText(ctx, c.headline, W, 84, "900", 40);
  ctx.font = `900 ${hs}px ${FONT}`;
  ctx.fillText(clip(ctx, c.headline, W), mid, 850);

  ctx.fillStyle = GREEN;
  const bandY = 910;
  roundRect(ctx, pad, bandY, W, 104, 24);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  const ls = fitText(ctx, c.line, W - 60, 48, "800", 28);
  ctx.font = `800 ${ls}px ${FONT}`;
  ctx.fillText(clip(ctx, c.line, W - 60), mid, bandY + 68);

  ctx.fillStyle = LIGHT_GREEN;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText("Fair toss, decided before the coin moves", mid, 1090);

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `700 26px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText(c.footer, pad, TOSS_H - pad + 6);
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.arc(TOSS_W - pad - 8, TOSS_H - pad - 2, 9, 0, Math.PI * 2);
  ctx.fill();
  return true;
}
