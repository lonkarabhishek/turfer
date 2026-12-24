import type * as T from "three";
import { posterKit as k, type PosterCtx as Ctx } from "@/components/auction/results/poster";
import { OVER_REEL_HONEST, type ReelBall } from "@/lib/cricket/overReel";
import { CARD_MS, MOMENT_MS, type InningsReel, type MatchReel, type Moment } from "@/lib/cricket/matchReel";
import { commentaryFor, outLine } from "@/lib/cricket/commentary";
import { groundOf, kindLabel, type MatchKind } from "@/lib/cricket/kind";
import type { Cue } from "./overSound";

/**
 * One over of a match as a 3D "video game" highlight (the site owner, 24 Dec 2026: "Can we make something like a
 * video game highlight like players and bowlers bowling and batting actually", "Just like cricket highlights of
 * international cricketers", "Also its Turf Cricket so according to the game type okay"). SAMPLE: one over.
 *
 * Built with three.js (MIT) on a WebGL canvas that is copied onto a 2D canvas each frame, with the score strip and
 * the cards drawn over it (the posters' own tools, posterKit), so the 2D canvas is what the auction video's encoder
 * makes the MP4 from. Everything is worked out from (ball, time): no physics steps and nothing random, so a replay
 * is the same moment drawn again, slower, from another camera, and the same over always makes the same video.
 *
 * What is real: each ball's result and the names and numbers on screen (lib/cricket/overReel.ts, from the
 * scorecard). What is not: the players are generic figures in the two sides' colours (no real likeness), and the
 * shots, the field and the camera are animation picked from each result; the video says so (OVER_REEL_HONEST) at
 * the start, the end, and in a line under the score strip. The ground follows the match's type: a netted box under
 * floodlights for box cricket (and when no type was saved: the site owner calls it turf cricket), an open ground
 * with a boundary rope, or a street for gully; an underarm type bowls underarm; tennis or leather ball by type.
 */

export const W = 1080;
export const H = 1920;
const FPS = 30;

