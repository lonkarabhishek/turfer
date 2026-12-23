import { money } from "@/lib/auction/rules";
import { minutesWords } from "@/lib/auction/highlights";
import type { Scene } from "@/lib/auction/video";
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
 * Drawn in a 1080 x 1920 space scaled to the canvas, so every size here is a poster's size. Motion is plain: each
 * line rises into place and fades in, amounts count up, and each scene fades out at its end. The TapTurf mark sits
 * small and faint in the lower corner of every frame (the site owner, 22 Dec 2026: "add the TapTurf watermark on the
 * video, but keep it subtle so it isn't distracting"). Touches nothing but the canvas: no state, no network.
 */

const W = 1080;
const H = 1920;
const M = 80;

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

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (v: number) => 1 - Math.pow(1 - clamp01(v), 3);
/** How far a piece that starts `delay` ms into the scene has come in, 0 to 1. */
const inAt = (t: number, delay: number, ms = 420) => easeOut((t - delay) / ms);

/** Draws `draw` risen into place and faded in by `p` (0 to 1). */
function rise(c: Ctx, p: number, draw: () => void): void {
  if (p <= 0) return;
  c.save();
  c.globalAlpha *= p;
  c.translate(0, (1 - p) * 46);
  draw();
  c.restore();
}

/** The dark stage: a glow in `color` from above, a second low glow, two beams. */
function stage(c: Ctx, color: string): void {
  c.fillStyle = "#05070f";
  c.fillRect(0, 0, W, H);
  k.glow(c, W * 0.5, -160, 1250, color, 0.5);
  k.glow(c, W * 1.05, H * 0.84, 760, color, 0.2);
  k.glow(c, -60, H * 0.6, 640, k.GOLD, 0.06);
  k.beam(c, W * 0.16, 0.3);
  k.beam(c, W * 0.84, -0.3);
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

/** A heading in spaced gold capitals, centred. */
function kicker(c: Ctx, text: string, y: number, px = 34): void {
  k.spaced(c, text, W / 2, y, px, px * 0.28, k.gold(c, y, px), "center");
}

/** A name, centred, on one or two lines; answers the y under it. */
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

/** An amount counted up from 0 to n by the time p reaches 1, centred, gold. */
function countUp(
  c: Ctx,
  a: Auction,
  n: number,
  p: number,
  y: number,
  px: number,
): void {
  const v = Math.round(n * easeOut(p));
  const text = money(v, a.settings.unit);
  c.font = k.font(px, 800);
  const w = k.widthOf(c, text, px, 800);
  k.drawMoney(c, text, W / 2 + Math.min(w, W - 2 * M) / 2, y, px, {
    max: W - 2 * M,
  });
}

function intro(
  c: Ctx,
  a: Auction,
  s: Extract<Scene, { kind: "intro" }>,
  t: number,
): void {
  rise(c, inAt(t, 0), () =>
    kicker(c, s.done ? "AUCTION HIGHLIGHTS" : "HIGHLIGHTS SO FAR", 760),
  );
  rise(c, inAt(t, 160), () => bigName(c, a.name, 900, 104, 64));
  const sold = a.players.filter((p) => p.status === "sold").length;
  rise(c, inAt(t, 420), () =>
    k.line(
      c,
      `${a.teams.length} teams  ·  ${sold} ${sold === 1 ? "player" : "players"} sold`,
      W / 2,
      1130,
      { px: 40, weight: 700, color: k.DIM, align: "center", max: W - 2 * M },
    ),
  );
}

function numbers(
  c: Ctx,
  a: Auction,
  s: Extract<Scene, { kind: "numbers" }>,
  t: number,
): void {
  rise(c, inAt(t, 0), () => kicker(c, "THE AUCTION IN NUMBERS", 430));
  const tiles: [string, (p: number, y: number) => void][] = [
    [
      "Players sold",
      (p, y) =>
        k.line(c, String(Math.round((s.sold + s.pre) * easeOut(p))), W / 2, y, {
          px: 120,
          weight: 900,
          color: k.gold(c, y, 120),
          align: "center",
        }),
    ],
    ["Spent in all", (p, y) => countUp(c, a, s.spent, p, y, 120)],
  ];
  if (s.bids != null)
    tiles.push([
      "Bids",
      (p, y) =>
        k.line(c, String(Math.round(s.bids! * easeOut(p))), W / 2, y, {
          px: 120,
          weight: 900,
          color: k.gold(c, y, 120),
          align: "center",
        }),
    ]);
  // Under a minute is no time worth saying (a made-up test, or a clock that never ran).
  if (s.minutes != null && s.minutes >= 1)
    tiles.push([
      "Time on the clock",
      (_p, y) =>
        k.line(c, minutesWords(s.minutes!), W / 2, y, {
          px: 104,
          weight: 900,
          color: k.gold(c, y, 104),
          align: "center",
        }),
    ]);
  tiles.forEach(([label, draw], i) => {
    const top = 540 + i * 300;
    const p = inAt(t, 180 + i * 160);
    rise(c, p, () => {
      k.panel(c, M, top, W - 2 * M, 250, 36);
      draw(clamp01((t - 300 - i * 160) / 900), top + 150);
      k.line(c, label, W / 2, top + 212, {
        px: 34,
        weight: 700,
        color: k.DIM,
        align: "center",
      });
    });
  });
}

function playerScene(
  c: Ctx,
  a: Auction,
  head: string,
  player: Player,
  team: Team,
  price: number,
  t: number,
  img: VideoImages,
  extra: string | null,
): void {
  rise(c, inAt(t, 0), () => kicker(c, head, 420, 40));
  rise(c, inAt(t, 150), () => {
    c.save();
    c.shadowColor = k.rgba(team.color, 0.7);
    c.shadowBlur = 90;
    k.playerMark(c, player, img.players.get(player.id), W / 2, 760, 400);
    c.restore();
  });
  rise(c, inAt(t, 320), () => bigName(c, player.name, 1080, 92, 58));
  rise(c, inAt(t, 460), () =>
    teamRow(c, team, img.teams.get(team.id), W / 2, 1200, 76, 42, W - 2 * M),
  );
  rise(c, inAt(t, 600), () =>
    countUp(c, a, price, clamp01((t - 700) / 900), 1430, 150),
  );
  if (extra)
    rise(c, inAt(t, 1500), () =>
      k.line(c, extra, W / 2, 1540, {
        px: 40,
        weight: 800,
        color: k.SOFT,
        align: "center",
        max: W - 2 * M,
      }),
    );
}

function war(
  c: Ctx,
  a: Auction,
  s: Extract<Scene, { kind: "war" }>,
  t: number,
  img: VideoImages,
): void {
  rise(c, inAt(t, 0), () => kicker(c, "THE BIGGEST BIDDING WAR", 420, 40));
  rise(c, inAt(t, 150), () =>
    k.playerMark(c, s.player, img.players.get(s.player.id), W / 2, 720, 340),
  );
  rise(c, inAt(t, 300), () => bigName(c, s.player.name, 1010, 88, 56));
  rise(c, inAt(t, 450), () =>
    k.line(
      c,
      `${Math.round(s.bids * easeOut((t - 450) / 900))} bids`,
      W / 2,
      1180,
      { px: 120, weight: 900, color: k.gold(c, 1180, 120), align: "center" },
    ),
  );
  const shown = s.teams.slice(0, 6);
  const d = 96;
  const gap = 24;
  const left =
    W / 2 - (shown.length * d + (shown.length - 1) * gap) / 2 + d / 2;
  shown.forEach((tm, i) =>
    rise(c, inAt(t, 900 + i * 110), () =>
      k.teamMark(c, tm, img.teams.get(tm.id), left + i * (d + gap), 1320, d),
    ),
  );
  if (s.won)
    rise(c, inAt(t, 1700), () =>
      k.line(
        c,
        `Won by ${s.won!.team.name} for ${money(s.won!.price, a.settings.unit)}`,
        W / 2,
        1480,
        { px: 42, weight: 800, color: k.SOFT, align: "center", max: W - 2 * M },
      ),
    );
}

function spender(
  c: Ctx,
  a: Auction,
  s: Extract<Scene, { kind: "spender" }>,
  t: number,
  img: VideoImages,
): void {
  rise(c, inAt(t, 0), () => kicker(c, "THE BIGGEST SPENDER", 420, 40));
  rise(c, inAt(t, 150), () =>
    k.teamMark(c, s.team, img.teams.get(s.team.id), W / 2, 760, 380, true),
  );
  rise(c, inAt(t, 320), () => bigName(c, s.team.name, 1080, 92, 58));
  rise(c, inAt(t, 480), () =>
    countUp(c, a, s.spent, clamp01((t - 560) / 900), 1300, 150),
  );
  rise(c, inAt(t, 900), () =>
    k.line(
      c,
      `${s.players} ${s.players === 1 ? "player" : "players"}`,
      W / 2,
      1410,
      { px: 42, weight: 700, color: k.DIM, align: "center" },
    ),
  );
}

function squads(
  c: Ctx,
  a: Auction,
  s: Extract<Scene, { kind: "squads" }>,
  t: number,
  img: VideoImages,
): void {
  rise(c, inAt(t, 0), () =>
    kicker(c, s.teams.length === 1 ? "THE SQUAD" : "THE SQUADS", 260, 36),
  );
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
    const each = heights[i] + 30;
    y0 += heights[i] + gap;
    rise(c, inAt(t, 140 + i * 180), () => {
      k.panel(c, M, y, W - 2 * M, each - 30, 36, true);
      k.teamMark(
        c,
        x.team,
        img.teams.get(x.team.id),
        M + 40 + d / 2,
        y + 40 + d / 2,
        d,
      );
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
      x.squad.forEach((p, j) => {
        rise(c, inAt(t, 420 + i * 180 + j * 90), () => {
          const ry = rows + j * rowH + rowH * 0.62;
          const px = n === 1 ? 44 : n === 2 ? 38 : 34;
          const amount = p.price != null ? money(p.price, a.settings.unit) : "";
          c.font = k.font(px, 800);
          const aw = amount ? k.widthOf(c, amount, px, 800) + 30 : 0;
          k.line(c, p.name, M + 40, ry, {
            px,
            weight: 700,
            color: k.SOFT,
            max: W - 2 * M - 80 - aw,
          });
          if (amount) k.drawMoney(c, amount, W - M - 40, ry, px, { max: 360 });
        });
      });
    });
  });
}

