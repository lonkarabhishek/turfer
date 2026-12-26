import {
  posterKit as k,
  type Pic,
  type PosterCtx as Ctx,
} from "@/components/auction/results/poster";
import type { Team as AuctionTeam } from "@/lib/auction/types";
import {
  reelSceneAt,
  type ReelMatch,
  type ReelScene,
  type ReelTeam,
} from "@/lib/tournament/reel";

/**
 * One frame of a tournament's highlights reel (lib/tournament/reel.ts scenes), drawn on a canvas in the browser. It
 * shares the auction video's stage and tools (results/poster.ts posterKit) and goes further (the site owner, 24 Dec
 * 2026: "Even more nicer", "Sexier"): a giant outlined word drifting behind every scene like a broadcast, a light
 * that sweeps across the gold, results cut in with a whip and speed streaks, the table rising row by row with the
 * points counting, the final as a split-screen face-off, and the champions under a drawn gold trophy with fireworks
 * and confetti. The title card is whole from the first frame. The faint TapTurf mark is low in the corner of every
 * frame. Drawn in 1080 x 1920 and scaled to the canvas; nothing random (hash), so the same tournament always makes
 * the same reel. Touches nothing but the canvas.
 */

const W = 1080;
const H = 1920;
const M = 80;

/** The tournament's logo, when it has one; nothing else is loaded (tournament teams have no pictures). */
export type ReelImages = { logo: Pic | null };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (v: number) => 1 - Math.pow(1 - clamp01(v), 3);
const easeOutExpo = (v: number) =>
  v >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(v));
const easeOutBack = (v: number) => {
  const x = clamp01(v);
  return 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);
};
const inAt = (t: number, delay: number, ms = 460) => easeOut((t - delay) / ms);
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function rise(c: Ctx, p: number, draw: () => void, by = 56): void {
  if (p <= 0) return;
  c.save();
  c.globalAlpha *= p;
  c.translate(0, (1 - p) * by);
  draw();
  c.restore();
}
function scaled(
  c: Ctx,
  x: number,
  y: number,
  s: number,
  draw: () => void,
): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.translate(-x, -y);
  draw();
  c.restore();
}

/** A tournament team as the poster tools draw a team: its colour and letters (no logo). */
const asTeam = (t: ReelTeam): AuctionTeam => ({
  id: t.id,
  name: t.name,
  short: t.short,
  color: t.color,
  owner: null,
  purse: 0,
  logo: 0,
});
const mark = (
  c: Ctx,
  t: ReelTeam,
  x: number,
  y: number,
  d: number,
  lit = false,
) => k.teamMark(c, asTeam(t), undefined, x, y, d, lit);

/* ------------------------------------------------------------------ */
/* The stage                                                           */
/* ------------------------------------------------------------------ */

function stage(c: Ctx, color: string, clock: number): void {
  c.fillStyle = "#04060d";
  c.fillRect(0, 0, W, H);
  k.glow(c, W * 0.5, -180, 1350, color, 0.52 + 0.07 * Math.sin(clock / 850));
  k.glow(c, W * 1.08, H * 0.82, 820, color, 0.24);
  k.glow(c, -80, H * 0.58, 700, k.GOLD, 0.08);
  k.beam(c, W * 0.14, 0.32 + 0.08 * Math.sin(clock / 1600));
  k.beam(c, W * 0.86, -0.32 - 0.08 * Math.sin(clock / 1800 + 1.3));
  k.beam(c, W * 0.5, 0.06 * Math.sin(clock / 2200 + 2.1));
  for (let i = 0; i < 54; i++) {
    const speed = 24 + hash(i + 1) * 50;
    const x = hash(i + 101) * W + Math.sin(clock / 1300 + i) * 20;
    const y =
      H +
      60 -
      (((clock / 1000) * speed + hash(i + 201) * (H + 120)) % (H + 120));
    c.fillStyle =
      i % 4 === 0
        ? k.rgba(k.GOLD, 0.38)
        : `rgba(255, 255, 255, ${0.08 + hash(i + 401) * 0.24})`;
    c.beginPath();
    c.arc(x, y, 1.6 + hash(i + 301) * 3.6, 0, Math.PI * 2);
    c.fill();
  }
  const foot = c.createLinearGradient(0, H - 440, 0, H);
  foot.addColorStop(0, "rgba(4, 6, 13, 0)");
  foot.addColorStop(1, "rgba(4, 6, 13, 0.78)");
  c.fillStyle = foot;
  c.fillRect(0, H - 440, W, 440);
}

