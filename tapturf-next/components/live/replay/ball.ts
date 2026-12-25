/**
 * The ball as a thing in the air: gravity, a tennis ball's drag, its bounce on artificial turf, the bat, the net and
 * the roll after. Every flight is solved so the ball does what the scorecard says it did (a six reaches the net on
 * the full), from where the bowler's hand lets it go to where it comes to rest. Pure and deterministic: the same
 * plan always gives the same path, so a preview and the export are the same frames.
 *
 * Where the ball went is not in the scorecard: the pitch, the contact and the net it reached are the engine's own
 * believable choice for the result, never presented as recorded.
 */

export type V = { x: number; y: number; z: number };
export const vec = (x: number, y: number, z: number): V => ({ x, y, z });
const add = (a: V, b: V, s = 1): V => vec(a.x + b.x * s, a.y + b.y * s, a.z + b.z * s);
const len = (a: V) => Math.hypot(a.x, a.y, a.z);

export type BallKind = "tennis" | "leather";
export const BALL = {
  tennis: { r: 0.033, k: 0.0105, bounce: 0.72, grip: 0.78, roll: 0.9 },
  leather: { r: 0.036, k: 0.0053, bounce: 0.5, grip: 0.88, roll: 1.3 },
} as const;
const G = 9.81;
const DT = 1 / 960;

export type Event = { t: number; kind: "release" | "pitch" | "bat" | "net" | "bounce" | "rest"; p: V; speed: number };
export type Flight = {
  /** Where the ball is at a time (seconds on the delivery's clock), and its velocity. */
  at: (t: number) => { p: V; v: V; spin: number };
  events: Event[];
  release: number;
  pitch: number;
  contact: number;
  impact: number | null;
  end: number;
};

type Sample = { t: number; p: V; v: V };

/** Steps a ball through the air (drag ∝ v²) until `stop` says so; returns the samples. */
function fly(p0: V, v0: V, t0: number, kind: BallKind, stop: (p: V, v: V, t: number) => boolean, maxT = 6): Sample[] {
  const k = BALL[kind].k;
  let p = { ...p0 };
  let v = { ...v0 };
  let t = t0;
  const out: Sample[] = [{ t, p: { ...p }, v: { ...v } }];
  while (t - t0 < maxT) {
    const s = len(v);
    // Semi-implicit Euler at 960 Hz: plenty for a ball.
    v = vec(v.x - k * s * v.x * DT, v.y - (G + k * s * v.y) * DT, v.z - k * s * v.z * DT);
    p = add(p, v, DT);
    t += DT;
    out.push({ t, p: { ...p }, v: { ...v } });
    if (stop(p, v, t)) break;
  }
  return out;
}

/** The launch velocity from p0, at speed s, that lands on `target` (y = target.y), found by bisection on elevation. */
function aimAt(p0: V, target: V, s: number, kind: BallKind, high = false): V {
  const dx = target.x - p0.x;
  const dz = target.z - p0.z;
  const hd = Math.hypot(dx, dz);
  const dir = { x: dx / hd, z: dz / hd };
  const reach = (el: number) => {
    const v0 = vec(dir.x * Math.cos(el) * s, Math.sin(el) * s, dir.z * Math.cos(el) * s);
    // Where the ball crosses the target's horizontal distance, its height there.
    const path = fly(p0, v0, 0, kind, (p) => (p.x - p0.x) * dir.x + (p.z - p0.z) * dir.z >= hd || p.y < -1, 8);
    const last = path[path.length - 1];
    const along = (last.p.x - p0.x) * dir.x + (last.p.z - p0.z) * dir.z;
    return along >= hd ? last.p.y : -100;
  };
  // Low arcs: below 25 degrees the height at the target rises with elevation; high arcs from 45 up fall.
  let lo = high ? 0.75 : -0.6;
  let hi = high ? 1.35 : 0.6;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const y = reach(mid);
    if ((y < target.y) !== high) lo = mid;
    else hi = mid;
  }
  const el = (lo + hi) / 2;
  return vec(dir.x * Math.cos(el) * s, Math.sin(el) * s, dir.z * Math.cos(el) * s);
}

