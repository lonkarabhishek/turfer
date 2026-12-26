/**
 * Cricket movement, authored as targets over time (pose.ts turns them into bones): a right-arm over-the-wicket
 * bowler's standing delivery and follow-through, a batter's guard, backlift, stride and lofted drive with its full
 * follow-through, fielders walking in, setting, watching and reacting. Each is a pure function of time, so any
 * frame can be drawn on its own (the video is drawn in parallel parts).
 *
 * Keys are eased with a Catmull-Rom curve through them, so movement carries weight and momentum through a key
 * instead of stopping at it.
 */
import type { Pose, V3 } from "./pose";

export const v = (x: number, y: number, z: number): V3 => ({ x, y, z });
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Catmull-Rom through keyed numbers: [[t, value], ...], times increasing. */
export function track(keys: [number, number][]) {
  return (t: number) => {
    if (t <= keys[0][0]) return keys[0][1];
    const n = keys.length;
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (keys[i + 1][0] < t) i++;
    const [t1, p1] = keys[i];
    const [t2, p2] = keys[i + 1];
    const p0 = i > 0 ? keys[i - 1][1] : p1;
    const p3 = i + 2 < n ? keys[i + 2][1] : p2;
    const t0 = i > 0 ? keys[i - 1][0] : t1 - (t2 - t1);
    const t3 = i + 2 < n ? keys[i + 2][0] : t2 + (t2 - t1);
    const u = (t - t1) / (t2 - t1);
    // Tangents scaled to the actual spacing of the keys (a non-uniform Catmull-Rom), so uneven keys do not overshoot.
    const m1 = ((p2 - p0) / (t2 - t0)) * (t2 - t1);
    const m2 = ((p3 - p1) / (t3 - t1)) * (t2 - t1);
    const u2 = u * u;
    const u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
  };
}
/** Keyed points: each axis its own curve. */
export function track3(keys: [number, V3][]) {
  const x = track(keys.map(([t, p]) => [t, p.x]));
  const y = track(keys.map(([t, p]) => [t, p.y]));
  const z = track(keys.map(([t, p]) => [t, p.z]));
  return (t: number) => v(x(t), y(t), z(t));
}

/** A foot's step from a to b between t0 and t1, lifted h at the middle; the toe turns from d0 to d1. */
export function step(t: number, t0: number, t1: number, a: V3, b: V3, h: number) {
  const u = smooth(t0, t1, t);
  const lift = Math.sin(clamp01((t - t0) / (t1 - t0)) * Math.PI) * h;
  return v(lerp(a.x, b.x, u), lerp(a.y, b.y, u) + lift, lerp(a.z, b.z, u));
}
const nrm = (a: V3) => {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return v(a.x / l, a.y / l, a.z / l);
};
const mixV = (a: V3, b: V3, t: number) => v(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));

/* ------------------------------------------------------------------ */
/* The batter: a right-hander's lofted straight drive                   */
/* ------------------------------------------------------------------ */

/**
 * The batter's space: +z his front (the off side), +x his left (towards the bowler), so the ball comes down -x.
 * Times are the delivery's: `contact` when the bat meets the ball, `release` when it leaves the bowler's hand.
 * `ball` is where the ball is at contact, in this space, so the swing is built round it.
 */
export type BatterPlan = { release: number; pitch: number; contact: number; ball: V3; hipY: number; ankleY: number; handed: "r" };

export type BatterFrame = { pose: Omit<Pose, "handL" | "handR">; bat: { mid: V3; axis: V3; face: V3 }; look: V3; elbows: { l: V3; r: V3 } };