/** A giant outlined word drifting slowly behind the scene, as a broadcast has. */
function ghostWord(
  c: Ctx,
  word: string,
  y: number,
  clock: number,
  dir = 1,
): void {
  c.save();
  c.font = k.font(300, 900);
  c.textBaseline = "alphabetic";
  c.textAlign = "left";
  const w = c.measureText(word).width;
  const span = w + 200;
  const x = -((clock / 22) * dir) % span;
  c.lineWidth = 3;
  c.strokeStyle = "rgba(255, 255, 255, 0.07)";
  for (let i = -1; i < Math.ceil(W / span) + 1; i++)
    c.strokeText(word, x + i * span, y);
  c.restore();
}

function watermark(c: Ctx): void {
  c.save();
  c.globalAlpha = 1;
  k.line(c, "TapTurf", W - 56, H - 64, {
    px: 38,
    weight: 800,
    color: "rgba(248, 250, 252, 0.34)",
    align: "right",
  });
  c.restore();
}

/** A heading in spaced gold capitals whose letters close in as it appears, never wider than the frame. */
function kicker(c: Ctx, text: string, y: number, px: number, t: number): void {
  const p = inAt(t, 0, 620);
  if (p <= 0) return;
  const chars = Array.from(text).length;
  c.font = k.font(px, 800);
  const plain = Array.from(text.toUpperCase()).reduce(
    (s, ch) => s + c.measureText(ch).width,
    0,
  );
  const settled = px * 0.28;
  const from = Math.min(
    px * 1.18,
    chars > 1 ? Math.max(settled, (W - 2 * M - plain) / (chars - 1)) : settled,
  );
  c.save();
  c.globalAlpha *= p;
  k.spaced(
    c,
    text,
    W / 2,
    y,
    px,
    settled + (1 - p) * (from - settled),
    k.gold(c, y, px),
    "center",
  );
  c.restore();
}

/** Gold text with a light sweeping across it every couple of seconds. */
function sheenText(
  c: Ctx,
  text: string,
  x: number,
  y: number,
  px: number,
  clock: number,
  o: { align?: "left" | "center" | "right"; max?: number } = {},
): void {
  const align = o.align ?? "center";
  const r = k.line(c, text, x, y, {
    px,
    weight: 900,
    color: k.gold(c, y, px),
    align,
    max: o.max,
  });
  const w = r.w;
  const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  const phase = (clock % 2400) / 2400;
  const sx = left - w * 0.4 + phase * w * 1.8;
  const g = c.createLinearGradient(sx - px, 0, sx + px, 0);
  g.addColorStop(0, "rgba(255, 255, 255, 0)");
  g.addColorStop(0.5, "rgba(255, 255, 255, 0.75)");
  g.addColorStop(1, "rgba(255, 255, 255, 0)");
  k.line(c, text, x, y, { px: r.px, weight: 900, color: g, align });
}

/** A name, centred, on one or two lines; answers the y of its last line. */
function bigName(
  c: Ctx,
  text: string,
  y: number,
  px: number,
  min: number,
): number {
  const n = k.nameLines(c, text, W - 2 * M, px, min, 900);
  n.lines.forEach((l, i) =>
    k.line(c, l, W / 2, y + i * n.px * 1.08, {
      px: n.px,
      weight: 900,
      align: "center",
    }),
  );
  return y + (n.lines.length - 1) * n.px * 1.08;
}

/** Text over up to `lines` lines inside max, broken at spaces. */
function wrapped(
  c: Ctx,
  text: string,
  x: number,
  y: number,
  px: number,
  max: number,
  lines: number,
  color: string,
  weight = 700,
): void {
  c.font = k.font(px, weight);
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (k.widthOf(c, next, px, weight) <= max || !cur) cur = next;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  const shown = out.slice(0, lines);
  if (out.length > lines)
    shown[lines - 1] = k.cut(
      c,
      `${shown[lines - 1]} ${out.slice(lines).join(" ")}`,
      max,
      px,
      weight,
    );
  shown.forEach((l, i) =>
    k.line(c, l, x, y + i * px * 1.25, { px, weight, color, max }),
  );
}

function flash(c: Ctx, t: number, at: number, strength: number): void {
  const p = (t - at) / 260;
  if (p < 0 || p > 1) return;
  c.save();
  c.globalAlpha = strength * (1 - p);
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  c.restore();
}

