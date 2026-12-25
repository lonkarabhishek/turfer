/**
 * TapTurf Replay's broadcast graphics, drawn over the picture on a 2D canvas: one compact score strip (team,
 * score, overs, both batters, the bowler, this over's balls), the moment told inside the strip (a six is a lime tag
 * and the score rolling over, never a word laid across the action), player introductions, the replay bug, a small
 * watermark and the line that says this is an animated recreation. Every number comes from the scorecard.
 * Kept to the lower part of the frame and its corners, so the batter, the bat, the ball and the celebration stay clear.
 */

type Ctx = CanvasRenderingContext2D;

export const NAVY = "#0a1430";
export const LIME = "#c6f432";
export const INK = "#f4f7fb";
export const DIM = "rgba(214,224,240,0.72)";
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export type Side = { name: string; short: string; color: string };
export type Line = { runs: number; balls: number };
export type StripState = {
  batting: Side;
  score: { runs: number; wickets: number; overs: string };
  striker: { name: string } & Line;
  nonStriker: { name: string } & Line;
  bowler: { name: string; wickets: number; runs: number; overs: string };
  /** This over's balls so far, as the scorecard writes them ("Wd", "•", "Nb", "6"). */
  over: string[];
  freeHit: boolean;
  target?: number | null;
};

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOut = (x: number) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

