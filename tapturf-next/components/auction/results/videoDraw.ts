import { money } from "@/lib/auction/rules";
import { minutesWords } from "@/lib/auction/highlights";
import { sceneAt, type Scene } from "@/lib/auction/video";
import type { Auction, Player, Team } from "@/lib/auction/types";
import {
  loadAuctionPic,
  posterAddress,
  posterKit as k,
  type Pic,
  type PosterCtx as Ctx,
} from "./poster";

/**
 * One frame of the highlights video (lib/auction/video.ts scenes), drawn on a canvas in the browser in the posters'
 * own look (results/poster.ts): the dark stage with a glow in the team's colour, gold amounts, photos in circles.
 * Made to be shared as an Instagram Reel (the site owner, 23 Dec 2026: "I want it really really amazing", "Instagram
 * reel sharing worthy"): a living stage (the beams sway, dust drifts up through the light), a slow camera push into
 * every scene, headings that tighten as they come in, prices that count up and land with a flash, a gold burst and a
 * SOLD stamp, confetti for the night's top buy, and the title card whole from the first frame (a chat shows it before
 * the video plays). The TapTurf mark sits small and faint in the lower corner of every frame (22 Dec 2026: "keep it
 * subtle so it isn't distracting"). Drawn in a 1080 x 1920 space scaled to the canvas. Everything moves by the clock
 * passed in and nothing else (no random numbers), so the same auction always makes the same video. Touches nothing
 * but the canvas: no state, no network.
 */

const W = 1080;
const H = 1920;
const M = 80;
const STAMP = "#f43f5e";

/** Pictures by id, loaded before the first frame: teams' logos and the players the scenes show. */
export type VideoImages = {
  teams: Map<number, Pic>;
  players: Map<number, Pic>;
};

/** Loads the logos and photos the scenes draw (never throws; a missing one is drawn as letters). */
export async function loadVideoImages(
  a: Auction,
  scenes: readonly Scene[],
): Promise<VideoImages> {
  const out: VideoImages = { teams: new Map(), players: new Map() };
  const teams = new Set<number>();
  const players = new Set<number>();
  for (const s of scenes) {
    if (s.kind === "top" || s.kind === "steal") {
      players.add(s.player.id);
      teams.add(s.team.id);
    }
    if (s.kind === "war") {
      players.add(s.player.id);
      s.teams.forEach((t) => teams.add(t.id));
      if (s.won) teams.add(s.won.team.id);
    }
    if (s.kind === "spender") teams.add(s.team.id);
    if (s.kind === "squads") s.teams.forEach((t) => teams.add(t.team.id));
  }
  await Promise.all([
    ...[...teams].map(async (id) => {
      const t = a.teams.find((x) => x.id === id);
      const pic = t ? await loadAuctionPic(a.code, "t", id, t.logo) : null;
      if (pic) out.teams.set(id, pic);
    }),
    ...[...players].map(async (id) => {
      const p = a.players.find((x) => x.id === id);
      const pic = p ? await loadAuctionPic(a.code, "p", id, p.photo) : null;
      if (pic) out.players.set(id, pic);
    }),
  ]);
  return out;
}

/* ------------------------------------------------------------------ */
/* Motion                                                              */
/* ------------------------------------------------------------------ */

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (v: number) => 1 - Math.pow(1 - clamp01(v), 3);
const easeOutExpo = (v: number) =>
  v >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(v));