export function batterLoft(pl: BatterPlan) {
  const { release: R, contact: C, hipY, ankleY } = pl;
  const ball = pl.ball;
  // The swing is one angle in the vertical plane along the pitch (the bat's direction, toe to handle, is
  // (cos a, sin a) in x and y), from the backlift through the ball to the finish over the front shoulder.
  const ang = track([
    [0, 1.72],
    [R - 0.62, 1.72],
    [R - 0.2, 1.4], // the trigger: hands lift a little
    [R + 0.36, -1.25], // the top of the backlift, the toe pointing to the sky
    [C - 0.16, -0.95],
    [C - 0.06, 0.25],
    [C, 1.95], // contact: the bat past vertical, its face open, under the ball
    [C + 0.12, 2.85],
    [C + 0.3, 3.95], // through the line, the toe up toward the bowler
    [C + 0.5, 4.95], // past vertical over the head
    [C + 0.78, 5.5], // the finish: the toe behind him, the bat over the left shoulder
  ]);
  // How far the plane of the swing leans across (the bat comes down straight, then the follow-through goes round).
  const tilt = track([
    [0, 0.35],
    [R, 0.2],
    [R + 0.36, -0.15],
    [C, 0.02],
    [C + 0.3, 0.1],
    [C + 0.5, -0.15],
    [C + 0.78, -0.35],
  ]);
  // The hands: by the front thigh in the stance, up by the back shoulder at the top, through the line of the ball, high.
  const contactMid = (() => {
    const a = 1.95;
    const along = 0.62; // sweet spot to grip middle, along the bat
    return v(ball.x + Math.cos(a) * along, ball.y + Math.sin(a) * along, ball.z);
  })();
  const mid = track3([
    [0, v(0.05, 0.8, 0.27)],
    [R - 0.62, v(0.05, 0.8, 0.27)],
    [R - 0.2, v(-0.02, 0.86, 0.26)],
    [R + 0.36, v(-0.18, 1.3, 0.12)],
    [C - 0.16, v(-0.05, 1.22, 0.22)],
    [C - 0.06, v(0.2, 1.05, contactMid.z - 0.04)],
    [C, contactMid],
    [C + 0.12, v(contactMid.x + 0.12, contactMid.y + 0.25, contactMid.z - 0.05)],
    [C + 0.3, v(0.48, 1.45, 0.2)],
    [C + 0.5, v(0.36, 1.74, 0.12)],
    [C + 0.78, v(0.14, 1.8, -0.02)],
  ]);
  // Feet: the front (left) foot strides to the pitch of the ball and lands just as it pitches; the back foot's heel
  // comes up and its toe turns as the hips go through.
  const frontA = v(0.28, ankleY, 0.0);
  const frontB = v(0.74, ankleY, 0.16);
  const backA = v(-0.24, ankleY, -0.02);
  const fStride = (t: number) => step(t, R + 0.32, pl.pitch + 0.02, frontA, frontB, 0.13);
  // Hips: lower and forward with the stride, opening to the bowler through the shot.
  const hx = track([
    [0, 0],
    [R, -0.04],
    [R + 0.36, -0.06],
    [pl.pitch, 0.22],
    [C, 0.32],
    [C + 0.4, 0.38],
  ]);
  const hy = track([
    [0, hipY - 0.15],
    [R - 0.2, hipY - 0.13],
    [R + 0.36, hipY - 0.11],
    [pl.pitch, hipY - 0.2],
    [C, hipY - 0.19],
    [C + 0.5, hipY - 0.1],
    [C + 1.6, hipY - 0.06],
  ]);
  const hyaw = track([
    [0, 0.1],
    [R + 0.36, -0.05],
    [C - 0.04, 0.5],
    [C + 0.3, 0.95],
    [C + 0.7, 1.05],
  ]);
  const cyaw = track([
    [0, 0.22],
    [R - 0.2, 0.18],
    [R + 0.36, -0.18], // coiled: the front shoulder points down the pitch
    [C - 0.05, 0.55],
    [C + 0.25, 1.25],
    [C + 0.7, 1.45],
  ]);
  const cpitch = track([
    [0, 0.68],
    [R + 0.36, 0.5],
    [C, 0.58],
    [C + 0.34, 0.2],
    [C + 0.7, 0.05],
    [C + 1.6, 0.02],
  ]);
  const croll = track([
    [0, 0.16],
    [R + 0.36, 0.06],
    [C, 0.22],
    [C + 0.34, -0.05],
    [C + 0.7, -0.1],
  ]);
  return (t: number, watch: V3): BatterFrame => {
    // The tap before the delivery: the bat lifts and taps the ground three times while he looks up.
    const tapT = t < R - 1.1 ? t : -1;
    const tap = tapT > 0.2 && tapT < 1.4 ? Math.max(0, Math.sin((tapT - 0.2) * Math.PI * 2.5)) * 0.035 : 0;
    const a = ang(t);
    const tl = tilt(t);
    const axis = nrm(v(Math.cos(a), Math.sin(a), tl * (0.3 + Math.abs(Math.cos(a)) * 0.7)));
    // The face looks the way the toe is going (a straight bat), turned a little toward the off side in the finish.
    const face = nrm(v(Math.sin(a), -Math.cos(a), 0.12 + tl * 0.4));
    const m = mid(t);
    const midP = v(m.x, m.y + tap, m.z);
    const front = t < R + 0.32 ? frontA : fStride(t);
    const heel = smooth(C - 0.08, C + 0.25, t);
    const backToe = nrm(mixV(v(0.05, 0, 1), v(0.75, -0.35, 0.55), heel));
    const backAt = v(backA.x + heel * 0.06, ankleY + heel * 0.07, backA.z + heel * 0.04);
    const frontDir = nrm(mixV(v(0.45, 0, 0.9), v(0.85, 0, 0.5), smooth(R + 0.32, pl.pitch, t)));
    const pose: BatterFrame["pose"] = {
      hips: { p: v(hx(t), hy(t), -0.02 + hx(t) * 0.1), yaw: hyaw(t), pitch: 0.28 - smooth(C, C + 0.7, t) * 0.2, roll: 0 },
      chest: { yaw: cyaw(t), pitch: cpitch(t), roll: croll(t) },
      look: { at: watch },
      footL: { at: front, pole: v(0.6, 0.1, 1), dir: frontDir },
      footR: { at: backAt, pole: nrm(mixV(v(0.05, 0, 1), v(0.7, 0, 0.7), heel)), dir: backToe, up: nrm(mixV(v(0, 1, 0), v(0.3, 0.9, -0.1), heel)) },
      grip: { l: 1, r: 1 },
    };
    // Elbows: the front elbow leads down the line, the back elbow tucked; in the finish both come up.
    const finish = smooth(C + 0.05, C + 0.5, t);
    const elbows = { l: nrm(mixV(v(1, -0.1, 0.2), v(0.4, 0.6, 0.6), finish)), r: nrm(mixV(v(-0.2, -1, -0.2), v(0.2, 0.3, 0.9), finish)) };
    return { pose, bat: { mid: midP, axis, face }, look: watch, elbows };
  };
}