function burst(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  p: number,
  clock: number,
  color: string,
): void {
  if (p <= 0) return;
  c.save();
  c.translate(x, y);
  c.rotate(clock / 4000);
  const g = c.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
  g.addColorStop(0, k.rgba(color, 0.34 * p));
  g.addColorStop(1, k.rgba(color, 0));
  c.fillStyle = g;
  for (let i = 0; i < 20; i++) {
    const a0 = (i / 20) * Math.PI * 2;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, r * (0.55 + 0.45 * p), a0, a0 + Math.PI / 32);
    c.closePath();
    c.fill();
  }
  c.restore();
}

function confetti(c: Ctx, t: number, at: number, colors: string[]): void {
  const since = t - at;
  if (since <= 0) return;
  for (let i = 0; i < 110; i++) {
    const life = (since - hash(i + 501) * 600) / 1000;
    if (life <= 0) continue;
    const x = hash(i + 601) * W + Math.sin(life * 2.4 + i) * 44;
    const y = -40 + life * (420 + hash(i + 701) * 520) + life * life * 120;
    if (y > H + 40) continue;
    c.save();
    c.translate(x, y);
    c.rotate(life * (3 + hash(i + 801) * 6) + i);
    c.globalAlpha *= 0.92;
    c.fillStyle = colors[i % colors.length];
    c.fillRect(-9, -5, 18 + hash(i + 901) * 10, 10);
    c.restore();
  }
}

/** A firework: a ring of sparks flying out from (x, y) from `at`, falling and fading. */
function firework(
  c: Ctx,
  t: number,
  at: number,
  x: number,
  y: number,
  color: string,
  seed: number,
): void {
  const life = (t - at) / 1000;
  if (life <= 0 || life > 1.6) return;
  const n = 34;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash(seed + i) * 0.2;
    const v = 360 + hash(seed + 40 + i) * 220;
    const px = x + Math.cos(a) * v * easeOut(life / 1.2);
    const py = y + Math.sin(a) * v * easeOut(life / 1.2) + life * life * 160;
    c.save();
    c.globalAlpha *= clamp01(1.4 - life);
    c.fillStyle = i % 3 === 0 ? "#ffffff" : color;
    c.beginPath();
    c.arc(px, py, 5 * (1.2 - life / 1.6), 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
}

/** A gold trophy, drawn: a cup with two handles on a stem and a base, lit from the left, a light sweeping across it. */
function trophy(c: Ctx, x: number, y: number, s: number, clock: number): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const g = c.createLinearGradient(-160, 0, 160, 0);
  g.addColorStop(0, "#fff1c2");
  g.addColorStop(0.35, k.GOLD);
  g.addColorStop(0.7, "#d39a2c");
  g.addColorStop(1, "#9a6a12");
  const phase = (clock % 2600) / 2600;
  const sx = -260 + phase * 520;
  const sheen = c.createLinearGradient(sx - 60, -220, sx + 60, 240);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0)");
  sheen.addColorStop(0.5, "rgba(255, 255, 255, 0.55)");
  sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
  // The same shapes twice: in gold, then the light over them only (never over the stage behind).
  for (const paint of [g, sheen]) {
    c.lineWidth = 22;
    c.strokeStyle = paint === g ? "#e2b455" : paint;
    c.beginPath();
    c.arc(-150, -120, 62, Math.PI * 0.55, Math.PI * 1.55);
    c.stroke();
    c.beginPath();
    c.arc(150, -120, 62, Math.PI * 1.45, Math.PI * 0.45);
    c.stroke();
    c.fillStyle = paint;
    c.beginPath();
    c.moveTo(-170, -220);
    c.lineTo(170, -220);
    c.bezierCurveTo(170, -20, 90, 40, 0, 50);
    c.bezierCurveTo(-90, 40, -170, -20, -170, -220);
    c.closePath();
    c.fill();
    c.fillRect(-26, 50, 52, 90);
    k.box(c, -110, 140, 220, 46, 12);
    c.fill();
    k.box(c, -140, 186, 280, 56, 14);
    c.fill();
  }
  c.restore();
}

/* ------------------------------------------------------------------ */
/* The scenes                                                          */
/* ------------------------------------------------------------------ */