/** Overshoots a little, then settles: a stamp or a photo landing. */
const easeOutBack = (v: number) => {
  const x = clamp01(v);
  const c1 = 1.70158;
  return 1 + (c1 + 1) * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
/** How far a piece that starts `delay` ms into the scene has come in, 0 to 1. */
const inAt = (t: number, delay: number, ms = 460) => easeOut((t - delay) / ms);
/** The same number every time for the same seed, 0 to 1 (dust and confetti never use Math.random). */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Draws `draw` risen into place and faded in by `p` (0 to 1). */
function rise(c: Ctx, p: number, draw: () => void, by = 56): void {
  if (p <= 0) return;
  c.save();
  c.globalAlpha *= p;
  c.translate(0, (1 - p) * by);
  draw();
  c.restore();
}

/** Draws `draw` scaled about (x, y) by s. */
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

/* ------------------------------------------------------------------ */
/* The stage                                                           */
/* ------------------------------------------------------------------ */

/** The dark stage, alive: glows in `color` that breathe, beams that sway, dust that drifts up through them. */
function stage(c: Ctx, color: string, clock: number): void {
  c.fillStyle = "#05070f";
  c.fillRect(0, 0, W, H);
  k.glow(c, W * 0.5, -160, 1300, color, 0.5 + 0.06 * Math.sin(clock / 900));
  k.glow(c, W * 1.05, H * 0.84, 780, color, 0.22);
  k.glow(c, -60, H * 0.6, 660, k.GOLD, 0.07);
  k.beam(c, W * 0.16, 0.3 + 0.07 * Math.sin(clock / 1700));
  k.beam(c, W * 0.84, -0.3 - 0.07 * Math.sin(clock / 1900 + 1.3));
  k.beam(c, W * 0.5, 0.05 * Math.sin(clock / 2300 + 2.1));
  // Dust in the light: 46 motes rising at their own speeds, the same every time.
  for (let i = 0; i < 46; i++) {
    const speed = 22 + hash(i + 1) * 46;
    const x = hash(i + 101) * W + Math.sin(clock / 1400 + i) * 18;
    const y =
      H +
      60 -
      (((clock / 1000) * speed + hash(i + 201) * (H + 120)) % (H + 120));
    const r = 1.6 + hash(i + 301) * 3.4;
    c.fillStyle =
      i % 5 === 0
        ? k.rgba(k.GOLD, 0.35)
        : `rgba(255, 255, 255, ${0.08 + hash(i + 401) * 0.22})`;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  // The foot fades to the stage's own dark, so the last lines always read.
  const foot = c.createLinearGradient(0, H - 420, 0, H);
  foot.addColorStop(0, "rgba(5, 7, 15, 0)");
  foot.addColorStop(1, "rgba(5, 7, 15, 0.75)");
  c.fillStyle = foot;
  c.fillRect(0, H - 420, W, 420);
}

/** The faint TapTurf mark, low on the right of every frame. */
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

/** A heading in spaced gold capitals, centred; its letters close in from wide as it appears. */
function kicker(c: Ctx, text: string, y: number, px: number, t: number): void {
  const p = inAt(t, 0, 620);
  if (p <= 0) return;
  // The spread it starts from never puts a letter off the frame, however long the heading.
  const chars = Array.from(text).length;
  c.font = k.font(px, 800);
  const plain = Array.from(text.toUpperCase()).reduce(
    (sum, ch) => sum + c.measureText(ch).width,
    0,
  );
  const settled = px * 0.28;
  const widest =
    chars > 1 ? Math.max(settled, (W - 2 * M - plain) / (chars - 1)) : settled;
  const from = Math.min(px * 1.18, widest);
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

/** A team's mark and name side by side, centred on x. */
function teamRow(
  c: Ctx,
  team: Team,
  pic: Pic | undefined,
  x: number,
  y: number,
  d: number,
  px: number,
  max: number,
): void {
  c.font = k.font(px, 800);
  const name = k.cut(c, team.name, max - d - 18, px, 800);
  const w = d + 18 + k.widthOf(c, name, px, 800);
  const left = x - w / 2;
  k.teamMark(c, team, pic, left + d / 2, y, d);
  k.line(c, name, left + d + 18, y + px * 0.36, {
    px,
    weight: 800,
    color: k.SOFT,
  });
}

/** An amount, centred, gold. */
function moneyMid(
  c: Ctx,
  a: Auction,
  n: number,
  y: number,
  px: number,
  max = W - 2 * M,
): void {
  const text = money(n, a.settings.unit);
  c.font = k.font(px, 800);
  const w = k.widthOf(c, text, px, 800);
  k.drawMoney(c, text, W / 2 + Math.min(w, max) / 2, y, px, { max });
}

/** An amount counted up from 0 to n as p goes to 1 (fast, then easing in). */
const countUp = (
  c: Ctx,
  a: Auction,
  n: number,
  p: number,
  y: number,
  px: number,
) => moneyMid(c, a, Math.round(n * easeOutExpo(p)), y, px);

/** Rays in `color` turning slowly behind (x, y), coming up with p. */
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
  c.rotate(clock / 4200);
  const g = c.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
  g.addColorStop(0, k.rgba(color, 0.32 * p));
  g.addColorStop(1, k.rgba(color, 0));
  c.fillStyle = g;
  for (let i = 0; i < 18; i++) {
    const a0 = (i / 18) * Math.PI * 2;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, r * (0.55 + 0.45 * p), a0, a0 + Math.PI / 30);
    c.closePath();
    c.fill();
  }
  c.restore();
}

/** A white flash over the whole frame that fades from `at` over 260 ms. */
function flash(c: Ctx, t: number, at: number, strength: number): void {
  const p = (t - at) / 260;
  if (p < 0 || p > 1) return;
  c.save();
  c.globalAlpha = strength * (1 - p);
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);
  c.restore();
}