/* ------------------------------------------------------------------ */
/* The bowler: a right-arm over-the-wicket standing delivery            */
/* ------------------------------------------------------------------ */

/**
 * The bowler's space: +z towards the batter, +x his left. A box cricket over-arm bowler: three steps from his mark,
 * a small gather, the back foot down parallel to the crease, the front foot down, a straight arm over the top,
 * release ahead of the front foot, and a follow-through that turns him off the pitch.
 * `mark` and `crease` are z in his own space (he starts at the origin); his release time is `release`.
 */
export type BowlerPlan = { release: number; hipY: number; ankleY: number; armLen: number; crease: number };

export type BowlerFrame = { pose: Omit<Pose, "handR">; armAngle: number; armCross: number; holding: boolean; armRadius: number };

export function bowlerStanding(pl: BowlerPlan) {
  const { release: R, hipY, ankleY, crease } = pl;
  // Foot plants (z forward along the run), alternating: R, L, R (the gather), then back foot R, front foot L.
  const plants = {
    l: [
      [0, v(0.12, ankleY, 0)],
      [R - 1.5, v(0.12, ankleY, 0)],
      [R - 1.25, v(0.14, ankleY, 0.85)],
      [R - 0.72, v(0.12, ankleY, 2.25)],
      [R - 0.06, v(0.02, ankleY, crease)], // the front foot lands
    ] as [number, V3][],
    r: [
      [0, v(-0.12, ankleY, -0.05)],
      [R - 1.45, v(-0.12, ankleY, -0.05)],
      [R - 1.0, v(-0.12, ankleY, 1.5)],
      [R - 0.3, v(-0.05, ankleY, crease - 0.95)], // the back foot after the gather, side on
    ] as [number, V3][],
  };
  const footAt = (side: "l" | "r", t: number, h: number) => {
    const k = plants[side];
    let i = 0;
    while (i + 1 < k.length && k[i + 1][0] <= t) i++;
    if (i + 1 >= k.length) return k[i][1];
    const [t0, a] = k[i];
    const [t1, b] = k[i + 1];
    // A foot is in the air for the last 70% of the gap to its next plant.
    const lift = t0 + (t1 - t0) * 0.3;
    return t < lift ? a : step(t, lift, t1, a, b, h);
  };
  // After release: the follow-through, two steps off to his left (+x), off the pitch.
  const ft = (t: number) => smooth(R + 0.05, R + 0.9, t);
  const hz = track([
    [0, -0.02],
    [R - 1.5, -0.02],
    [R - 1.0, 0.9],
    [R - 0.5, 2.0],
    [R - 0.28, crease - 0.75],
    [R, crease - 0.25],
    [R + 0.35, crease + 0.45],
    [R + 0.9, crease + 1.6],
    [R + 1.4, crease + 2.1],
  ]);
  const hy = track([
    [0, hipY - 0.01],
    [R - 1.0, hipY - 0.04],
    [R - 0.5, hipY - 0.02],
    [R - 0.4, hipY + 0.06], // the gather's little jump
    [R - 0.28, hipY - 0.07],
    [R, hipY - 0.12],
    [R + 0.3, hipY - 0.15],
    [R + 0.9, hipY - 0.04],
  ]);
  const hyaw = track([
    [0, 0],
    [R - 0.6, 0],
    [R - 0.3, -1.15], // side on at the back foot's landing
    [R - 0.06, -0.7],
    [R, -0.1],
    [R + 0.3, 0.55],
    [R + 0.9, 0.25],
  ]);
  const cyaw = track([
    [0, 0],
    [R - 0.6, -0.05],
    [R - 0.3, -1.4],
    [R - 0.06, -0.9],
    [R, 0.05],
    [R + 0.3, 0.85],
    [R + 0.9, 0.35],
  ]);
  const cpitch = track([
    [0, 0.06],
    [R - 0.6, 0.12],
    [R - 0.3, -0.12], // leaning back at the gather
    [R, 0.35],
    [R + 0.3, 0.8], // bent over the front leg in the follow-through
    [R + 0.9, 0.25],
  ]);
  const croll = track([
    [0, 0],
    [R - 0.3, 0.35], // the front shoulder up, the back shoulder down
    [R, -0.15],
    [R + 0.3, -0.3],
    [R + 0.9, 0],
  ]);
  // The bowling arm's angle round the shoulder: 0 hanging down, PI straight up, release 25 degrees past vertical.
  const arm = track([
    [0, 0.45],
    [R - 1.5, 0.45],
    [R - 0.4, 0.3],
    [R - 0.28, 0.85], // down and back at the gather
    [R - 0.1, 2.3],
    [R, Math.PI + 0.42], // release, ahead of the head
    [R + 0.18, 5.2], // through, down across the body
    [R + 0.5, 6.1],
  ]);
  return (t: number, watch: V3): BowlerFrame => {
    const f = ft(t);
    const ox = f * 1.2; // the follow-through veers to his left, off the pitch
    const hz0 = hz(t);
    const lf = t < R + 0.1 ? footAt("l", t, 0.18) : step(t, R + 0.45, R + 0.85, v(0.02, ankleY, crease), v(0.95, ankleY, crease + 1.5), 0.14);
    const rf = t < R + 0.05 ? footAt("r", t, 0.2) : step(t, R + 0.08, R + 0.45, v(-0.05, ankleY, crease - 0.95), v(0.45, ankleY, crease + 0.75), 0.25);
    const sideOn = smooth(R - 0.5, R - 0.3, t) * (1 - smooth(R - 0.05, R + 0.25, t));
    const pose: BowlerFrame["pose"] = {
      hips: { p: v(ox * 0.6, hy(t), hz0), yaw: hyaw(t), pitch: 0.05 + cpitch(t) * 0.25, roll: 0 },
      chest: { yaw: cyaw(t), pitch: cpitch(t), roll: croll(t) },
      look: { at: watch },
      footL: { at: lf, pole: v(0.2, 0, 1), dir: nrm(mixV(v(0.05, 0, 1), v(0.3, 0, 1), sideOn)) },
      footR: { at: rf, pole: nrm(mixV(v(0, 0, 1), v(-1, 0, 0.2), sideOn)), dir: nrm(mixV(v(0, 0, 1), v(-0.95, 0, 0.3), sideOn)) },
      // The front arm: up and pointing at the batter at the gather, pulled down hard to the left hip at release.
      handL: null,
      grip: { l: 0.25, r: t < R - 0.45 ? 0.85 : t < R ? 0.45 : 0.2 },
    };
    return { pose, armAngle: arm(t), armCross: smooth(R, R + 0.4, t), holding: t < R, armRadius: pl.armLen };
  };
}