function box(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export function text(c: Ctx, s: string, x: number, y: number, o: { px: number; weight?: number; color?: string; align?: CanvasTextAlign; max?: number; spacing?: number }) {
  let px = o.px;
  c.font = `${o.weight ?? 700} ${px}px ${FONT}`;
  if (o.max) {
    while (c.measureText(s).width > o.max && px > 12) {
      px -= 1;
      c.font = `${o.weight ?? 700} ${px}px ${FONT}`;
    }
  }
  c.fillStyle = o.color ?? INK;
  c.textAlign = o.align ?? "left";
  c.textBaseline = "alphabetic";
  if (o.spacing) {
    (c as unknown as { letterSpacing: string }).letterSpacing = `${o.spacing}px`;
    c.fillText(s, x, y);
    (c as unknown as { letterSpacing: string }).letterSpacing = "0px";
  } else c.fillText(s, x, y);
  return c.measureText(s).width;
}

/** The short form of a team's name for the strip: its initials or its first word, at most five letters. */
export function shortOf(name: string) {
  const words = name.replace(/[^A-Za-z0-9 .]/g, " ").split(/[\s.]+/).filter(Boolean);
  if (words.length >= 2) return words.map((w) => w[0]).join("").slice(0, 4).toUpperCase();
  return (words[0] ?? name).slice(0, 4).toUpperCase();
}

export type StripMoment = { kind: "six" | "four" | "wicket"; at: number } | null;

/**
 * The strip. `t` is the presentation time in seconds; `moment` animates a boundary or wicket in the strip from its
 * `at`; `before` and `after` are the scorecard's states either side of the ball (the strip rolls from one to the other
 * when the moment lands).
 */
export function drawStrip(c: Ctx, W: number, H: number, s: { before: StripState; after: StripState }, t: number, moment: StripMoment, o: { show: number; y?: number }) {
  if (o.show <= 0) return;
  const landed = moment ? clamp01((t - moment.at - 0.35) / 0.45) : 0;
  const st = landed > 0.5 ? s.after : s.before;
  const x0 = 40;
  const w = W - 80;
  const h = 118;
  const y0 = o.y ?? H - 400;
  const slide = easeOut(o.show);
  c.save();
  c.globalAlpha = clamp01(o.show * 1.4);
  c.translate(0, (1 - slide) * 40);
  // The panel: midnight navy, a hairline of lime along its top.
  c.fillStyle = "rgba(10,20,48,0.9)";
  box(c, x0, y0, w, h, 20);
  c.fill();
  c.fillStyle = LIME;
  box(c, x0 + 22, y0, 120, 4, 2);
  c.fill();
  // The batting team's colour and short name.
  c.save();
  box(c, x0, y0, 150, h, 20);
  c.clip();
  c.fillStyle = st.batting.color;
  c.fillRect(x0, y0, 150, h);
  c.fillStyle = "rgba(0,0,0,0.18)";
  c.fillRect(x0 + 120, y0, 30, h);
  c.restore();
  text(c, st.batting.short, x0 + 75, y0 + 72, { px: 38, weight: 900, align: "center", max: 128 });
  // The score, rolling from before to after as the moment lands.
  const rollY = landed > 0 && landed < 1 ? (landed < 0.5 ? -easeInOut(landed * 2) * 30 : (1 - easeInOut((landed - 0.5) * 2)) * 30) : 0;
  c.save();
  c.beginPath();
  c.rect(x0 + 160, y0 + 8, 230, h - 16);
  c.clip();
  c.globalAlpha *= 1 - Math.min(1, Math.abs(rollY) / 34);
  text(c, `${st.score.runs}/${st.score.wickets}`, x0 + 176, y0 + 76 + rollY, { px: 62, weight: 900 });
  c.restore();
  text(c, `${st.score.overs} OV`, x0 + 178, y0 + 104, { px: 22, weight: 700, color: DIM, spacing: 1 });
  // The batters, the striker first with his star, and the bowler.
  const bx = x0 + 400;
  c.fillStyle = "rgba(255,255,255,0.12)";
  c.fillRect(bx - 18, y0 + 20, 2, h - 40);
  const nameW = 250;
  text(c, `${st.striker.name}`, bx, y0 + 50, { px: 28, weight: 800, max: nameW });
  text(c, "*", bx + Math.min(nameW, c.measureText(st.striker.name).width) + 4, y0 + 50, { px: 28, weight: 900, color: LIME });
  text(c, `${st.striker.runs} (${st.striker.balls})`, bx + nameW + 98, y0 + 50, { px: 28, weight: 800, align: "right" });
  text(c, st.nonStriker.name, bx, y0 + 92, { px: 26, weight: 600, color: DIM, max: nameW });
  text(c, `${st.nonStriker.runs} (${st.nonStriker.balls})`, bx + nameW + 98, y0 + 92, { px: 26, weight: 600, color: DIM, align: "right" });
  const ox = bx + nameW + 128;
  c.fillStyle = "rgba(255,255,255,0.12)";
  c.fillRect(ox - 18, y0 + 20, 2, h - 40);
  text(c, st.bowler.name, ox, y0 + 50, { px: 24, weight: 700, max: x0 + w - ox - 20 });
  text(c, `${st.bowler.wickets}-${st.bowler.runs}  (${st.bowler.overs})`, ox, y0 + 92, { px: 26, weight: 800, color: INK });
  // This over, under the strip: each ball a chip; the new one comes in with the moment.
  const chips = st.over;
  let cx = x0 + 24;
  const cy = y0 + h + 14;
  c.fillStyle = "rgba(10,20,48,0.78)";
  box(c, x0, cy - 6, 140 + chips.length * 74, 54, 14);
  c.fill();
  text(c, "THIS OVER", cx, cy + 29, { px: 18, weight: 800, color: DIM, spacing: 2 });
  cx += 130;
  for (const [i, ch] of chips.entries()) {
    const isNew = i === chips.length - 1 && st === s.after && moment;
    const pop = isNew ? easeOut((t - moment!.at - 0.6) / 0.35) : 1;
    const big = ch === "6" || ch === "4";
    c.save();
    c.globalAlpha *= pop;
    c.fillStyle = big ? LIME : ch === "W" ? "#ef4444" : "rgba(255,255,255,0.12)";
    box(c, cx, cy, 62, 42, 12);
    c.fill();
    text(c, ch, cx + 31, cy + 31, { px: 24, weight: 900, align: "center", color: big ? NAVY : INK });
    c.restore();
    cx += 70;
  }
  // The moment's tag, sliding out of the strip's top edge: SIX in lime, the batter's new score beside it.
  if (moment && t >= moment.at) {
    const k = t - moment.at;
    const inn = easeOut(k / 0.4);
    const out = 1 - easeOut((k - 3.6) / 0.5);
    const a = Math.min(inn, out);
    if (a > 0) {
      c.save();
      c.globalAlpha *= a;
      const tw = 360;
      const ty = y0 - 70 * inn;
      c.fillStyle = moment.kind === "wicket" ? "#ef4444" : LIME;
      box(c, x0, ty, 170, 58, 14);
      c.fill();
      text(c, moment.kind === "six" ? "SIX" : moment.kind === "four" ? "FOUR" : "OUT", x0 + 85, ty + 44, { px: 40, weight: 900, align: "center", color: NAVY, spacing: 3 });
      c.fillStyle = "rgba(10,20,48,0.9)";
      box(c, x0 + 178, ty, tw, 58, 14);
      c.fill();
      text(c, `${s.after.striker.name} · ${s.after.striker.runs} (${s.after.striker.balls})`, x0 + 198, ty + 40, { px: 26, weight: 800, max: tw - 40 });
      c.restore();
    }
  }
  // Before the ball: FREE HIT, when the last ball was a no-ball and the match plays free hits.
  if (s.before.freeHit && (!moment || t < moment.at)) {
    c.fillStyle = LIME;
    box(c, x0 + w - 190, y0 - 52, 190, 44, 12);
    c.fill();
    text(c, "FREE HIT", x0 + w - 95, y0 - 20, { px: 26, weight: 900, align: "center", color: NAVY, spacing: 2 });
  }
  c.restore();
}

/** The top corners: the tournament and the match on the left, TapTurf's mark on the right; the replay bug under it. */
export function drawBug(c: Ctx, W: number, o: { title: string; match: string; replay: number; alpha: number }) {
  c.save();
  c.globalAlpha = o.alpha;
  const g = c.createLinearGradient(0, 0, 0, 220);
  g.addColorStop(0, "rgba(4,8,20,0.55)");
  g.addColorStop(1, "rgba(4,8,20,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, W, 220);
  text(c, o.title.toUpperCase(), 48, 92, { px: 22, weight: 800, color: LIME, spacing: 2, max: W - 360 });
  text(c, o.match, 48, 128, { px: 26, weight: 700, color: INK, max: W - 360 });
  text(c, "TapTurf", W - 48, 104, { px: 34, weight: 900, align: "right" });
  text(c, "REPLAY", W - 48, 130, { px: 15, weight: 800, align: "right", color: DIM, spacing: 4 });
  if (o.replay > 0) {
    c.globalAlpha = o.alpha * clamp01(o.replay * 3);
    c.fillStyle = LIME;
    box(c, W - 228, 156, 180, 46, 12);
    c.fill();
    text(c, "REPLAY", W - 138, 188, { px: 24, weight: 900, align: "center", color: NAVY, spacing: 3 });
  }
  c.restore();
}

/** The line that says what this is, small and steady, under the strip. */
export function drawDisclosure(c: Ctx, W: number, H: number, y?: number) {
  c.save();
  text(c, "Animated recreation from the live scorecard. Results are real; players, shots and cameras are animated.", W / 2, y ?? H - 196, { px: 19, weight: 600, align: "center", color: "rgba(230,236,246,0.75)", max: W - 100 });
  c.restore();
}

/** A player introduction over the lower part of the frame: name, team and a line of figures. */
export function drawIntro(c: Ctx, W: number, H: number, p: { name: string; team: string; color: string; line: string }, t: number, dur: number, y?: number) {
  const a = Math.min(easeOut(t / 0.45), 1 - easeOut((t - dur + 0.4) / 0.4));
  if (a <= 0) return;
  c.save();
  c.globalAlpha = a;
  const y0 = y ?? H - 640;
  const x0 = 40 - (1 - easeOut(t / 0.45)) * 60;
  c.fillStyle = p.color;
  box(c, x0, y0, 10, 120, 5);
  c.fill();
  c.fillStyle = "rgba(10,20,48,0.86)";
  box(c, x0 + 18, y0, 640, 120, 16);
  c.fill();
  text(c, p.name.toUpperCase(), x0 + 44, y0 + 56, { px: 42, weight: 900, max: 590, spacing: 1 });
  text(c, `${p.team.toUpperCase()}  ·  ${p.line}`, x0 + 44, y0 + 96, { px: 24, weight: 700, color: LIME, max: 590 });
  c.restore();
}