/** "SOLD", stamped in at an angle: big, then landing with a small bounce. */
function soldStamp(c: Ctx, x: number, y: number, t: number, at: number): void {
  const p = clamp01((t - at) / 360);
  if (p <= 0) return;
  const s = 1.9 - 0.9 * easeOutBack(p);
  c.save();
  c.globalAlpha *= clamp01(p * 2);
  c.translate(x, y);
  c.rotate(-0.16);
  c.scale(s, s);
  const w = 250;
  const h = 96;
  k.box(c, -w / 2, -h / 2, w, h, 18);
  c.fillStyle = "rgba(244, 63, 94, 0.14)";
  c.fill();
  c.lineWidth = 7;
  c.strokeStyle = STAMP;
  c.stroke();
  k.line(c, "SOLD", 0, 4, {
    px: 64,
    weight: 900,
    color: STAMP,
    align: "center",
    baseline: "middle",
  });
  c.restore();
}

/** Confetti falling from the top from `at`: the night's top buy. */
function confetti(c: Ctx, t: number, at: number, colors: string[]): void {
  const since = t - at;
  if (since <= 0) return;
  for (let i = 0; i < 90; i++) {
    const life = (since - hash(i + 501) * 500) / 1000;
    if (life <= 0) continue;
    const x = hash(i + 601) * W + Math.sin(life * 2.4 + i) * 40;
    const y = -40 + life * (420 + hash(i + 701) * 520) + life * life * 120;
    if (y > H + 40) continue;
    c.save();
    c.translate(x, y);
    c.rotate(life * (3 + hash(i + 801) * 6) + i);
    c.globalAlpha *= 0.9;
    c.fillStyle = colors[i % colors.length];
    c.fillRect(-9, -5, 18 + hash(i + 901) * 10, 10);
    c.restore();
  }
}

/* ------------------------------------------------------------------ */
/* The scenes                                                          */
/* ------------------------------------------------------------------ */