function intro(
  c: Ctx,
  name: string,
  s: Extract<ReelScene, { kind: "intro" }>,
  img: ReelImages,
  clock: number,
): void {
  ghostWord(c, s.done ? "CHAMPIONS" : "LIVE", 1500, clock);
  if (img.logo) {
    c.save();
    c.shadowColor = "rgba(0, 0, 0, 0.5)";
    c.shadowBlur = 40;
    k.roundPic(c, img.logo, W / 2, 500, 220);
    c.restore();
  }
  k.spaced(
    c,
    s.done ? "TOURNAMENT HIGHLIGHTS" : "HIGHLIGHTS SO FAR",
    W / 2,
    720,
    38,
    38 * 0.28,
    k.gold(c, 720, 38),
    "center",
  );
  bigName(c, name, 870, 112, 66);
  k.line(
    c,
    `${s.format}  ·  ${s.teams} teams  ·  ${s.played} of ${s.total} matches`,
    W / 2,
    1110,
    { px: 38, weight: 700, color: k.DIM, align: "center", max: W - 2 * M },
  );
  const who = s.champion ?? s.leader;
  if (who || s.shared) {
    k.panel(c, M + 40, 1190, W - 2 * M - 80, 170, 85, true);
    k.line(
      c,
      s.champion || s.shared ? "CHAMPIONS" : "TOP OF THE TABLE",
      W / 2,
      1250,
      { px: 28, weight: 800, color: k.DIM, align: "center" },
    );
    if (who) {
      c.font = k.font(60, 900);
      const tw = Math.min(k.widthOf(c, who.name, 60, 900), W - 2 * M - 260);
      mark(c, who, W / 2 - tw / 2 - 52, 1308, 64);
      sheenText(c, who.name, W / 2 + 30, 1330, 60, clock, {
        max: W - 2 * M - 260,
      });
    } else sheenText(c, "Shared", W / 2, 1330, 60, clock);
  }
}

function numbers(
  c: Ctx,
  s: Extract<ReelScene, { kind: "numbers" }>,
  t: number,
  clock: number,
): void {
  ghostWord(c, "NUMBERS", 1600, clock);
  kicker(c, "THE TOURNAMENT IN NUMBERS", 400, 36, t);
  const tiles: [string, number][] = [
    ["Matches played", s.played],
    ["Runs", s.runs],
    ["Wickets", s.wickets],
    ["Sixes", s.sixes],
  ];
  tiles.forEach(([label, n], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = M + col * ((W - 2 * M) / 2 + 12);
    const w = (W - 2 * M) / 2 - 12;
    const y = 520 + row * 420;
    const p = inAt(t, 160 + i * 140, 520);
    if (p <= 0) return;
    c.save();
    c.globalAlpha *= p;
    scaled(
      c,
      x + w / 2,
      y + 180,
      0.86 + 0.14 * easeOutBack(clamp01((t - 160 - i * 140) / 560)),
      () => {
        k.panel(c, x, y, w, 360, 40, true);
        const v = Math.round(
          n * easeOutExpo(clamp01((t - 360 - i * 140) / 1100)),
        );
        sheenText(
          c,
          v.toLocaleString("en-IN"),
          x + w / 2,
          y + 215,
          130,
          clock + i * 300,
          { max: w - 40 },
        );
        k.line(c, label, x + w / 2, y + 300, {
          px: 34,
          weight: 700,
          color: k.DIM,
          align: "center",
        });
      },
    );
    c.restore();
  });
}

/** One team's side of a match: its mark, name and score. */
function side(
  c: Ctx,
  team: ReelTeam,
  score: string | null,
  x: number,
  y: number,
  d: number,
  won: boolean | null,
): void {
  c.save();
  if (won === false) c.globalAlpha *= 0.55;
  mark(c, team, x, y, d, won === true);
  k.line(c, team.name, x, y + d / 2 + 66, {
    px: 44,
    weight: 900,
    align: "center",
    max: W / 2 - 60,
  });
  if (score)
    k.line(c, score, x, y + d / 2 + 128, {
      px: 50,
      weight: 800,
      color: won ? k.gold(c, y + d / 2 + 128, 50) : k.SOFT,
      align: "center",
      max: W / 2 - 60,
    });
  c.restore();
}