/** Where the bowler's front (left) hand goes: from the shoulder, by the phase of the action. */
export function frontArm(t: number, R: number, shoulder: V3): { at: V3; pole: V3 } {
  const up = smooth(R - 0.55, R - 0.3, t) * (1 - smooth(R - 0.12, R + 0.08, t));
  const tuck = smooth(R - 0.12, R + 0.1, t);
  const rest = v(shoulder.x + 0.12, shoulder.y - 0.55, shoulder.z + 0.05);
  const high = v(shoulder.x + 0.05, shoulder.y + 0.35, shoulder.z + 0.5);
  const hip = v(shoulder.x + 0.15, shoulder.y - 0.5, shoulder.z - 0.25);
  const at = mixV(mixV(rest, high, up), hip, tuck);
  return { at, pole: v(0.6, -0.4, -0.6) };
}

/* ------------------------------------------------------------------ */
/* Fielders, keeper, non-striker                                        */
/* ------------------------------------------------------------------ */

export type FielderPlan = { hipY: number; ankleY: number; walkIn: number; set: number; hit: number; phase: number; react: "watch" | "chase" | "hands-head" | "hips" };

/** A fielder's walk-in, ready set, and what he does once the ball is hit (his space: +z towards the batter). */
export function fielder(pl: FielderPlan) {
  const { hipY, ankleY, walkIn: W, set: S, hit: H } = pl;
  return (t: number, watch: V3, back: V3): Omit<Pose, "handL" | "handR"> & { hands: "knees" | "hips" | "head" | "side" | "up" } => {
    // Two steps in as the bowler runs up, then set: knees bent, weight forward, hands near the knees.
    const lA = v(0.14, ankleY, 0);
    const rA = v(-0.14, ankleY, -0.1);
    const lB = v(0.18, ankleY, 0.75);
    const rB = v(-0.2, ankleY, 0.62);
    let lf = step(t, W, W + 0.35, lA, lB, 0.1);
    let rf = step(t, W + 0.3, W + 0.65, rA, rB, 0.1);
    const set = smooth(S - 0.2, S, t) * (1 - smooth(H + 0.25, H + 0.6, t));
    let hz = 0.35 * smooth(W, W + 0.65, t);
    // After the hit: a chaser backpedals two steps toward `back` (in his space), others stay.
    if (pl.react === "chase") {
      const b1 = mixV(lB, back, 0.45);
      const b2 = mixV(rB, back, 0.85);
      lf = t > H + 0.15 ? step(t, H + 0.15, H + 0.5, lB, b1, 0.12) : lf;
      rf = t > H + 0.4 ? step(t, H + 0.4, H + 0.8, rB, b2, 0.14) : rf;
      hz = 0.35 + (back.z - 0.35) * smooth(H + 0.15, H + 0.8, t) * 0.7;
    }
    const sway = Math.sin(t * 1.7 + pl.phase) * 0.012;
    const hands = t < S - 0.1 ? "side" : t < H + 0.45 ? "knees" : pl.react === "hands-head" ? "head" : pl.react === "hips" ? "hips" : pl.react === "chase" ? (t > H + 1.1 ? "head" : "up") : "side";
    return {
      hips: { p: v(sway, hipY - 0.02 - set * 0.16, hz), yaw: 0, pitch: set * 0.35, roll: 0 },
      chest: { yaw: 0, pitch: set * 0.55 + 0.04, roll: sway * 2 },
      look: { at: watch },
      footL: { at: lf, pole: v(0.2, 0, 1), dir: v(0.1, 0, 1) },
      footR: { at: rf, pole: v(-0.2, 0, 1), dir: v(-0.1, 0, 1) },
      grip: { l: 0.35, r: 0.35 },
      hands,
    };
  };
}