function intro(c: Ctx, a: Auction, s: Extract<Scene, { kind: "intro" }>): void {
  // Whole from the first frame (the stage and the push still move): the picture a chat shows before it plays.
  k.spaced(
    c,
    s.done ? "AUCTION HIGHLIGHTS" : "HIGHLIGHTS SO FAR",
    W / 2,
    720,
    38,
    38 * 0.28,
    k.gold(c, 720, 38),
    "center",
  );
  bigName(c, a.name, 870, 112, 66);
  const sold = a.players.filter((p) => p.status === "sold").length;
  k.line(
    c,
    `${a.teams.length} teams  ·  ${sold} ${sold === 1 ? "player" : "players"} sold`,
    W / 2,
    1110,
    { px: 42, weight: 700, color: k.DIM, align: "center", max: W - 2 * M },
  );
  // The hook: the night's top price, in gold.
  const top = a.players
    .filter((p) => p.status === "sold" && !p.retained && p.price != null)
    .sort((x, y) => y.price! - x.price!)[0];
  if (top) {
    k.panel(c, M + 70, 1190, W - 2 * M - 140, 160, 80, true);
    k.line(c, "TOP BUY", W / 2, 1248, {
      px: 28,
      weight: 800,
      color: k.DIM,
      align: "center",
    });
    moneyMid(c, a, top.price!, 1322, 72, W - 2 * M - 220);
  }
}

function numbers(
  c: Ctx,
  a: Auction,
  s: Extract<Scene, { kind: "numbers" }>,
  t: number,
): void {
  kicker(c, "THE AUCTION IN NUMBERS", 430, 36, t);
  const gold = (text: string, y: number, px: number) =>
    k.line(c, text, W / 2, y, {
      px,
      weight: 900,
      color: k.gold(c, y, px),
      align: "center",
    });
  const tiles: [string, (p: number, y: number) => void][] = [
    [
      "Players sold",
      (p, y) =>
        gold(String(Math.round((s.sold + s.pre) * easeOutExpo(p))), y, 124),
    ],
    ["Spent in all", (p, y) => countUp(c, a, s.spent, p, y, 124)],
  ];
  if (s.bids != null)
    tiles.push([
      "Bids",
      (p, y) => gold(String(Math.round(s.bids! * easeOutExpo(p))), y, 124),
    ]);
  // Under a minute is no time worth saying (a made-up test, or a clock that never ran).
  if (s.minutes != null && s.minutes >= 1)
    tiles.push([
      "Time on the clock",
      (_p, y) => gold(minutesWords(s.minutes!), y, 108),
    ]);
  tiles.forEach(([label, draw], i) => {
    const top = 540 + i * 300;
    const p = inAt(t, 160 + i * 150, 520);
    if (p <= 0) return;
    // Each tile slides in from its own side.
    c.save();
    c.globalAlpha *= p;
    c.translate((i % 2 === 0 ? -1 : 1) * (1 - p) * 220, 0);
    k.panel(c, M, top, W - 2 * M, 250, 36);
    draw(clamp01((t - 320 - i * 150) / 1100), top + 152);
    k.line(c, label, W / 2, top + 214, {
      px: 34,
      weight: 700,
      color: k.DIM,
      align: "center",
    });
    c.restore();
  });
}

/** When a buy's price lands, in ms into its scene. */
const LAND_MS = 1650;

function playerScene(
  c: Ctx,
  a: Auction,
  head: string,
  player: Player,
  team: Team,
  price: number,
  t: number,
  clock: number,
  img: VideoImages,
  extra: string | null,
  top1: boolean,
): void {
  kicker(c, head, 420, head.startsWith("#") ? 54 : 42, t);
  // The burst turns behind the photo once the price lands.
  burst(
    c,
    W / 2,
    760,
    620,
    clamp01((t - LAND_MS) / 500),
    clock,
    top1 ? k.GOLD : team.color,
  );
  rise(c, inAt(t, 140, 520), () => {
    scaled(
      c,
      W / 2,
      760,
      0.82 + 0.18 * easeOutBack(clamp01((t - 140) / 560)),
      () => {
        c.save();
        c.shadowColor = k.rgba(team.color, 0.75);
        c.shadowBlur = 110;
        k.playerMark(c, player, img.players.get(player.id), W / 2, 760, 420);
        c.restore();
      },
    );
  });
  rise(c, inAt(t, 320), () => bigName(c, player.name, 1090, 96, 58));
  rise(c, inAt(t, 460), () =>
    teamRow(c, team, img.teams.get(team.id), W / 2, 1210, 78, 44, W - 2 * M),
  );
  // The price counts up, then lands: a small punch, a flash and the stamp.
  const punch = t > LAND_MS ? 1 + 0.12 * (1 - easeOut((t - LAND_MS) / 320)) : 1;
  rise(c, inAt(t, 600), () =>
    scaled(c, W / 2, 1400, punch, () =>
      countUp(c, a, price, clamp01((t - 650) / (LAND_MS - 650)), 1450, 160),
    ),
  );
  soldStamp(c, W / 2 + 300, 1290, t, LAND_MS + 60);
  if (extra)
    rise(c, inAt(t, LAND_MS + 200), () =>
      k.line(c, extra, W / 2, 1570, {
        px: 42,
        weight: 800,
        color: k.SOFT,
        align: "center",
        max: W - 2 * M,
      }),
    );
  if (top1) confetti(c, t, LAND_MS, [k.GOLD, "#ffffff", team.color, "#fde68a"]);
  flash(c, t, LAND_MS, top1 ? 0.42 : 0.26);
}

