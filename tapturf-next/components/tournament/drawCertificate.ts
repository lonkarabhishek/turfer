import type { Certificate } from "@/lib/tournament/certificate";

/**
 * A tournament certificate as a picture: landscape, the shape of an A4
 * sheet (1754 x 1240, 150 dots an inch), so it prints as it looks. Cream
 * paper, a green and gold frame, the name large in a serif face. Drawn on
 * the phone from lib/tournament/certificate.ts; the phone's own fonts draw
 * any script a name is typed in. fitText and clip as drawSessionCard.ts.
 */

export const CERT_W = 1754;
export const CERT_H = 1240;

const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, "Helvetica Neue", Arial, "Noto Sans", "Noto Sans Devanagari", sans-serif';
const SERIF = 'Georgia, "Times New Roman", "Noto Serif", "Noto Serif Devanagari", serif';
const PAPER = "#FFFDF6";
const INK = "#1D1D1F";
const GREEN = "#15803D";
const GOLD = "#C8962E";
const MUTED = "#5B6470";

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, font: string, min = 28): number {
  let s = size;
  for (;;) {
    ctx.font = font.replace("{s}", String(s));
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

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
}

export function drawCertificate(canvas: HTMLCanvasElement, c: Certificate): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  canvas.width = CERT_W;
  canvas.height = CERT_H;
  const mid = CERT_W / 2;
  const W = CERT_W - 360;

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, CERT_W, CERT_H);
  // The frame: a green band, a thin gold line inside it.
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 22;
  ctx.strokeRect(51, 51, CERT_W - 102, CERT_H - 102);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.strokeRect(88, 88, CERT_W - 176, CERT_H - 176);
  // A gold square at each corner of the inner line.
  ctx.fillStyle = GOLD;
  for (const [x, y] of [[88, 88], [CERT_W - 88, 88], [88, CERT_H - 88], [CERT_W - 88, CERT_H - 88]]) ctx.fillRect(x - 13, y - 13, 26, 26);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // The seal: gold with a star for the champions, green for taking part.
  const champs = c.kind === "champions";
  ctx.fillStyle = champs ? GOLD : GREEN;
  ctx.beginPath();
  ctx.arc(mid, 232, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PAPER;
  star(ctx, mid, 232, 36);
  ctx.fill();

  ctx.fillStyle = champs ? GOLD : GREEN;
  const hs = fitText(ctx, c.heading, W, champs ? 86 : 60, `800 {s}px ${SANS}`, 36);
  ctx.font = `800 ${hs}px ${SANS}`;
  ctx.fillText(c.heading, mid, 400);

  ctx.fillStyle = MUTED;
  ctx.font = `500 36px ${SANS}`;
  ctx.fillText(c.lead, mid, 486);

  ctx.fillStyle = INK;
  const ns = fitText(ctx, c.name, W, 132, `700 {s}px ${SERIF}`, 56);
  ctx.font = `700 ${ns}px ${SERIF}`;
  ctx.fillText(clip(ctx, c.name, W), mid, 640);
  // A gold rule under the name.
  ctx.fillStyle = GOLD;
  ctx.fillRect(mid - 260, 684, 520, 4);

  ctx.fillStyle = INK;
  const ls = fitText(ctx, c.line, W, 46, `600 {s}px ${SANS}`, 28);
  ctx.font = `600 ${ls}px ${SANS}`;
  ctx.fillText(clip(ctx, c.line, W), mid, 768);

  if (c.detail) {
    ctx.fillStyle = MUTED;
    const ds = fitText(ctx, c.detail, W, 34, `500 {s}px ${SANS}`, 24);
    ctx.font = `500 ${ds}px ${SANS}`;
    ctx.fillText(clip(ctx, c.detail, W), mid, 838);
  }
  if (c.organiser) {
    ctx.fillStyle = INK;
    ctx.font = `600 32px ${SANS}`;
    ctx.fillText(clip(ctx, c.organiser, W), mid, 936);
  }

  // The foot: where it was scored, and the tournament's own address to look it up.
  ctx.fillStyle = MUTED;
  ctx.font = `600 28px ${SANS}`;
  ctx.textAlign = "left";
  ctx.fillText(c.footer, 150, CERT_H - 138);
  ctx.textAlign = "right";
  ctx.fillStyle = GREEN;
  ctx.fillText(c.link, CERT_W - 150, CERT_H - 138);
  return true;
}