function result(
  c: Ctx,
  s: Extract<ReelScene, { kind: "result" }>,
  t: number,
  clock: number,
): void {
  ghostWord(c, "RESULTS", 1640, clock, s.index % 2 === 0 ? -1 : 1);
  // A whip in from the right and out to the left, with speed streaks while it moves.
  const inP = easeOutExpo(t / 300);
  const outP = clamp01((t - (s.ms - 220)) / 220);
  const dx = (1 - inP) * W * 0.9 - outP * outP * W * 0.9;
  const moving = inP < 0.98 || outP > 0;
  if (moving) {
    for (let i = 0; i < 14; i++) {
      const y = 520 + hash(i + 11 * s.index) * 900;
      const len = 200 + hash(i + 31) * 420;
      c.fillStyle = `rgba(255, 255, 255, ${0.05 + hash(i + 51) * 0.12})`;
      c.fillRect(
        W / 2 + dx * 0.6 - len / 2 + (hash(i + 71) - 0.5) * W,
        y,
        len,
        4,
      );
    }
  }
  c.save();
  c.translate(dx, 0);
  kicker(
    c,
    `${s.match.title.toUpperCase()}  ·  ${s.index} OF ${s.of}`,
    440,
    34,
    t + 300,
  );
  const m = s.match;
  const homeWon = m.winner == null ? null : m.winner === m.home.id;
  side(c, m.home, m.homeScore, W * 0.27, 820, 220, homeWon);
  side(
    c,
    m.away,
    m.awayScore,
    W * 0.73,
    820,
    220,
    homeWon === null ? null : !homeWon,
  );
  k.line(c, "v", W / 2, 840, {
    px: 56,
    weight: 900,
    color: k.DIM,
    align: "center",
  });
  rise(c, inAt(t, 380, 380), () => {
    k.panel(c, M, 1230, W - 2 * M, 150, 75, true);
    sheenText(c, m.text, W / 2, 1322, 50, clock, { max: W - 2 * M - 80 });
  });
  c.restore();
}

function table(
  c: Ctx,
  s: Extract<ReelScene, { kind: "table" }>,
  t: number,
  clock: number,
): void {
  ghostWord(c, "TABLE", 1660, clock);
  kicker(c, s.over ? "THE FINAL TABLE" : "THE POINTS TABLE", 330, 40, t);
  const top = 440;
  const rowH = 168;
  k.line(c, "P", W - M - 300, top - 18, {
    px: 28,
    weight: 800,
    color: k.DIM,
    align: "center",
  });
  k.line(c, "W", W - M - 200, top - 18, {
    px: 28,
    weight: 800,
    color: k.DIM,
    align: "center",
  });
  k.line(c, "PTS", W - M - 70, top - 18, {
    px: 28,
    weight: 800,
    color: k.DIM,
    align: "center",
  });
  s.rows.forEach((r, i) => {
    const y = top + i * rowH;
    const p = inAt(t, 220 + i * 150, 480);
    if (p <= 0) return;
    c.save();
    c.globalAlpha *= p;
    c.translate(-(1 - p) * 320, 0);
    k.panel(c, M, y, W - 2 * M, rowH - 22, 30, i === 0);
    c.fillStyle = r.team.color;
    k.box(c, M, y, 14, rowH - 22, 7);
    c.fill();
    k.line(c, String(i + 1), M + 64, y + 96, {
      px: 52,
      weight: 900,
      color: i === 0 ? k.gold(c, y + 96, 52) : k.SOFT,
      align: "center",
    });
    mark(c, r.team, M + 150, y + (rowH - 22) / 2, 78);
    k.line(c, r.team.name, M + 208, y + 96, {
      px: 44,
      weight: 900,
      max: W - 2 * M - 560,
    });
    k.line(c, String(r.played), W - M - 300, y + 96, {
      px: 40,
      weight: 700,
      color: k.SOFT,
      align: "center",
    });
    k.line(c, String(r.won), W - M - 200, y + 96, {
      px: 40,
      weight: 700,
      color: k.SOFT,
      align: "center",
    });
    const pts = Math.round(
      r.points * easeOutExpo(clamp01((t - 500 - i * 150) / 900)),
    );
    if (i === 0)
      sheenText(c, String(pts), W - M - 70, y + 98, 54, clock, {
        align: "center",
      });
    else
      k.line(c, String(pts), W - M - 70, y + 98, {
        px: 54,
        weight: 900,
        align: "center",
      });
    c.restore();
    // The line the playoffs are drawn at.
    if (s.qualify > 0 && i === s.qualify - 1 && i < s.rows.length - 1) {
      rise(c, inAt(t, 900 + i * 150), () => {
        c.save();
        c.setLineDash([16, 14]);
        c.strokeStyle = k.rgba(k.GOLD, 0.6);
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(M + 20, y + rowH - 8);
        c.lineTo(W - M - 20, y + rowH - 8);
        c.stroke();
        c.restore();
      });
    }
  });
}