function war(
  c: Ctx,
  a: Auction,
  s: Extract<Scene, { kind: "war" }>,
  t: number,
  clock: number,
  img: VideoImages,
): void {
  kicker(c, "THE BIGGEST BIDDING WAR", 420, 42, t);
  burst(c, W / 2, 720, 560, clamp01((t - 400) / 700) * 0.7, clock, STAMP);
  rise(c, inAt(t, 140), () =>
    k.playerMark(c, s.player, img.players.get(s.player.id), W / 2, 720, 360),
  );
  rise(c, inAt(t, 300), () => bigName(c, s.player.name, 1020, 90, 56));
  // The bids tick up one by one, each with a small kick.
  const step = Math.max(60, 1100 / s.bids);
  const counted = Math.min(s.bids, Math.floor(Math.max(0, t - 450) / step) + 1);
  const kick =
    counted < s.bids ? 1 + 0.08 * (1 - clamp01(((t - 450) % step) / 120)) : 1;
  rise(c, inAt(t, 450), () =>
    scaled(c, W / 2, 1150, kick, () =>
      k.line(c, `${counted} bids`, W / 2, 1190, {
        px: 130,
        weight: 900,
        color: k.gold(c, 1190, 130),
        align: "center",
      }),
    ),
  );
  const shown = s.teams.slice(0, 6);
  const d = 104;
  const gap = 26;
  const left =
    W / 2 - (shown.length * d + (shown.length - 1) * gap) / 2 + d / 2;
  shown.forEach((tm, i) => {
    const p = clamp01((t - 1000 - i * 110) / 360);
    const x = left + i * (d + gap);
    if (p > 0)
      scaled(c, x, 1340, easeOutBack(p), () =>
        k.teamMark(c, tm, img.teams.get(tm.id), x, 1340, d),
      );
  });
  if (s.won)
    rise(c, inAt(t, 1900), () =>
      k.line(
        c,
        `Won by ${s.won!.team.name} for ${money(s.won!.price, a.settings.unit)}`,
        W / 2,
        1500,
        { px: 44, weight: 800, color: k.SOFT, align: "center", max: W - 2 * M },
      ),
    );
  flash(c, t, 1900, 0.18);
}

function spender(
  c: Ctx,
  a: Auction,
  s: Extract<Scene, { kind: "spender" }>,
  t: number,
  clock: number,
  img: VideoImages,
): void {
  kicker(c, "THE BIGGEST SPENDER", 420, 42, t);
  burst(c, W / 2, 760, 600, clamp01((t - 1500) / 500), clock, s.team.color);
  rise(c, inAt(t, 140, 520), () =>
    scaled(
      c,
      W / 2,
      760,
      0.82 + 0.18 * easeOutBack(clamp01((t - 140) / 560)),
      () =>
        k.teamMark(c, s.team, img.teams.get(s.team.id), W / 2, 760, 400, true),
    ),
  );
  rise(c, inAt(t, 320), () => bigName(c, s.team.name, 1090, 96, 58));
  rise(c, inAt(t, 480), () =>
    countUp(c, a, s.spent, clamp01((t - 520) / 1000), 1320, 156),
  );
  rise(c, inAt(t, 900), () =>
    k.line(
      c,
      `${s.players} ${s.players === 1 ? "player" : "players"}`,
      W / 2,
      1430,
      { px: 44, weight: 700, color: k.DIM, align: "center" },
    ),
  );
  flash(c, t, 1520, 0.18);
}

