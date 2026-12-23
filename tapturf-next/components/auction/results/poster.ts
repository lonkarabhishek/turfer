import { PRESELECTED, money, squadOf, teamMoney, topBuys, totals } from "@/lib/auction/rules";
import { ROLE_LABEL, ROLE_SHORT, type Auction, type Player, type Role, type Team } from "@/lib/auction/types";
import { imageUrl } from "../api";
import { initials, inkOn } from "../ui";

/**
 * The auction's posters, drawn on a canvas in the browser: one team's
 * squad, and every team side by side. They are what goes on WhatsApp and
 * Instagram after the hammer, so they are a portrait 1080 x 1350 and say
 * only what the page says (every number through lib/auction/rules.ts).
 * The drawing takes the auction, a team and pictures already loaded, and
 * touches nothing else: no state, no network, no font fetched (the
 * device's own font). Pictures come from the auction's own image route
 * (same origin), so the canvas can always be saved.
 */

export const POSTER_W = 1080;
export const POSTER_H = 1350;

/** A picture ready to draw. */
export type Pic = HTMLImageElement;
/** Loaded pictures by id: teams' logos and players' photos. A missing one is drawn as letters. */
export type PosterImages = { teams: Map<number, Pic>; players: Map<number, Pic> };
export const NO_IMAGES: PosterImages = { teams: new Map(), players: new Map() };

const W = POSTER_W;
const H = POSTER_H;
const M = 64;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const INK = "#f8fafc";
const DIM = "#94a3b8";
const SOFT = "rgba(248, 250, 252, 0.82)";
const GOLD = "#f5c451";
/** The tag on a player a team had before the bidding (lib/auction/rules.ts PRESELECTED). */
const PRE_TAG = PRESELECTED.toUpperCase();
const ROLE_TINT: Record<Role, string> = { bat: "#38bdf8", bowl: "#f472b6", all: "#a3e635", wk: "#fbbf24" };

type Ctx = CanvasRenderingContext2D;
type Align = "left" | "right" | "center";

/* ------------------------------------------------------------------ */
/* What the posters say                                                */
/* ------------------------------------------------------------------ */

/** A team's dearest player, picked exactly as the Summary report picks it (lib/auction/report.ts summaryRows). */
export function dearestOf(a: Pick<Auction, "players">, team: number): Player | null {
  return squadOf(a, team).sort((x, y) => (y.price ?? 0) - (x.price ?? 0))[0] ?? null;
}

/** "nashik-premier-league-2027-nashik-titans-squad.png" */
export function posterFileName(a: Pick<Auction, "name">, team: Pick<Team, "name"> | null): string {
  const slug = (s: string, max: number) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, max)
      .replace(/-+$/, "");
  const base = slug(a.name, 40) || "tapturf-auction";
  return team ? `${base}-${slug(team.name, 30) || "team"}-squad.png` : `${base}-teams.png`;
}

/** The address written at the foot of a poster (text, not a link). */
export const posterAddress = (code: string) => `tapturf.in/auction/${code}`;

/* ------------------------------------------------------------------ */
/* Pictures                                                            */
/* ------------------------------------------------------------------ */

const kept = new Map<string, Promise<Pic | null>>();

/** One picture, or null when it fails or takes too long. A loaded one is kept for the next poster. */
function loadPic(url: string, timeoutMs: number): Promise<Pic | null> {
  const had = kept.get(url);
  if (had) return had;
  const p = new Promise<Pic | null>((resolve) => {
    const img = new Image();
    let over = false;
    const end = (v: Pic | null) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      if (!v) kept.delete(url);
      resolve(v);
    };
    const timer = setTimeout(() => end(null), timeoutMs);
    img.decoding = "async";
    img.onload = () => end(img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null);
    img.onerror = () => end(null);
    img.src = url;
  });
  kept.set(url, p);
  return p;
}

/**
 * The pictures a poster draws: for a team's poster its logo and its
 * players' photos, for the all-teams poster every logo and the dearest
 * buy's photo. Always answers (never throws); whatever did not load in
 * time is simply not in the maps.
 */
export async function loadPosterImages(a: Auction, team: Team | null, timeoutMs = 6000): Promise<PosterImages> {
  const out: PosterImages = { teams: new Map(), players: new Map() };
  if (typeof Image === "undefined") return out;
  const jobs: Promise<void>[] = [];
  const want = (kind: "p" | "t", id: number, v: number) => {
    if (v <= 0) return;
    jobs.push(
      loadPic(imageUrl(a.code, kind, id, v), timeoutMs).then((pic) => {
        if (pic) (kind === "t" ? out.teams : out.players).set(id, pic);
      }),
    );
  };
  if (team) {
    want("t", team.id, team.logo);
    for (const p of squadOf(a, team.id)) want("p", p.id, p.photo);
  } else {
    for (const t of a.teams) want("t", t.id, t.logo);
    const top = topBuys(a, 1)[0];
    if (top) want("p", top.id, top.photo);
  }
  await Promise.all(jobs);
  return out;
}

/* ------------------------------------------------------------------ */
/* Drawing tools                                                       */
/* ------------------------------------------------------------------ */