/** The bounce off the turf: the height comes back by the ball's bounce, the ground grips the speed along it. */
function bounceOff(v: V, kind: BallKind): V {
  const b = BALL[kind];
  return vec(v.x * b.grip, -v.y * b.bounce, v.z * b.grip);
}

export type DeliveryPlan = {
  kind: BallKind;
  /** The hand's position and the time at release. */
  releaseAt: number;
  releaseP: V;
  /** Speed out of the hand, m/s (a standing over-arm tennis ball: about 22). */
  speed: number;
  /** Where it pitches (y 0). */
  pitchP: V;
  /** The shot: the net point it reaches on the full (a six), or a ground point (a four along the turf). */
  shot: { kind: "loft"; target: V; speed: number } | { kind: "ground"; target: V; speed: number } | { kind: "none" };
  /** Where the bat meets it: the delivery is solved to pass through z = contactZ; the hit happens there. */
  contactZ: number;
  /** The box: walls at |x| = halfX, |z| = halfZ, net height. */
  box: { halfX: number; halfZ: number; netH: number };
};

/** The whole flight of one delivery, from the hand to rest. */
export function solveDelivery(pl: DeliveryPlan): Flight {
  const r = BALL[pl.kind].r;
  const events: Event[] = [];
  // 1. Hand to pitch: aimed so it lands on the pitch point.
  const v0 = aimAt(pl.releaseP, { ...pl.pitchP, y: r }, pl.speed, pl.kind);
  const toPitch = fly(pl.releaseP, v0, pl.releaseAt, pl.kind, (p) => p.y <= r);
  const pitchS = toPitch[toPitch.length - 1];
  events.push({ t: pl.releaseAt, kind: "release", p: pl.releaseP, speed: pl.speed });
  events.push({ t: pitchS.t, kind: "pitch", p: pitchS.p, speed: len(pitchS.v) });
  // 2. Off the pitch to the bat.
  const vb = bounceOff(pitchS.v, pl.kind);
  const toBat = fly({ ...pitchS.p, y: r }, vb, pitchS.t, pl.kind, (p) => p.z >= pl.contactZ);
  const batS = toBat[toBat.length - 1];
  const samples: Sample[] = [...toPitch, ...toBat.slice(1)];
  let impact: number | null = null;
  if (pl.shot.kind === "none") {
    // Left alone or missed: on to the keeper (the caller stops showing it there).
    const on = fly(batS.p, batS.v, batS.t, pl.kind, (p) => p.z > pl.box.halfZ - 1 || p.y < r, 2);
    samples.push(...on.slice(1));
  } else {
    events.push({ t: batS.t, kind: "bat", p: batS.p, speed: len(batS.v) });
    const out = pl.shot.kind === "loft" ? aimAt(batS.p, pl.shot.target, pl.shot.speed, pl.kind) : aimAt(batS.p, { ...pl.shot.target, y: r }, pl.shot.speed, pl.kind);
    // 3. Off the bat: until it meets a wall of the box (the net) or the ground.
    const hitWall = (p: V) => Math.abs(p.x) >= pl.box.halfX - r - 0.25 || Math.abs(p.z) >= pl.box.halfZ - r - 0.25 || p.y >= pl.box.netH - 0.5;
    let path = fly(batS.p, out, batS.t, pl.kind, (p) => hitWall(p) || p.y <= r);
    samples.push(...path.slice(1));
    let s = path[path.length - 1];
    if (hitWall(s.p) && s.p.y > r) {
      impact = s.t;
      events.push({ t: s.t, kind: "net", p: s.p, speed: len(s.v) });
      // 4. The net takes nearly all of it: a soft give and the ball drops, a little away from the net.
      const n = Math.abs(s.p.x) >= pl.box.halfX - r - 0.25 ? vec(-Math.sign(s.p.x), 0, 0) : Math.abs(s.p.z) >= pl.box.halfZ - r - 0.25 ? vec(0, 0, -Math.sign(s.p.z)) : vec(0, -1, 0);
      const vn = s.v.x * n.x + s.v.y * n.y + s.v.z * n.z;
      const vt = add(s.v, n, -vn);
      // The give: the ball travels on 0.35 m into the net over a tenth of a second, then is let go back.
      const inP = add(s.p, s.v, 0.35 / Math.max(1, len(s.v)));
      const steps = 48;
      for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        const e = Math.sin(f * Math.PI) * (1 - f * 0.3);
        samples.push({ t: s.t + f * 0.11, p: vec(s.p.x + (inP.x - s.p.x) * e, s.p.y + (inP.y - s.p.y) * e - f * f * 0.06, s.p.z + (inP.z - s.p.z) * e), v: vt });
      }
      // A box net is slack: it kills the speed along it and pushes the ball off gently, so it drops close to the net.
      const back = add(add(vt, vt, -0.88), n, -vn * 0.05);
      const pBack = samples[samples.length - 1].p;
      path = fly(pBack, back, s.t + 0.11, pl.kind, (p) => p.y <= r);
      samples.push(...path.slice(1));
      s = path[path.length - 1];
    }
    // 5. Bounces, then a roll that slows to rest, kept inside the box.
    let v = s.v;
    let p: V = { ...s.p, y: r };
    let t = s.t;
    for (let b = 0; b < 6 && Math.abs(v.y) > 0.6; b++) {
      events.push({ t, kind: "bounce", p, speed: len(v) });
      v = bounceOff(v, pl.kind);
      const hop = fly(p, v, t, pl.kind, (q) => q.y <= r);
      samples.push(...hop.slice(1));
      const last = hop[hop.length - 1];
      p = { ...last.p, y: r };
      v = last.v;
      t = last.t;
    }
    let sp = Math.hypot(v.x, v.z);
    const dir = sp > 1e-3 ? { x: v.x / sp, z: v.z / sp } : { x: 0, z: 1 };
    while (sp > 0.05) {
      sp = Math.max(0, sp - BALL[pl.kind].roll * DT * 4);
      p = vec(p.x + dir.x * sp * DT * 4, r, p.z + dir.z * sp * DT * 4);
      if (Math.abs(p.x) > pl.box.halfX - 0.3) dir.x = -dir.x * 0.4;
      if (Math.abs(p.z) > pl.box.halfZ - 0.3) dir.z = -dir.z * 0.4;
      t += DT * 4;
      samples.push({ t, p: { ...p }, v: vec(dir.x * sp, 0, dir.z * sp) });
    }
    events.push({ t, kind: "rest", p, speed: 0 });
  }
  const t0 = samples[0].t;
  const tEnd = samples[samples.length - 1].t;
  // Spin for the seam/fuzz texture: rolling about the axis across the travel, proportional to the distance.
  const dist: number[] = [0];
  for (let i = 1; i < samples.length; i++) dist.push(dist[i - 1] + len(vec(samples[i].p.x - samples[i - 1].p.x, samples[i].p.y - samples[i - 1].p.y, samples[i].p.z - samples[i - 1].p.z)));
  const at = (t: number) => {
    if (t <= t0) return { p: samples[0].p, v: samples[0].v, spin: 0 };
    if (t >= tEnd) return { p: samples[samples.length - 1].p, v: vec(0, 0, 0), spin: dist[dist.length - 1] / r };
    let lo = 0;
    let hi = samples.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (samples[m].t <= t) lo = m;
      else hi = m;
    }
    const a = samples[lo];
    const b = samples[hi];
    const f = (t - a.t) / Math.max(1e-9, b.t - a.t);
    return { p: vec(a.p.x + (b.p.x - a.p.x) * f, a.p.y + (b.p.y - a.p.y) * f, a.p.z + (b.p.z - a.p.z) * f), v: a.v, spin: (dist[lo] + (dist[hi] - dist[lo]) * f) / r };
  };
  return { at, events, release: pl.releaseAt, pitch: pitchS.t, contact: batS.t, impact, end: tEnd };
}
