import type { PotmCard } from "@/lib/cricket/potmCard";

/**
 * The Player of the Match picture: a 1080x1350 portrait card drawn on the
 * phone from lib/cricket/potmCard.ts (no server copy, works offline, and
 * the phone's own fonts draw any script a name is typed in). Dark with the
 * green band, as the session card and the scorecard maker's card are
 * (drawSessionCard.ts, whose fitText, roundRect and clip these are).
 */

export const POTM_W = 1080;
export const POTM_H = 1350;

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, "Helvetica Neue", Arial, "Noto Sans", "Noto Sans Devanagari", sans-serif';
const DARK = "#1D1D1F";
const GREEN = "#16A34A";
const LIGHT_GREEN = "#86EFAC";
const GOLD = "#F5C451";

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

function clip(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/** A five-point star, for the badge of a name with no letters to show. */
function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
}

export function drawPotmCard(canvas: HTMLCanvasElement, c: PotmCard): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  canvas.width = POTM_W;
  canvas.height = POTM_H;
  const pad = 72;
  const W = POTM_W - pad * 2;
  const mid = POTM_W / 2;

  ctx.fillStyle = DARK;
  ctx.fillRect(0, 0, POTM_W, POTM_H);
  // A soft floodlight behind the badge.
  const glow = ctx.createRadialGradient(mid, 300, 20, mid, 300, 520);
  glow.addColorStop(0, "rgba(22,163,74,0.38)");
  glow.addColorStop(1, "rgba(22,163,74,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, POTM_W, 860);
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, 0, POTM_W, 14);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";

  // Eyebrow
  ctx.fillStyle = GOLD;
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(c.eyebrow, mid, pad + 54);

  // Badge: a gold ring, the initials (or a star) inside.
  const by = 300;
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.beginPath();
  ctx.arc(mid, by, 130, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = GOLD;
  ctx.beginPath();
  ctx.arc(mid, by, 130, 0, Math.PI * 2);
  ctx.stroke();
  if (c.initials) {
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `900 116px ${FONT}`;
    ctx.textBaseline = "middle";
    ctx.fillText(c.initials, mid, by + 8);
    ctx.textBaseline = "alphabetic";
  } else {
    ctx.fillStyle = GOLD;
    star(ctx, mid, by, 80);
    ctx.fill();
  }

  // Name and team
  ctx.fillStyle = "#FFFFFF";
  const ns = fitText(ctx, c.name, W, 96, "900", 44);
  ctx.font = `900 ${ns}px ${FONT}`;
  ctx.fillText(clip(ctx, c.name, W), mid, 545);
  ctx.fillStyle = LIGHT_GREEN;
  const ts = fitText(ctx, c.team, W, 44, "700", 28);
  ctx.font = `700 ${ts}px ${FONT}`;
  ctx.fillText(clip(ctx, c.team, W), mid, 608);

  // What they did: up to three pills, centred in the room between the team and the result.
  const shown = c.stats.slice(0, 3);
  let y = 660 + ((3 - shown.length) * 102) / 2;
  for (const stat of shown) {
    const size = fitText(ctx, stat, W - 100, 50, "800", 30);
    ctx.font = `800 ${size}px ${FONT}`;
    const w = Math.min(W, ctx.measureText(stat).width + 100);
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    roundRect(ctx, mid - w / 2, y, w, 88, 44);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(clip(ctx, stat, W - 100), mid, y + 60);
    y += 102;
  }

  // The result band, each innings, the match's title: fixed places, clear of the footer.
  const bandY = 992;
  if (c.result) {
    ctx.fillStyle = GREEN;
    roundRect(ctx, pad, bandY, W, 92, 24);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    const rs = fitText(ctx, c.result, W - 56, 40, "800", 24);
    ctx.font = `800 ${rs}px ${FONT}`;
    ctx.fillText(clip(ctx, c.result, W - 56), mid, bandY + 60);
  }
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  const scores = c.scores.slice(0, 2).join("   ·   ");
  if (scores) {
    const ss = fitText(ctx, scores, W, 32, "700", 22);
    ctx.font = `700 ${ss}px ${FONT}`;
    ctx.fillText(clip(ctx, scores, W), mid, bandY + 148);
  }
  if (c.title) {
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText(clip(ctx, c.title, W), mid, bandY + 194);
  }

  // Footer
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `700 26px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText(c.footer, pad, POTM_H - pad + 6);
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.arc(POTM_W - pad - 8, POTM_H - pad - 2, 9, 0, Math.PI * 2);
  ctx.fill();
  return true;
}