const font = (px: number, weight: number) => `${weight} ${Math.round(px * 10) / 10}px ${FONT}`;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function rgba(hex: string, alpha: number): string {
  const n = /^#[0-9a-fA-F]{6}$/.test(hex) ? parseInt(hex.slice(1), 16) : 0xf5c451;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function widthOf(c: Ctx, text: string, px: number, weight: number): number {
  c.font = font(px, weight);
  return c.measureText(text).width;
}

/** The largest size from px down to min at which the text is no wider than max. */
function fitPx(c: Ctx, text: string, max: number, px: number, min: number, weight: number): number {
  let s = px;
  while (s > min && widthOf(c, text, s, weight) > max) s = Math.max(min, s - Math.max(0.5, s * 0.03));
  return s;
}

/** The text cut to max with an ellipsis: the last resort, after the font has been made as small as it may go. */
function cut(c: Ctx, text: string, max: number, px: number, weight: number): string {
  if (widthOf(c, text, px, weight) <= max) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && widthOf(c, `${chars.join("").trimEnd()}…`, px, weight) > max) chars.pop();
  return `${chars.join("").trimEnd()}…`;
}

type TextOpts = { px: number; weight?: number; color?: string | CanvasGradient; align?: Align; max?: number; min?: number; baseline?: CanvasTextBaseline };

/** One line of text, made smaller until it fits `max` (down to `min`), then cut. Answers its width and size. */
function line(c: Ctx, text: string, x: number, y: number, o: TextOpts): { w: number; px: number } {
  const weight = o.weight ?? 700;
  let px = o.px;
  let s = text;
  if (o.max !== undefined) {
    px = fitPx(c, text, o.max, o.px, o.min ?? o.px * 0.6, weight);
    s = cut(c, text, o.max, px, weight);
  }
  c.font = font(px, weight);
  c.textAlign = o.align ?? "left";
  c.textBaseline = o.baseline ?? "alphabetic";
  c.fillStyle = o.color ?? INK;
  c.fillText(s, x, y);
  return { w: c.measureText(s).width, px };
}

/** Capitals set wide, drawn letter by letter (canvas letter-spacing is not everywhere yet). Answers the width. */
function spaced(c: Ctx, text: string, x: number, y: number, px: number, gap: number, color: string | CanvasGradient, align: Align = "left", weight = 800): number {
  c.font = font(px, weight);
  const chars = Array.from(text.toUpperCase());
  const widths = chars.map((ch) => c.measureText(ch).width);
  const total = widths.reduce((s, w) => s + w, 0) + gap * (chars.length - 1);
  let at = align === "left" ? x : align === "right" ? x - total : x - total / 2;
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.fillStyle = color;
  chars.forEach((ch, i) => {
    c.fillText(ch, at, y);
    at += widths[i] + gap;
  });
  return total;
}

/** The stage's gold, top to bottom over a line of text whose baseline is y. */
function gold(c: Ctx, y: number, px: number): CanvasGradient {
  const g = c.createLinearGradient(0, y - px * 0.82, 0, y + px * 0.12);
  g.addColorStop(0, "#fff1c2");
  g.addColorStop(0.45, GOLD);
  g.addColorStop(1, "#d39a2c");
  return g;
}

function box(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

/** A card on the stage: the page's .auction-panel. */
function panel(c: Ctx, x: number, y: number, w: number, h: number, r: number, strong = false): void {
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, `rgba(255, 255, 255, ${strong ? 0.11 : 0.075})`);
  g.addColorStop(1, `rgba(255, 255, 255, ${strong ? 0.045 : 0.03})`);
  box(c, x, y, w, h, r);
  c.fillStyle = g;
  c.fill();
  c.lineWidth = 1.5;
  c.strokeStyle = "rgba(255, 255, 255, 0.11)";
  c.stroke();
}

function glow(c: Ctx, x: number, y: number, r: number, hex: string, alpha: number): void {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(hex, alpha));
  g.addColorStop(0.55, rgba(hex, alpha * 0.32));
  g.addColorStop(1, rgba(hex, 0));
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function beam(c: Ctx, x: number, angle: number): void {
  c.save();
  c.translate(x, -80);
  c.rotate(angle);
  const g = c.createLinearGradient(0, 0, 0, 1150);
  g.addColorStop(0, "rgba(255, 255, 255, 0.085)");
  g.addColorStop(1, "rgba(255, 255, 255, 0)");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-26, 0);
  c.lineTo(26, 0);
  c.lineTo(230, 1150);
  c.lineTo(-230, 1150);
  c.closePath();
  c.fill();
  c.restore();
}

/** The dark stage: a soft glow in `color` from above, two beams, and a bar of `bar` colours along the top. */
function backdrop(c: Ctx, color: string, bar: string[]): void {
  c.fillStyle = "#05070f";
  c.fillRect(0, 0, W, H);
  glow(c, W * 0.5, -120, 1050, color, 0.5);
  glow(c, W * 1.05, H * 0.86, 640, color, 0.2);
  glow(c, -60, H * 0.62, 560, GOLD, 0.06);
  beam(c, W * 0.16, 0.3);
  beam(c, W * 0.84, -0.3);
  // The foot fades to the stage's own dark, so the last lines always read.
  const foot = c.createLinearGradient(0, H - 300, 0, H);
  foot.addColorStop(0, "rgba(5, 7, 15, 0)");
  foot.addColorStop(1, "rgba(5, 7, 15, 0.72)");
  c.fillStyle = foot;
  c.fillRect(0, H - 300, W, 300);
  const each = W / Math.max(1, bar.length);
  bar.forEach((b, i) => {
    c.fillStyle = b;
    c.fillRect(Math.floor(i * each), 0, Math.ceil(each) + 1, 14);
  });
  const shade = c.createLinearGradient(0, 0, 0, 14);
  shade.addColorStop(0, "rgba(255, 255, 255, 0.28)");
  shade.addColorStop(1, "rgba(0, 0, 0, 0.18)");
  c.fillStyle = shade;
  c.fillRect(0, 0, W, 14);
}