type Three = typeof T;
type V3 = { x: number; y: number; z: number };
const v3 = (x: number, y: number, z: number): V3 => ({ x, y, z });
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
const easeOut = (v: number) => 1 - Math.pow(1 - clamp01(v), 3);
const mix3 = (a: V3, b: V3, t: number): V3 => v3(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/* ------------------------------------------------------------------ */
/* The ground, by the match's type                                      */
/* ------------------------------------------------------------------ */

type Ground = {
  kind: "box" | "open" | "gully";
  /** Half the playing area across (x) and along (z). */
  halfX: number;
  halfZ: number;
  /** Pitch length, stumps to stumps. */
  pitch: number;
  netHeight: number;
  /** "tennis" or "leather". */
  ball: "tennis" | "leather";
  underarm: boolean;
  /**
   * Over arm from a standing start, no run-up (the site owner, 24 Dec 2026: "Over arm means standing and bowling"):
   * box and gully over arm, and box or gully with no bowling style saved (as turf cricket mostly is played). The
   * "proper" kinds and the open ground keep a full run-up.
   */
  standing: boolean;
};

function groundFor(kind: MatchKind | null): Ground {
  const g = kind ? groundOf(kind) : "box";
  const ball: Ground["ball"] = kind === "open-cork" || kind === "box-proper" || kind === "gully-proper" ? "leather" : "tennis";
  const underarm = kind === "box-underarm" || kind === "gully-underarm";
  const standing = !underarm && (kind === null || kind === "box" || kind === "box-overarm" || kind === "gully" || kind === "gully-overarm");
  if (g === "open") return { kind: "open", halfX: 34, halfZ: 34, pitch: 20.12, netHeight: 0, ball, underarm, standing: false };
  if (g === "gully") return { kind: "gully", halfX: 6, halfZ: 26, pitch: 17, netHeight: 0, ball, underarm, standing };
  return { kind: "box", halfX: 11, halfZ: 17, pitch: 18, netHeight: 9, ball, underarm, standing };
}

/* ------------------------------------------------------------------ */
/* One ball's plan: where everything is, worked out from the result     */
/* ------------------------------------------------------------------ */

const T_RUN = 250; // bowler starts the run-up
const T_REL = 2250; // release
const T_BOUNCE = 2620;
const T_HIT = 2850; // the ball reaches the bat

type Plan = {
  ball: ReelBall;
  i: number;
  /** Length of the ball's segment, ms. */
  ms: number;
  /** A slow replay after it, ms (0: none). */
  replayMs: number;
  /** The ball after the hit. */
  path: (t: number) => V3;
  /** When the ball is at rest, out of play, in a fielder's hands or the net, ms. */
  doneAt: number;
  /** Where the hit was meant to go (unit vector on the ground). */
  dir: V3;
  /** The fielder who goes to the ball: index into the fielders, the spot and when they get there. */
  chaser: { idx: number; to: V3; at: number } | null;
  /** The net or rope it hit, and when (a six or a four). */
  impact: { at: number; p: V3; normal: V3 } | null;
  /** Runs the batters run, and when each run ends. */
  runs: number;
  /** The card's moment. */
  cardAt: number;
};

function fieldSpots(g: Ground, n: number): V3[] {
  const L = g.pitch / 2;
  const box: V3[] = [v3(-6.5, 0, L - 1), v3(-7.5, 0, L - 7.5), v3(-4, 0, -L + 5), v3(4, 0, -L + 5), v3(7.5, 0, L - 6), v3(8, 0, L + 1.5), v3(3.5, 0, L + 6), v3(-3, 0, L + 4.5), v3(0.5, 0, -L - 4)];
  const open: V3[] = [v3(-12, 0, L - 2), v3(-20, 0, L - 14), v3(-8, 0, -L - 6), v3(8, 0, -L - 6), v3(18, 0, L - 12), v3(16, 0, L + 4), v3(8, 0, L + 18), v3(-4, 0, L + 3.5), v3(-26, 0, -6), v3(25, 0, -10)];
  const gully: V3[] = [v3(-3, 0, L - 2), v3(3, 0, L - 5), v3(-3.5, 0, -L + 3), v3(3.5, 0, -L + 3), v3(4, 0, L + 3), v3(-4, 0, L + 5), v3(0, 0, -L - 6)];
  const list = g.kind === "open" ? open : g.kind === "gully" ? gully : box;
  return list.slice(0, Math.max(2, Math.min(list.length, n)));
}

/** Where a ground ball or a lofted one meets the box's nets or the open ground's rope, along dir from p. */
function wallDistance(g: Ground, p: V3, d: V3): number {
  if (g.kind === "open") {
    // The rope: a circle of radius halfX around the middle.
    const r = g.halfX - 1;
    const b = p.x * d.x + p.z * d.z;
    const c = p.x * p.x + p.z * p.z - r * r;
    return -b + Math.sqrt(Math.max(0, b * b - c));
  }
  const tx = d.x > 0 ? (g.halfX - 0.25 - p.x) / d.x : d.x < 0 ? (-g.halfX + 0.25 - p.x) / d.x : Infinity;
  const tz = d.z > 0 ? (g.halfZ - 0.25 - p.z) / d.z : d.z < 0 ? (-g.halfZ + 0.25 - p.z) / d.z : Infinity;
  return Math.min(tx, tz);
}

function planBall(g: Ground, b: ReelBall, i: number, fielders: V3[], catcherIdx: number): Plan {
  const L = g.pitch / 2;
  const contact = v3(0.18, 0.78, L - 0.95);
  const a = (b.angle * Math.PI) / 180;
  const dir = v3(Math.sin(a), 0, -Math.cos(a));
  const G = 9.8;
  const after = (t: number) => (t - T_HIT) / 1000;
  const nearest = (p: V3) => {
    let best = 0;
    let bd = Infinity;
    fielders.forEach((f, j) => {
      const dd = Math.hypot(f.x - p.x, f.z - p.z);
      if (dd < bd) {
        bd = dd;
        best = j;
      }
    });
    return { idx: best, d: bd };
  };
  const base = { ball: b, i, dir, replayMs: 0, runs: 0, impact: null as Plan["impact"], chaser: null as Plan["chaser"] };
  if (b.shot === "loft") {
    const speed = g.kind === "open" ? 31 : 24;
    const elev = ((g.kind === "open" ? 34 : 27) * Math.PI) / 180;
    const vh = speed * Math.cos(elev);
    const vy = speed * Math.sin(elev);
    const dist = wallDistance(g, contact, dir);
    const tw = dist / vh;
    const yAt = (s: number) => contact.y + vy * s - 0.5 * G * s * s;
    const hitWall = g.kind === "box" && yAt(tw) < g.netHeight - 0.4 && yAt(tw) > 0.2;
    const pAt = (s: number) => v3(contact.x + dir.x * vh * s, yAt(s), contact.z + dir.z * vh * s);
    const impactP = pAt(tw);
    const normal = g.kind === "box" ? (Math.abs(impactP.x) > g.halfX - 0.6 ? v3(-Math.sign(impactP.x), 0, 0) : v3(0, 0, -Math.sign(impactP.z))) : v3(-dir.x, 0, -dir.z);
    const path = (t: number) => {
      const s = after(t);
      if (s <= tw || !hitWall) {
        const p = pAt(Math.min(s, g.kind === "open" ? tw + 0.9 : tw));
        if (!hitWall && s > tw) return pAt(s);
        return p;
      }
      // Into the net, then it drops down it.
      const ds = s - tw;
      const sag = Math.min(0.5, ds * 2.4);
      const y = Math.max(0.04, impactP.y - 0.5 * G * ds * ds * 0.8);
      return v3(impactP.x - normal.x * sag * 0.6, y, impactP.z - normal.z * sag * 0.6);
    };
    const hitMs = T_HIT + tw * 1000;
    return { ...base, ms: 6400, path, doneAt: hitMs + 900, impact: { at: hitMs, p: impactP, normal }, cardAt: Math.min(hitMs, T_HIT + 800) };
  }
  if (b.shot === "skier") {
    const catchSpot0 = fielders[catcherIdx] ?? v3(6, 0, L - 6);
    const vy = g.kind === "open" ? 18 : 14.5;
    const hands = 1.9;
    const T = (vy + Math.sqrt(vy * vy - 2 * G * (hands - contact.y))) / G;
    // The catch lands a few strides from where the fielder stood.
    const land = v3(catchSpot0.x * 0.88 + dir.x * 1.5, hands, catchSpot0.z * 0.92);
    const hv = v3((land.x - contact.x) / T, 0, (land.z - contact.z) / T);
    const path = (t: number) => {
      const s = Math.min(after(t), T);
      return v3(contact.x + hv.x * s, contact.y + vy * s - 0.5 * G * s * s, contact.z + hv.z * s);
    };
    const at = T_HIT + T * 1000;
    return { ...base, ms: 8200, replayMs: 3600, path, doneAt: at, chaser: { idx: catcherIdx, to: v3(land.x, 0, land.z), at: at - 250 }, cardAt: at + 250 };
  }
  if (b.shot === "push" || b.shot === "drive") {
    const four = b.shot === "drive";
    const v0 = four ? 26 : 12;
    const decel = four ? 4 : 6.5;
    const stopS = v0 / decel;
    const reach = (s: number) => v0 * s - 0.5 * decel * s * s;
    const wallD = wallDistance(g, contact, dir);
    let stopD = reach(stopS);
    if (four) stopD = wallD;
    const target = v3(contact.x + dir.x * Math.min(stopD, wallD), 0.036, contact.z + dir.z * Math.min(stopD, wallD));
    const near = nearest(target);
    const tStop = four ? (v0 - Math.sqrt(Math.max(0, v0 * v0 - 2 * decel * wallD))) / decel : stopS;
    // The fielder reaches it as it slows to a stop (and dives the last strides), never before it is there.
    const chaseAt = T_HIT + (four ? 1600 : Math.max(900, tStop * 1000 * 0.9, (near.d / 6.5) * 1000 + 300));
    const path = (t: number) => {
      const s = after(t);
      const sd = Math.min(s, tStop);
      const d = Math.min(reach(sd), wallD);
      const p = v3(contact.x + dir.x * d, 0.036 + Math.max(0, 0.7 - s * 3) * 0.5, contact.z + dir.z * d);
      // Picked up and thrown back to the keeper once the fielder has it.
      const pickT = (chaseAt - T_HIT) / 1000;
      if (!four && s > pickT) {
        const k2 = clamp01((s - pickT - 0.35) / 0.7);
        const keeper = v3(0.2, 1.1, L + 1.8);
        const from = v3(near.idx >= 0 ? target.x : p.x, 1.4, target.z);
        return s - pickT < 0.35 ? from : v3(lerp(from.x, keeper.x, k2), lerp(from.y, keeper.y, k2) + Math.sin(k2 * Math.PI) * 2, lerp(from.z, keeper.z, k2));
      }
      return p;
    };
    const runs = four ? 0 : Math.max(1, Math.min(3, b.total));
    const ms = four ? 6000 : 5200 + runs * 1500;
    return { ...base, ms, path, doneAt: four ? T_HIT + tStop * 1000 : chaseAt + 1100, runs, chaser: { idx: near.idx, to: v3(target.x, 0, target.z), at: chaseAt }, impact: four ? { at: T_HIT + tStop * 1000, p: target, normal: v3(-dir.x, 0, -dir.z) } : null, cardAt: four ? T_HIT + tStop * 1000 - 200 : T_HIT + 1200 };
  }
  if (b.shot === "bowled") {
    const stumps = v3(0, 0.45, L);
    const path = (t: number) => {
      const s = after(t);
      if (s < 0.07) return mix3(contact, stumps, s / 0.07);
      const ds = s - 0.07;
      return v3(stumps.x + ds * 1.5, Math.max(0.04, stumps.y - ds * 1.2), stumps.z + ds * 3);
    };
    return { ...base, ms: 6000, replayMs: 3000, path, doneAt: T_HIT + 900, cardAt: T_HIT + 500 };
  }
  // defend, leave, pad, stumped, runOut, wides: dead at the feet or into the keeper's gloves.
  const keeper = v3(0.25, 0.75, L + 1.9);
  const path = (t: number) => {
    const s = after(t);
    if (b.shot === "defend" || b.shot === "pad") {
      const d = Math.min(2.2, 2.2 * easeOut(s / 0.9));
      return v3(contact.x - 0.1 + dir.x * d, Math.max(0.036, 0.6 - s * 2.5), contact.z - d);
    }
    return s < 0.18 ? mix3(contact, keeper, s / 0.18) : keeper;
  };
  return { ...base, ms: 5000, path, doneAt: T_HIT + 900, cardAt: T_HIT + 600 };
}

/** The ball before the hit: release, bounce, the bat. */
function deliveryAt(g: Ground, t: number): V3 {
  const L = g.pitch / 2;
  const rel = g.underarm ? v3(0.35, 0.55, -L + 0.9) : v3(0.42, 2.2, -L + 0.85);
  const bounce = v3(0.12, 0.036, g.underarm ? -1 : L - 5.2);
  const bat = v3(0.18, 0.78, L - 0.95);
  if (t < T_BOUNCE) {
    const s = clamp01((t - T_REL) / (T_BOUNCE - T_REL));
    const p = mix3(rel, bounce, s);
    p.y = lerp(rel.y, bounce.y, s * s) + Math.sin(s * Math.PI) * (g.underarm ? 0.25 : 0.05);
    return p;
  }
  const s = clamp01((t - T_BOUNCE) / (T_HIT - T_BOUNCE));
  const p = mix3(bounce, bat, s);
  p.y = bounce.y + (bat.y - bounce.y) * Math.sin((s * Math.PI) / 2);
  return p;
}

/* ------------------------------------------------------------------ */
/* Figures                                                              */
/* ------------------------------------------------------------------ */


type Look = { shirt: string; pants: string; skin: string; head: "helmet" | "cap" | "hat"; cap: string; pads?: boolean; gloves?: boolean; keeper?: boolean; bat?: boolean; seed: number };

/** Textures the figures share: faces, jerseys (with a name and number on the back), made once each. */
type Kit = { face: (skin: string, seed: number) => T.Texture; jersey: (color: string, name: string | null, number: number | null) => T.Material };

function makeKit(THREE: Three): Kit {
  const faces = new Map<string, T.Texture>();
  const jerseys = new Map<string, T.Material>();
  const shade = (hex: string, f: number) => {
    const c = new THREE.Color(hex);
    c.multiplyScalar(f);
    return `#${c.getHexString()}`;
  };
  return {
    // A face on a sphere's map: the sphere's front (+z) is a quarter of the way across.
    face: (skin, seed) => {
      const key = `${skin}:${seed % 7}`;
      let t = faces.get(key);
      if (!t) {
        t = canvasTex(THREE, 256, 128, (c) => {
          c.fillStyle = skin;
          c.fillRect(0, 0, 256, 128);
          const x = 64;
          // Hair on top, a darker jaw for some.
          c.fillStyle = "#1b120c";
          c.fillRect(0, 0, 256, 30 + (seed % 3) * 3);
          if (seed % 3 === 0) {
            // Stubble.
            c.fillStyle = shade(skin, 0.72);
            c.beginPath();
            c.ellipse(x, 96, 30, 18, 0, 0, Math.PI * 2);
            c.fill();
          } else if (seed % 5 === 2) {
            // A full beard.
            c.fillStyle = "#1b120c";
            c.beginPath();
            c.ellipse(x, 100, 33, 22, 0, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = skin;
            c.beginPath();
            c.ellipse(x, 86, 10, 5, 0, 0, Math.PI * 2);
            c.fill();
          }
          if (seed % 4 === 1) {
            // A moustache.
            c.fillStyle = "#1b120c";
            c.beginPath();
            c.ellipse(x, 80, 13, 3.5, 0, 0, Math.PI * 2);
            c.fill();
          }
          for (const dx of [-15, 15]) {
            c.fillStyle = "#f8fafc";
            c.beginPath();
            c.ellipse(x + dx, 58, 7, 4.5, 0, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = "#2b1a10";
            c.beginPath();
            c.arc(x + dx + (dx > 0 ? -1 : 1), 58, 3.2, 0, Math.PI * 2);
            c.fill();
            c.strokeStyle = "#1b120c";
            c.lineWidth = 3;
            c.beginPath();
            c.moveTo(x + dx - 9, 48 + (dx > 0 ? 1 : 0));
            c.lineTo(x + dx + 8, 47);
            c.stroke();
          }
          c.fillStyle = shade(skin, 0.82);
          c.fillRect(x - 3, 60, 6, 16);
          c.strokeStyle = "#5b2a22";
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(x - 9, 86);
          c.quadraticCurveTo(x, 90, x + 9, 86);
          c.stroke();
        });
        faces.set(key, t);
      }
      return t;
    },
    // The jersey round the torso: the front is the map's edge, the back its middle (a lathe's map).
    jersey: (color, name, number) => {
      const key = `${color}:${name}:${number}`;
      let m = jerseys.get(key);
      if (!m) {
        const tex = canvasTex(THREE, 512, 256, (c) => {
          c.fillStyle = color;
          c.fillRect(0, 0, 512, 256);
          // Darker side panels, a lighter yoke, the collar at the front.
          c.fillStyle = shade(color, 0.62);
          c.fillRect(104, 0, 48, 256);
          c.fillRect(360, 0, 48, 256);
          c.fillStyle = shade(color, 1.25);
          c.fillRect(0, 0, 512, 22);
          c.fillStyle = "#f8fafc";
          c.fillRect(0, 0, 512, 6);
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(22, 0);
          c.lineTo(0, 46);
          c.fill();
          c.beginPath();
          c.moveTo(512, 0);
          c.lineTo(490, 0);
          c.lineTo(512, 46);
          c.fill();
          // TapTurf on the front, both sides of the seam.
          c.fillStyle = "rgba(255,255,255,0.85)";
          c.font = "bold 20px sans-serif";
          c.textAlign = "left";
          c.fillText("TURF", 6, 120);
          c.textAlign = "right";
          c.fillText("TAP", 506, 120);
          if (name || number !== null) {
            c.fillStyle = "#ffffff";
            c.textAlign = "center";
            if (name) {
              c.font = "bold 26px sans-serif";
              c.fillText(name.toUpperCase().slice(0, 12), 256, 78);
            }
            if (number !== null) {
              c.font = "bold 92px sans-serif";
              c.fillText(String(number), 256, 170);
            }
          }
        });
        m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
        jerseys.set(key, m);
      }
      return m;
    },
  };
}

type Rig = {
  root: T.Group;
  hips: T.Group;
  torso: T.Group;
  /** The jersey, to put a name and number on. */
  shirt: T.Mesh;
  head: T.Group;
  shoulderL: T.Group;
  shoulderR: T.Group;
  elbowL: T.Group;
  elbowR: T.Group;
  hipL: T.Group;
  hipR: T.Group;
  kneeL: T.Group;
  kneeR: T.Group;
  /** The batter's swing: both arms and the bat turn around the chest. */
  swing: T.Group | null;
  bat: T.Group | null;
};

function makeRig(THREE: Three, look: Look, mats: Map<string, T.Material>, kit: Kit): Rig {
  const mat = (c: string, rough = 0.75) => {
    const key = `${c}:${rough}`;
    let m = mats.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0.02 });
      mats.set(key, m);
    }
    return m;
  };
  const mesh = (geo: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) => {
    const me = new THREE.Mesh(geo, m);
    me.position.set(x, y, z);
    me.castShadow = true;
    return me;
  };
  /** A limb segment hanging down from its joint: wider at the top. */
  const limb = (rTop: number, rBot: number, len: number, m: T.Material, from = 0) => mesh(new THREE.CylinderGeometry(rTop, rBot, len, 12), m, 0, -from - len / 2);
  /** A limb with a muscle's swell (a lathe): widest at `bulge` of the way down, as a biceps, a forearm or a calf is. */
  const muscle = (rTop: number, rMid: number, rBot: number, len: number, m: T.Material, from = 0, bulge = 0.35) => {
    const pts = [
      [rBot * 0.85, -len],
      [rBot, -len * 0.93],
      [lerp(rMid, rBot, 0.55), -len * (bulge + (1 - bulge) * 0.55)],
      [rMid, -len * bulge],
      [lerp(rTop, rMid, 0.5), -len * bulge * 0.45],
      [rTop, -len * 0.04],
      [rTop * 0.85, 0],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    return mesh(new THREE.LatheGeometry(pts, 14), m, 0, -from, 0);
  };
  const group = () => new THREE.Group();
  const skinM = mat(look.skin, 0.62);
  const trimM = mat("#f8fafc", 0.6);
  const pantsM = mat(look.pants, 0.8);
  const shirtM = kit.jersey(look.shirt, null, null);
  // Sleeves and shoulders: the jersey's colour, without its print.
  const sleeveM = mat(look.shirt, 0.7);
  const root = group();
  const hips = group();
  hips.position.y = 0.98;
  root.add(hips);
  const pelvis = mesh(new THREE.SphereGeometry(0.16, 16, 12), pantsM, 0, 0.02, 0);
  pelvis.scale.set(1.05, 0.75, 0.78);
  hips.add(pelvis);
  const torso = group();
  hips.add(torso);
  // The torso: a lathe from the waist to the neck, flattened front to back.
  const profile = [
    [0.135, 0],
    [0.15, 0.1],
    [0.175, 0.24],
    [0.195, 0.36],
    [0.19, 0.46],
    [0.14, 0.53],
    [0.06, 0.57],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const shirt = mesh(new THREE.LatheGeometry(profile, 24), shirtM);
  shirt.scale.set(1, 1, 0.68);
  torso.add(shirt);
  for (const sx of [-1, 1]) torso.add(mesh(new THREE.SphereGeometry(0.07, 12, 10), sleeveM, 0.18 * sx, 0.465, 0));
  torso.add(mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.12, 12), skinM, 0, 0.6, 0));
  // The collar.
  const collar = mesh(new THREE.TorusGeometry(0.058, 0.012, 6, 18), trimM, 0, 0.56, 0);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1.1, 0.8, 1);
  torso.add(collar);
  const head = group();
  head.position.y = 0.75;
  torso.add(head);
  const faceM = new THREE.MeshStandardMaterial({ map: kit.face(look.skin, look.seed), roughness: 0.6 });
  const skull = mesh(new THREE.SphereGeometry(0.105, 24, 18), faceM);
  skull.scale.set(0.92, 1.1, 1);
  head.add(skull);
  for (const sx of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.024, 8, 6), skinM, 0.095 * sx, 0, 0));
  // Hair, showing round the cap or helmet: short, fuller or cropped by the player.
  const hairLen = [1, 1.06, 0.97][look.seed % 3];
  const hair = mesh(new THREE.SphereGeometry(0.108, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), mat(["#120c08", "#1f140c", "#2a1a10"][look.seed % 3], 0.85), 0, 0.012, -0.014);
  hair.scale.set(0.96 * hairLen, 1.1 * hairLen, 1.03 * hairLen);
  hair.rotation.x = -0.35;
  head.add(hair);
  const nose = mesh(new THREE.ConeGeometry(0.016, 0.04, 8), skinM, 0, -0.005, 0.105);
  nose.rotation.x = Math.PI / 2;
  head.add(nose);
  if (look.head === "helmet") {
    const shell = mesh(new THREE.SphereGeometry(0.128, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), mat(look.cap, 0.3));
    shell.position.y = 0.025;
    head.add(shell);
    const peak = mesh(new THREE.BoxGeometry(0.17, 0.012, 0.07), mat(look.cap, 0.3), 0, 0.05, 0.12);
    peak.rotation.x = 0.25;
    head.add(peak);
    // The grille: bars across the face and one down the middle.
    const steel = mat("#cbd5e1", 0.25);
    for (const [y, r] of [
      [-0.01, 0.112],
      [-0.05, 0.106],
      [-0.09, 0.096],
    ] as const) {
      const bar = mesh(new THREE.TorusGeometry(r, 0.006, 4, 16, Math.PI * 0.75), steel, 0, y, 0);
      bar.rotation.set(Math.PI / 2, 0, Math.PI * 0.125 + Math.PI / 2);
      head.add(bar);
    }
    head.add(mesh(new THREE.BoxGeometry(0.008, 0.1, 0.008), steel, 0, -0.05, 0.112));
  } else {
    const cap = mesh(new THREE.SphereGeometry(0.115, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(look.cap, 0.6));
    cap.position.y = 0.03;
    head.add(cap);
    const r = look.head === "hat" ? 0.19 : 0.1;
    const brim = mesh(new THREE.CylinderGeometry(r, r, 0.01, 18, 1), mat(look.cap, 0.6), 0, 0.035, look.head === "hat" ? 0 : 0.085);
    if (look.head !== "hat") brim.scale.set(1, 1, 0.75);
    head.add(brim);
  }
  /** A hand: a palm, four fingers and a thumb; batting gloves are padded white with a band, a keeper's big and webbed. */
  const makeHand = (side: 1 | -1) => {
    const h = group();
    h.position.y = -0.27;
    const glove = look.gloves;
    const big = look.keeper ? 1.35 : glove ? 1.15 : 1;
    const m = glove ? mat(look.keeper ? "#f3e3c3" : "#f8fafc", 0.7) : skinM;
    const palm = mesh(new THREE.BoxGeometry(0.062 * big, 0.07 * big, 0.03 * big), m, 0, -0.02, 0.004);
    h.add(palm);
    if (glove && !look.keeper) h.add(mesh(new THREE.BoxGeometry(0.064 * big, 0.022, 0.033 * big), mat(look.shirt, 0.6), 0, 0.0, 0.004));
    for (let f = 0; f < 4; f++) {
      const finger = mesh(new THREE.CapsuleGeometry(0.0095 * big, 0.04 * big, 3, 6), m, (-0.022 + f * 0.0147) * big, -0.075 * big, 0.006);
      finger.rotation.x = 0.35 + f * 0.05;
      h.add(finger);
    }
    const thumb = mesh(new THREE.CapsuleGeometry(0.0105 * big, 0.032 * big, 3, 6), m, -0.034 * side * big, -0.03, 0.014);
    thumb.rotation.z = 0.7 * side;
    h.add(thumb);
    return h;
  };
  const arm = (side: 1 | -1) => {
    const shoulder = group();
    shoulder.position.set(0.21 * side, 0.46, 0);
    shoulder.add(limb(0.064, 0.058, 0.13, sleeveM));
    const trim = mesh(new THREE.TorusGeometry(0.058, 0.007, 4, 14), trimM, 0, -0.13, 0);
    trim.rotation.x = Math.PI / 2;
    shoulder.add(trim);
    shoulder.add(muscle(0.05, 0.054, 0.04, 0.17, skinM, 0.12, 0.42));
    const elbow = group();
    elbow.position.y = -0.29;
    shoulder.add(elbow);
    elbow.add(mesh(new THREE.SphereGeometry(0.041, 10, 8), skinM));
    elbow.add(muscle(0.042, 0.046, 0.029, 0.24, skinM, 0, 0.28));
    elbow.add(makeHand(side));
    return { shoulder, elbow };
  };
  const leg = (side: 1 | -1) => {
    const hip = group();
    hip.position.set(0.095 * side, 0, 0);
    hips.add(hip);
    hip.add(muscle(0.09, 0.092, 0.063, 0.44, pantsM, 0, 0.3));
    const knee = group();
    knee.position.y = -0.46;
    hip.add(knee);
    knee.add(mesh(new THREE.SphereGeometry(0.062, 10, 8), pantsM));
    knee.add(muscle(0.058, 0.066, 0.042, 0.43, pantsM, 0, 0.28));
    if (look.pads) {
      // Batting pads: the shin guard with its ridges and the knee roll.
      const padM = mat("#f8fafc", 0.55);
      knee.add(mesh(new THREE.BoxGeometry(0.135, 0.46, 0.09), padM, 0, -0.22, 0.045));
      for (const dx of [-0.04, 0, 0.04]) knee.add(mesh(new THREE.BoxGeometry(0.02, 0.42, 0.02), padM, dx, -0.22, 0.095));
      const roll = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 12), padM, 0, 0.03, 0.06);
      roll.rotation.z = Math.PI / 2;
      knee.add(roll);
    }
    const shoe = mesh(new THREE.SphereGeometry(1, 12, 8), mat("#1f2937", 0.45), 0, -0.47, 0.05);
    shoe.scale.set(0.055, 0.045, 0.13);
    knee.add(shoe);
    knee.add(mesh(new THREE.BoxGeometry(0.1, 0.02, 0.25), mat("#e5e7eb", 0.6), 0, -0.505, 0.05));
    return { hip, knee };
  };
  const L = arm(-1);
  const R = arm(1);
  const lL = leg(-1);
  const lR = leg(1);
  let swing: T.Group | null = null;
  let bat: T.Group | null = null;
  if (look.bat) {
    // The batter's arms and bat swing together around the chest (a readable silhouette from a TV camera's distance).
    swing = group();
    swing.position.set(0, 0.42, 0.08);
    torso.add(swing);
    L.shoulder.position.set(-0.2, 0.05, -0.08);
    R.shoulder.position.set(0.2, 0.05, -0.08);
    swing.add(L.shoulder, R.shoulder);
    L.shoulder.rotation.set(-0.5, 0, 0.75);
    R.shoulder.rotation.set(-0.5, 0, -0.75);
    L.elbow.rotation.set(-0.3, 0, 0);
    R.elbow.rotation.set(-0.3, 0, 0);
    bat = group();
    bat.position.set(0, -0.42, 0.22);
    swing.add(bat);
    const grip = mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.28, 10), mat("#111827", 0.7), 0, -0.06, 0);
    bat.add(grip);
    for (let i = 0; i < 4; i++) bat.add(mesh(new THREE.TorusGeometry(0.02, 0.003, 4, 10), mat("#b91c1c", 0.7), 0, -0.14 + i * 0.05, 0));
    const willow = mat("#e8cf9a", 0.5);
    bat.add(mesh(new THREE.BoxGeometry(0.108, 0.56, 0.035), willow, 0, -0.48, 0.01));
    // The spine down the back of the blade.
    bat.add(mesh(new THREE.BoxGeometry(0.05, 0.5, 0.03), willow, 0, -0.46, -0.018));
    bat.add(mesh(new THREE.BoxGeometry(0.11, 0.08, 0.037), mat("#0f766e", 0.5), 0, -0.3, 0.012));
  } else {
    torso.add(L.shoulder, R.shoulder);
  }
  // No two the same build: height and shoulders by the player.
  root.scale.setScalar(0.94 + hash(look.seed * 3.1) * 0.12);
  torso.scale.x = 0.94 + hash(look.seed * 5.7) * 0.14;
  return { root, hips, torso, shirt, head, shoulderL: L.shoulder, shoulderR: R.shoulder, elbowL: L.elbow, elbowR: R.elbow, hipL: lL.hip, hipR: lR.hip, kneeL: lL.knee, kneeR: lR.knee, swing, bat };
}