/** Hand targets for a fielder's hands, relative to his shoulders. */
export function fielderHands(kind: "knees" | "hips" | "head" | "side" | "up", sh: { l: V3; r: V3 }, knee: { l: V3; r: V3 }, t: number, phase: number) {
  const breathe = Math.sin(t * 2.1 + phase) * 0.01;
  switch (kind) {
    case "knees":
      return { l: { at: v(knee.l.x + 0.03, knee.l.y + 0.06, knee.l.z + 0.08), pole: v(0.7, 0, -0.5) }, r: { at: v(knee.r.x - 0.03, knee.r.y + 0.06, knee.r.z + 0.08), pole: v(-0.7, 0, -0.5) } };
    case "hips":
      return { l: { at: v(sh.l.x + 0.05, sh.l.y - 0.42, sh.l.z - 0.04), pole: v(1, 0, -0.4) }, r: { at: v(sh.r.x - 0.05, sh.r.y - 0.42, sh.r.z - 0.04), pole: v(-1, 0, -0.4) } };
    case "head":
      return { l: { at: v(sh.l.x - 0.12, sh.l.y + 0.33, sh.l.z + 0.02), pole: v(1, 0.3, 0) }, r: { at: v(sh.r.x + 0.12, sh.r.y + 0.33, sh.r.z + 0.02), pole: v(-1, 0.3, 0) } };
    case "up":
      return { l: { at: v(sh.l.x + 0.15, sh.l.y + 0.42, sh.l.z + 0.15), pole: v(1, 0, -0.2) }, r: { at: v(sh.r.x - 0.15, sh.r.y + 0.42, sh.r.z + 0.15), pole: v(-1, 0, -0.2) } };
    default:
      return { l: { at: v(sh.l.x + 0.08, sh.l.y - 0.52 + breathe, sh.l.z + 0.06), pole: v(0.4, 0, -1) }, r: { at: v(sh.r.x - 0.08, sh.r.y - 0.52 + breathe, sh.r.z + 0.06), pole: v(-0.4, 0, -1) } };
  }
}