/** A picture cut to a circle, filling it (the middle of the picture kept). */
function roundPic(c: Ctx, pic: Pic, cx: number, cy: number, d: number): void {
  const side = Math.min(pic.naturalWidth, pic.naturalHeight);
  c.save();
  c.beginPath();
  c.arc(cx, cy, d / 2, 0, Math.PI * 2);
  c.closePath();
  c.clip();
  c.fillStyle = "#0f172a";
  c.fillRect(cx - d / 2, cy - d / 2, d, d);
  c.drawImage(pic, (pic.naturalWidth - side) / 2, (pic.naturalHeight - side) / 2, side, side, cx - d / 2, cy - d / 2, d, d);
  c.restore();
}

/** A team's mark: its logo, else its colour with its letters. `lit` adds the glow behind the large one. */
function teamMark(c: Ctx, team: Team, pic: Pic | undefined, cx: number, cy: number, d: number, lit = false): void {
  if (lit) {
    c.save();
    c.shadowColor = rgba(team.color, 0.75);
    c.shadowBlur = d * 0.42;
    c.fillStyle = team.color;
    c.beginPath();
    c.arc(cx, cy, d / 2 - 2, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  let drawn = false;
  if (pic) {
    try {
      roundPic(c, pic, cx, cy, d);
      drawn = true;
    } catch {
      /* a picture that can't be drawn: its letters instead */
    }
  }
  if (!drawn) {
    c.fillStyle = team.color;
    c.beginPath();
    c.arc(cx, cy, d / 2, 0, Math.PI * 2);
    c.fill();
    const shine = c.createLinearGradient(0, cy - d / 2, 0, cy + d / 2);
    shine.addColorStop(0, "rgba(255, 255, 255, 0.26)");
    shine.addColorStop(0.55, "rgba(255, 255, 255, 0)");
    shine.addColorStop(1, "rgba(0, 0, 0, 0.2)");
    c.fillStyle = shine;
    c.beginPath();
    c.arc(cx, cy, d / 2, 0, Math.PI * 2);
    c.fill();
    line(c, initials(team.name, team.short), cx, cy + d * 0.02, { px: d * 0.4, weight: 900, color: inkOn(team.color), align: "center", baseline: "middle", max: d * 0.74, min: d * 0.16 });
  }
  c.lineWidth = Math.max(1.5, d * 0.03);
  c.strokeStyle = "rgba(255, 255, 255, 0.9)";
  c.beginPath();
  c.arc(cx, cy, d / 2 - c.lineWidth / 2, 0, Math.PI * 2);
  c.stroke();
}

/** A player's photo in a circle, else their letters. */
function playerMark(c: Ctx, player: Player, pic: Pic | undefined, cx: number, cy: number, d: number): void {
  let drawn = false;
  if (pic) {
    try {
      roundPic(c, pic, cx, cy, d);
      drawn = true;
    } catch {
      /* letters instead */
    }
  }
  if (!drawn) {
    const g = c.createLinearGradient(cx - d / 2, cy - d / 2, cx + d / 2, cy + d / 2);
    g.addColorStop(0, "#3b4a63");
    g.addColorStop(1, "#111a2e");
    c.fillStyle = g;
    c.beginPath();
    c.arc(cx, cy, d / 2, 0, Math.PI * 2);
    c.fill();
    line(c, initials(player.name), cx, cy + d * 0.02, { px: d * 0.38, weight: 800, color: "#e2e8f0", align: "center", baseline: "middle", max: d * 0.74, min: d * 0.16 });
  }
  c.lineWidth = Math.max(1, d * 0.03);
  c.strokeStyle = "rgba(255, 255, 255, 0.22)";
  c.beginPath();
  c.arc(cx, cy, d / 2 - c.lineWidth / 2, 0, Math.PI * 2);
  c.stroke();
}

/** An amount's parts as the stage sets them: "₹" small before, the number, "pts" small after. */
function moneyParts(text: string): { pre: string; main: string; post: string } {
  const m = /^(₹)?(.*?)( pts)?$/.exec(text);
  return m ? { pre: m[1] ?? "", main: m[2] ?? text, post: m[3] ? "pts" : "" } : { pre: "", main: text, post: "" };
}

function moneyWidth(c: Ctx, text: string, px: number): number {
  const p = moneyParts(text);
  return (p.pre ? widthOf(c, p.pre, px * 0.7, 800) + px * 0.04 : 0) + widthOf(c, p.main, px, 800) + (p.post ? px * 0.18 + widthOf(c, p.post, px * 0.52, 700) : 0);
}

/** An amount, ending at x (or starting there), its baseline at y. Gold unless told otherwise. Answers the width. */
function drawMoney(c: Ctx, text: string, x: number, y: number, px: number, o: { align?: "left" | "right"; color?: string; max?: number } = {}): number {
  let size = px;
  if (o.max !== undefined) while (size > px * 0.55 && moneyWidth(c, text, size) > o.max) size -= Math.max(0.5, size * 0.03);
  const p = moneyParts(text);
  const total = moneyWidth(c, text, size);
  const fill = o.color ?? gold(c, y, size);
  let at = o.align === "left" ? x : x - total;
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  if (p.pre) {
    c.font = font(size * 0.7, 800);
    c.fillStyle = fill;
    c.fillText(p.pre, at, y - size * 0.04);
    at += c.measureText(p.pre).width + size * 0.04;
  }
  c.font = font(size, 800);
  c.fillStyle = fill;
  c.fillText(p.main, at, y);
  at += c.measureText(p.main).width;
  if (p.post) {
    c.font = font(size * 0.52, 700);
    c.fillStyle = o.color ?? "#e2b455";
    c.fillText(p.post, at + size * 0.18, y);
  }
  return total;
}

/** A name on one line if it fits at `min` or more, else on two lines broken at the space nearest the middle. */
function nameLines(c: Ctx, text: string, max: number, px: number, min: number, weight: number): { lines: string[]; px: number } {
  const one = fitPx(c, text, max, px, min, weight);
  if (widthOf(c, text, one, weight) <= max) return { lines: [text], px: one };
  const words = text.trim().split(/\s+/);
  if (words.length < 2) return { lines: [cut(c, text, max, min, weight)], px: min };
  let best = 1;
  let bestGap = Infinity;
  for (let i = 1; i < words.length; i++) {
    const gap = Math.abs(words.slice(0, i).join(" ").length - words.slice(i).join(" ").length);
    if (gap < bestGap) {
      bestGap = gap;
      best = i;
    }
  }
  const parts = [words.slice(0, best).join(" "), words.slice(best).join(" ")];
  const two = Math.min(...parts.map((p) => fitPx(c, p, max, Math.min(px, min * 1.12), min * 0.62, weight)));
  return { lines: parts.map((p) => cut(c, p, max, two, weight)), px: two };
}

/** "Made on TapTurf" and the auction's address, the last line of every poster. */
function footLine(c: Ctx, code: string, rule: boolean): void {
  const y = H - 50;
  if (rule) {
    c.fillStyle = "rgba(255, 255, 255, 0.12)";
    c.fillRect(M, y - 52, W - 2 * M, 1.5);
  }
  const a = line(c, "Made on ", M, y, { px: 27, weight: 500, color: DIM });
  line(c, "TapTurf", M + a.w, y, { px: 27, weight: 800, color: INK });
  line(c, posterAddress(code), W - M, y, { px: 27, weight: 600, color: SOFT, align: "right", max: W - 2 * M - 300 });
}

function start(canvas: HTMLCanvasElement): Ctx | null {
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) return null;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, W, H);
  c.globalAlpha = 1;
  c.shadowBlur = 0;
  c.shadowColor = "transparent";
  return c;
}