function player(
  c: Ctx,
  s: Extract<ReelScene, { kind: "player" }>,
  t: number,
  clock: number,
): void {
  const word = s.head.includes("WICKET")
    ? "WICKETS"
    : s.head.includes("SIX")
      ? "SIXES"
      : "RUNS";
  ghostWord(c, word, 1620, clock);
  kicker(c, s.head, 440, 46, t);
  burst(c, W / 2, 860, 640, clamp01((t - 1200) / 600), clock, k.GOLD);
  const n = Number(s.player.big);
  const v = Number.isFinite(n)
    ? Math.round(n * easeOutExpo(clamp01((t - 300) / 1100)))
    : s.player.big;
  const punch = t > 1400 ? 1 + 0.1 * (1 - easeOut((t - 1400) / 320)) : 1;
  rise(c, inAt(t, 200), () =>
    scaled(c, W / 2, 860, punch, () =>
      sheenText(c, String(v), W / 2, 960, 330, clock, { max: W - 2 * M }),
    ),
  );
  rise(c, inAt(t, 420), () =>
    k.spaced(
      c,
      s.player.label.toUpperCase(),
      W / 2,
      1060,
      44,
      14,
      k.DIM,
      "center",
    ),
  );
  rise(c, inAt(t, 620), () => bigName(c, s.player.name, 1230, 92, 56));
  rise(c, inAt(t, 760), () =>
    k.line(c, s.player.team, W / 2, 1320, {
      px: 44,
      weight: 800,
      color: k.SOFT,
      align: "center",
      max: W - 2 * M,
    }),
  );
  if (s.player.line)
    rise(c, inAt(t, 1500), () =>
      k.line(c, s.player.line!, W / 2, 1420, {
        px: 38,
        weight: 700,
        color: k.DIM,
        align: "center",
        max: W - 2 * M,
      }),
    );
  flash(c, t, 1400, 0.22);
}

function records(
  c: Ctx,
  s: Extract<ReelScene, { kind: "records" }>,
  t: number,
  clock: number,
): void {
  ghostWord(c, "RECORDS", 1640, clock);
  kicker(c, "THE RECORDS", 400, 42, t);
  s.records.forEach((r, i) => {
    const y = 520 + i * 340;
    rise(c, inAt(t, 250 + i * 260, 520), () => {
      k.panel(c, M, y, W - 2 * M, 290, 40, true);
      k.spaced(
        c,
        r.label.toUpperCase(),
        M + 50,
        y + 80,
        30,
        8,
        k.gold(c, y + 80, 30),
        "left",
      );
      wrapped(
        c,
        r.text,
        M + 50,
        y + 150,
        42,
        W - 2 * M - 100,
        2,
        "#f8fafc",
        800,
      );
    });
  });
}

function finalScene(
  c: Ctx,
  s: Extract<ReelScene, { kind: "final" }>,
  t: number,
  clock: number,
): void {
  const m: ReelMatch = s.match;
  // A split screen: the two teams' colours meeting on a slant, sliding together.
  const p = easeOutExpo(t / 700);
  c.save();
  c.globalAlpha *= 0.42;
  c.fillStyle = m.home.color;
  c.beginPath();
  c.moveTo(-W * (1 - p), 0);
  c.lineTo(W * 0.62 - W * (1 - p), 0);
  c.lineTo(W * 0.38 - W * (1 - p), H);
  c.lineTo(-W * (1 - p), H);
  c.closePath();
  c.fill();
  c.fillStyle = m.away.color;
  c.beginPath();
  c.moveTo(W * 0.62 + W * (1 - p), 0);
  c.lineTo(W + W * (1 - p), 0);
  c.lineTo(W + W * (1 - p), H);
  c.lineTo(W * 0.38 + W * (1 - p), H);
  c.closePath();
  c.fill();
  c.restore();
  ghostWord(c, "FINAL", 1650, clock);
  kicker(c, "THE FINAL", 380, 54, t);
  const decided = t > 1800;
  const homeWon = m.winner == null ? null : m.winner === m.home.id;
  rise(c, inAt(t, 200), () =>
    side(c, m.home, m.homeScore, W * 0.27, 780, 240, decided ? homeWon : null),
  );
  rise(c, inAt(t, 300), () =>
    side(
      c,
      m.away,
      m.awayScore,
      W * 0.73,
      780,
      240,
      decided ? (homeWon === null ? null : !homeWon) : null,
    ),
  );
  // VS lands between them with a flash.
  const vs = clamp01((t - 600) / 320);
  if (vs > 0)
    scaled(c, W / 2, 800, 2.2 - 1.2 * easeOutBack(vs), () =>
      sheenText(c, "VS", W / 2, 830, 110, clock),
    );
  flash(c, t, 600, 0.2);
  if (decided) {
    rise(c, inAt(t, 1800, 420), () => {
      k.panel(c, M, 1260, W - 2 * M, 160, 80, true);
      sheenText(c, m.text, W / 2, 1358, 54, clock, { max: W - 2 * M - 80 });
    });
    flash(c, t, 1800, 0.3);
  }
}