function squads(
  c: Ctx,
  a: Auction,
  s: Extract<Scene, { kind: "squads" }>,
  t: number,
  img: VideoImages,
): void {
  kicker(c, s.teams.length === 1 ? "THE SQUAD" : "THE SQUADS", 260, 38, t);
  const n = s.teams.length;
  const d = n === 1 ? 150 : 96;
  const rowH = n === 1 ? 92 : n === 2 ? 74 : 62;
  // Each card as tall as its players need; the cards together in the middle of the space under the heading.
  const heights = s.teams.map((x) => 40 + d + 30 + x.squad.length * rowH + 30);
  const gap = 34;
  const room = H - 330 - 200;
  const used = heights.reduce((sum, h) => sum + h, 0) + gap * (n - 1);
  let y0 = 330 + Math.max(0, (room - used) / 2);
  s.teams.forEach((x, i) => {
    const y = y0;
    const h = heights[i];
    y0 += h + gap;
    const p = inAt(t, 140 + i * 180, 520);
    if (p <= 0) return;
    // Each card slides in from the side, the next from the other.
    c.save();
    c.globalAlpha *= p;
    c.translate((i % 2 === 0 ? 1 : -1) * (1 - p) * 260, 0);
    k.panel(c, M, y, W - 2 * M, h, 36, true);
    c.save();
    c.shadowColor = k.rgba(x.team.color, 0.6);
    c.shadowBlur = 40;
    k.teamMark(
      c,
      x.team,
      img.teams.get(x.team.id),
      M + 40 + d / 2,
      y + 40 + d / 2,
      d,
    );
    c.restore();
    k.line(c, x.team.name, M + 70 + d, y + 40 + d * 0.46, {
      px: n === 1 ? 58 : 46,
      weight: 900,
      max: W - 2 * M - d - 110,
    });
    k.line(
      c,
      `${x.count} ${x.count === 1 ? "player" : "players"}  ·  spent ${money(x.spent, a.settings.unit)}`,
      M + 70 + d,
      y + 40 + d * 0.46 + (n === 1 ? 56 : 46),
      {
        px: n === 1 ? 34 : 30,
        weight: 700,
        color: k.DIM,
        max: W - 2 * M - d - 110,
      },
    );
    const rows = y + 70 + d;
    x.squad.forEach((pl, j) => {
      rise(
        c,
        inAt(t, 420 + i * 180 + j * 90),
        () => {
          const ry = rows + j * rowH + rowH * 0.62;
          const px = n === 1 ? 44 : n === 2 ? 38 : 34;
          const amount =
            pl.price != null ? money(pl.price, a.settings.unit) : "";
          c.font = k.font(px, 800);
          const aw = amount ? k.widthOf(c, amount, px, 800) + 30 : 0;
          k.line(c, pl.name, M + 40, ry, {
            px,
            weight: 700,
            color: k.SOFT,
            max: W - 2 * M - 80 - aw,
          });
          if (amount) k.drawMoney(c, amount, W - M - 40, ry, px, { max: 360 });
        },
        24,
      );
    });
    c.restore();
  });
}