/** Turns the head (and a little of the body) towards a point: the ball, mostly. */
function watch(THREE: Three, r: Rig, p: V3, amount = 1): void {
  r.root.updateMatrixWorld(true);
  const local = r.root.worldToLocal(new THREE.Vector3(p.x, p.y, p.z));
  const yaw = Math.max(-1.25, Math.min(1.25, Math.atan2(local.x, local.z)));
  const pitch = Math.max(-0.7, Math.min(0.45, -Math.atan2(local.y - 1.65, Math.hypot(local.x, local.z))));
  r.head.rotation.y = yaw * 0.85 * amount;
  r.head.rotation.x = pitch * amount;
  r.torso.rotation.y += yaw * 0.15 * amount;
}

/** Back to a standing pose (every frame starts here, then each figure is posed for the moment). */
function rest(r: Rig): void {
  r.hips.position.y = 0.98;
  r.hips.rotation.set(0, 0, 0);
  r.torso.rotation.set(0, 0, 0);
  r.head.rotation.set(0, 0, 0);
  for (const j of [r.hipL, r.hipR, r.kneeL, r.kneeR]) j.rotation.set(0, 0, 0);
  if (!r.swing) {
    r.shoulderL.rotation.set(0, 0, -0.12);
    r.shoulderR.rotation.set(0, 0, 0.12);
    r.elbowL.rotation.set(-0.2, 0, 0);
    r.elbowR.rotation.set(-0.2, 0, 0);
  } else r.swing.rotation.set(0, 0, 0);
}

function runPose(r: Rig, phase: number, amp = 1): void {
  const s = Math.sin(phase);
  r.hipL.rotation.x = s * 0.9 * amp;
  r.hipR.rotation.x = -s * 0.9 * amp;
  r.kneeL.rotation.x = Math.max(0, -Math.cos(phase)) * 1.3 * amp + 0.1;
  r.kneeR.rotation.x = Math.max(0, Math.cos(phase)) * 1.3 * amp + 0.1;
  r.torso.rotation.x = 0.22 * amp;
  r.hips.position.y = 0.98 - 0.04 * amp + Math.abs(Math.cos(phase)) * 0.05 * amp;
  if (!r.swing) {
    r.shoulderL.rotation.x = -s * 1.0 * amp;
    r.shoulderR.rotation.x = s * 1.0 * amp;
    r.elbowL.rotation.x = -0.9 * amp;
    r.elbowR.rotation.x = -0.9 * amp;
  }
}

function crouch(r: Rig, depth: number): void {
  r.hips.position.y = 0.98 - 0.16 * depth;
  r.hipL.rotation.x = -0.55 * depth;
  r.hipR.rotation.x = -0.55 * depth;
  r.kneeL.rotation.x = 1.0 * depth;
  r.kneeR.rotation.x = 1.0 * depth;
  r.torso.rotation.x = 0.45 * depth;
}

function armsUp(r: Rig, k2: number, one = false): void {
  if (r.swing) return;
  r.shoulderR.rotation.x = -Math.PI * 0.95 * k2;
  r.elbowR.rotation.x = 0;
  if (!one) {
    r.shoulderL.rotation.x = -Math.PI * 0.95 * k2;
    r.elbowL.rotation.x = 0;
  }
}

/* ------------------------------------------------------------------ */
/* Textures                                                             */
/* ------------------------------------------------------------------ */

function canvasTex(THREE: Three, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]): T.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d")!;
  draw(c);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

/* ------------------------------------------------------------------ */
/* The reel                                                             */
/* ------------------------------------------------------------------ */

/** The reel: its length, a frame at any time, and the sound's cues on the same clock (overSound.ts renders them). */
export type Over3D = {
  totalMs: number;
  draw: (ms: number) => void;
  cues: Cue[];
  /** Where each part of the package starts: the title, innings cards, each moment (by its ball), summaries, result. */
  marks: { kind: string; start: number; ms: number; label: string }[];
  dispose: () => void;
};

/** Each side's colour by its side in the scorecard: a batting in the first innings is usually side a. */
export type Highlights3DOpts = { width: number; height: number; colors: { a: string; b: string }; code?: string };


type Segment =
  | { kind: "title" }
  | { kind: "innings"; inn: number }
  | { kind: "ball"; plan: Plan; replay: boolean }
  | { kind: "summary"; inn: number }
  | { kind: "result" }
  | { kind: "outro" };

/**
 * The whole match's highlights (lib/cricket/matchReel.ts picks the moments): the title, each innings' card, its key
 * moments cut in at the delivery as television does, replays of the biggest, the innings' summary, the result with
 * the scorecard's player of the match, and the end card. Each side bats in its own colours.
 */