function outro(
  c: Ctx,
  a: Auction,
  s: Extract<Scene, { kind: "outro" }>,
  t: number,
): void {
  rise(c, inAt(t, 0), () =>
    kicker(c, s.done ? "EVERY SQUAD, EVERY PRICE" : "FOLLOW IT LIVE", 760),
  );
  rise(c, inAt(t, 160), () => bigName(c, a.name, 900, 92, 58));
  rise(c, inAt(t, 360), () =>
    k.line(c, posterAddress(a.code), W / 2, 1110, {
      px: 46,
      weight: 800,
      color: k.gold(c, 1110, 46),
      align: "center",
      max: W - 2 * M,
    }),
  );
  rise(c, inAt(t, 560), () => {
    c.font = k.font(40, 500);
    const made = k.widthOf(c, "Made on ", 40, 500);
    const brand = k.widthOf(c, "TapTurf", 40, 800);
    const left = W / 2 - (made + brand) / 2;
    k.line(c, "Made on ", left, 1250, { px: 40, weight: 500, color: k.DIM });
    k.line(c, "TapTurf", left + made, 1250, { px: 40, weight: 800 });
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

/** Draws scene `s` at `t` ms into it, on a canvas of any size (it is scaled to fit 1080 x 1920). */
export function drawVideoFrame(
  c: Ctx,
  canvasW: number,
  canvasH: number,
  a: Auction,
  s: Scene,
  t: number,
  img: VideoImages,
): void {
  c.setTransform(canvasW / W, 0, 0, canvasH / H, 0, 0);
  c.globalAlpha = 1;
  c.shadowBlur = 0;
  c.shadowColor = "transparent";
  stage(c, colorOf(a, s));
  // Every scene fades out over its last 240 ms, so one runs into the next.
  c.save();
  c.globalAlpha = clamp01((s.ms - t) / 240);
  // The title card is whole from the first frame: it is the picture a chat shows for the video before it plays.
  if (s.kind === "intro") intro(c, a, s, t + 900);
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
      img,
      s.times ? `${s.times}x the base price` : null,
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
      img,
      "Bought at the base price",
    );
  else if (s.kind === "war") war(c, a, s, t, img);
  else if (s.kind === "spender") spender(c, a, s, t, img);
  else if (s.kind === "squads") squads(c, a, s, t, img);
  else outro(c, a, s, t);
  c.restore();
  watermark(c);
}