function champion(
  c: Ctx,
  s: Extract<ReelScene, { kind: "champion" }>,
  t: number,
  clock: number,
): void {
  ghostWord(c, "CHAMPIONS", 1660, clock);
  burst(c, W / 2, 640, 760, clamp01((t - 300) / 700), clock, k.GOLD);
  // The trophy rises and lands; fireworks go up behind it.
  firework(c, t, 900, W * 0.22, 420, s.team.color, 3);
  firework(c, t, 1300, W * 0.8, 360, k.GOLD, 7);
  firework(c, t, 2100, W * 0.5, 300, "#ffffff", 11);
  firework(c, t, 2800, W * 0.3, 520, k.GOLD, 17);
  const up = easeOutBack(clamp01((t - 150) / 700));
  if (up > 0)
    trophy(c, W / 2, 700 + (1 - up) * 300, 0.95 * Math.max(0.01, up), clock);
  kicker(c, "CHAMPIONS", 1080, 58, t - 500);
  rise(c, inAt(t, 800), () => {
    mark(c, s.team, W / 2, 1230, 120, true);
  });
  rise(c, inAt(t, 950), () => {
    const n = k.nameLines(c, s.team.name, W - 2 * M, 110, 64, 900);
    n.lines.forEach((l, i) =>
      sheenText(c, l, W / 2, 1430 + i * n.px * 1.08, n.px, clock, {
        max: W - 2 * M,
      }),
    );
  });
  if (s.runnerUp)
    rise(c, inAt(t, 1500), () =>
      k.line(c, `Runners-up: ${s.runnerUp!.name}`, W / 2, 1600, {
        px: 40,
        weight: 700,
        color: k.DIM,
        align: "center",
        max: W - 2 * M,
      }),
    );
  confetti(c, t, 700, [k.GOLD, "#ffffff", s.team.color, "#fde68a"]);
  flash(c, t, 750, 0.45);
}

function awards(
  c: Ctx,
  s: Extract<ReelScene, { kind: "awards" }>,
  t: number,
  clock: number,
): void {
  ghostWord(c, "AWARDS", 1640, clock);
  kicker(c, "THE AWARDS", 380, 46, t);
  const tones = [k.GOLD, "#cbd5e1", "#d9a06b", "#a78bfa"];
  s.rows.forEach((r, i) => {
    const y = 500 + i * 290;
    rise(c, inAt(t, 260 + i * 240, 500), () => {
      c.save();
      c.translate(0, 0);
      k.panel(c, M, y, W - 2 * M, 250, 40, i === 0);
      const cx = M + 100;
      const cy = y + 125;
      c.save();
      c.shadowColor = k.rgba(tones[i % tones.length], 0.7);
      c.shadowBlur = 30;
      c.fillStyle = tones[i % tones.length];
      c.beginPath();
      c.arc(cx, cy, 62, 0, Math.PI * 2);
      c.fill();
      c.restore();
      k.line(c, String(i + 1), cx, cy + 2, {
        px: 56,
        weight: 900,
        color: "#1f1300",
        align: "center",
        baseline: "middle",
      });
      k.spaced(
        c,
        r.title.toUpperCase(),
        M + 200,
        y + 82,
        28,
        7,
        k.gold(c, y + 82, 28),
        "left",
      );
      k.line(c, r.name, M + 200, y + 150, {
        px: 54,
        weight: 900,
        max: W - 2 * M - 240,
      });
      const sub = [r.team, r.text].filter(Boolean).join("  ·  ");
      if (sub)
        k.line(c, sub, M + 200, y + 205, {
          px: 32,
          weight: 700,
          color: k.DIM,
          max: W - 2 * M - 240,
        });
      c.restore();
    });
  });
  void clock;
}