function outro(
  c: Ctx,
  a: Auction,
  s: Extract<Scene, { kind: "outro" }>,
  t: number,
  clock: number,
): void {
  burst(c, W / 2, 900, 700, clamp01(t / 900) * 0.6, clock, k.GOLD);
  kicker(c, s.done ? "EVERY SQUAD, EVERY PRICE" : "FOLLOW IT LIVE", 740, 38, t);
  rise(c, inAt(t, 160), () => bigName(c, a.name, 880, 96, 58));
  rise(c, inAt(t, 380), () => {
    k.panel(c, M, 1030, W - 2 * M, 130, 65, true);
    k.line(c, posterAddress(a.code), W / 2, 1112, {
      px: 48,
      weight: 800,
      color: k.gold(c, 1112, 48),
      align: "center",
      max: W - 2 * M - 80,
    });
  });
  rise(c, inAt(t, 620), () => {
    const lead = "Run your own auction on ";
    c.font = k.font(42, 500);
    const made = k.widthOf(c, lead, 42, 500);
    const brand = k.widthOf(c, "TapTurf", 42, 800);
    const left = W / 2 - (made + brand) / 2;
    k.line(c, lead, left, 1260, { px: 42, weight: 500, color: k.DIM });
    k.line(c, "TapTurf", left + made, 1260, { px: 42, weight: 800 });
  });
}

/** The stage's colour for a scene: its team's, else the first team's, else gold. */
function colorOf(a: Auction, s: Scene): string {
  if (s.kind === "top" || s.kind === "steal" || s.kind === "spender")
    return s.team.color;
  if (s.kind === "war") return s.won?.team.color ?? s.teams[0]?.color ?? k.GOLD;
  if (s.kind === "squads") return s.teams[0]?.team.color ?? k.GOLD;
  return a.teams[0]?.color ?? k.GOLD;
}

/** Draws the video at `ms` from its start, on a canvas of any size (scaled to fit 1080 x 1920). */
export function drawVideoFrame(
  c: Ctx,
  canvasW: number,
  canvasH: number,
  a: Auction,
  scenes: readonly Scene[],
  ms: number,
  img: VideoImages,
): void {
  const at = sceneAt(scenes, ms);
  if (!at) return;
  const s = at.scene;
  const t = at.at;
  c.setTransform(canvasW / W, 0, 0, canvasH / H, 0, 0);
  c.globalAlpha = 1;
  c.shadowBlur = 0;
  c.shadowColor = "transparent";
  stage(c, colorOf(a, s), ms);
  c.save();
  // A slow push into every scene; at its end it fades and lifts away, so one runs into the next.
  const out = clamp01((s.ms - t) / 260);
  c.globalAlpha = out;
  const push = 1.06 - 0.06 * easeOut(t / Math.max(1, s.ms));
  c.translate(W / 2, H / 2);
  c.scale(push, push);
  c.translate(-W / 2, -H / 2 - (1 - out) * 40);
  if (s.kind === "intro") intro(c, a, s);
  else if (s.kind === "numbers") numbers(c, a, s, t);
  else if (s.kind === "top")
    playerScene(
      c,
      a,
      `#${s.rank} BUY`,
      s.player,
      s.team,
      s.price,
      t,
      ms,
      img,
      s.times ? `${s.times}x the base price` : null,
      s.rank === 1,
    );
  else if (s.kind === "steal")
    playerScene(
      c,
      a,
      "THE STEAL",
      s.player,
      s.team,
      s.price,
      t,
      ms,
      img,
      "Bought at the base price",
      false,
    );
  else if (s.kind === "war") war(c, a, s, t, ms, img);
  else if (s.kind === "spender") spender(c, a, s, t, ms, img);
  else if (s.kind === "squads") squads(c, a, s, t, img);
  else outro(c, a, s, t, ms);
  c.restore();
  watermark(c);
}

/** The moment the sheet's still shows: the night's top buy once it has landed (or the title). */
export function previewMs(scenes: readonly Scene[]): number {
  let start = 0;
  for (const s of scenes) {
    if (s.kind === "top" && s.rank === 1)
      return start + Math.min(s.ms - 300, LAND_MS + 700);
    start += s.ms;
  }
  return 0;
}
