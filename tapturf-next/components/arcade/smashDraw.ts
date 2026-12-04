import { BATTER, CAR, potRect, rageOf, ROOF_Y, slipperAt, uncleRect, WALL, windowRect, type Gear, type State } from "@/lib/arcade/smash";

/**
 * The arcade game's picture: everything is drawn here with shapes (no
 * image files), from the game's own state (lib/arcade/smash.ts, places as
 * fractions of the scene) and the passing effects the screen keeps (balls
 * in the air, flying glass, the numbers that pop up, the shake).
 */

export type Ball = { x0: number; y0: number; x1: number; y1: number; born: number; dur: number };
export type Shard = { x: number; y: number; vx: number; vy: number; rot: number; vr: number; size: number; color: string; born: number; life: number };
export type Pop = { x: number; y: number; text: string; color: string; born: number; big: boolean };
export type Fx = { balls: Ball[]; shards: Shard[]; pops: Pop[]; shakeUntil: number; shakeAmp: number; swingAt: number; bubble: { text: string; until: number } | null; flashUntil: number };

export const newFx = (): Fx => ({ balls: [], shards: [], pops: [], shakeUntil: 0, shakeAmp: 0, swingAt: -1e9, bubble: null, flashUntil: 0 });

const WALLS = ["#f3d2ad", "#cfdcf5", "#f5e6a8", "#d3ecd0", "#ecd0e6", "#f5c8c0"];
const SKIN = ["#e9b78f", "#eaa98a", "#ea9580", "#e97e70", "#e8604f"];

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const q = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + q, y);
  c.arcTo(x + w, y, x + w, y + h, q);
  c.arcTo(x + w, y + h, x, y + h, q);
  c.arcTo(x, y + h, x, y, q);
  c.arcTo(x, y, x + w, y, q);
  c.closePath();
}

/** Glass flying from a smash at (x, y) in scene fractions. */
export function burst(fx: Fx, x: number, y: number, now: number, colors: string[], n: number) {
  for (let i = 0; i < n && fx.shards.length < 220; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 0.15 + Math.random() * 0.55;
    fx.shards.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.25, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, size: 0.008 + Math.random() * 0.016, color: colors[i % colors.length], born: now, life: 500 + Math.random() * 400 });
  }
}