function outro(
  c: Ctx,
  name: string,
  s: Extract<ReelScene, { kind: "outro" }>,
  t: number,
  clock: number,
  img: ReelImages,
): void {
  ghostWord(c, "TAPTURF", 1600, clock);
  burst(c, W / 2, 860, 720, clamp01(t / 900) * 0.6, clock, k.GOLD);
  if (img.logo)
    rise(c, inAt(t, 0), () => k.roundPic(c, img.logo!, W / 2, 560, 200));
  kicker(c, s.done ? "EVERY MATCH, EVERY SCORE" : "FOLLOW IT LIVE", 760, 36, t);
  rise(c, inAt(t, 160), () => bigName(c, name, 890, 92, 56));
  rise(c, inAt(t, 380), () => {
    k.panel(c, M, 1040, W - 2 * M, 130, 65, true);
    k.line(c, `tapturf.in/tournament/${s.code}`, W / 2, 1122, {
      px: 44,
      weight: 800,
      color: k.gold(c, 1122, 44),
      align: "center",
      max: W - 2 * M - 80,
    });
  });
  rise(c, inAt(t, 620), () => {
    const lead = "Run your own tournament on ";
    c.font = k.font(40, 500);
    const a = k.widthOf(c, lead, 40, 500);
    const b = k.widthOf(c, "TapTurf", 40, 800);
    const left = W / 2 - (a + b) / 2;
    k.line(c, lead, left, 1270, { px: 40, weight: 500, color: k.DIM });
    k.line(c, "TapTurf", left + a, 1270, { px: 40, weight: 800 });
  });
}

function colorOf(s: ReelScene): string {
  if (s.kind === "intro") return (s.champion ?? s.leader)?.color ?? k.GOLD;
  if (s.kind === "result" || s.kind === "final")
    return s.match.winner === s.match.away.id
      ? s.match.away.color
      : s.match.home.color;
  if (s.kind === "table") return s.rows[0]?.team.color ?? k.GOLD;
  if (s.kind === "champion") return s.team.color;
  return k.GOLD;
}

/** Draws the reel at `ms` from its start, on a canvas of any size (scaled to fit 1080 x 1920). */
export function drawReelFrame(
  c: Ctx,
  canvasW: number,
  canvasH: number,
  name: string,
  scenes: readonly ReelScene[],
  ms: number,
  img: ReelImages,
): void {
  const at = reelSceneAt(scenes, ms);
  if (!at) return;
  const s = at.scene;
  const t = at.at;
  c.setTransform(canvasW / W, 0, 0, canvasH / H, 0, 0);
  c.globalAlpha = 1;
  c.shadowBlur = 0;
  c.shadowColor = "transparent";
  stage(c, colorOf(s), ms);
  c.save();
  const out = s.kind === "result" ? 1 : clamp01((s.ms - t) / 260);
  c.globalAlpha = out;
  const push = 1.06 - 0.06 * easeOut(t / Math.max(1, s.ms));
  c.translate(W / 2, H / 2);
  c.scale(push, push);
  c.translate(-W / 2, -H / 2 - (1 - out) * 40);
  if (s.kind === "intro") intro(c, name, s, img, ms);
  else if (s.kind === "numbers") numbers(c, s, t, ms);
  else if (s.kind === "result") result(c, s, t, ms);
  else if (s.kind === "table") table(c, s, t, ms);
  else if (s.kind === "player") player(c, s, t, ms);
  else if (s.kind === "records") records(c, s, t, ms);
  else if (s.kind === "final") finalScene(c, s, t, ms);
  else if (s.kind === "champion") champion(c, s, t, ms);
  else if (s.kind === "awards") awards(c, s, t, ms);
  else outro(c, name, s, t, ms, img);
  c.restore();
  watermark(c);
}

/** The still the sheet shows: the champions once the trophy has landed, else the title. */
export function reelPreviewMs(scenes: readonly ReelScene[]): number {
  let start = 0;
  for (const s of scenes) {
    if (s.kind === "champion") return start + 2400;
    start += s.ms;
  }
  return 0;
}