export async function buildHighlights3D(reel: MatchReel, out: HTMLCanvasElement, o: Highlights3DOpts): Promise<Over3D> {
  const THREE: Three = await import("three");
  const g = groundFor(reel.kind);
  const L = g.pitch / 2;
  const glCanvas = document.createElement("canvas");
  glCanvas.width = o.width;
  glCanvas.height = o.height;
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setSize(o.width, o.height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const night = g.kind !== "gully";
  scene.background = canvasTex(THREE, 8, 256, (c) => {
    const grd = c.createLinearGradient(0, 0, 0, 256);
    if (night) {
      grd.addColorStop(0, "#02040b");
      grd.addColorStop(0.6, "#0a1530");
      grd.addColorStop(1, "#16264a");
    } else {
      grd.addColorStop(0, "#7cb4e8");
      grd.addColorStop(1, "#e7d3b0");
    }
    c.fillStyle = grd;
    c.fillRect(0, 0, 8, 256);
  });
  scene.fog = new THREE.Fog(night ? "#0a1328" : "#d9c9a8", 45, 140);
  const mats = new Map<string, T.Material>();
  const kit = makeKit(THREE);

  // Light: floodlights (or the sun in a street), one of them casting the shadows.
  scene.add(new THREE.HemisphereLight(night ? "#9fb6ff" : "#ffffff", night ? "#1b2a12" : "#6b5b3e", night ? 0.55 : 1.0));
  const key = new THREE.DirectionalLight(night ? "#fff4e0" : "#fff1d6", night ? 2.6 : 3.2);
  key.position.set(-14, 26, -10);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -22;
  key.shadow.camera.right = 22;
  key.shadow.camera.top = 26;
  key.shadow.camera.bottom = -26;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const fill = new THREE.DirectionalLight("#dbe6ff", night ? 1.1 : 0.6);
  fill.position.set(16, 20, 14);
  scene.add(fill);

  // The ground.
  const turf = canvasTex(
    THREE,
    512,
    512,
    (c) => {
      const stripes = 8;
      for (let i = 0; i < stripes; i++) {
        c.fillStyle = g.kind === "gully" ? (i % 2 ? "#4b4f57" : "#474b52") : i % 2 ? "#2f8f3e" : "#2a8238";
        c.fillRect(0, (i * 512) / stripes, 512, 512 / stripes);
      }
      for (let i = 0; i < 4000; i++) {
        c.fillStyle = `rgba(${hash(i) > 0.5 ? "255,255,255" : "0,0,0"}, ${0.04 + hash(i + 7) * 0.05})`;
        c.fillRect(hash(i + 1) * 512, hash(i + 2) * 512, 1.5, 1.5);
      }
    },
    g.kind === "open" ? [6, 6] : [2, 4],
  );
  const floorSize = g.kind === "open" ? 160 : 70;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(floorSize, floorSize), new THREE.MeshStandardMaterial({ map: turf, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  if (g.kind === "box") {
    // Outside the nets: a dark concrete apron.
    const apron = new THREE.Mesh(new THREE.RingGeometry(Math.hypot(g.halfX, g.halfZ) + 0.5, 70, 48), new THREE.MeshStandardMaterial({ color: "#1d2127", roughness: 1 }));
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = 0.005;
    apron.receiveShadow = true;
    scene.add(apron);
  }
  // The pitch, with its creases.
  const pitchTex = canvasTex(THREE, 128, 1024, (c) => {
    c.fillStyle = g.kind === "gully" ? "#5a5d63" : g.kind === "box" ? "#3aa14b" : "#c9b27a";
    c.fillRect(0, 0, 128, 1024);
    for (let i = 0; i < 1500; i++) {
      c.fillStyle = `rgba(0,0,0,${0.03 + hash(i + 50) * 0.05})`;
      c.fillRect(hash(i + 51) * 128, hash(i + 52) * 1024, 2, 2);
    }
    const zToY = (z: number) => ((z + L + 1.6) / (g.pitch + 3.2)) * 1024;
    // Wear: scuffed patches round both creases, footmarks, ball marks on a good length.
    const worn = g.kind === "box" ? "128,118,74" : g.kind === "open" ? "150,120,80" : "40,40,44";
    for (const end of [-1, 1])
      for (let i = 0; i < 320; i++) {
        const yy = zToY(end * (L - 1.0)) + (hash(i + end * 17) - 0.5) * 170;
        const xx = 64 + (hash(i * 3 + end * 5) - 0.5) * 80;
        c.fillStyle = `rgba(${worn},${0.12 + hash(i + 9) * 0.3})`;
        c.beginPath();
        c.ellipse(xx, yy, 3 + hash(i + 5) * 7, 2 + hash(i + 6) * 5, hash(i + 7) * 3, 0, Math.PI * 2);
        c.fill();
      }
    for (let i = 0; i < 40; i++) {
      const end = i % 2 ? 1 : -1;
      c.fillStyle = "rgba(20,30,20,0.35)";
      c.beginPath();
      c.ellipse(64 + (hash(i + 70) - 0.5) * 60, zToY(end * (L - 1.4)) + (hash(i + 71) - 0.5) * 90, 5, 9, 0.2, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 60; i++) {
      c.fillStyle = "rgba(25,35,25,0.45)";
      c.beginPath();
      c.arc(64 + (hash(i + 90) - 0.5) * 30, zToY(L - 4.2 - hash(i + 91) * 2.4), 1.6, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "rgba(255,255,255,0.92)";
    for (const end of [-1, 1]) {
      const crease = end * (L - 1.22);
      c.fillRect(0, zToY(crease) - 2, 128, 4);
      c.fillRect(8, zToY(end * L) - 2, 112, 4);
      c.fillRect(14, zToY(end * L) - 60, 3, 120);
      c.fillRect(111, zToY(end * L) - 60, 3, 120);
    }
  });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(3.05, g.pitch + 3.2), new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.9 }));
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.y = 0.01;
  pitch.receiveShadow = true;
  scene.add(pitch);

  // Stumps and bails at both ends; the batter's end ones can fly.
  const stumpMat = new THREE.MeshStandardMaterial({ color: "#f3e6c4", roughness: 0.5 });
  const makeStumps = (z: number) => {
    const set = new THREE.Group();
    const parts: T.Mesh[] = [];
    for (const x of [-0.11, 0, 0.11]) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.71, 10), stumpMat);
      s.position.set(x, 0.355, 0);
      s.castShadow = true;
      set.add(s);
      parts.push(s);
    }
    for (const x of [-0.055, 0.055]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 6), stumpMat);
      b.rotation.z = Math.PI / 2;
      b.position.set(x, 0.72, 0);
      set.add(b);
      parts.push(b);
    }
    set.position.z = z;
    scene.add(set);
    return parts;
  };
  makeStumps(-L);
  const batterStumps = makeStumps(L);
  const stumpHome = batterStumps.map((p) => ({ pos: p.position.clone(), rot: p.rotation.clone() }));

  // The surroundings.
  const glowTex = canvasTex(THREE, 128, 128, (c) => {
    const grd = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.25, "rgba(255,240,210,0.55)");
    grd.addColorStop(1, "rgba(255,240,210,0)");
    c.fillStyle = grd;
    c.fillRect(0, 0, 128, 128);
  });
  const towers: V3[] = [];
  if (g.kind === "box") {
    const netTex = canvasTex(
      THREE,
      64,
      64,
      (c) => {
        c.clearRect(0, 0, 64, 64);
        c.strokeStyle = "rgba(230,236,245,0.9)";
        c.lineWidth = 2;
        c.strokeRect(0, 0, 64, 64);
      },
      [1, 1],
    );
    const netMat = (wdt: number) => {
      const t = netTex.clone();
      t.needsUpdate = true;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(wdt * 2.2, g.netHeight * 2.2);
      return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, color: "#cbd5e1" });
    };
    const wall = (wdt: number, x: number, z: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(wdt, g.netHeight), netMat(wdt));
      m.position.set(x, g.netHeight / 2, z);
      m.rotation.y = ry;
      scene.add(m);
    };
    wall(g.halfX * 2, 0, -g.halfZ, 0);
    wall(g.halfX * 2, 0, g.halfZ, 0);
    wall(g.halfZ * 2, -g.halfX, 0, Math.PI / 2);
    wall(g.halfZ * 2, g.halfX, 0, Math.PI / 2);
    const poleMat = new THREE.MeshStandardMaterial({ color: "#2b3442", roughness: 0.5, metalness: 0.4 });
    const pole = (x: number, z: number, h: number) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, h, 8), poleMat);
      p.position.set(x, h / 2, z);
      p.castShadow = true;
      scene.add(p);
    };
    // None in the middle of the end walls: the delivery camera looks straight down the pitch there.
    for (const x of [-g.halfX, -g.halfX / 2, g.halfX / 2, g.halfX]) {
      pole(x, -g.halfZ, g.netHeight);
      pole(x, g.halfZ, g.netHeight);
    }
    for (let z = -g.halfZ; z <= g.halfZ + 0.01; z += (g.halfZ * 2) / 6) {
      pole(-g.halfX, z, g.netHeight);
      pole(g.halfX, z, g.netHeight);
    }
    // A top rail all round.
    const rail = (len: number, x: number, z: number, ry: number) => {
      const r = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.08), poleMat);
      r.position.set(x, g.netHeight, z);
      r.rotation.y = ry;
      scene.add(r);
    };
    rail(g.halfX * 2, 0, -g.halfZ, 0);
    rail(g.halfX * 2, 0, g.halfZ, 0);
    rail(g.halfZ * 2, -g.halfX, 0, Math.PI / 2);
    rail(g.halfZ * 2, g.halfX, 0, Math.PI / 2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) towers.push(v3(sx * (g.halfX + 3), 15, sz * (g.halfZ + 2)));
    for (const sx of [-1, 1]) towers.push(v3(sx * (g.halfX + 3), 15, 0));
    // TapTurf banners on the nets, low down.
    const banner = canvasTex(THREE, 1024, 128, (c) => {
      c.fillStyle = "#0b3b2e";
      c.fillRect(0, 0, 1024, 128);
      c.fillStyle = "#f8fafc";
      c.font = "bold 72px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("TapTurf", 300, 66);
      c.font = "bold 40px sans-serif";
      c.fillStyle = "#facc15";
      c.fillText("tapturf.in", 760, 68);
    });
    const bannerAt = (x: number, z: number, ry: number, w2: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w2, w2 / 8), new THREE.MeshStandardMaterial({ map: banner, roughness: 0.8 }));
      m.position.set(x, 0.75, z);
      m.rotation.y = ry;
      scene.add(m);
    };
    bannerAt(-4.5, g.halfZ - 0.05, Math.PI, 7);
    bannerAt(4.5, g.halfZ - 0.05, Math.PI, 7);
    bannerAt(g.halfX - 0.05, -6, -Math.PI / 2, 8);
    bannerAt(-g.halfX + 0.05, 6, Math.PI / 2, 8);
  } else if (g.kind === "open") {
    const rope = new THREE.Mesh(new THREE.TorusGeometry(g.halfX - 1, 0.07, 6, 128), new THREE.MeshStandardMaterial({ color: "#f8fafc" }));
    rope.rotation.x = Math.PI / 2;
    rope.position.y = 0.06;
    scene.add(rope);
    for (const z of [-1, 1]) {
      const screen = new THREE.Mesh(new THREE.BoxGeometry(10, 4.5, 0.3), new THREE.MeshStandardMaterial({ color: "#e5e7eb" }));
      screen.position.set(0, 2.25, z * (g.halfX + 2));
      scene.add(screen);
    }
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      towers.push(v3(Math.cos(a) * (g.halfX + 12), 26, Math.sin(a) * (g.halfX + 12)));
    }
  } else {
    const wallMat = new THREE.MeshStandardMaterial({ color: "#c9b79a", roughness: 0.95 });
    for (const side of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const h2 = 6 + hash(i * 3 + side) * 8;
        const b = new THREE.Mesh(new THREE.BoxGeometry(6, h2, 8), wallMat);
        b.position.set(side * (g.halfX + 3), h2 / 2, -g.halfZ + 4 + i * 8.5);
        b.castShadow = true;
        b.receiveShadow = true;
        scene.add(b);
      }
  }
  // The bowler's run-up, worn into the turf (none where the bowler bowls standing).
  if (!g.standing) {
    const runTex = canvasTex(THREE, 64, 512, (c) => {
      c.clearRect(0, 0, 64, 512);
      for (let i = 0; i < 500; i++) {
        c.fillStyle = `rgba(${g.kind === "box" ? "110,120,70" : "120,100,60"},${0.08 + hash(i + 300) * 0.22})`;
        c.fillRect(32 + (hash(i + 301) - 0.5) * 44 * (0.4 + (i % 512) / 900), hash(i + 302) * 512, 3, 5);
      }
    });
    const run = new THREE.Mesh(new THREE.PlaneGeometry(1.6, g.underarm ? 6 : 10), new THREE.MeshStandardMaterial({ map: runTex, transparent: true, roughness: 1, depthWrite: false }));
    run.rotation.x = -Math.PI / 2;
    run.position.set(0.5, 0.012, -L - 1.6 - (g.underarm ? 3 : 5));
    scene.add(run);
  }
  // The LED scoreboard behind the batter's end: the real score, drawn again when it changes.
  const boardCanvas = document.createElement("canvas");
  boardCanvas.width = 1024;
  boardCanvas.height = 384;
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  let boardKey = "";
  if (g.kind !== "gully") {
    const bz = (g.kind === "box" ? g.halfZ : g.halfX) + 3.5;
    const poleM = new THREE.MeshStandardMaterial({ color: "#1f2937", metalness: 0.5, roughness: 0.5 });
    for (const sx of [-1, 1]) {
      const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 6.2, 8), poleM);
      pl.position.set(sx * 3.6, 3.1, bz);
      scene.add(pl);
    }
    const frame = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.4, 0.35), poleM);
    frame.position.set(0, 7.3, bz);
    scene.add(frame);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 3.08), new THREE.MeshBasicMaterial({ map: boardTex, toneMapped: false }));
    face.position.set(0, 7.3, bz - 0.19);
    face.rotation.y = Math.PI;
    scene.add(face);
  }
  const drawBoard = (b: Moment, after: boolean) => {
    const sc = after ? b.after : b.before;
    const st = after ? b.strikerLine : b.strikerBefore;
    const ns = after ? b.nonStrikerLine : b.nonStrikerBefore;
    const bw = after ? b.bowlerLine : b.bowlerBefore;
    const chips = after ? b.overChips : b.overChips.slice(0, -1);
    const battingName = (reel.innings.find((x) => x.index === b.innings) ?? reel.innings[0]).batting.name;
    const key = `${b.innings}/${sc.runs}/${sc.wickets}/${sc.overs}/${b.striker}/${st.runs}/${chips.join("")}/${after}`;
    if (key === boardKey) return;
    boardKey = key;
    const c = boardCanvas.getContext("2d")!;
    c.fillStyle = "#05070a";
    c.fillRect(0, 0, 1024, 384);
    /** One line of the board, squeezed to `max` wide so long names never run into each other. */
    const led = (text: string, x: number, y: number, px: number, color: string, align: CanvasTextAlign = "left", max = 940) => {
      c.font = `bold ${px}px monospace`;
      c.textAlign = align;
      c.fillStyle = color;
      c.shadowColor = color;
      c.shadowBlur = 14;
      c.fillText(text, x, y, max);
      c.shadowBlur = 0;
    };
    led(teamShort(battingName), 40, 110, 84, "#38bdf8");
    led(`${sc.runs}-${sc.wickets}`, 330, 112, 110, "#fbbf24");
    led(`OVERS ${sc.overs}`, 984, 100, 56, "#f8fafc", "right");
    led(`${b.striker.toUpperCase().slice(0, 16)} ${st.runs}*(${st.balls})`, 40, 210, 50, "#f8fafc", "left", 560);
    led(`${b.nonStriker.toUpperCase().slice(0, 16)} ${ns.runs}(${ns.balls})`, 40, 272, 44, "#cbd5e1", "left", 520);
    led(`${b.bowler.toUpperCase().slice(0, 14)} ${bw.wickets}-${bw.runs}`, 984, 210, 44, "#f8fafc", "right", 380);
    led(`THIS OVER ${chips.map((x) => (x === "." ? "0" : x)).join(" ")}`, 984, 272, 40, "#fbbf24", "right", 400);
    if (b.need) {
      const left = after ? Math.max(0, b.need.runs - b.total) : b.need.runs;
      const balls = after ? Math.max(0, b.need.balls - (b.legal ? 1 : 0)) : b.need.balls;
      if (left > 0) led(`NEED ${left} OFF ${balls}`, 40, 346, 38, "#fca5a5");
    } else if (after && b.runRate !== null) led(`RUN RATE ${b.runRate.toFixed(2)}`, 40, 346, 38, "#86efac");
    // The LED dots.
    c.fillStyle = "rgba(0,0,0,0.35)";
    for (let y = 0; y < 384; y += 6) c.fillRect(0, y, 1024, 2);
    for (let x = 0; x < 1024; x += 6) c.fillRect(x, 0, 2, 384);
    boardTex.needsUpdate = true;
  };
  for (const tw of towers) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, tw.y, 8), new THREE.MeshStandardMaterial({ color: "#3b4452", metalness: 0.5, roughness: 0.4 }));
    mast.position.set(tw.x, tw.y / 2, tw.z);
    scene.add(mast);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 0.3), new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#fff6dc", emissiveIntensity: 1.6 }));
    panel.position.set(tw.x, tw.y + 0.6, tw.z);
    panel.lookAt(0, 0, 0);
    scene.add(panel);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: "#fff2d0", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.set(tw.x, tw.y + 0.6, tw.z);
    glow.scale.set(4.5, 4.5, 1);
    scene.add(glow);
  }

  // The people: a cast for each innings, the side batting in its colours and the other fielding in theirs.
  const dark = (hex: string, f: number) => {
    const c = new THREE.Color(hex);
    c.multiplyScalar(f);
    return `#${c.getHexString()}`;
  };
  const skins = ["#8d5a3b", "#a8714a", "#7a4a2f", "#b98059", "#6e4128"];
  const skin = (n: number) => skins[Math.floor(hash(n + 13) * skins.length)];
  const colorOf = (side: "a" | "b") => (side === "a" ? o.colors.a : o.colors.b);
  const spots = fieldSpots(g, reel.playersPerSide - 2);
  // Names and numbers on the backs: the batters and the bowler by the scorecard's names, the fielders by number.
  const numberOf = (name: string) => 1 + Math.floor(hash(name.length * 31 + name.charCodeAt(0) * 7 + (name.charCodeAt(name.length - 1) || 0)) * 98);
  const surname = (name: string) => name.trim().split(/\s+/).slice(-1)[0] ?? name;
  const backOf = (color: string, name: string) => kit.jersey(color, surname(name), numberOf(name));
  type Cast = { striker: Rig; runner: Rig; bowler: Rig; keeper: Rig; fielders: Rig[]; bat: string; bowl: string; all: Rig[] };
  const makeCast = (inn: InningsReel, n0: number): Cast => {
    const bat = colorOf(inn.batting.side);
    const bowl = colorOf(inn.bowling.side);
    const pants = "#e8e4da";
    const striker = makeRig(THREE, { shirt: bat, pants, skin: skin(n0 + 1), head: "helmet", cap: dark(bat, 0.55), pads: true, gloves: true, bat: true, seed: n0 + 1 }, mats, kit);
    const runner = makeRig(THREE, { shirt: bat, pants, skin: skin(n0 + 2), head: "helmet", cap: dark(bat, 0.55), pads: true, gloves: true, bat: true, seed: n0 + 2 }, mats, kit);
    const bowler = makeRig(THREE, { shirt: bowl, pants, skin: skin(n0 + 3), head: "cap", cap: dark(bowl, 0.5), seed: n0 + 3 }, mats, kit);
    const keeper = makeRig(THREE, { shirt: bowl, pants, skin: skin(n0 + 4), head: "helmet", cap: dark(bowl, 0.5), pads: true, gloves: true, keeper: true, seed: n0 + 4 }, mats, kit);
    const fielders = spots.map((_, j) => makeRig(THREE, { shirt: bowl, pants, skin: skin(n0 + 10 + j), head: "cap", cap: dark(bowl, 0.5), seed: n0 + 10 + j }, mats, kit));
    fielders.forEach((f, j) => (f.shirt.material = kit.jersey(bowl, null, 2 + ((j * 7 + n0) % 60))));
    keeper.shirt.material = kit.jersey(bowl, null, 77);
    const all = [striker, runner, bowler, keeper, ...fielders];
    for (const r of all) scene.add(r.root);
    return { striker, runner, bowler, keeper, fielders, bat, bowl, all };
  };
  const casts = reel.innings.map((inn, i) => makeCast(inn, i * 40));
  const umpire = makeRig(THREE, { shirt: "#f8fafc", pants: "#111827", skin: skin(5), head: "hat", cap: "#f8fafc", seed: 5 }, mats, kit);
  scene.add(umpire.root);
  let castNow = casts[0];
  let { striker, runner, bowler, keeper, fielders, bat, bowl } = castNow;
  for (const x of casts) for (const r of x.all) r.root.visible = x === castNow;
  /** The innings' cast on the field, the other off it; the bench in the batting side's colours. */
  const takeField = (innings: number) => {
    const c = casts[reel.innings.findIndex((x) => x.index === innings)] ?? casts[0];
    if (c === castNow) return;
    castNow = c;
    ({ striker, runner, bowler, keeper, fielders, bat, bowl } = c);
    for (const x of casts) for (const r of x.all) r.root.visible = x === c;
    setBench(c.bat);
  };

  // Outside the nets: the batting side's bench and the people watching, drawn as one batch per body part.
  type Fan = { x: number; z: number; ry: number; seat: number; team: boolean; delay: number; keen: number };
  const fans: Fan[] = [];
  if (g.kind !== "gully") {
    const side = g.kind === "box" ? g.halfX : g.halfX + 2;
    // The bench: the batting side, waiting to bat.
    for (let i = 0; i < Math.max(2, reel.playersPerSide - 2); i++) fans.push({ x: side + 2.1, z: -3.6 + i * 1.05, ry: -Math.PI / 2, seat: 0.46, team: true, delay: hash(i + 400) * 250, keen: 1 });
    // Two rows of chairs, and a few standing at the far end.
    for (const [row, xo] of [
      [0, 4.3],
      [1, 5.7],
    ] as const)
      for (let z = -14; z <= 14; z += 1.2) {
        const k2 = hash(z * 7 + row * 31);
        if (k2 < 0.3 || Math.abs(z) < 4.5) continue;
        fans.push({ x: side + xo, z: z + (k2 - 0.5) * 0.3, ry: -Math.PI / 2, seat: 0.46 + row * 0.3, team: false, delay: k2 * 400, keen: 0.4 + k2 * 0.6 });
      }
    const back = (g.kind === "box" ? g.halfZ : g.halfX) + 1.8;
    for (let x = -7; x <= 7; x += 1.4) if (hash(x * 13) > 0.35) fans.push({ x: x + 0.2, z: back, ry: Math.PI, seat: 0, team: false, delay: hash(x) * 300, keen: 0.5 + hash(x + 1) * 0.5 });
  }
  const nF = fans.length;
  const part = (geo: T.BufferGeometry) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), Math.max(1, nF));
    m.castShadow = true;
    m.count = nF;
    scene.add(m);
    return m;
  };
  const fTorso = part(new THREE.CapsuleGeometry(0.17, 0.3, 4, 10));
  const fHead = part(new THREE.SphereGeometry(0.11, 12, 10));
  const fHair = part(new THREE.SphereGeometry(0.115, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55));
  const fThigh = part(new THREE.BoxGeometry(0.3, 0.13, 0.44));
  const fShin = part(new THREE.BoxGeometry(0.28, 0.46, 0.12));
  const fArmL = part(new THREE.CapsuleGeometry(0.045, 0.42, 3, 8));
  const fArmR = part(new THREE.CapsuleGeometry(0.045, 0.42, 3, 8));
  const shirts = ["#ef4444", "#f8fafc", "#0ea5e9", "#facc15", "#111827", "#a855f7", "#22c55e", "#f97316", "#64748b"];
  const col = new THREE.Color();
  fans.forEach((f, i) => {
    const shirt = f.team ? bat : shirts[Math.floor(hash(i + 500) * shirts.length)];
    fTorso.setColorAt(i, col.set(shirt));
    fArmL.setColorAt(i, col.set(shirt));
    fArmR.setColorAt(i, col.set(shirt));
    fHead.setColorAt(i, col.set(skin(i + 30)));
    fHair.setColorAt(i, col.set(f.team && i % 3 === 0 ? dark(bat, 0.5) : "#140d08"));
    const pants = f.team ? "#e8e4da" : ["#1e293b", "#334155", "#1f2937", "#57534e"][i % 4];
    fThigh.setColorAt(i, col.set(pants));
    fShin.setColorAt(i, col.set(f.team && i < 2 ? "#f8fafc" : pants));
  });
  // Benches and chairs.
  {
    const seatM = new THREE.MeshStandardMaterial({ color: "#475569", roughness: 0.7 });
    const benchOf = fans.filter((f) => f.team);
    if (benchOf.length) {
      const b0 = benchOf[0];
      const len = (benchOf.length - 1) * 1.05 + 1.2;
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, len), seatM);
      bench.position.set(b0.x + 0.05, 0.42, b0.z + (len - 1.2) / 2);
      bench.castShadow = true;
      scene.add(bench);
    }
    const chairM = new THREE.MeshStandardMaterial({ color: "#1d4ed8", roughness: 0.6 });
    for (const f of fans)
      if (!f.team && f.seat > 0) {
        const ch = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.46), chairM);
        ch.position.set(f.x + 0.06, f.seat - 0.04, f.z);
        scene.add(ch);
      }
  }
  const dummy = new THREE.Object3D();
  const fanBase = new THREE.Object3D();
  /** Everyone outside, for a moment: how much they are up on their feet, arms up, clapping, jumping. */
  const poseFans = (mood: { stand: number; raise: number; clap: number; jump: number; teamDown: boolean }, t: number) => {
    fans.forEach((f, i) => {
      const lag = clamp01((t - f.delay) / 300);
      const stand = f.seat === 0 ? 1 : mood.stand * f.keen * lag * (f.team && mood.teamDown ? 0 : 1);
      const raise = mood.raise * f.keen * lag * (f.team && mood.teamDown ? 0 : 1);
      const jump = Math.max(0, Math.sin(t / 140 + i)) * 0.18 * mood.jump * f.keen * lag;
      const clap = mood.clap * lag;
      fanBase.position.set(f.x, 0, f.z);
      fanBase.rotation.set(0, f.ry, 0);
      fanBase.updateMatrix();
      const hipsY = lerp(f.seat || 0.95, 0.95, stand) + jump;
      const put = (m: T.InstancedMesh, x: number, y: number, z: number, rx: number, rz = 0) => {
        dummy.position.set(x, y, z);
        dummy.rotation.set(rx, 0, rz);
        dummy.updateMatrix();
        dummy.matrix.premultiply(fanBase.matrix);
        m.setMatrixAt(i, dummy.matrix);
      };
      put(fTorso, 0, hipsY + 0.3, 0, (f.team && mood.teamDown ? 0.35 : 0) + (1 - stand) * 0.05);
      const headDown = f.team && mood.teamDown ? 0.08 : 0;
      put(fHead, 0, hipsY + 0.72 - headDown, headDown * 1.5, 0);
      put(fHair, 0, hipsY + 0.745 - headDown, headDown * 1.5 - 0.01, -0.3);
      // Seated, the thighs lie forward and the shins hang; standing, both are upright.
      put(fThigh, 0, lerp(hipsY - 0.02, hipsY - 0.24, stand), lerp(0.2, 0, stand), lerp(0, Math.PI / 2, stand));
      put(fShin, 0, lerp(0.23, hipsY - 0.7, stand), lerp(0.4, 0, stand), 0);
      const up = raise * Math.PI * 0.92;
      const clapA = clap * (0.9 + Math.sin(t / 70 + i) * 0.25);
      // Arms turn at the shoulder: the capsule's middle sits along the arm from it.
      const aa = Math.max(up, clapA * 1.3);
      const dy = -Math.cos(aa) * 0.26;
      const dz = Math.sin(aa) * 0.26;
      put(fArmL, -0.22 + clapA * 0.08, hipsY + 0.56 + dy, 0.02 + dz, -aa, -0.12 - clapA * 0.3);
      put(fArmR, 0.22 - clapA * 0.08, hipsY + 0.56 + dy, 0.02 + dz, -aa, 0.12 + clapA * 0.3);
    });
    for (const m of [fTorso, fHead, fHair, fThigh, fShin, fArmL, fArmR]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  };
  /** The bench wears the batting side's colours. */
  const setBench = (color: string) => {
    fans.forEach((f, i) => {
      if (!f.team) return;
      for (const m of [fTorso, fArmL, fArmR]) m.setColorAt(i, col.set(color));
      fHair.setColorAt(i, col.set(i % 3 === 0 ? dark(color, 0.5) : "#140d08"));
    });
    for (const m of [fTorso, fArmL, fArmR, fHair]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  };

  const ballMat = new THREE.MeshStandardMaterial({ color: g.ball === "tennis" ? "#e7f23a" : "#b91c1c", roughness: 0.45, emissive: g.ball === "tennis" ? "#5a5f00" : "#3b0000", emissiveIntensity: 0.6 });
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), ballMat);
  ballMesh.castShadow = true;
  scene.add(ballMesh);
  // A trail so the ball reads on a phone.
  const trail: T.Mesh[] = [];
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.075 * (1 - i / 22), 8, 6), new THREE.MeshBasicMaterial({ color: g.ball === "tennis" ? "#f4ff7a" : "#ffb4a8", transparent: true, opacity: 0.7 * (1 - i / 18), depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(m);
    trail.push(m);
  }
  // A ripple where a six hits the net (or the ball the rope).
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.32, 32), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(ripple);

  const camera = new THREE.PerspectiveCamera(34, o.width / o.height, 0.1, 400);

  // The plan of every moment, and the timeline: title, each innings' card, moments, summary; the result; the end.
  const catcherFor = (b: ReelBall): number => {
    // The catch goes to a fielder on the side the skier went, the deeper one.
    const side = Math.sign(b.angle) || 1;
    let best = 0;
    let score = -Infinity;
    spots.forEach((p, j) => {
      const s2 = (Math.sign(p.x) === side ? 10 : 0) + Math.hypot(p.x, p.z - L) * 0.2 - (p.z > L ? 8 : 0);
      if (s2 > score) {
        score = s2;
        best = j;
      }
    });
    return best;
  };
  const moments: Moment[] = reel.innings.flatMap((inn) => inn.moments);
  const plans = moments.map((m, i) => planBall(g, m, i, spots, catcherFor(m)));
  /** A moment cuts in just before the release, as television does. */
  const T_START = T_REL - 700;
  const winAt = (p: Plan) => (p.runs > 0 ? T_HIT + 500 + p.runs * 1500 : p.doneAt) + 250;
  const extraOf = (m: Moment, p: Plan) => (m.milestone ? 1600 : 0) + (m.wicket ? 700 : 0) + (m.why === "winning" ? Math.max(0, winAt(p) + 3000 - p.ms) : 0);
  const segs: { seg: Segment; start: number; ms: number }[] = [];
  let at = 0;
  const push = (seg: Segment, ms: number) => {
    segs.push({ seg, start: at, ms });
    at += ms;
  };
  push({ kind: "title" }, CARD_MS.title);
  reel.innings.forEach((inn, ii) => {
    push({ kind: "innings", inn: ii }, CARD_MS.innings);
    moments.forEach((m, i) => {
      if (m.innings !== inn.index) return;
      const p = plans[i];
      push({ kind: "ball", plan: p, replay: false }, p.ms - T_START + extraOf(m, p));
      if (m.replay) push({ kind: "ball", plan: p, replay: true }, MOMENT_MS.replay);
    });
    push({ kind: "summary", inn: ii }, CARD_MS.summary);
  });
  push({ kind: "result" }, CARD_MS.result);
  push({ kind: "outro" }, CARD_MS.outro);
  const totalMs = at;

  // The sound, on the picture's own clock.
  const cues: Cue[] = [];
  const REPLAY_RATE = 0.42;
  for (const sg of segs) {
    const S = sg.start;
    const kind = sg.seg.kind;
    if (kind === "title") {
      cues.push({ at: S, k: "music", ms: CARD_MS.title }, { at: S + 150, k: "whoosh", ms: 900, low: true });
      continue;
    }
    if (kind === "innings") {
      cues.push({ at: S, k: "whoosh", ms: 500, low: true }, { at: S + 300, k: "sting" });
      continue;
    }
    if (kind === "summary") {
      cues.push({ at: S, k: "whoosh", ms: 500, low: true }, { at: S + 250, k: "claps", ms: 3200, gain: 0.6 });
      continue;
    }
    if (kind === "result") {
      cues.push({ at: S, k: "sting", big: true }, { at: S + 100, k: "cheer", ms: 4600, gain: 1.2 }, { at: S + 400, k: "music", ms: CARD_MS.result - 400 });
      continue;
    }
    if (kind === "outro") {
      cues.push({ at: S, k: "music", ms: CARD_MS.outro });
      continue;
    }
    if (sg.seg.kind !== "ball") continue;
    const p = sg.seg.plan;
    const b = p.ball;
    const mo = moments[p.i];
    if (sg.seg.replay) {
      // A whoosh into the replay, then the hit again, slowed down.
      const toReplay = (local: number) => S + (local - (T_HIT - 650)) / REPLAY_RATE;
      cues.push({ at: S, k: "whoosh", ms: 420, low: true, gain: 1.2 });
      if (b.shot === "defend" || b.shot === "pad") cues.push({ at: toReplay(T_HIT), k: "tock", slow: true });
      else if (b.shot !== "leave" && b.shot !== "bowled") cues.push({ at: toReplay(T_HIT), k: "crack", power: 1, slow: true });
      continue;
    }
    const L0 = (local: number) => S + local - T_START;
    cues.push({ at: S, k: "whoosh", ms: 220, low: true, gain: 0.5 });
    if (g.standing) cues.push({ at: L0(T_REL - 240), k: "step", gain: 0.5 });
    cues.push({ at: L0(T_REL - 150), k: "whoosh", ms: 240 }, { at: L0(T_BOUNCE), k: "bounce" });
    if (b.shot === "loft") {
      cues.push({ at: L0(T_HIT), k: "crack", power: 1 }, { at: L0(T_HIT + 180), k: "cheer", ms: 3400, gain: 1 }, { at: L0(p.cardAt), k: "sting", big: true }, { at: L0(p.cardAt + 300), k: "dhol", ms: 2600 });
      if (p.impact) cues.push({ at: L0(p.impact.at), k: "net" });
    } else if (b.shot === "skier") {
      cues.push({ at: L0(T_HIT), k: "crack", power: 0.85 }, { at: L0(T_HIT + 250), k: "ooh", ms: Math.max(600, p.doneAt - T_HIT - 250) }, { at: L0(p.doneAt), k: "glove" }, { at: L0(p.doneAt + 40), k: "cheer", ms: 3800, gain: 1.15 }, { at: L0(p.cardAt), k: "sting", big: true });
    } else if (b.shot === "drive") {
      cues.push({ at: L0(T_HIT), k: "crack", power: 0.8 }, { at: L0(T_HIT + 300), k: "cheer", ms: 2400, gain: 0.7 }, { at: L0(p.cardAt), k: "sting" });
      if (p.impact) cues.push({ at: L0(p.impact.at), k: "net", gain: 0.6 });
    } else if (b.shot === "push") {
      cues.push({ at: L0(T_HIT), k: "crack", power: 0.42 });
      for (let t = T_HIT + 520; t < T_HIT + 500 + p.runs * 1500; t += 230) cues.push({ at: L0(t), k: "step", gain: 0.55 });
      if (p.chaser) cues.push({ at: L0(p.chaser.at + 1050), k: "glove", gain: 0.7 });
      cues.push({ at: L0(T_HIT + 900), k: "claps", ms: 1200, gain: 0.35 });
    } else if (b.shot === "defend" || b.shot === "pad") {
      cues.push({ at: L0(T_HIT), k: "tock" });
    } else if (b.shot === "bowled") {
      cues.push({ at: L0(T_HIT + 70), k: "stumps" }, { at: L0(T_HIT + 150), k: "cheer", ms: 3200, gain: 1.1 }, { at: L0(p.cardAt), k: "sting", big: true });
    } else {
      cues.push({ at: L0(T_HIT + 180), k: "glove" });
    }
    if (b.milestone) cues.push({ at: L0(p.cardAt + 1700), k: "sting" }, { at: L0(p.cardAt + 1700), k: "claps", ms: 2600, gain: 1 });
    if (mo.why === "winning") cues.push({ at: L0(winAt(p)), k: "sting", big: true }, { at: L0(winAt(p)), k: "cheer", ms: 4200, gain: 1.3 }, { at: L0(winAt(p) + 200), k: "dhol", ms: 2800 });
  }

  const out2d = out.getContext("2d") as Ctx;

  /** Who is where, at a ball's local time t. */
  const poseBall = (p: Plan, t: number) => {
    const b = p.ball;
    for (const r of [striker, runner, bowler, keeper, umpire, ...fielders]) {
      rest(r);
      r.root.position.y = 0;
      r.root.rotation.x = 0;
      r.root.rotation.z = 0;
    }
    striker.shirt.material = backOf(bat, b.striker);
    runner.shirt.material = backOf(bat, b.nonStriker);
    bowler.shirt.material = backOf(bowl, b.bowler);
    // Batters: the striker at the batter's end, side-on, the runner backing up at the bowler's end.
    const strikerHome = v3(0.55, 0, L - 0.6);
    const runnerHome = v3(-1.0, 0, -L + 1.6);
    let sPos = { ...strikerHome };
    let rPos = { ...runnerHome };
    striker.root.rotation.set(0, -Math.PI / 2, 0);
    runner.root.rotation.set(0, Math.PI, 0);
    // Running between the wickets.
    const runStart = T_HIT + 500;
    const RUN_MS = 1500;
    let running = false;
    if (p.runs > 0 && t > runStart) {
      const prog = (t - runStart) / RUN_MS;
      const n = Math.min(p.runs, Math.floor(prog));
      const f = Math.min(1, prog - n);
      const done = prog >= p.runs;
      const leg = done ? p.runs : n;
      const frac = done ? 0 : ease(f);
      const at2 = (from: V3, to: V3, legs: number, fr: number) => (legs % 2 === 0 ? mix3(from, to, fr) : mix3(to, from, fr));
      const sEnd = v3(0.7, 0, -L + 1.2);
      const rEnd = v3(-0.9, 0, L - 1.0);
      sPos = at2(strikerHome, sEnd, leg, frac);
      rPos = at2(runnerHome, rEnd, leg, frac);
      if (!done) {
        running = true;
        const phase = (t - runStart) / 85;
        runPose(striker, phase);
        runPose(runner, phase + 1);
        const goingUp = leg % 2 === 0;
        striker.root.rotation.y = goingUp ? Math.PI : 0;
        runner.root.rotation.y = goingUp ? 0 : Math.PI;
      } else {
        // Ended at the other end: they swapped.
        striker.root.rotation.y = p.runs % 2 ? Math.PI : -Math.PI / 2;
      }
    }
    striker.root.position.set(sPos.x, 0, sPos.z);
    runner.root.position.set(rPos.x, 0, rPos.z);
    if (!running) {
      // The striker's stance, backlift and shot (the swing group turns around the chest), styled by where it goes.
      const sw = striker.swing!;
      crouch(striker, 0.55);
      const back = ease((t - (T_HIT - 750)) / 450);
      const down = ease((t - (T_HIT - 180)) / 200);
      const thru = ease((t - T_HIT) / 380);
      const style = b.shot === "loft" || b.shot === "skier" ? (Math.abs(b.angle) < 20 ? "straight" : b.angle > 0 ? "slog" : "insideOut") : null;
      const big = style ? { straight: { lift: 2.15, follow: 2.95, tilt: 0, twist: 0.1, step: 0, low: 0, hips: 0.35 }, insideOut: { lift: 2.0, follow: 2.6, tilt: -0.38, twist: -0.8, step: 0.34, low: 0.04, hips: -0.5 }, slog: { lift: 1.9, follow: 2.3, tilt: 0.95, twist: 1.1, step: 0, low: 0.27, hips: 0.9 } }[style] : null;
      let phi = 0.15 + back * 1.9;
      if (big) {
        phi = 0.15 + back * big.lift - down * (big.lift + 0.15) - thru * big.follow;
        sw.rotation.x = big.tilt * clamp01(back + thru);
        sw.rotation.y = big.twist * thru;
        // Footwork: inside-out steps away to leg; the slog sweep goes down on the back knee.
        const stepK = ease((t - (T_HIT - 520)) / 300);
        striker.root.position.x = sPos.x + big.step * stepK;
        const lowK = ease((t - (T_HIT - 450)) / 300);
        striker.hips.position.y -= big.low * lowK;
        if (style === "slog") {
          striker.kneeR.rotation.x = 0.55 + 1.1 * lowK;
          striker.hipL.rotation.x = -0.3 - 0.6 * lowK;
          striker.kneeL.rotation.x = 0.55 + 0.4 * lowK;
        } else {
          striker.hipL.rotation.x = -0.3 - 0.45 * stepK;
          striker.kneeL.rotation.x = 0.55 + 0.15 * stepK;
        }
        striker.hips.rotation.y = big.hips * thru;
        striker.torso.rotation.x = 0.25 - thru * 0.4;
      } else {
        if (b.shot === "defend" || b.shot === "pad") phi = 0.15 + back * 0.7 - down * 0.95;
        else if (b.shot === "leave") phi = 0.15 + back * 2.3;
        else if (b.shot === "push") phi = phi - down * 2.05 - thru * 0.6;
        else if (b.shot === "drive") phi = phi - down * 2.1 - thru * 1.6;
        else phi = phi - down * 2.1 - thru * 2.6;
        sw.rotation.y = (b.shot === "drive" ? -0.5 : -0.3) * thru * Math.sign(b.angle || 1);
        // Front foot stride for drives and blocks.
        const stride = b.shot === "defend" || b.shot === "drive" || b.shot === "push" ? ease((t - (T_HIT - 400)) / 300) : 0;
        striker.hipL.rotation.x = -0.55 * 0.55 - stride * 0.5;
        striker.kneeL.rotation.x = 0.55 + stride * 0.2;
        striker.hips.rotation.y = 0.2 * thru * Math.sign(b.angle || 1);
        striker.torso.rotation.x = 0.25 - thru * 0.1;
        if (b.shot === "leave") striker.torso.rotation.y = 0.4 * back;
      }
      sw.rotation.z = -phi;
      // A milestone: he turns to his bench and raises the bat.
      if (b.milestone && t > p.cardAt + 1500) {
        const k5 = ease((t - p.cardAt - 1500) / 500);
        rest(striker);
        striker.root.rotation.y = lerp(-Math.PI / 2, Math.PI / 2, k5);
        sw.rotation.set(0, 0, -lerp(phi, Math.PI * 0.95, k5));
        striker.head.rotation.x = -0.25 * k5;
      }
      if (b.shot === "loft" && t > T_HIT + 600) {
        // Holds the pose, then watches it go.
        striker.head.rotation.x = -0.4;
      }
      if (b.wicket && t > p.cardAt + 400) {
        // Out: the walk off, head down.
        const w2 = (t - p.cardAt - 400) / 1000;
        striker.root.rotation.y = Math.PI * 0.2;
        striker.root.position.set(sPos.x + w2 * 0.9, 0, sPos.z + w2 * 0.6);
        rest(striker);
        runPose(striker, w2 * 5, 0.35);
        striker.head.rotation.x = 0.45;
        striker.swing!.rotation.z = 0.3;
      }
    }
    // The runner backs up as the bowler bowls.
    if (!running && t > T_REL - 300 && t < T_HIT + 500 && p.runs === 0) runner.root.position.z = runnerHome.z + ease((t - T_REL + 300) / 700) * 1.1;
    // The bowler: run-up, delivery stride, release, follow-through.
    const runFrom = g.standing ? -L + 0.25 : -L - (g.underarm ? 5 : 9);
    const crease = -L + 0.85;
    const runK = clamp01((t - T_RUN) / (T_REL - 260 - T_RUN));
    let bz = g.standing ? runFrom : lerp(runFrom, crease - 0.6, ease(runK * 0.9 + runK * 0.1));
    bowler.root.rotation.set(0, 0, 0);
    if (g.standing && t < T_REL - 260) {
      // Standing at the crease, ball in both hands at the chest; a look at the batter, then rocks back, side-on.
      const rock = ease((t - (T_REL - 760)) / 500);
      bowler.shoulderL.rotation.x = lerp(-0.7, -2.7, rock);
      bowler.shoulderR.rotation.x = lerp(-0.7, 0.5, rock);
      bowler.elbowL.rotation.x = lerp(-1.3, -0.2, rock);
      bowler.elbowR.rotation.x = lerp(-1.3, -0.2, rock);
      bowler.root.rotation.y = 0.75 * rock;
      bowler.torso.rotation.x = -0.2 * rock;
      bowler.hipL.rotation.x = -0.35 * rock;
      bowler.kneeR.rotation.x = 0.25 * rock;
      bz = runFrom - 0.2 * rock;
    } else if (t < T_REL - 260) {
      runPose(bowler, (t - T_RUN) / 95, 0.6 + runK * 0.4);
      // The gather: a bound into the crease, turning side-on, the front arm going up.
      const gk = clamp01((t - (T_REL - 560)) / 300);
      if (gk > 0 && !g.underarm) {
        bowler.root.position.y = Math.sin(gk * Math.PI) * 0.3;
        bowler.root.rotation.y = 0.75 * gk;
        bowler.shoulderL.rotation.x = -2.8 * gk;
        bowler.hipL.rotation.x = -0.9 * gk;
        bowler.kneeR.rotation.x = 0.9 * gk;
      }
    } else {
      const d = clamp01((t - (T_REL - 260)) / 520);
      bz = g.standing ? lerp(runFrom - 0.2, crease + 0.9, easeOut(d)) : lerp(crease - 0.6, crease + 2.4, easeOut(d));
      // Side-on at the crease, chest-on through the release, straight again in the follow-through.
      if (!g.underarm) bowler.root.rotation.y = d < 0.55 ? lerp(0.75, -0.35, ease(d / 0.55)) : lerp(-0.35, 0, ease((d - 0.55) / 0.45));
      // The bowling arm: overarm windmill, or underarm.
      if (g.underarm) {
        bowler.shoulderR.rotation.x = lerp(1.3, -1.2, ease(d * 1.4));
        crouch(bowler, 0.35 * Math.sin(Math.min(1, d) * Math.PI));
      } else {
        bowler.shoulderR.rotation.x = lerp(0.6, -Math.PI * 1.65, ease(d * 1.25));
        bowler.shoulderL.rotation.x = lerp(-2.6, 0.7, ease(d * 1.2));
        bowler.torso.rotation.x = lerp(-0.25, 0.55, ease(d));
      }
      bowler.hipL.rotation.x = -0.6 * Math.sin(d * Math.PI);
      bowler.kneeR.rotation.x = 0.6 * Math.sin(d * Math.PI);
      if (t > T_HIT + 700) {
        // After the ball: walks back, or turns to watch.
        const w2 = (t - T_HIT - 700) / 1000;
        bowler.root.rotation.y = b.shot === "loft" ? Math.PI : 0.3;
        runPose(bowler, w2 * 6, 0.3);
        bz = (g.standing ? crease + 0.9 : crease + 2.4) - Math.min(g.standing ? 0.8 : 2, w2 * 0.8);
      }
    }
    bowler.root.position.x = 0.55;
    bowler.root.position.z = bz;
    // The wicket: the bowler runs to the catcher and they celebrate together.
    // The keeper crouches until the ball is bowled.
    // The keeper: down until the ball passes, up with it, takes a leave, comes up to the stumps for a throw.
    let kz = L + 2.2;
    if (p.runs > 0) kz = lerp(L + 2.2, L + 0.75, ease((t - T_HIT - 500) / 600));
    keeper.root.position.set(0.1, 0, kz);
    keeper.root.rotation.y = Math.PI;
    crouch(keeper, t < T_HIT + 220 ? 0.95 : lerp(0.95, 0.25, ease((t - T_HIT - 220) / 320)));
    const takes = (b.shot === "leave" && t > T_HIT + 60) || (p.runs > 0 && p.chaser && t > p.chaser.at + 700);
    keeper.shoulderL.rotation.x = takes ? -1.55 : -1.15;
    keeper.shoulderR.rotation.x = takes ? -1.55 : -1.15;
    keeper.shoulderL.rotation.z = -0.25;
    keeper.shoulderR.rotation.z = 0.25;
    // The umpire behind the bowler's stumps.
    umpire.root.position.set(-0.6, 0, -L - 1.4);
    umpire.root.rotation.y = 0;
    crouch(umpire, 0.18);
    if (b.shot === "loft" && t > p.cardAt + 300) armsUp(umpire, ease((t - p.cardAt - 300) / 350));
    if (b.wicket && t > p.cardAt + 200) armsUp(umpire, ease((t - p.cardAt - 200) / 300), true);
    if (b.shot === "drive" && t > p.cardAt + 200) {
      // Four: the arm waved across.
      umpire.shoulderR.rotation.z = 1.2 + Math.sin((t - p.cardAt) / 120) * 0.5;
    }
    // Fielders: walk in with the bowler, the chaser goes to the ball.
    const walkIn = ease((t - T_RUN) / 2200) * 0.9;
    // Who goes after a six: the fielder nearest where it lands.
    let sixChaser = -1;
    if (b.shot === "loft" && p.impact) {
      let bd = Infinity;
      spots.forEach((s2, j) => {
        const d2 = Math.hypot(s2.x - p.impact!.p.x, s2.z - p.impact!.p.z);
        if (d2 < bd) {
          bd = d2;
          sixChaser = j;
        }
      });
    }
    spots.forEach((s, j) => {
      const f = fielders[j];
      const toMiddle = Math.hypot(s.x, s.z - L * 0.3) || 1;
      let pos = v3(s.x - (s.x / toMiddle) * walkIn, 0, s.z - ((s.z - L * 0.3) / toMiddle) * walkIn);
      f.root.rotation.y = Math.atan2(0 - pos.x, L - pos.z);
      if (t > T_RUN && t < T_RUN + 2200) runPose(f, (t - T_RUN) / 150, 0.22);
      crouch(f, t > T_REL - 400 && t < T_HIT + 300 ? 0.45 : 0.15);
      if (j === sixChaser && p.impact && t > T_HIT + 150) {
        // Chases it to the net, then hands on head.
        const to = v3(p.impact.p.x * 0.85, 0, p.impact.p.z * 0.85);
        const k6 = clamp01((t - T_HIT - 150) / Math.max(300, p.impact.at + 250 - T_HIT - 150));
        pos = mix3(pos, to, ease(k6));
        rest(f);
        if (k6 < 1) {
          runPose(f, (t - T_HIT) / 90, 0.9);
          f.root.rotation.y = Math.atan2(to.x - pos.x, to.z - pos.z);
        } else {
          f.shoulderL.rotation.x = -2.7;
          f.shoulderR.rotation.x = -2.7;
          f.elbowL.rotation.x = -2.1;
          f.elbowR.rotation.x = -2.1;
          f.root.rotation.y = Math.atan2(-pos.x, L - pos.z);
        }
      }
      if (p.chaser && p.chaser.idx === j && t > T_HIT + 150) {
        const startT = T_HIT + 150;
        const k2 = clamp01((t - startT) / Math.max(200, p.chaser.at - startT));
        pos = mix3(pos, p.chaser.to, ease(k2));
        if (k2 < 1) {
          rest(f);
          runPose(f, (t - startT) / 90, 0.9);
          f.root.rotation.y = Math.atan2(p.chaser.to.x - pos.x, p.chaser.to.z - pos.z);
        } else if (b.shot === "skier") {
          rest(f);
          if (t < p.doneAt + 150) armsUp(f, 1);
          else {
            // The catch is held: the celebration.
            const c2 = (t - p.doneAt - 150) / 1000;
            armsUp(f, 1);
            f.root.position.y = Math.max(0, Math.sin(c2 * 7)) * 0.35;
            f.root.rotation.y = c2 * 3;
          }
        } else if (b.shot === "push") {
          // Up from the dive, then the throw in.
          rest(f);
          crouch(f, 0.4);
          if (t > p.chaser.at + 250) f.shoulderR.rotation.x = lerp(-2.8, 0.4, ease((t - p.chaser.at - 250) / 300));
        }
        // The dive: the last few strides, full length to the side.
        if (b.shot === "push") {
          const dk = clamp01((t - (p.chaser.at - 420)) / 260) * (1 - clamp01((t - p.chaser.at - 50) / 280));
          if (dk > 0) {
            const sideSign = Math.sign((p.chaser.to.x - s.x) || 1);
            f.root.rotation.z = -sideSign * 1.3 * ease(dk);
            f.root.position.y = 0.05;
            f.shoulderL.rotation.x = -2.9 * dk;
            f.shoulderR.rotation.x = -2.9 * dk;
          }
        }
      }
      f.root.position.x = pos.x;
      f.root.position.z = pos.z;
    });
    if (b.wicket && b.shot === "skier" && t > p.doneAt + 250 && p.chaser) {
      // The whole side runs to the catcher and they go up together; the bowler comes in with his arms out.
      const target = p.chaser.to;
      const team = [bowler, keeper, ...fielders.filter((_, j) => j !== p.chaser!.idx)];
      team.forEach((r, k) => {
        const a2 = (k / team.length) * Math.PI * 2;
        const spot = v3(target.x + Math.cos(a2) * 1.15, 0, target.z + Math.sin(a2) * 1.15);
        const from = v3(r.root.position.x, 0, r.root.position.z);
        const dist = Math.hypot(spot.x - from.x, spot.z - from.z);
        const k3 = clamp01((t - p.doneAt - 250 - k * 60) / Math.max(400, (dist / 7) * 1000));
        const at3 = mix3(from, spot, ease(k3));
        rest(r);
        if (k3 < 1) {
          runPose(r, (t - p.doneAt) / 85 + k, 0.95);
          r.root.rotation.y = Math.atan2(spot.x - at3.x, spot.z - at3.z);
          if (r === bowler) {
            r.shoulderL.rotation.z = -1.45;
            r.shoulderR.rotation.z = 1.45;
          }
        } else {
          armsUp(r, 1);
          r.root.rotation.y = Math.atan2(target.x - at3.x, target.z - at3.z);
          r.root.position.y = Math.max(0, Math.sin((t - p.doneAt) / 130 + k)) * 0.3;
        }
        r.root.position.x = at3.x;
        r.root.position.z = at3.z;
      });
    }
    // The other batter applauds a milestone, bat raised.
    if (b.milestone && t > p.cardAt + 1600 && runner.swing) runner.swing.rotation.z = -Math.PI * 0.9 + Math.sin(t / 90) * 0.15;
    // The ball.
    let bp: V3;
    if (t < T_REL) {
      // In the bowler's hand.
      const hand = new THREE.Vector3(0, -0.3, 0);
      bowler.root.updateMatrixWorld(true);
      bowler.elbowR.localToWorld(hand);
      bp = v3(hand.x, hand.y, hand.z);
    } else if (t < T_HIT) bp = deliveryAt(g, t);
    else bp = p.path(t);
    if (b.shot === "skier" && t > p.doneAt && p.chaser) {
      const f = fielders[p.chaser.idx];
      f.root.updateMatrixWorld(true);
      const hand = new THREE.Vector3(0, -0.3, 0);
      f.elbowR.localToWorld(hand);
      bp = v3(hand.x, hand.y, hand.z);
    }
    ballMesh.position.set(bp.x, bp.y, bp.z);
    // Everyone watches the ball (the striker until the shot is played, the bowler after the release).
    if (t < T_HIT + 100) watch(THREE, striker, bp, 0.6);
    else if (b.shot === "loft" || b.shot === "skier" || b.shot === "drive") watch(THREE, striker, bp, 0.8);
    watch(THREE, keeper, bp, 0.9);
    watch(THREE, umpire, bp, 0.7);
    if (t > T_REL + 100) watch(THREE, bowler, bp, 0.7);
    fielders.forEach((f) => watch(THREE, f, bp, 0.9));
    if (p.runs === 0) watch(THREE, runner, bp, 0.6);
    trail.forEach((m, j) => {
      const tt = t - (j + 1) * 16;
      const q = tt < T_REL ? null : tt < T_HIT ? deliveryAt(g, tt) : p.path(tt);
      const show = q !== null && t > T_REL && !(b.shot === "skier" && t > p.doneAt) && t < p.doneAt + 100;
      m.visible = show;
      if (q) m.position.set(q.x, q.y, q.z);
    });
    // The stumps fly when bowled.
    batterStumps.forEach((s, j) => {
      s.position.copy(stumpHome[j].pos);
      s.rotation.copy(stumpHome[j].rot);
      if (b.shot === "bowled" && t > T_HIT + 70) {
        const k4 = Math.min(1.2, (t - T_HIT - 70) / 1000);
        s.position.z += k4 * (1.2 + j * 0.3);
        s.position.y += Math.max(-0.3, k4 * (j > 2 ? 2.5 : 0.6) - 4.9 * k4 * k4 * 0.5);
        s.rotation.x = k4 * (2 + j);
      }
    });
    // The ripple on the net or the rope.
    const im = p.impact;
    const rm = ripple.material as T.MeshBasicMaterial;
    if (im && t > im.at && t < im.at + 900) {
      const k5 = (t - im.at) / 900;
      ripple.visible = true;
      ripple.position.set(im.p.x + im.normal.x * 0.05, Math.max(0.15, im.p.y), im.p.z + im.normal.z * 0.05);
      ripple.lookAt(ripple.position.x + im.normal.x, ripple.position.y, ripple.position.z + im.normal.z);
      ripple.scale.setScalar(1 + k5 * 9);
      rm.opacity = 0.8 * (1 - k5);
    } else ripple.visible = false;
    return bp;
  };

  /** Where the camera is for a ball, and what it looks at. */
  const cameraFor = (p: Plan, t: number, replay: boolean, ball: V3) => {
    const b = p.ball;
    const set = (pos: V3, look: V3, fov: number) => {
      camera.position.set(pos.x, pos.y, pos.z);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.lookAt(look.x, look.y, look.z);
    };
    if (replay) {
      // Low and side-on at the batter, slow.
      const k2 = clamp01((t - (T_HIT - 600)) / 2000);
      set(v3(-5.5 + k2 * 1.2, 1.15, L - 0.2 - k2 * 1.5), v3(0.2, 0.95, L - 1.0), 30 - k2 * 4);
      return;
    }
    // The delivery: high behind the bowler, like television.
    const tv = () => {
      if (g.standing) {
        // A standing bowler: just over his shoulder, low, his action in the picture and the batter beyond.
        const ease2 = ease(t / 2600) * 0.6;
        set(v3(1.7, 2.5, -L - 6 + ease2), v3(0.2, 0.85, L - 0.5), 34);
        return;
      }
      // Inside the box, high behind the bowler's end, easing in a little as the bowler runs.
      const push2 = ease(t / 2600) * 1.2;
      const back = g.kind === "box" ? Math.min(7, g.halfZ - L - 0.8) : 11;
      set(v3(0.1, 4.9 - push2 * 0.3, -L - back + push2), v3(0.05, 0.7, L - 0.4), g.kind === "box" ? 36 : 28);
    };
    if (t < T_HIT + 220 || b.shot === "defend" || b.shot === "leave" || b.shot === "pad") {
      if (t > T_HIT + 900 && (b.shot === "defend" || b.shot === "leave" || b.shot === "pad")) {
        // A close look at the batter after a dot ball.
        set(v3(-3.6, 1.55, L - 3.4), v3(0.4, 1.15, L - 0.6), 30);
        return;
      }
      tv();
      return;
    }
    if (b.shot === "loft" || b.shot === "skier") {
      // Side-on to the ball's line, so the arc is drawn across the picture, following it up.
      const perp = v3(p.dir.z, 0, -p.dir.x);
      const sgn = perp.x <= 0 ? 1 : -1;
      const mid = mix3(v3(0, 1.2, L - 1), ball, 0.7);
      const dist = b.shot === "skier" ? 15 : 17;
      const cam = v3(mid.x + perp.x * sgn * dist, 3.2 + ball.y * 0.45, mid.z + perp.z * sgn * dist);
      const look = mix3(mid, ball, 0.55);
      // Never tilted far up into the floodlights: a high ball leaves the top of the picture, its trail shows the way.
      look.y = Math.min(look.y, 4.2);
      cam.y = Math.min(cam.y, 5.2);
      if (b.shot === "loft" && p.impact && t > p.impact.at + 900) {
        // The batter, holding the pose.
        set(v3(-3.2, 1.6, L - 3.6), v3(0.5, 1.2, L - 0.7), 32);
        return;
      }
      if (b.shot === "skier" && t > p.doneAt - 900 && p.chaser) {
        // Down on the fielder for the catch.
        const c = p.chaser.to;
        set(v3(c.x * 0.6, 2.2, c.z - 6.5), v3(c.x, 1.6, c.z), 34);
        return;
      }
      set(cam, look, 50);
      return;
    }
    // Pushes and drives: a wide, high view that follows the ball and the runners.
    const look = mix3(v3(0, 0.5, 0), ball, 0.6);
    set(v3(-17, 11.5, look.z + 2), look, 44);
  };

  const inningsOf = (m: Moment) => reel.innings.find((x) => x.index === m.innings) ?? reel.innings[0];
  const batColor = (m: Moment) => colorOf(inningsOf(m).batting.side);
  /** When a ball's result shows (the strip, the board): a boundary when it lands, a catch when it is held. */
  const revealOf = (p: Plan) => (p.ball.wicket || p.ball.runs >= 4 ? p.cardAt : T_HIT + 450);

  /** The 2D layer over the picture: the score strip, the cards, the honest line. */
  const overlay = (seg: Segment, t: number) => {
    const c = out2d;
    c.setTransform(o.width / W, 0, 0, o.height / H, 0, 0);
    // A soft vignette.
    const vg = c.createRadialGradient(W / 2, H * 0.45, H * 0.3, W / 2, H * 0.5, H * 0.75);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.45)");
    c.fillStyle = vg;
    c.fillRect(0, 0, W, H);
    // The mark.
    k.line(c, "TapTurf", W - 56, 96, { px: 40, weight: 900, color: "rgba(248,250,252,0.8)", align: "right" });
    k.spaced(c, "MATCH HIGHLIGHTS", 56, 92, 24, 6, k.gold(c, 92, 24), "left");
    if (seg.kind === "title") return titleCard(c, t);
    if (seg.kind === "innings") return inningsCard(c, reel.innings[seg.inn], t);
    if (seg.kind === "summary") return summaryCard(c, reel.innings[seg.inn], t);
    if (seg.kind === "result") return resultCard(c, t);
    if (seg.kind === "outro") return outroCard(c, t);
    const p = seg.plan;
    const b = p.ball;
    const m = moments[p.i];
    const local = seg.replay ? T_HIT - 650 + t * REPLAY_RATE : T_START + t;
    // The result shows when it happens: a six when it lands in the net, a catch when it is held (no spoilers).
    const reveal = revealOf(p);
    scoreStrip(c, m, seg.replay || local > reveal);
    if (seg.replay) {
      const blink = 0.75 + 0.25 * Math.sin(t / 160);
      c.save();
      c.globalAlpha = blink;
      c.fillStyle = batColor(m);
      k.box(c, 56, 140, 300, 84, 42);
      c.fill();
      k.spaced(c, "REPLAY", 206, 196, 40, 10, "#ffffff", "center");
      c.restore();
      return;
    }
    // Who, when: the over and the ball, the bowler to the batter, as each moment cuts in.
    if (t < 2200) lowerThird(c, m, t);
    // What happened, in the commentary's own words, once it has.
    // The commentator's line (lib/cricket/commentary.ts: the scorecard's names and numbers), once it has happened.
    if (local > reveal + 150) caption(c, m, clamp01((local - reveal - 150) / 300));
    // The big moment.
    if (local > p.cardAt) bigCard(c, m, local - p.cardAt);
    if (b.milestone && local > p.cardAt + 1700) milestoneCard(c, b.milestone, local - p.cardAt - 1700);
    if (m.why === "winning" && local > winAt(p)) winCard(c, m, local - winAt(p));
  };

  const teamShort = (name: string) => {
    const w = name.split(/[\s.]+/).filter(Boolean);
    return (w.length > 1 ? w.map((x) => x[0]).join("") : name.slice(0, 3)).toUpperCase().slice(0, 4);
  };

  /** Words broken into lines no wider than max. */
  const wrapWords = (c: Ctx, text: string, px: number, weight: number, max: number) => {
    const out: string[] = [];
    let cur = "";
    for (const w of text.split(/\s+/)) {
      const next = cur ? `${cur} ${w}` : w;
      if (k.widthOf(c, next, px, weight) <= max || !cur) cur = next;
      else {
        out.push(cur);
        cur = w;
      }
    }
    if (cur) out.push(cur);
    return out;
  };

  const caption = (c: Ctx, m: Moment, a: number) => {
    const text = commentaryFor(m, inningsOf(m).batting.name);
    const lines = wrapWords(c, text, 31, 700, W - 250).slice(0, 2);
    const h = 40 + lines.length * 42;
    const bottom = m.need ? 1480 : 1540;
    const y = bottom - h;
    c.save();
    c.globalAlpha = a;
    c.translate(0, (1 - a) * 20);
    c.fillStyle = "rgba(6,10,20,0.84)";
    k.box(c, 48, y, W - 96, h, 28);
    c.fill();
    k.line(c, m.label, 92, y + 50, { px: 26, weight: 900, color: k.GOLD });
    lines.forEach((l, i) => k.line(c, l, 160, y + 50 + i * 42, { px: 31, weight: 700, color: "#f8fafc", max: W - 250, min: 18 }));
    c.restore();
  };

  /** Runs in each over as bars, a red dot on top for each wicket: the scorecard's over by over. */
  const manhattan = (c: Ctx, inn: InningsReel, x: number, y: number, w: number, h: number, t: number) => {
    const n = Math.max(1, inn.overs.length);
    const top = Math.max(6, ...inn.overs.map((o) => o.runs));
    const gap = 14;
    const bw = (w - gap * (n - 1)) / n;
    inn.overs.forEach((o, i) => {
      const grow = easeOut((t - 300 - i * 120) / 500);
      if (grow <= 0) return;
      const bh = (o.runs / top) * h * grow;
      const bx = x + i * (bw + gap);
      c.fillStyle = colorOf(inn.batting.side);
      k.box(c, bx, y + h - bh, bw, Math.max(4, bh), 8);
      c.fill();
      k.line(c, String(o.runs), bx + bw / 2, y + h - bh - 12, { px: 26, weight: 900, color: "#ffffff", align: "center" });
      k.line(c, String(i + 1), bx + bw / 2, y + h + 34, { px: 22, weight: 700, color: k.DIM, align: "center" });
      for (let wk = 0; wk < o.wickets; wk++) {
        c.fillStyle = "#ef4444";
        c.beginPath();
        c.arc(bx + bw / 2, y + h - bh - 50 - wk * 22, 9, 0, Math.PI * 2);
        c.fill();
      }
    });
  };

  /** Both innings' score ball by ball (the scorecard's worm), drawing in as the card stays. */
  const wormChart = (c: Ctx, x: number, y: number, w: number, h: number, t: number) => {
    const maxBalls = Math.max(...reel.innings.map((i) => i.maxBalls), 6);
    const maxRuns = Math.max(10, ...reel.innings.map((i) => i.total.runs), ...(reel.innings[1]?.target ? [reel.innings[1].target] : []));
    c.save();
    c.strokeStyle = "rgba(255,255,255,0.15)";
    c.lineWidth = 2;
    c.strokeRect(x, y, w, h);
    const target = reel.innings[1]?.target;
    if (target) {
      const ty = y + h - (target / maxRuns) * h;
      c.setLineDash([10, 10]);
      c.beginPath();
      c.moveTo(x, ty);
      c.lineTo(x + w, ty);
      c.stroke();
      c.setLineDash([]);
      k.line(c, `Target ${target}`, x + w - 8, ty - 12, { px: 22, weight: 700, color: k.DIM, align: "right" });
    }
    const prog = easeOut((t - 600) / 2200);
    reel.innings.forEach((inn) => {
      const pts = [{ balls: 0, runs: 0 }, ...inn.worm];
      const upto = Math.max(1, Math.floor(pts.length * prog));
      c.strokeStyle = colorOf(inn.batting.side);
      c.lineWidth = 7;
      c.lineJoin = "round";
      c.beginPath();
      pts.slice(0, upto).forEach((pt, i) => {
        const px2 = x + (pt.balls / maxBalls) * w;
        const py = y + h - (pt.runs / maxRuns) * h;
        if (i === 0) c.moveTo(px2, py);
        else c.lineTo(px2, py);
      });
      c.stroke();
    });
    reel.innings.forEach((inn, i) => {
      c.fillStyle = colorOf(inn.batting.side);
      k.box(c, x + i * (w / 2), y + h + 22, 26, 26, 6);
      c.fill();
      k.line(c, inn.batting.name, x + i * (w / 2) + 38, y + h + 44, { px: 24, weight: 700, color: k.SOFT, max: w / 2 - 50, min: 14 });
    });
    c.restore();
  };

  const lowerThird = (c: Ctx, m: Moment, t: number) => {
    const inK = easeOut(t / 300);
    const outK = clamp01((t - 1850) / 350);
    c.save();
    c.globalAlpha = 1 - outK;
    c.translate((1 - inK) * -700, 0);
    const y = 470;
    c.fillStyle = "rgba(6,10,20,0.88)";
    k.box(c, 40, y, 820, m.need ? 210 : 168, 26);
    c.fill();
    c.fillStyle = batColor(m);
    k.box(c, 40, y, 14, m.need ? 210 : 168, 7);
    c.fill();
    k.spaced(c, `${m.innings === 0 ? "1ST" : "2ND"} INNINGS  ·  OVER ${m.label}`, 84, y + 46, 24, 5, k.gold(c, y + 46, 24), "left");
    k.line(c, `${m.bowler} to ${m.striker}`, 84, y + 104, { px: 44, weight: 900, color: "#ffffff", max: 750, min: 22 });
    const st = m.strikerStats.before;
    k.line(c, `${m.striker} ${st.runs} (${st.balls})  ·  ${inningsOf(m).batting.name} ${m.before.runs}/${m.before.wickets}`, 84, y + 146, { px: 28, weight: 700, color: k.SOFT, max: 750, min: 16 });
    if (m.need) k.line(c, `Need ${m.need.runs} off ${m.need.balls} ball${m.need.balls === 1 ? "" : "s"}`, 84, y + 190, { px: 30, weight: 800, color: "#fca5a5", max: 750 });
    c.restore();
  };

  const scoreStrip = (c: Ctx, b: Moment, after: boolean) => {
    const s = after ? b.after : b.before;
    const y = 1560;
    const color = batColor(b);
    c.save();
    c.fillStyle = "rgba(6,10,20,0.86)";
    k.box(c, 40, y, W - 80, 230, 26);
    c.fill();
    c.fillStyle = color;
    k.box(c, 40, y, 200, 120, 26);
    c.fill();
    c.restore();
    k.line(c, teamShort(inningsOf(b).batting.name), 140, y + 76, { px: 44, weight: 900, color: "#ffffff", align: "center", max: 180 });
    k.line(c, `${s.runs}/${s.wickets}`, 262, y + 80, { px: 62, weight: 900, color: "#ffffff" });
    k.line(c, `${s.overs} ov`, 262 + k.widthOf(c, `${s.runs}/${s.wickets}`, 62, 900) + 18, y + 80, { px: 32, weight: 700, color: k.SOFT });
    // This over so far.
    const chips = after ? b.overChips : b.overChips.slice(0, -1);
    const slots = Math.max(6, b.overChips.length);
    let cx = W - 72;
    for (let j = slots - 1; j >= 0; j--) {
      const ch = j < chips.length ? chips[j] : "";
      const r = slots > 6 ? 26 : 30;
      const boundary = ch === "6" || ch === "4" || /\+[46]$/.test(ch);
      const tone = boundary ? k.GOLD : ch === "W" ? "#ef4444" : ch ? "#334155" : "rgba(51,65,85,0.35)";
      c.fillStyle = tone;
      c.beginPath();
      c.arc(cx - r, y + 62, r, 0, Math.PI * 2);
      c.fill();
      if (ch) k.line(c, ch === "." ? "•" : ch, cx - r, y + 64, { px: ch.length > 2 ? 18 : 30, weight: 900, color: boundary ? "#1f1300" : "#ffffff", align: "center", baseline: "middle", max: r * 1.9 });
      cx -= r * 2 + 8;
    }
    const strikerLine = after ? b.strikerLine : b.strikerBefore;
    const runnerLine = after ? b.nonStrikerLine : b.nonStrikerBefore;
    const fmt = (l: { runs: number; balls: number }) => `${l.runs} (${l.balls})`;
    k.line(c, `${b.striker}*`, 72, y + 166, { px: 32, weight: 800, color: "#ffffff", max: 330 });
    k.line(c, fmt(strikerLine), 72, y + 206, { px: 28, weight: 700, color: k.GOLD });
    k.line(c, b.nonStriker, 420, y + 166, { px: 30, weight: 700, color: k.SOFT, max: 300 });
    k.line(c, fmt(runnerLine), 420, y + 206, { px: 26, weight: 600, color: k.DIM });
    const bl = after ? b.bowlerLine : b.bowlerBefore;
    k.line(c, b.bowler, W - 72, y + 166, { px: 30, weight: 700, color: "#ffffff", align: "right", max: 300 });
    k.line(c, `${bl.wickets}-${bl.runs} (${bl.overs})`, W - 72, y + 206, { px: 26, weight: 600, color: k.SOFT, align: "right" });
    // The chase, over the strip.
    if (b.need) {
      const left = after ? Math.max(0, b.need.runs - b.total) : b.need.runs;
      const balls = after ? Math.max(0, b.need.balls - (b.legal ? 1 : 0)) : b.need.balls;
      if (left > 0) {
        c.save();
        c.fillStyle = "rgba(127,29,29,0.92)";
        k.box(c, W - 470, y - 64, 430, 54, 27);
        c.fill();
        c.restore();
        k.line(c, `NEED ${left} OFF ${balls}`, W - 255, y - 26, { px: 30, weight: 900, color: "#ffffff", align: "center" });
      }
    }
    // Always: what is real and what is animation.
    k.line(c, "Animated from the scorecard: results real, shots animated", W / 2, y + 268, { px: 22, weight: 600, color: "rgba(226,232,240,0.7)", align: "center" });
  };

  const bigCard = (c: Ctx, b: Moment, t: number) => {
    const word = b.wicket ? "OUT!" : b.runs >= 6 ? "SIX!" : b.runs === 4 ? "FOUR!" : null;
    if (!word || t > (b.wicket ? 2600 : 1900)) return;
    const p = easeOut(t / 260);
    const fade = 1 - clamp01((t - (b.wicket ? 2200 : 1500)) / 400);
    c.save();
    c.globalAlpha = fade;
    c.translate(W / 2, 700);
    c.scale(0.6 + 0.4 * p + (1 - p) * 0.8, 0.6 + 0.4 * p + (1 - p) * 0.8);
    const color = b.wicket ? "#ef4444" : batColor(b);
    k.glow(c, 0, 0, 520, color, 0.55);
    c.font = k.font(250, 900);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = 16;
    c.strokeStyle = "rgba(0,0,0,0.55)";
    c.strokeText(word, 0, 0);
    c.fillStyle = b.wicket ? "#ffffff" : k.gold(c, 0, 250);
    c.fillText(word, 0, 0);
    c.restore();
    if (b.wicket && t > 300) {
      c.save();
      c.globalAlpha = fade * clamp01((t - 300) / 300);
      c.fillStyle = "rgba(6,10,20,0.85)";
      k.box(c, 70, 860, W - 140, b.fow ? 210 : 150, 40);
      c.fill();
      k.line(c, `${b.wicket.out} ${b.wicket.howOut}`, W / 2, 925, { px: 40, weight: 900, color: "#ffffff", align: "center", max: W - 200, min: 22 });
      const ol = outLine(b);
      k.line(c, `${ol.runs} (${ol.balls})`, W / 2, 978, { px: 34, weight: 800, color: k.GOLD, align: "center" });
      if (b.fow) k.line(c, `Fall of wicket ${b.fow}`, W / 2, 1036, { px: 28, weight: 700, color: k.SOFT, align: "center", max: W - 200, min: 16 });
      c.restore();
    }
  };

  const milestoneCard = (c: Ctx, text: string, t: number) => {
    if (t > 2200) return;
    const a = clamp01(t / 300) * (1 - clamp01((t - 1800) / 400));
    c.save();
    c.globalAlpha = a;
    c.translate(0, (1 - easeOut(t / 400)) * 60);
    c.fillStyle = "rgba(6,10,20,0.88)";
    k.box(c, 70, 560, W - 140, 220, 44);
    c.fill();
    k.panel(c, 70, 560, W - 140, 220, 44, true);
    const big = /hundred|100/i.test(text) ? "HUNDRED" : /hat-trick/i.test(text) ? "HAT-TRICK" : "FIFTY";
    k.line(c, big, W / 2, 660, { px: 92, weight: 900, color: k.gold(c, 660, 92), align: "center" });
    k.line(c, text, W / 2, 736, { px: 34, weight: 700, color: "#f8fafc", align: "center", max: W - 200, min: 20 });
    c.restore();
  };

  /** Confetti, drawn over the picture: for the win and the result. */
  const confetti2d = (c: Ctx, t: number, colors: string[]) => {
    for (let i = 0; i < 120; i++) {
      const life = (t - hash(i + 501) * 600) / 1000;
      if (life <= 0) continue;
      const x = hash(i + 601) * W + Math.sin(life * 2.4 + i) * 44;
      const y = -40 + life * (420 + hash(i + 701) * 520) + life * life * 120;
      if (y > H + 40) continue;
      c.save();
      c.translate(x, y);
      c.rotate(life * (3 + hash(i + 801) * 6) + i);
      c.fillStyle = colors[i % colors.length];
      c.fillRect(-9, -5, 18 + hash(i + 901) * 10, 10);
      c.restore();
    }
  };

  const winCard = (c: Ctx, m: Moment, t: number) => {
    const name = inningsOf(m).batting.name;
    const p = easeOut(t / 400);
    c.save();
    c.globalAlpha = clamp01(t / 250);
    k.glow(c, W / 2, 760, 700, batColor(m), 0.5);
    c.translate(W / 2, 700);
    c.scale(0.7 + 0.3 * p, 0.7 + 0.3 * p);
    const n = k.nameLines(c, name, W - 140, 120, 60, 900);
    n.lines.forEach((l, i) => k.line(c, l, 0, -40 + i * n.px * 1.05, { px: n.px, weight: 900, color: k.gold(c, 0, n.px), align: "center" }));
    k.spaced(c, "WIN!", 0, 100 + (n.lines.length - 1) * n.px, 110, 20, "#ffffff", "center");
    c.restore();
    if (reel.result) k.line(c, reel.result, W / 2, 1000, { px: 34, weight: 800, color: "#ffffff", align: "center", max: W - 160, min: 18 });
    confetti2d(c, t, [k.GOLD, "#ffffff", batColor(m), "#fde68a"]);
  };

  const titleCard = (c: Ctx, t: number) => {
    const a = clamp01(t / 500) * (1 - clamp01((t - CARD_MS.title + 500) / 500));
    c.save();
    c.globalAlpha = a;
    if (reel.title) k.spaced(c, reel.title.toUpperCase(), W / 2, 330, 30, 6, k.gold(c, 330, 30), "center");
    const n1 = k.nameLines(c, reel.teams.a, W - 160, 84, 46, 900);
    n1.lines.forEach((l, i) => k.line(c, l, W / 2, 450 + i * n1.px * 1.05, { px: n1.px, weight: 900, align: "center" }));
    const y2 = 450 + (n1.lines.length - 1) * n1.px * 1.05;
    k.line(c, "v", W / 2, y2 + 80, { px: 44, weight: 800, color: k.DIM, align: "center" });
    const n2 = k.nameLines(c, reel.teams.b, W - 160, 84, 46, 900);
    n2.lines.forEach((l, i) => k.line(c, l, W / 2, y2 + 170 + i * n2.px * 1.05, { px: n2.px, weight: 900, align: "center" }));
    const y3 = y2 + 170 + (n2.lines.length - 1) * n2.px * 1.05;
    k.panel(c, 90, y3 + 60, W - 180, 130, 40, true);
    k.line(c, [reel.kind ? kindLabel(reel.kind) : null, `${reel.oversPerSide} overs a side`, `${reel.playersPerSide} a side`].filter(Boolean).join("  ·  "), W / 2, y3 + 140, { px: 34, weight: 800, color: "#ffffff", align: "center", max: W - 240, min: 18 });
    if (reel.venue) k.line(c, reel.venue, W / 2, y3 + 270, { px: 30, weight: 600, color: k.DIM, align: "center", max: W - 200, min: 18 });
    k.line(c, OVER_REEL_HONEST, W / 2, 1640, { px: 26, weight: 600, color: "rgba(226,232,240,0.85)", align: "center", max: W - 140, min: 16 });
    c.restore();
  };

  const inningsCard = (c: Ctx, inn: InningsReel, t: number) => {
    const a = clamp01(t / 300) * (1 - clamp01((t - CARD_MS.innings + 400) / 400));
    const inK = easeOut(t / 450);
    c.save();
    c.globalAlpha = a;
    c.translate((1 - inK) * 300, 0);
    c.fillStyle = "rgba(6,10,20,0.86)";
    k.box(c, 60, 640, W - 120, inn.target ? 470 : 380, 44);
    c.fill();
    c.fillStyle = colorOf(inn.batting.side);
    k.box(c, 60, 640, W - 120, 16, 8);
    c.fill();
    k.spaced(c, inn.index === 0 ? "FIRST INNINGS" : "SECOND INNINGS", W / 2, 740, 34, 10, k.gold(c, 740, 34), "center");
    const n = k.nameLines(c, inn.batting.name, W - 200, 96, 50, 900);
    n.lines.forEach((l, i) => k.line(c, l, W / 2, 860 + i * n.px * 1.05, { px: n.px, weight: 900, align: "center" }));
    const y2 = 860 + (n.lines.length - 1) * n.px * 1.05;
    k.line(c, "batting", W / 2, y2 + 70, { px: 36, weight: 700, color: k.SOFT, align: "center" });
    if (inn.target) k.line(c, `Need ${inn.target} to win off ${inn.maxBalls} balls`, W / 2, y2 + 150, { px: 42, weight: 900, color: "#fca5a5", align: "center", max: W - 200, min: 22 });
    c.restore();
  };

  const summaryCard = (c: Ctx, inn: InningsReel, t: number) => {
    const a = clamp01(t / 400) * (1 - clamp01((t - CARD_MS.summary + 400) / 400));
    c.save();
    c.globalAlpha = a;
    c.fillStyle = "rgba(6,10,20,0.88)";
    k.box(c, 50, 300, W - 100, 1480, 44);
    c.fill();
    c.fillStyle = colorOf(inn.batting.side);
    k.box(c, 50, 300, W - 100, 16, 8);
    c.fill();
    k.spaced(c, inn.index === 0 ? "FIRST INNINGS" : "SECOND INNINGS", W / 2, 390, 30, 8, k.gold(c, 390, 30), "center");
    k.line(c, inn.batting.name, W / 2, 470, { px: 52, weight: 900, color: "#ffffff", align: "center", max: W - 180, min: 26 });
    k.line(c, `${inn.total.runs}/${inn.total.wickets}`, W / 2, 610, { px: 140, weight: 900, color: k.gold(c, 610, 140), align: "center" });
    k.line(c, `${inn.total.overs} overs`, W / 2, 680, { px: 36, weight: 700, color: k.SOFT, align: "center" });
    k.spaced(c, "TOP BATTERS", 110, 790, 26, 6, k.DIM, "left");
    inn.batters.forEach((b, i) => {
      const y = 860 + i * 78;
      if (inn.batters.length > i && b.balls + b.runs > 0) {
        k.line(c, b.name, 110, y, { px: 40, weight: 800, color: "#ffffff", max: 640, min: 20 });
        k.line(c, `${b.runs}${b.notOut ? "*" : ""} (${b.balls})`, W - 110, y, { px: 40, weight: 900, color: k.GOLD, align: "right" });
      }
    });
    k.spaced(c, "TOP BOWLERS", 110, 1140, 26, 6, k.DIM, "left");
    inn.bowlers.forEach((b, i) => {
      const y = 1210 + i * 78;
      k.line(c, b.name, 110, y, { px: 40, weight: 800, color: "#ffffff", max: 640, min: 20 });
      k.line(c, b.figures, W - 110, y, { px: 40, weight: 900, color: k.GOLD, align: "right" });
    });
    k.spaced(c, "RUNS PER OVER", 110, 1395, 26, 6, k.DIM, "left");
    manhattan(c, inn, 120, 1440, W - 240, 170, t);
    if (inn.index === 0 && reel.innings[1]) k.line(c, `${reel.innings[1].batting.name} need ${inn.total.runs + 1} to win`, W / 2, 1715, { px: 34, weight: 800, color: "#fca5a5", align: "center", max: W - 160, min: 18 });
    c.restore();
  };

  const resultCard = (c: Ctx, t: number) => {
    const a = clamp01(t / 400);
    c.save();
    c.globalAlpha = a;
    c.fillStyle = "rgba(4,8,18,0.6)";
    c.fillRect(0, 0, W, H);
    k.spaced(c, "RESULT", W / 2, 420, 40, 12, k.gold(c, 420, 40), "center");
    if (reel.result) {
      const words = reel.result.split(" won ");
      if (words.length === 2) {
        const n = k.nameLines(c, words[0], W - 160, 100, 50, 900);
        n.lines.forEach((l, i) => k.line(c, l, W / 2, 560 + i * n.px * 1.05, { px: n.px, weight: 900, color: k.gold(c, 560, n.px), align: "center" }));
        k.line(c, `won ${words[1]}`, W / 2, 660 + (n.lines.length - 1) * n.px, { px: 44, weight: 800, color: "#ffffff", align: "center", max: W - 160, min: 22 });
      } else k.line(c, reel.result, W / 2, 600, { px: 50, weight: 900, color: "#ffffff", align: "center", max: W - 160, min: 22 });
    }
    // The scorecard's own scores.
    reel.innings.forEach((inn, i) => {
      const y = 820 + i * 90;
      k.line(c, inn.batting.name, 120, y, { px: 36, weight: 800, color: "#ffffff", max: 560, min: 18 });
      k.line(c, `${inn.total.runs}/${inn.total.wickets} (${inn.total.overs})`, W - 120, y, { px: 36, weight: 900, color: k.SOFT, align: "right" });
    });
    if (reel.potm) {
      const pk = easeOut((t - 900) / 500);
      if (pk > 0) {
        c.save();
        c.globalAlpha *= pk;
        c.fillStyle = "rgba(6,10,20,0.9)";
        k.box(c, 70, 1060, W - 140, 300, 44);
        c.fill();
        k.panel(c, 70, 1060, W - 140, 300, 44, true);
        k.spaced(c, "PLAYER OF THE MATCH", W / 2, 1140, 28, 8, k.gold(c, 1140, 28), "center");
        k.line(c, reel.potm.name, W / 2, 1230, { px: 64, weight: 900, color: "#ffffff", align: "center", max: W - 200, min: 28 });
        const detail = reel.potm.text.startsWith(reel.potm.name) ? reel.potm.text.slice(reel.potm.name.length).replace(/^[,\s]+/, "") : reel.potm.text;
        k.line(c, detail, W / 2, 1300, { px: 32, weight: 700, color: k.SOFT, align: "center", max: W - 200, min: 16 });
        c.restore();
      }
    }
    k.spaced(c, "THE CHASE, BALL BY BALL", W / 2, 1440, 24, 6, k.DIM, "center");
    wormChart(c, 120, 1470, W - 240, 260, t);
    confetti2d(c, t, [k.GOLD, "#ffffff", o.colors.a, o.colors.b]);
    c.restore();
  };

  const outroCard = (c: Ctx, t: number) => {
    const a = clamp01(t / 500);
    c.save();
    c.globalAlpha = a;
    c.fillStyle = "rgba(4,8,18,0.62)";
    c.fillRect(0, 0, W, H);
    k.line(c, "TapTurf", W / 2, 700, { px: 110, weight: 900, color: "#ffffff", align: "center" });
    k.panel(c, 70, 860, W - 140, 220, 40, true);
    k.line(c, OVER_REEL_HONEST, W / 2, 950, { px: 30, weight: 700, color: "#f8fafc", align: "center", max: W - 200, min: 16 });
    k.line(c, o.code ? `tapturf.in/live/${o.code}` : "tapturf.in", W / 2, 1020, { px: 34, weight: 800, color: k.GOLD, align: "center" });
    k.line(c, "Score your own match on TapTurf", W / 2, 1200, { px: 36, weight: 700, color: k.SOFT, align: "center" });
    c.restore();
  };

  /** How the people outside react at a ball's moment. */
  const moodFor = (p: Plan, t: number) => {
    const b = p.ball;
    const win = (from: number, hold: number, rel: number) => (t < from ? 0 : t < from + hold ? clamp01((t - from) / 250) : 1 - clamp01((t - from - hold) / rel));
    const m = { stand: 0, raise: 0, clap: 0, jump: 0, teamDown: false };
    if (b.shot === "loft" && p.impact) {
      const k2 = win(p.impact.at - 150, 2300, 700);
      Object.assign(m, { stand: k2, raise: k2, jump: k2 });
    } else if (b.shot === "skier") {
      const ooh = t > T_HIT + 400 && t < p.doneAt ? 0.45 : 0;
      const k2 = win(p.doneAt, 2800, 800);
      Object.assign(m, { stand: Math.max(ooh, k2), raise: k2, jump: k2, teamDown: t > p.doneAt });
    } else if (b.shot === "drive") {
      const k2 = win(p.cardAt - 100, 1600, 600);
      Object.assign(m, { stand: k2 * 0.6, raise: k2 * 0.5, clap: k2 * 0.5 });
    } else if (b.shot === "push") m.clap = win(T_HIT + 900, 1000, 500) * 0.45;
    if (moments[p.i]?.why === "winning") {
      const k3 = win(winAt(p), 4000, 800);
      Object.assign(m, { stand: Math.max(m.stand, k3), raise: Math.max(m.raise, k3), jump: Math.max(m.jump, k3) });
    }
    if (b.milestone) {
      const k2 = win(p.cardAt + 1700, 2600, 600);
      m.stand = Math.max(m.stand, k2);
      m.clap = Math.max(m.clap, k2);
    }
    return m;
  };
  const draw = (ms: number) => {
    const m0 = Math.max(0, Math.min(totalMs - 1, ms));
    const s = segs.find((x) => m0 >= x.start && m0 < x.start + x.ms) ?? segs[segs.length - 1];
    const t = m0 - s.start;
    const sg = s.seg;
    if (sg.kind === "ball") {
      const p = sg.plan;
      const mo = moments[p.i];
      takeField(mo.innings);
      // A replay runs from just before the hit, slowly; a live moment from just before the release.
      const local = sg.replay ? T_HIT - 650 + t * REPLAY_RATE : T_START + t;
      const ball = poseBall(p, local);
      cameraFor(p, local, sg.replay, ball);
      poseFans(moodFor(p, local), local);
      drawBoard(mo, sg.replay || local > revealOf(p));
    } else {
      // The cards: the ground from the air, the innings' side on the field.
      const ii = sg.kind === "innings" || sg.kind === "summary" ? sg.inn : sg.kind === "title" ? 0 : reel.innings.length - 1;
      const innIndex = reel.innings[ii]?.index ?? 0;
      takeField(innIndex);
      const own = plans.filter((p) => moments[p.i].innings === innIndex);
      const ref = sg.kind === "title" || sg.kind === "innings" ? own[0] : own[own.length - 1];
      if (ref) {
        const end = sg.kind !== "title" && sg.kind !== "innings";
        poseBall(ref, end ? ref.ms - 1 : T_START);
        drawBoard(moments[ref.i], end);
      }
      poseFans(
        sg.kind === "result" ? { stand: 1, raise: 1, clap: 0, jump: 1, teamDown: false } : sg.kind === "summary" || sg.kind === "outro" ? { stand: 0.3, raise: 0, clap: 0.6, jump: 0, teamDown: false } : { stand: 0, raise: 0, clap: 0, jump: 0, teamDown: false },
        t,
      );
      const k2 = sg.kind === "title" ? ease(t / s.ms) : 1;
      const ang = (sg.kind === "title" ? lerp(-1.2, -0.25, k2) : sg.kind === "innings" ? 0.6 : sg.kind === "summary" ? -0.7 : 0.2) + t / 9000;
      const rad = lerp(g.kind === "open" ? 70 : 42, g.kind === "open" ? 46 : 26, k2) * (sg.kind === "summary" || sg.kind === "result" ? 1.15 : 1);
      camera.position.set(Math.sin(ang) * rad, lerp(28, 15, k2), -Math.cos(ang) * rad);
      camera.fov = 48;
      camera.updateProjectionMatrix();
      camera.lookAt(0, 0, 1);
    }
    renderer.render(scene, camera);
    out2d.setTransform(1, 0, 0, 1, 0, 0);
    out2d.globalAlpha = 1;
    out2d.drawImage(glCanvas, 0, 0, out.width, out.height);
    overlay(sg, t);
  };

  const marks = segs.map((x) => ({
    kind: x.seg.kind === "ball" && x.seg.replay ? "replay" : x.seg.kind,
    start: x.start,
    ms: x.ms,
    label: x.seg.kind === "ball" ? `${moments[x.seg.plan.i].innings + 1}:${x.seg.plan.ball.label}:${x.seg.plan.ball.chip}` : x.seg.kind === "innings" || x.seg.kind === "summary" ? String(x.seg.inn + 1) : "",
  }));
  return {
    totalMs,
    draw,
    cues,
    marks,
    dispose: () => {
      renderer.dispose();
      scene.traverse((x) => {
        const m = x as T.Mesh;
        m.geometry?.dispose?.();
      });
      for (const m of mats.values()) m.dispose();
    },
  };
}

export const OVER3D_FPS = FPS;