/** A small outlined tag: "PRE-SELECTED". Answers its width. */
function tag(c: Ctx, text: string, x: number, yMid: number, px: number): number {
  const padX = px * 0.5;
  const w = widthOf(c, text, px, 800) + px * 0.08 * (text.length - 1) + padX * 2;
  const h = px * 1.55;
  box(c, x, yMid - h / 2, w, h, h / 2);
  c.fillStyle = "rgba(245, 196, 81, 0.14)";
  c.fill();
  c.lineWidth = 1.25;
  c.strokeStyle = "rgba(245, 196, 81, 0.55)";
  c.stroke();
  c.textBaseline = "middle";
  spacedMid(c, text, x + padX, yMid + px * 0.04, px, px * 0.08, "#f7d37c");
  return w;
}

function spacedMid(c: Ctx, text: string, x: number, yMid: number, px: number, gap: number, color: string): void {
  c.font = font(px, 800);
  c.textAlign = "left";
  c.textBaseline = "middle";
  c.fillStyle = color;
  let at = x;
  for (const ch of Array.from(text)) {
    c.fillText(ch, at, yMid);
    at += c.measureText(ch).width + gap;
  }
}

/* ------------------------------------------------------------------ */
/* One team's squad                                                    */
/* ------------------------------------------------------------------ */

/**
 * The squad poster: the team's mark and name, its owner, every player with
 * a number, role and price (kept ones marked), then players, spent and
 * left. One column up to 8 players, two from 9, rows and letters made
 * smaller as the squad grows (40 players still fit). False when the
 * canvas can't be drawn on.
 */