function drawUncle(c: CanvasRenderingContext2D, W: number, H: number, s: State, now: number) {
  const r = uncleRect(s, now);
  const rage = rageOf(s.hits);
  const duck = now < s.duckUntil;
  const x = r.x * W;
  const w = r.w * W;
  const h = r.h * H;
  const top = r.y * H + (duck ? h * 0.72 : 0) + (rage >= 2 && !duck ? Math.sin(now / 60) * rage * 0.6 : 0);
  c.save();
  // Only what is above the parapet shows.
  c.beginPath();
  c.rect(0, 0, W, ROOF_Y * H);
  c.clip();
  // Shoulders in a vest.
  c.fillStyle = "#fafafa";
  rr(c, x + w * 0.12, top + h * 0.62, w * 0.76, h * 0.6, w * 0.16);
  c.fill();
  c.strokeStyle = "#3f3f46";
  c.lineWidth = Math.max(1, W * 0.004);
  c.stroke();
  // Head.
  const cx = x + w / 2;
  const cy = top + h * 0.4;
  const hr = h * 0.36;
  c.fillStyle = SKIN[rage];
  c.beginPath();
  c.arc(cx, cy, hr, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  // A little hair at the sides, brows that tip further the crosser he is, eyes, a moustache, a mouth that opens.
  c.fillStyle = "#52525b";
  c.fillRect(cx - hr * 1.02, cy - hr * 0.25, hr * 0.2, hr * 0.5);
  c.fillRect(cx + hr * 0.82, cy - hr * 0.25, hr * 0.2, hr * 0.5);
  const tilt = hr * 0.09 * rage;
  c.lineWidth = Math.max(1.5, W * 0.006);
  c.beginPath();
  c.moveTo(cx - hr * 0.62, cy - hr * 0.42 - tilt);
  c.lineTo(cx - hr * 0.14, cy - hr * 0.34 + tilt);
  c.moveTo(cx + hr * 0.62, cy - hr * 0.42 - tilt);
  c.lineTo(cx + hr * 0.14, cy - hr * 0.34 + tilt);
  c.stroke();
  c.fillStyle = "#18181b";
  c.beginPath();
  c.arc(cx - hr * 0.36, cy - hr * 0.1, hr * 0.09, 0, Math.PI * 2);
  c.arc(cx + hr * 0.36, cy - hr * 0.1, hr * 0.09, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#3f3f46";
  rr(c, cx - hr * 0.5, cy + hr * 0.18, hr, hr * 0.2, hr * 0.1);
  c.fill();
  c.fillStyle = "#7f1d1d";
  c.beginPath();
  c.ellipse(cx, cy + hr * 0.58, hr * 0.22, hr * (0.06 + rage * 0.05), 0, 0, Math.PI * 2);
  c.fill();
  // From the hundredth hit he holds the next slipper up.
  if (rage === 4 && !duck) drawSlipper(c, cx + w * 0.52, top + h * 0.3, w * 0.34, Math.sin(now / 120) * 0.4 - 0.6);
  c.restore();
}

function drawSlipper(c: CanvasRenderingContext2D, x: number, y: number, len: number, rot: number) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.fillStyle = "#2563eb";
  c.strokeStyle = "#1e3a8a";
  c.lineWidth = Math.max(1, len * 0.06);
  c.beginPath();
  c.ellipse(0, 0, len * 0.28, len * 0.5, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.strokeStyle = "#f8fafc";
  c.lineWidth = Math.max(1.5, len * 0.09);
  c.beginPath();
  c.moveTo(-len * 0.22, -len * 0.05);
  c.lineTo(0, -len * 0.32);
  c.lineTo(len * 0.22, -len * 0.05);
  c.stroke();
  c.restore();
}

/** One frame. W and H are the canvas's size in its own pixels. */
export function drawScene(c: CanvasRenderingContext2D, W: number, H: number, s: State, fx: Fx, now: number, gear: { ball: Gear; bat: Gear }, calm: boolean) {
  const rage = rageOf(s.hits);
  const b = s.building;
  c.save();
  if (!calm && now < fx.shakeUntil) c.translate((Math.random() - 0.5) * fx.shakeAmp * W, (Math.random() - 0.5) * fx.shakeAmp * W);

  // Evening sky, redder as his temper goes.
  const sky = c.createLinearGradient(0, 0, 0, H * 0.82);
  sky.addColorStop(0, rage >= 3 ? "#fca5a5" : "#bfdbfe");
  sky.addColorStop(1, rage >= 3 ? "#fed7aa" : "#fef3c7");
  c.fillStyle = sky;
  c.fillRect(-20, -20, W + 40, H + 40);

  // The street and the building.
  c.fillStyle = "#a1a1aa";
  c.fillRect(-20, 0.8 * H, W + 40, H);
  c.fillStyle = "#d4d4d8";
  for (let i = 0; i < 6; i++) c.fillRect((i * 0.2 - 0.05) * W, 0.905 * H, 0.09 * W, 0.008 * H);
  c.fillStyle = WALLS[(b.level - 1) % WALLS.length];
  c.fillRect(WALL.x * W, WALL.y * H, WALL.w * W, WALL.h * H);
  c.strokeStyle = "#52525b";
  c.lineWidth = Math.max(1.5, W * 0.006);
  c.strokeRect(WALL.x * W, WALL.y * H, WALL.w * W, WALL.h * H);
  drawUncle(c, W, H, s, now);
  // The parapet he stands behind.
  c.fillStyle = "#71717a";
  c.fillRect((WALL.x - 0.015) * W, (ROOF_Y - 0.008) * H, (WALL.w + 0.03) * W, 0.022 * H);

  for (let i = 0; i < b.win.length; i++) {
    const r = windowRect(b, i);
    const x = r.x * W;
    const y = r.y * H;
    const w = r.w * W;
    const h = r.h * H;
    const golden = b.golden?.i === i && now < b.golden.until;
    if (golden) {
      c.fillStyle = `rgba(250, 204, 21, ${0.35 + 0.25 * Math.sin(now / 90)})`;
      rr(c, x - w * 0.12, y - h * 0.12, w * 1.24, h * 1.24, w * 0.1);
      c.fill();
    }
    c.fillStyle = "#fafafa";
    rr(c, x - w * 0.05, y - h * 0.05, w * 1.1, h * 1.1, w * 0.06);
    c.fill();
    c.strokeStyle = "#52525b";
    c.lineWidth = Math.max(1, W * 0.004);
    c.stroke();
    if (b.win[i]) {
      // Smashed: the dark room behind and the teeth of glass left in the frame.
      c.fillStyle = "#27272a";
      c.fillRect(x, y, w, h);
      c.fillStyle = "#bae6fd";
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + w * 0.3, y);
      c.lineTo(x, y + h * 0.35);
      c.moveTo(x + w, y + h);
      c.lineTo(x + w * 0.6, y + h);
      c.lineTo(x + w, y + h * 0.55);
      c.moveTo(x + w, y);
      c.lineTo(x + w * 0.78, y);
      c.lineTo(x + w, y + h * 0.2);
      c.fill();
    } else {
      const g = c.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, golden ? "#fde68a" : "#7dd3fc");
      g.addColorStop(1, golden ? "#f59e0b" : "#38bdf8");
      c.fillStyle = g;
      c.fillRect(x, y, w, h);
      c.strokeStyle = "rgba(255,255,255,0.75)";
      c.lineWidth = Math.max(1, W * 0.005);
      c.beginPath();
      c.moveTo(x + w * 0.15, y + h * 0.5);
      c.lineTo(x + w * 0.45, y + h * 0.15);
      c.stroke();
      c.strokeStyle = "#fafafa";
      c.beginPath();
      c.moveTo(x + w / 2, y);
      c.lineTo(x + w / 2, y + h);
      c.stroke();
    }
    // The sill, and the pot on it.
    c.fillStyle = "#71717a";
    c.fillRect(x - w * 0.1, y + h * 1.05, w * 1.2, Math.max(2, h * 0.07));
    if (b.pot[i]) {
      const p = potRect(b, i);
      const px = p.x * W;
      const py = p.y * H;
      const pw = p.w * W;
      const ph = p.h * H;
      if (b.pot[i] === 1) {
        c.fillStyle = "#16a34a";
        c.beginPath();
        c.arc(px + pw * 0.5, py + ph * 0.05, pw * 0.42, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#c2410c";
        c.beginPath();
        c.moveTo(px, py + ph * 0.3);
        c.lineTo(px + pw, py + ph * 0.3);
        c.lineTo(px + pw * 0.82, py + ph);
        c.lineTo(px + pw * 0.18, py + ph);
        c.closePath();
        c.fill();
      } else {
        c.fillStyle = "#9a3412";
        c.fillRect(px + pw * 0.1, py + ph * 0.8, pw * 0.3, ph * 0.2);
        c.fillRect(px + pw * 0.55, py + ph * 0.85, pw * 0.3, ph * 0.15);
      }
    }
  }

  // The car, its lights going while the alarm is.
  const cx = CAR.x * W;
  const cy = CAR.y * H;
  const cw = CAR.w * W;
  const chh = CAR.h * H;
  const wail = now < s.alarmUntil;
  c.fillStyle = "#dc2626";
  rr(c, cx, cy + chh * 0.35, cw, chh * 0.5, chh * 0.2);
  c.fill();
  rr(c, cx + cw * 0.2, cy, cw * 0.55, chh * 0.5, chh * 0.25);
  c.fill();
  c.fillStyle = "#bae6fd";
  rr(c, cx + cw * 0.25, cy + chh * 0.08, cw * 0.45, chh * 0.3, chh * 0.12);
  c.fill();
  c.fillStyle = "#18181b";
  c.beginPath();
  c.arc(cx + cw * 0.22, cy + chh * 0.88, chh * 0.2, 0, Math.PI * 2);
  c.arc(cx + cw * 0.78, cy + chh * 0.88, chh * 0.2, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = wail && Math.floor(now / 160) % 2 ? "#fde047" : "#fca5a5";
  c.fillRect(cx + cw * 0.93, cy + chh * 0.45, cw * 0.06, chh * 0.16);
  c.fillRect(cx + cw * 0.01, cy + chh * 0.45, cw * 0.06, chh * 0.16);
  if (wail) {
    c.strokeStyle = "#facc15";
    c.lineWidth = Math.max(1.5, W * 0.006);
    const k = (now / 300) % 1;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.arc(cx + cw / 2 + side * cw * 0.55, cy + chh * 0.4, chh * (0.25 + k * 0.5), side < 0 ? Math.PI * 0.75 : -Math.PI * 0.25, side < 0 ? Math.PI * 1.25 : Math.PI * 0.25);
      c.stroke();
    }
  }

  // Slippers in the air, bigger as they come.
  for (const sl of s.slippers) {
    const p = slipperAt(sl, now);
    drawSlipper(c, p.x * W, p.y * H, W * (0.07 + 0.11 * p.k), now / 90 + sl.id);
  }

  // The bat: it swings through on every tap.
  const sw = Math.min(1, (now - fx.swingAt) / 140);
  const ang = sw < 1 ? -1.9 + sw * 2.6 : 0.7 - Math.min(1, (now - fx.swingAt - 140) / 200) * 1.2;
  c.save();
  c.translate(BATTER.x * W, BATTER.y * H);
  c.rotate(ang);
  c.fillStyle = "#3f3f46";
  c.fillRect(-W * 0.012, -H * 0.055, W * 0.024, H * 0.06);
  c.fillStyle = gear.bat.fill;
  c.strokeStyle = gear.bat.line;
  c.lineWidth = Math.max(1.5, W * 0.006);
  if (gear.bat.id === "tawa") {
    c.beginPath();
    c.arc(0, -H * 0.115, W * 0.075, 0, Math.PI * 2);
  } else if (gear.bat.id === "belan") rr(c, -W * 0.022, -H * 0.2, W * 0.044, H * 0.15, W * 0.022);
  else rr(c, -W * 0.036, -H * 0.2, W * 0.072, H * 0.15, W * 0.014);
  c.fill();
  c.stroke();
  c.restore();
  c.fillStyle = SKIN[0];
  c.beginPath();
  c.arc(BATTER.x * W, BATTER.y * H, W * 0.03, 0, Math.PI * 2);
  c.fill();

  // Balls on their way: they get smaller as they go.
  fx.balls = fx.balls.filter((q) => now - q.born < q.dur);
  for (const q of fx.balls) {
    const k = (now - q.born) / q.dur;
    const x = (q.x0 + (q.x1 - q.x0) * k) * W;
    const y = (q.y0 + (q.y1 - q.y0) * k) * H - Math.sin(Math.PI * k) * H * 0.03;
    const r = W * (0.03 - 0.014 * k);
    c.fillStyle = gear.ball.fill;
    c.strokeStyle = gear.ball.line;
    c.lineWidth = Math.max(1, r * 0.22);
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.arc(x - r * 0.9, y, r * 1.1, -0.6, 0.6);
    c.stroke();
  }

  // Flying glass and clay.
  fx.shards = fx.shards.filter((q) => now - q.born < q.life);
  for (const q of fx.shards) {
    const t = (now - q.born) / 1000;
    const x = (q.x + q.vx * t) * W;
    const y = (q.y + q.vy * t + 0.9 * t * t) * H;
    c.save();
    c.translate(x, y);
    c.rotate(q.rot + q.vr * t);
    c.globalAlpha = Math.max(0, 1 - (now - q.born) / q.life);
    c.fillStyle = q.color;
    c.beginPath();
    c.moveTo(-q.size * W, q.size * W * 0.6);
    c.lineTo(q.size * W, q.size * W * 0.4);
    c.lineTo(0, -q.size * W);
    c.closePath();
    c.fill();
    c.restore();
  }

  // What he shouts.
  if (fx.bubble && now < fx.bubble.until) {
    const u = uncleRect(s, now);
    c.font = `700 ${Math.round(W * 0.04)}px system-ui, sans-serif`;
    const tw = c.measureText(fx.bubble.text).width;
    const bw = tw + W * 0.05;
    const bx = Math.max(W * 0.02, Math.min(W * 0.98 - bw, (u.x + u.w / 2) * W - bw / 2));
    const by = (ROOF_Y + 0.02) * H;
    c.fillStyle = "#ffffff";
    c.strokeStyle = "#18181b";
    c.lineWidth = Math.max(1.5, W * 0.005);
    rr(c, bx, by, bw, H * 0.05, H * 0.02);
    c.fill();
    c.stroke();
    c.fillStyle = "#18181b";
    c.textBaseline = "middle";
    c.textAlign = "left";
    c.fillText(fx.bubble.text, bx + W * 0.025, by + H * 0.026);
  }

  // The numbers that pop up.
  fx.pops = fx.pops.filter((q) => now - q.born < 800);
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (const q of fx.pops) {
    const k = (now - q.born) / 800;
    c.globalAlpha = 1 - k * k;
    c.font = `800 ${Math.round(W * (q.big ? 0.085 : 0.048))}px system-ui, sans-serif`;
    c.lineWidth = Math.max(2, W * 0.01);
    c.strokeStyle = "#18181b";
    c.fillStyle = q.color;
    c.strokeText(q.text, q.x * W, (q.y - k * 0.06) * H);
    c.fillText(q.text, q.x * W, (q.y - k * 0.06) * H);
  }
  c.globalAlpha = 1;
  c.restore();

  // A slipper landed.
  if (now < fx.flashUntil) {
    c.fillStyle = `rgba(220, 38, 38, ${0.35 * ((fx.flashUntil - now) / 300)})`;
    c.fillRect(0, 0, W, H);
  }
}