export function drawSquadPoster(canvas: HTMLCanvasElement, a: Auction, team: Team, images: PosterImages = NO_IMAGES): boolean {
  try {
    const c = start(canvas);
    if (!c) return false;
    const unit = a.settings.unit;
    const squad = squadOf(a, team.id);
    const m = teamMoney(team, a.players, a.settings);
    backdrop(c, team.color, [team.color]);

    // The label and the auction's name.
    const labelW = spaced(c, "Squad", M, 104, 38, 13, gold(c, 104, 38), "left", 900);
    line(c, a.name, W - M, 102, { px: 30, weight: 600, color: SOFT, align: "right", max: W - 2 * M - labelW - 48, min: 17 });
    const rule = c.createLinearGradient(M, 0, W - M, 0);
    rule.addColorStop(0, "rgba(245, 196, 81, 0.75)");
    rule.addColorStop(0.5, "rgba(245, 196, 81, 0.18)");
    rule.addColorStop(1, "rgba(255, 255, 255, 0.06)");
    c.fillStyle = rule;
    c.fillRect(M, 130, W - 2 * M, 2);

    // The team.
    const D = 176;
    const cy = 262;
    teamMark(c, team, images.teams.get(team.id), M + D / 2, cy, D, true);
    const tx = M + D + 38;
    const tw = W - M - tx;
    const name = nameLines(c, team.name, tw, 84, 54, 900);
    const owner = team.owner ? team.owner.trim() : "";
    const lineGap = name.px * 1.08;
    const blockH = name.px * 0.74 + (name.lines.length - 1) * lineGap + (owner ? 54 : 0);
    let by = cy - blockH / 2 + name.px * 0.74;
    for (const l of name.lines) {
      line(c, l, tx, by, { px: name.px, weight: 900 });
      by += lineGap;
    }
    if (owner) {
      const oy = by - lineGap + 52;
      const o = line(c, "Owner", tx, oy, { px: 25, weight: 700, color: DIM });
      line(c, owner, tx + o.w + 14, oy, { px: 31, weight: 700, color: SOFT, max: tw - o.w - 14, min: 18 });
    }

    // The players.
    const top = 386;
    const bottom = 1104;
    const n = squad.length;
    if (n === 0) {
      panel(c, M, top, W - 2 * M, bottom - top, 28);
      line(c, "No players yet", W / 2, (top + bottom) / 2, { px: 44, weight: 800, color: SOFT, align: "center", baseline: "middle" });
    } else {
      const cols = n > 8 ? 2 : 1;
      const rows = Math.ceil(n / cols);
      const colGap = 20;
      const colW = (W - 2 * M - (cols - 1) * colGap) / cols;
      const pitch = Math.min(cols === 1 ? 118 : 112, (bottom - top) / rows);
      const gap = pitch >= 56 ? 9 : pitch >= 40 ? 5 : 3;
      const h = pitch - gap;
      const two = h >= 58;
      const y0 = top + Math.max(0, (bottom - top - rows * pitch + gap) / 2);
      const pad = clamp(h * 0.2, 7, cols === 1 ? 24 : 16);
      const noPx = clamp(h * 0.27, 12, cols === 1 ? 27 : 23);
      const noW = noPx * (cols === 1 ? 1.5 : 1.25);
      const d = clamp(h - 2 * clamp(h * 0.13, 3, 13), 18, cols === 1 ? 86 : 62);
      const basePx = two ? clamp(h * 0.4, 25, cols === 1 ? 42 : 32) : clamp(h * 0.5, 14.5, 26);
      const rolePx = two ? clamp(h * 0.25, 15, cols === 1 ? 25 : 20) : basePx * 0.6;
      const pricePx = two ? basePx * (cols === 1 ? 1.02 : 0.86) : basePx * 0.96;
      const prices = squad.map((p) => money(p.price ?? 0, unit));
      const priceW = Math.max(...prices.map((s) => moneyWidth(c, s, pricePx)));
      const textX = pad + noW + pad * 0.5 + d + pad * 0.75;
      const fullW = colW - textX - priceW - pad * (cols === 1 ? 1.9 : 1.7);
      // On one line the role and "kept" follow the name, so the name gives them room.
      const after = (p: Player) => (two ? 0 : (p.role ? widthOf(c, ROLE_SHORT[p.role], rolePx, 800) + basePx * 0.45 : 0) + (p.retained ? widthOf(c, PRE_TAG, rolePx * 0.9, 800) + rolePx * 1.6 + basePx * 0.4 : 0));
      // One size for every name where that reads (the longest decides), so the list is even; a much longer one is made smaller alone.
      const even = Math.min(...squad.map((p) => fitPx(c, p.name, fullW - after(p), basePx, basePx * 0.8, 700)));

      squad.forEach((p, i) => {
        const col = Math.floor(i / rows);
        const row = i % rows;
        const x = M + col * (colW + colGap);
        const y = y0 + row * pitch;
        const mid = y + h / 2;
        box(c, x, y, colW, h, Math.min(20, h * 0.3));
        c.fillStyle = p.retained ? "rgba(245, 196, 81, 0.075)" : "rgba(255, 255, 255, 0.055)";
        c.fill();
        c.lineWidth = 1;
        c.strokeStyle = p.retained ? "rgba(245, 196, 81, 0.2)" : "rgba(255, 255, 255, 0.07)";
        c.stroke();
        line(c, String(i + 1), x + pad + noW, mid + noPx * 0.04, { px: noPx, weight: 800, color: "rgba(203, 213, 225, 0.62)", align: "right", baseline: "middle" });
        playerMark(c, p, images.players.get(p.id), x + pad + noW + pad * 0.5 + d / 2, mid, d);
        const nameMax = fullW - after(p);
        if (two) {
          const hasRole = p.role !== null || p.retained;
          const ny = hasRole ? mid - h * 0.04 : mid + even * 0.35;
          line(c, p.name, x + textX, ny, { px: even, weight: 700, max: nameMax, min: basePx * 0.5 });
          if (hasRole) {
            const ry = mid + h * 0.27;
            let rx = x + textX;
            if (p.role) rx += line(c, ROLE_LABEL[p.role], rx, ry, { px: rolePx, weight: 700, color: ROLE_TINT[p.role] }).w + rolePx * 0.6;
            if (p.retained) tag(c, PRE_TAG, rx, ry - rolePx * 0.34, rolePx * 0.74);
          }
        } else {
          const drew = line(c, p.name, x + textX, mid + even * 0.05, { px: even, weight: 700, max: nameMax, min: basePx * 0.5, baseline: "middle" });
          let rx = x + textX + drew.w + basePx * 0.45;
          if (p.role) rx += line(c, ROLE_SHORT[p.role], rx, mid + rolePx * 0.08, { px: rolePx, weight: 800, color: ROLE_TINT[p.role], baseline: "middle" }).w + basePx * 0.4;
          if (p.retained) tag(c, PRE_TAG, rx, mid, rolePx * 0.9);
        }
        drawMoney(c, prices[i], x + colW - pad * (cols === 1 ? 1.15 : 1), mid + pricePx * 0.35, pricePx);
      });
    }

    // Players, spent, left.
    const fy = 1128;
    const fh = 116;
    const fGap = 16;
    const fw = (W - 2 * M - 2 * fGap) / 3;
    const tiles: [string, (x: number, y: number, max: number) => void][] = [
      [
        "Players",
        (x, y, max) => {
          const big = line(c, String(m.squad), x, y, { px: 52, weight: 800, max: max * 0.5 });
          line(c, `of ${a.settings.maxSquad}`, x + big.w + 12, y, { px: 27, weight: 700, color: DIM, max: max - big.w - 12 });
        },
      ],
      ["Spent", (x, y, max) => void drawMoney(c, money(m.spent, unit), x, y, 50, { align: "left", max })],
      ["Left", (x, y, max) => void drawMoney(c, money(m.left, unit), x, y, 50, { align: "left", max, color: INK })],
    ];
    tiles.forEach(([label, value], i) => {
      const x = M + i * (fw + fGap);
      panel(c, x, fy, fw, fh, 24, true);
      spaced(c, label, x + 26, fy + 40, 20, 4.5, DIM);
      value(x + 26, fy + 95, fw - 52);
    });

    footLine(c, a.code, false);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Every team                                                          */
/* ------------------------------------------------------------------ */

/**
 * The all-teams poster: the auction's dearest buy as the headline, then
 * every team as a tile with its colour, players held, what it spent and
 * its own dearest player. Up to 30 teams (three columns from 17), the
 * tiles made smaller as they grow in number. False when the canvas can't be drawn on.
 */
export function drawTeamsPoster(canvas: HTMLCanvasElement, a: Auction, images: PosterImages = NO_IMAGES): boolean {
  try {
    const c = start(canvas);
    if (!c) return false;
    const unit = a.settings.unit;
    const all = totals(a);
    const top = topBuys(a, 1)[0] ?? null;
    const topTeam = top ? (a.teams.find((t) => t.id === top.team) ?? null) : null;
    backdrop(c, GOLD, a.teams.length ? a.teams.map((t) => t.color) : [GOLD]);

    spaced(c, a.status === "done" ? "Auction results" : "Results so far", M, 104, 34, 11, gold(c, 104, 34), "left", 900);
    const name = nameLines(c, a.name, W - 2 * M, 74, 50, 900);
    let y = 196;
    for (const l of name.lines) {
      line(c, l, M, y, { px: name.px, weight: 900 });
      y += name.px * 1.1;
    }
    y = y - name.px * 1.1 + 52;
    const facts = [...(all.pre > 0 ? [`${all.pre} pre-selected`] : []), `${all.sold} sold`, `${all.unsold} unsold`, ...(a.status === "done" ? [] : [`${all.upcoming} to come`]), `${money(all.spent, unit)} spent in all`].join("  ·  ");
    line(c, facts, M, y, { px: 29, weight: 600, color: SOFT, max: W - 2 * M, min: 18 });
    y += 34;

    // The teams' grid is sized first: room it can't use goes to the headline, so the poster is never half empty.
    const bottom = 1236;
    const n = a.teams.length;
    // Up to 16 teams in two columns, then three (30 at most, MAX_TEAMS), so a tile keeps room for its two lines.
    const cols = n <= 3 ? 1 : n <= 16 ? 2 : 3;
    const rows = Math.max(1, Math.ceil(n / cols));
    const gap = rows > 6 ? 10 : 16;
    const cap = cols === 1 ? 236 : 320;
    const spare = (from: number) => Math.max(0, bottom - from + gap - rows * cap);

    // The dearest buy of the whole auction.
    if (top) {
      const k = 1 + Math.min(0.42, spare(y + 196 + 24) / 196);
      const ch = Math.round(196 * k);
      panel(c, M, y, W - 2 * M, ch, 30, true);
      c.save();
      box(c, M, y, W - 2 * M, ch, 30);
      c.clip();
      const tint = c.createLinearGradient(M, 0, W - M, 0);
      tint.addColorStop(0, "rgba(245, 196, 81, 0.2)");
      tint.addColorStop(0.6, "rgba(245, 196, 81, 0.03)");
      tint.addColorStop(1, "rgba(245, 196, 81, 0)");
      c.fillStyle = tint;
      c.fillRect(M, y, W - 2 * M, ch);
      c.restore();
      const d = 132 * k;
      const px0 = M + 30 * k;
      const mid = y + ch / 2;
      playerMark(c, top, images.players.get(top.id), px0 + d / 2, mid, d);
      const price = money(top.price ?? 0, unit);
      const pricePx = 78 * (1 + (k - 1) * 0.35);
      const priceMax = 340;
      const priceW = Math.min(moneyWidth(c, price, pricePx), priceMax);
      const tx = px0 + d + 28 * k;
      const tw = W - M - 34 - priceW - 28 - tx;
      spaced(c, "Dearest buy", tx, mid - 42 * k, 21 * k, 5, gold(c, mid - 42 * k, 21 * k));
      line(c, top.name, tx, mid + 14 * k, { px: 48 * k, weight: 800, max: tw, min: 26 });
      if (topTeam) {
        const r = 11 * k;
        c.fillStyle = topTeam.color;
        c.beginPath();
        c.arc(tx + r, mid + 52 * k, r, 0, Math.PI * 2);
        c.fill();
        c.lineWidth = 1.5;
        c.strokeStyle = "rgba(255, 255, 255, 0.8)";
        c.stroke();
        line(c, topTeam.name, tx + r * 2 + 12, mid + 62 * k, { px: 29 * k, weight: 700, color: SOFT, max: tw - r * 2 - 12, min: 18 });
      }
      drawMoney(c, price, W - M - 34, mid + pricePx * 0.35, pricePx, { max: priceMax });
      y += ch + 24;
    } else {
      y += 6;
    }

    // The teams.
    if (n > 0) {
      const colW = (W - 2 * M - (cols - 1) * gap) / cols;
      const pitch = Math.min(cap, (bottom - y + gap) / rows);
      const h = pitch - gap;
      const y0 = y + Math.max(0, (bottom - y + gap - rows * pitch) / 2);
      a.teams.forEach((t, i) => {
        const x = M + (i % cols) * (colW + gap);
        const ty = y0 + Math.floor(i / cols) * pitch;
        teamTile(c, a, t, images.teams.get(t.id), x, ty, colW, h);
      });
    }

    footLine(c, a.code, true);
    return true;
  } catch {
    return false;
  }
}

/** One team on the all-teams poster. Three shapes by the room it has: stacked, three lines, or two lines with the dearest player at the right. */
function teamTile(c: Ctx, a: Auction, t: Team, pic: Pic | undefined, x: number, y: number, w: number, h: number): void {
  const unit = a.settings.unit;
  const m = teamMoney(t, a.players, a.settings);
  const best = dearestOf(a, t.id);
  const r = Math.min(26, h * 0.26);
  panel(c, x, y, w, h, r);
  c.save();
  box(c, x, y, w, h, r);
  c.clip();
  c.fillStyle = t.color;
  c.fillRect(x, y, 10, h);
  const wash = c.createLinearGradient(x, 0, x + w * 0.7, 0);
  wash.addColorStop(0, rgba(t.color, 0.2));
  wash.addColorStop(1, rgba(t.color, 0));
  c.fillStyle = wash;
  c.fillRect(x + 10, y, w - 10, h);
  c.restore();

  const held = `${m.squad} of ${a.settings.maxSquad} players`;
  const spent = `${money(m.spent, unit)} spent`;
  const left = x + 10;
  const inner = w - 10;

  if (w < 700 && h >= 196) {
    // Stacked: the mark and name, the two numbers, then the dearest player.
    const pad = 26;
    const d = clamp(h * 0.27, 60, 84);
    const topY = y + pad;
    teamMark(c, t, pic, left + pad + d / 2, topY + d / 2, d);
    const nx = left + pad + d + 18;
    const nm = nameLines(c, t.name, x + w - pad - nx, 36, 27, 800);
    if (nm.lines.length === 1) line(c, nm.lines[0], nx, topY + d / 2 + nm.px * 0.35, { px: nm.px, weight: 800 });
    else nm.lines.forEach((l, i) => line(c, l, nx, topY + d / 2 - nm.px * 0.2 + i * nm.px * 1.1, { px: nm.px, weight: 800 }));
    const dy = y + h - pad - 4;
    const ruleY = dy - 46;
    const sy = (topY + d + ruleY) / 2 + 14;
    const half = (inner - 2 * pad) / 2;
    const big = line(c, String(m.squad), left + pad, sy, { px: 40, weight: 800 });
    line(c, `of ${a.settings.maxSquad} players`, left + pad + big.w + 9, sy, { px: 22, weight: 600, color: DIM, max: half - big.w - 18, min: 14 });
    const sw = drawMoney(c, money(m.spent, unit), left + pad + half, sy, 38, { align: "left", color: INK, max: half - 80 });
    line(c, "spent", left + pad + half + sw + 9, sy, { px: 22, weight: 600, color: DIM });
    c.fillStyle = "rgba(255, 255, 255, 0.1)";
    c.fillRect(left + pad, ruleY, inner - 2 * pad, 1.5);
    if (best) {
      const price = money(best.price ?? 0, unit);
      const pw = moneyWidth(c, price, 28);
      const lab = line(c, "Dearest", left + pad, dy, { px: 21, weight: 600, color: DIM });
      line(c, best.retained ? `${best.name} (kept)` : best.name, left + pad + lab.w + 12, dy, { px: 25, weight: 700, max: inner - 2 * pad - lab.w - 12 - pw - 16, min: 15 });
      drawMoney(c, price, x + w - pad, dy, 28);
    } else {
      line(c, "No players yet", left + pad, dy, { px: 23, weight: 600, color: DIM });
    }
    return;
  }

  const s = clamp(h / 96, 0.74, w >= 700 ? 1.9 : 1.5);
  const pad = clamp(h * 0.17, 9, 30);
  const d = clamp(h - 2 * pad, 34, w >= 700 ? 132 : 92);
  teamMark(c, t, pic, left + pad + d / 2, y + h / 2, d);
  const nx = left + pad + d + clamp(16 * s, 12, 28);
  const end = x + w - clamp(18 * s, 12, 32);

  if (w < 700 && h >= 106) {
    // Three lines: name, numbers, dearest.
    const namePx = clamp(29 * s * 0.82, 24, 34);
    const subPx = clamp(19 * s * 0.84, 16.5, 23);
    const gapY = (h - namePx - 2 * subPx) / 4;
    const y1 = y + gapY + namePx * 0.8;
    const y2 = y1 + gapY * 0.8 + subPx;
    const y3 = y2 + gapY * 0.8 + subPx;
    line(c, t.name, nx, y1, { px: namePx, weight: 800, max: end - nx, min: namePx * 0.56 });
    line(c, `${held}  ·  ${spent}`, nx, y2, { px: subPx, weight: 600, color: SOFT, max: end - nx, min: subPx * 0.7 });
    if (best) {
      const price = money(best.price ?? 0, unit);
      const pw = moneyWidth(c, price, subPx * 1.08);
      const lab = line(c, "Dearest", nx, y3, { px: subPx, weight: 600, color: DIM });
      line(c, best.retained ? `${best.name} (kept)` : best.name, nx + lab.w + 9, y3, { px: subPx, weight: 700, max: end - nx - lab.w - 9 - pw - 12, min: subPx * 0.62 });
      drawMoney(c, price, end, y3, subPx * 1.08);
    } else {
      line(c, "No players yet", nx, y3, { px: subPx, weight: 600, color: DIM });
    }
    return;
  }

  // Two lines, the dearest player at the right.
  const namePx = clamp(28 * s, 21, 50);
  const subPx = clamp(18.5 * s, 14.5, 31);
  const price = best ? money(best.price ?? 0, unit) : "";
  const pricePx = clamp(23 * s, 17.5, 44);
  const bestName = best ? (best.retained ? `${best.name} (kept)` : best.name) : "";
  const rightW = best ? Math.max(moneyWidth(c, price, pricePx), Math.min(w * 0.3, widthOf(c, bestName, subPx, 700))) : 0;
  const tw = end - nx - (best ? rightW + clamp(16 * s, 10, 30) : 0);
  const mid = y + h / 2;
  line(c, t.name, nx, mid - subPx * 0.3, { px: namePx, weight: 800, max: tw, min: namePx * 0.56 });
  line(c, best ? `${held}  ·  ${spent}` : "No players yet", nx, mid + subPx * 1.08, { px: subPx, weight: 600, color: best ? SOFT : DIM, max: tw, min: subPx * 0.66 });
  if (best) {
    // With room to spare the right side says what it is; in a small tile the headline above has already said it.
    const labelled = h >= 150;
    const up = labelled ? subPx * 0.5 : 0;
    if (labelled) spaced(c, "Dearest", end, mid - pricePx * 0.42 - subPx * 0.72, subPx * 0.56, 3, DIM, "right");
    line(c, bestName, end, mid - pricePx * 0.42 + up, { px: subPx, weight: 700, color: SOFT, align: "right", max: rightW, min: subPx * 0.6 });
    drawMoney(c, price, end, mid + pricePx * 0.78 + up, pricePx);
  }
}

/* ------------------------------------------------------------------ */
/* Shared with the highlights video (results/videoDraw.ts)            */
/* ------------------------------------------------------------------ */

/** The posters' own drawing tools, for the video to look the same. None of them reads the poster's size. */
export const posterKit = { font, rgba, line, spaced, gold, box, panel, glow, beam, roundPic, teamMark, playerMark, drawMoney, nameLines, cut, fitPx, widthOf, INK, DIM, SOFT, GOLD };
export type PosterCtx = Ctx;
/** One picture from the auction's own image route, kept for the next drawing; null when it fails or is slow. */
export const loadAuctionPic = (code: string, kind: "p" | "t", id: number, v: number, timeoutMs = 6000): Promise<Pic | null> => (v > 0 && typeof Image !== "undefined" ? loadPic(imageUrl(code, kind, id, v), timeoutMs) : Promise.resolve(null));
