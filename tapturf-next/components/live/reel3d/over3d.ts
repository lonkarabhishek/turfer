import type * as T from "three";
import { posterKit as k, type PosterCtx as Ctx } from "@/components/auction/results/poster";
import { OVER_REEL_HONEST, type OverReel, type ReelBall } from "@/lib/cricket/overReel";
import { groundOf, type MatchKind } from "@/lib/cricket/kind";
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
};

function groundFor(kind: MatchKind | null): Ground {
  const g = kind ? groundOf(kind) : "box";
  const ball: Ground["ball"] = kind === "open-cork" || kind === "box-proper" || kind === "gully-proper" ? "leather" : "tennis";
  const underarm = kind === "box-underarm" || kind === "gully-underarm";
  if (g === "open") return { kind: "open", halfX: 34, halfZ: 34, pitch: 20.12, netHeight: 0, ball, underarm };
  if (g === "gully") return { kind: "gully", halfX: 6, halfZ: 26, pitch: 17, netHeight: 0, ball, underarm };
  return { kind: "box", halfX: 11, halfZ: 17, pitch: 18, netHeight: 9, ball, underarm };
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
    const chaseAt = T_HIT + (four ? 1600 : Math.max(900, (near.d / 6.5) * 1000 + 300));
    const tStop = four ? (v0 - Math.sqrt(Math.max(0, v0 * v0 - 2 * decel * wallD))) / decel : stopS;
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


type Look = { shirt: string; pants: string; skin: string; head: "helmet" | "cap" | "hat"; cap: string; pads?: boolean; gloves?: boolean; bat?: boolean; seed: number };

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
            c.fillStyle = shade(skin, 0.72);
            c.beginPath();
            c.ellipse(x, 96, 30, 18, 0, 0, Math.PI * 2);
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
  const group = () => new THREE.Group();
  const skinM = mat(look.skin, 0.62);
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
  const head = group();
  head.position.y = 0.75;
  torso.add(head);
  const faceM = new THREE.MeshStandardMaterial({ map: kit.face(look.skin, look.seed), roughness: 0.6 });
  const skull = mesh(new THREE.SphereGeometry(0.105, 24, 18), faceM);
  skull.scale.set(0.92, 1.1, 1);
  head.add(skull);
  for (const sx of [-1, 1]) head.add(mesh(new THREE.SphereGeometry(0.024, 8, 6), skinM, 0.095 * sx, 0, 0));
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
  const arm = (side: 1 | -1) => {
    const shoulder = group();
    shoulder.position.set(0.21 * side, 0.46, 0);
    shoulder.add(limb(0.062, 0.055, 0.14, sleeveM));
    shoulder.add(limb(0.048, 0.04, 0.15, skinM, 0.13));
    const elbow = group();
    elbow.position.y = -0.29;
    shoulder.add(elbow);
    elbow.add(mesh(new THREE.SphereGeometry(0.041, 10, 8), skinM));
    elbow.add(limb(0.04, 0.03, 0.24, skinM));
    const hand = mesh(new THREE.SphereGeometry(1, 12, 10), look.gloves ? mat("#f1f5f9", 0.7) : skinM, 0, -0.28, 0.005);
    hand.scale.set(look.gloves ? 0.05 : 0.036, look.gloves ? 0.065 : 0.05, look.gloves ? 0.045 : 0.025);
    elbow.add(hand);
    return { shoulder, elbow };
  };
  const leg = (side: 1 | -1) => {
    const hip = group();
    hip.position.set(0.095 * side, 0, 0);
    hips.add(hip);
    hip.add(limb(0.085, 0.064, 0.43, pantsM));
    const knee = group();
    knee.position.y = -0.46;
    hip.add(knee);
    knee.add(mesh(new THREE.SphereGeometry(0.062, 10, 8), pantsM));
    knee.add(limb(0.06, 0.044, 0.42, pantsM));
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
export type Over3D = { totalMs: number; draw: (ms: number) => void; cues: Cue[]; dispose: () => void };

export type Over3DOpts = { width: number; height: number; colors: { batting: string; bowling: string }; code?: string };

const INTRO_MS = 4200;
const OUTRO_MS = 5200;

type Segment = { kind: "intro" } | { kind: "ball"; plan: Plan; replay: boolean } | { kind: "outro" };

export async function buildOver3D(reel: OverReel, out: HTMLCanvasElement, o: Over3DOpts): Promise<Over3D> {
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
    c.fillStyle = "rgba(255,255,255,0.92)";
    const zToY = (z: number) => ((z + L + 1.6) / (g.pitch + 3.2)) * 1024;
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

  // The people.
  const bat = o.colors.batting;
  const bowl = o.colors.bowling;
  const dark = (hex: string, f: number) => {
    const c = new THREE.Color(hex);
    c.multiplyScalar(f);
    return `#${c.getHexString()}`;
  };
  const skins = ["#8d5a3b", "#a8714a", "#7a4a2f", "#b98059", "#6e4128"];
  const skin = (n: number) => skins[Math.floor(hash(n + 13) * skins.length)];
  const pantsBat = "#e8e4da";
  const pantsBowl = "#e8e4da";
  const striker = makeRig(THREE, { shirt: bat, pants: pantsBat, skin: skin(1), head: "helmet", cap: dark(bat, 0.55), pads: true, gloves: true, bat: true, seed: 1 }, mats, kit);
  const runner = makeRig(THREE, { shirt: bat, pants: pantsBat, skin: skin(2), head: "helmet", cap: dark(bat, 0.55), pads: true, gloves: true, bat: true, seed: 2 }, mats, kit);
  const bowler = makeRig(THREE, { shirt: bowl, pants: pantsBowl, skin: skin(3), head: "cap", cap: dark(bowl, 0.5), seed: 3 }, mats, kit);
  const keeper = makeRig(THREE, { shirt: bowl, pants: pantsBowl, skin: skin(4), head: "helmet", cap: dark(bowl, 0.5), pads: true, gloves: true, seed: 4 }, mats, kit);
  const umpire = makeRig(THREE, { shirt: "#f8fafc", pants: "#111827", skin: skin(5), head: "hat", cap: "#f8fafc", seed: 5 }, mats, kit);
  const spots = fieldSpots(g, reel.playersPerSide - 2);
  const fielders = spots.map((_, j) => makeRig(THREE, { shirt: bowl, pants: pantsBowl, skin: skin(10 + j), head: "cap", cap: dark(bowl, 0.5), seed: 10 + j }, mats, kit));
  // Names and numbers on the backs: the batters and the bowler by the scorecard's names, the fielders by number.
  const numberOf = (name: string) => 1 + Math.floor(hash(name.length * 31 + name.charCodeAt(0) * 7 + (name.charCodeAt(name.length - 1) || 0)) * 98);
  const surname = (name: string) => name.trim().split(/\s+/).slice(-1)[0] ?? name;
  const backOf = (color: string, name: string) => kit.jersey(color, surname(name), numberOf(name));
  fielders.forEach((f, j) => (f.shirt.material = kit.jersey(bowl, null, 2 + ((j * 7) % 60))));
  keeper.shirt.material = kit.jersey(bowl, null, 77);
  for (const r of [striker, runner, bowler, keeper, umpire, ...fielders]) scene.add(r.root);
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

  // The plan of every ball, and the timeline.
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
  const plans = reel.balls.map((b, i) => planBall(g, b, i, spots, catcherFor(b)));
  // Only the biggest moments get a replay: the wicket, and the six that brought a milestone (else the last six).
  const sixIdx = plans.filter((p) => p.ball.shot === "loft").map((p) => p.i);
  const replaySix = plans.find((p) => p.ball.shot === "loft" && p.ball.milestone)?.i ?? sixIdx[sixIdx.length - 1];
  for (const p of plans) if (p.ball.shot === "loft" && p.i === replaySix) p.replayMs = 3800;
  // A milestone card follows the ball's own card: room for it.
  for (const p of plans) if (p.ball.milestone) p.ms += 2000;
  const segs: { seg: Segment; start: number; ms: number }[] = [];
  let at = 0;
  const push = (seg: Segment, ms: number) => {
    segs.push({ seg, start: at, ms });
    at += ms;
  };
  push({ kind: "intro" }, INTRO_MS);
  for (const p of plans) {
    push({ kind: "ball", plan: p, replay: false }, p.ms);
    if (p.replayMs) push({ kind: "ball", plan: p, replay: true }, p.replayMs);
  }
  push({ kind: "outro" }, OUTRO_MS);
  const totalMs = at;

  // The sound, on the picture's own clock.
  const cues: Cue[] = [];
  const REPLAY_RATE = 0.42;
  for (const sg of segs) {
    const S = sg.start;
    if (sg.seg.kind === "intro") {
      cues.push({ at: S, k: "music", ms: INTRO_MS }, { at: S + 150, k: "whoosh", ms: 900, low: true });
      continue;
    }
    if (sg.seg.kind === "outro") {
      cues.push({ at: S, k: "music", ms: OUTRO_MS }, { at: S + 120, k: "sting" });
      continue;
    }
    const p = sg.seg.plan;
    const b = p.ball;
    if (sg.seg.replay) {
      // A whoosh into the replay, then the hit again, slowed down.
      const toReplay = (local: number) => S + (local - (T_HIT - 650)) / REPLAY_RATE;
      cues.push({ at: S, k: "whoosh", ms: 420, low: true, gain: 1.2 });
      if (b.shot === "defend" || b.shot === "pad") cues.push({ at: toReplay(T_HIT), k: "tock", slow: true });
      else if (b.shot !== "leave" && b.shot !== "bowled") cues.push({ at: toReplay(T_HIT), k: "crack", power: 1, slow: true });
      continue;
    }
    for (let t = T_RUN + 120; t < T_REL - 260; t += 300) cues.push({ at: S + t, k: "step", gain: 0.45 + (0.55 * (t - T_RUN)) / (T_REL - T_RUN) });
    cues.push({ at: S + T_REL - 150, k: "whoosh", ms: 240 });
    cues.push({ at: S + T_BOUNCE, k: "bounce" });
    if (b.shot === "loft") {
      cues.push({ at: S + T_HIT, k: "crack", power: 1 }, { at: S + T_HIT + 180, k: "cheer", ms: 3400, gain: 1 }, { at: S + p.cardAt, k: "sting", big: true }, { at: S + p.cardAt + 300, k: "dhol", ms: 2600 });
      if (p.impact) cues.push({ at: S + p.impact.at, k: "net" });
    } else if (b.shot === "skier") {
      cues.push({ at: S + T_HIT, k: "crack", power: 0.85 }, { at: S + T_HIT + 250, k: "ooh", ms: Math.max(600, p.doneAt - T_HIT - 250) }, { at: S + p.doneAt, k: "glove" }, { at: S + p.doneAt + 40, k: "cheer", ms: 3800, gain: 1.15 }, { at: S + p.cardAt, k: "sting", big: true });
    } else if (b.shot === "drive") {
      cues.push({ at: S + T_HIT, k: "crack", power: 0.8 }, { at: S + T_HIT + 300, k: "cheer", ms: 2400, gain: 0.7 }, { at: S + p.cardAt, k: "sting" });
      if (p.impact) cues.push({ at: S + p.impact.at, k: "net", gain: 0.6 });
    } else if (b.shot === "push") {
      cues.push({ at: S + T_HIT, k: "crack", power: 0.42 });
      for (let t = T_HIT + 520; t < T_HIT + 500 + p.runs * 1500; t += 230) cues.push({ at: S + t, k: "step", gain: 0.55 });
      if (p.chaser) cues.push({ at: S + p.chaser.at + 1050, k: "glove", gain: 0.7 });
      cues.push({ at: S + T_HIT + 900, k: "claps", ms: 1200, gain: 0.35 });
    } else if (b.shot === "defend" || b.shot === "pad") {
      cues.push({ at: S + T_HIT, k: "tock" });
    } else if (b.shot === "bowled") {
      cues.push({ at: S + T_HIT + 70, k: "stumps" }, { at: S + T_HIT + 150, k: "cheer", ms: 3200, gain: 1.1 }, { at: S + p.cardAt, k: "sting", big: true });
    } else {
      cues.push({ at: S + T_HIT + 180, k: "glove" });
    }
    if (b.milestone) cues.push({ at: S + p.cardAt + 1700, k: "sting" }, { at: S + p.cardAt + 1700, k: "claps", ms: 2600, gain: 1 });
  }

  const out2d = out.getContext("2d") as Ctx;

  /** Who is where, at a ball's local time t. */
  const poseBall = (p: Plan, t: number) => {
    const b = p.ball;
    for (const r of [striker, runner, bowler, keeper, umpire, ...fielders]) rest(r);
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
      // The striker's stance, backlift and shot (the swing group turns around the chest).
      const sw = striker.swing!;
      crouch(striker, 0.55);
      const back = ease((t - (T_HIT - 750)) / 450);
      const down = ease((t - (T_HIT - 180)) / 200);
      const thru = ease((t - T_HIT) / 380);
      let phi = 0.15 + back * 1.9;
      if (b.shot === "defend" || b.shot === "pad") phi = 0.15 + back * 0.7 - down * 0.95;
      else if (b.shot === "leave") phi = 0.15 + back * 2.3;
      else if (b.shot === "push") phi = phi - down * 2.05 - thru * 0.6;
      else if (b.shot === "drive") phi = phi - down * 2.1 - thru * 1.6;
      else phi = phi - down * 2.1 - thru * 2.6;
      sw.rotation.z = -phi;
      sw.rotation.y = (b.shot === "loft" || b.shot === "skier" ? -0.9 : -0.4) * thru * Math.sign(b.angle || 1);
      // Front foot stride for drives and blocks; a big swing turns the hips.
      const stride = b.shot === "defend" || b.shot === "drive" || b.shot === "push" ? ease((t - (T_HIT - 400)) / 300) : 0;
      striker.hipL.rotation.x = -0.55 * 0.55 - stride * 0.5;
      striker.kneeL.rotation.x = 0.55 + stride * 0.2;
      striker.hips.rotation.y = (b.shot === "loft" || b.shot === "skier" ? 0.7 : 0.2) * thru * Math.sign(b.angle || 1);
      striker.torso.rotation.x = 0.25 - thru * (b.shot === "loft" ? 0.35 : 0.1);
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
    const runFrom = -L - (g.underarm ? 5 : 9);
    const crease = -L + 0.85;
    const runK = clamp01((t - T_RUN) / (T_REL - 260 - T_RUN));
    let bz = lerp(runFrom, crease - 0.6, ease(runK * 0.9 + runK * 0.1));
    bowler.root.rotation.set(0, 0, 0);
    if (t < T_REL - 260) {
      runPose(bowler, (t - T_RUN) / 95, 0.6 + runK * 0.4);
    } else {
      const d = clamp01((t - (T_REL - 260)) / 520);
      bz = lerp(crease - 0.6, crease + 2.4, easeOut(d));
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
        bz = crease + 2.4 - Math.min(2, w2 * 0.8);
      }
    }
    bowler.root.position.set(0.55, 0, bz);
    // The wicket: the bowler runs to the catcher and they celebrate together.
    // The keeper crouches until the ball is bowled.
    keeper.root.position.set(0.1, 0, L + 2.2);
    keeper.root.rotation.y = Math.PI;
    crouch(keeper, t < T_HIT + 300 ? 0.95 : 0.4);
    keeper.shoulderL.rotation.x = -1.2;
    keeper.shoulderR.rotation.x = -1.2;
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
    spots.forEach((s, j) => {
      const f = fielders[j];
      const toMiddle = Math.hypot(s.x, s.z - L * 0.3) || 1;
      let pos = v3(s.x - (s.x / toMiddle) * walkIn, 0, s.z - ((s.z - L * 0.3) / toMiddle) * walkIn);
      f.root.rotation.y = Math.atan2(0 - pos.x, L - pos.z);
      crouch(f, t > T_REL - 400 && t < T_HIT + 300 ? 0.45 : 0.15);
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
          rest(f);
          crouch(f, 0.4);
          if (t > p.chaser.at + 250) f.shoulderR.rotation.x = lerp(-2.8, 0.4, ease((t - p.chaser.at - 250) / 300));
        }
      }
      f.root.position.x = pos.x;
      f.root.position.z = pos.z;
    });
    if (b.wicket && b.shot === "skier" && t > p.doneAt + 300) {
      // Teammates run in.
      const target = p.chaser ? p.chaser.to : v3(0, 0, 0);
      const k3 = ease((t - p.doneAt - 300) / 1400);
      const bp = mix3(v3(0.55, 0, bz), v3(target.x - 1.2, 0, target.z - 1), k3);
      rest(bowler);
      if (k3 < 1) runPose(bowler, (t - p.doneAt) / 90, 0.9);
      else armsUp(bowler, 1);
      bowler.root.position.set(bp.x, 0, bp.z);
      bowler.root.rotation.y = Math.atan2(target.x - bp.x, target.z - bp.z);
    }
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

  const ballWords = (b: ReelBall) => `${b.label}  ${b.commentary}`;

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
    if (seg.kind === "intro") return introCard(c, t);
    if (seg.kind === "outro") return outroCard(c, t);
    const p = seg.plan;
    const b = p.ball;
    // The result shows when it happens: a six when it lands in the net, a catch when it is held (no spoilers).
    const reveal = b.wicket || b.chip === "6" || b.chip === "4" ? p.cardAt : T_HIT + 450;
    scoreStrip(c, p.i, seg.replay || t > reveal);
    // What happened, in the commentary's own words, once it has.
    if (!seg.replay && t > reveal + 150 && b.commentary) {
      const a = clamp01((t - reveal - 150) / 300);
      c.save();
      c.globalAlpha = a;
      k.panel(c, 48, 1378, W - 96, 74, 37, false);
      k.line(c, ballWords(b), W / 2, 1426, { px: 30, weight: 700, color: "#f8fafc", align: "center", max: W - 160, min: 20 });
      c.restore();
    }
    if (seg.replay) {
      const blink = 0.75 + 0.25 * Math.sin(t / 160);
      c.save();
      c.globalAlpha = blink;
      c.fillStyle = o.colors.batting;
      k.box(c, 56, 140, 300, 84, 42);
      c.fill();
      k.spaced(c, "REPLAY", 206, 196, 40, 10, "#ffffff", "center");
      c.restore();
      return;
    }
    // The big moment.
    if (t > p.cardAt) bigCard(c, b, t - p.cardAt);
    if (b.milestone && t > p.cardAt + 1700) milestoneCard(c, b.milestone, t - p.cardAt - 1700);
  };

  const teamShort = (name: string) => {
    const w = name.split(/[\s.]+/).filter(Boolean);
    return (w.length > 1 ? w.map((x) => x[0]).join("") : name.slice(0, 3)).toUpperCase().slice(0, 4);
  };

  const scoreStrip = (c: Ctx, i: number, after: boolean) => {
    const b = reel.balls[i];
    const s = after ? b.after : b.before;
    const y = 1480;
    // Bar.
    c.save();
    c.fillStyle = "rgba(6,10,20,0.86)";
    k.box(c, 40, y, W - 80, 230, 26);
    c.fill();
    c.fillStyle = o.colors.batting;
    k.box(c, 40, y, 200, 120, 26);
    c.fill();
    c.restore();
    k.line(c, teamShort(reel.batting.name), 140, y + 76, { px: 44, weight: 900, color: "#ffffff", align: "center", max: 180 });
    k.line(c, `${s.runs}/${s.wickets}`, 262, y + 80, { px: 62, weight: 900, color: "#ffffff" });
    k.line(c, `${s.overs} ov`, 262 + k.widthOf(c, `${s.runs}/${s.wickets}`, 62, 900) + 18, y + 80, { px: 32, weight: 700, color: k.SOFT });
    // This over so far.
    const chips = reel.balls.slice(0, after ? i + 1 : i).map((x) => x.chip);
    let cx = W - 72;
    for (let j = reel.balls.length - 1; j >= 0; j--) {
      const ch = j < chips.length ? chips[j] : "";
      const r = 30;
      const tone = ch === "6" || ch === "4" ? k.GOLD : ch === "W" ? "#ef4444" : ch ? "#334155" : "rgba(51,65,85,0.35)";
      c.fillStyle = tone;
      c.beginPath();
      c.arc(cx - r, y + 62, r, 0, Math.PI * 2);
      c.fill();
      if (ch) k.line(c, ch === "." ? "•" : ch, cx - r, y + 64, { px: 30, weight: 900, color: ch === "6" || ch === "4" ? "#1f1300" : "#ffffff", align: "center", baseline: "middle" });
      cx -= r * 2 + 10;
    }
    // The two batters and the bowler.
    const sl = after ? b.strikerLine : null;
    const striker = b.striker;
    const runnerName = b.nonStriker;
    const prev = (name: string) => {
      // The batter's line before this ball: from the last ball they were in.
      for (let j = (after ? i : i - 1); j >= 0; j--) {
        const x = reel.balls[j];
        if (x.striker === name) return x.strikerLine;
        if (x.nonStriker === name) return x.nonStrikerLine;
      }
      return null;
    };
    void prev;
    const strikerLine = sl ?? b.strikerBefore;
    const runnerLine = after ? b.nonStrikerLine : b.nonStrikerBefore;
    const fmt = (l: { runs: number; balls: number } | null) => (l ? `${l.runs} (${l.balls})` : "");
    k.line(c, `${striker}*`, 72, y + 166, { px: 32, weight: 800, color: "#ffffff", max: 330 });
    k.line(c, fmt(strikerLine), 72, y + 206, { px: 28, weight: 700, color: k.GOLD });
    k.line(c, runnerName, 420, y + 166, { px: 30, weight: 700, color: k.SOFT, max: 300 });
    k.line(c, fmt(runnerLine), 420, y + 206, { px: 26, weight: 600, color: k.DIM });
    const bl = after ? b.bowlerLine : b.bowlerBefore;
    k.line(c, b.bowler, W - 72, y + 166, { px: 30, weight: 700, color: "#ffffff", align: "right", max: 300 });
    if (bl) k.line(c, `${bl.wickets}-${bl.runs} (${bl.overs})`, W - 72, y + 206, { px: 26, weight: 600, color: k.SOFT, align: "right" });
    // Always: what is real and what is animation.
    k.line(c, "Animated from the scorecard: results real, shots animated", W / 2, y + 268, { px: 22, weight: 600, color: "rgba(226,232,240,0.7)", align: "center" });
  };

  const bigCard = (c: Ctx, b: ReelBall, t: number) => {
    const word = b.wicket ? "OUT!" : b.chip === "6" ? "SIX!" : b.chip === "4" ? "FOUR!" : null;
    if (!word || t > 1900) return;
    const p = easeOut(t / 260);
    const fade = 1 - clamp01((t - 1500) / 400);
    c.save();
    c.globalAlpha = fade;
    c.translate(W / 2, 700);
    c.scale(0.6 + 0.4 * p + (1 - p) * 0.8, 0.6 + 0.4 * p + (1 - p) * 0.8);
    const color = b.wicket ? "#ef4444" : o.colors.batting;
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
      k.panel(c, 70, 860, W - 140, 150, 40, true);
      k.line(c, `${b.wicket.out} ${b.wicket.howOut}`, W / 2, 925, { px: 40, weight: 900, color: "#ffffff", align: "center", max: W - 200, min: 22 });
      k.line(c, `${b.strikerLine.runs} (${b.strikerLine.balls})`, W / 2, 978, { px: 34, weight: 800, color: k.GOLD, align: "center" });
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

  const introCard = (c: Ctx, t: number) => {
    const a = clamp01(t / 500) * (1 - clamp01((t - INTRO_MS + 500) / 500));
    c.save();
    c.globalAlpha = a;
    const first = reel.balls[0];
    if (reel.title) k.spaced(c, reel.title.toUpperCase(), W / 2, 330, 30, 6, k.gold(c, 330, 30), "center");
    const n1 = k.nameLines(c, reel.batting.name, W - 160, 84, 46, 900);
    n1.lines.forEach((l, i) => k.line(c, l, W / 2, 450 + i * n1.px * 1.05, { px: n1.px, weight: 900, align: "center" }));
    const y2 = 450 + (n1.lines.length - 1) * n1.px * 1.05;
    k.line(c, "v", W / 2, y2 + 80, { px: 44, weight: 800, color: k.DIM, align: "center" });
    const n2 = k.nameLines(c, reel.bowling.name, W - 160, 84, 46, 900);
    n2.lines.forEach((l, i) => k.line(c, l, W / 2, y2 + 170 + i * n2.px * 1.05, { px: n2.px, weight: 900, align: "center" }));
    const y3 = y2 + 170 + (n2.lines.length - 1) * n2.px * 1.05;
    k.panel(c, 90, y3 + 60, W - 180, 190, 40, true);
    k.line(c, `Over ${reel.over} · ${reel.bowlerName} to bowl`, W / 2, y3 + 128, { px: 40, weight: 800, color: "#ffffff", align: "center", max: W - 240, min: 22 });
    k.line(c, `${reel.batting.name} ${first.before.runs}/${first.before.wickets} after ${first.before.overs} overs`, W / 2, y3 + 192, { px: 32, weight: 600, color: k.SOFT, align: "center", max: W - 240, min: 18 });
    if (reel.venue) k.line(c, reel.venue, W / 2, y3 + 330, { px: 28, weight: 600, color: k.DIM, align: "center", max: W - 200, min: 18 });
    k.line(c, OVER_REEL_HONEST, W / 2, 1640, { px: 26, weight: 600, color: "rgba(226,232,240,0.85)", align: "center", max: W - 140, min: 16 });
    c.restore();
  };

  const outroCard = (c: Ctx, t: number) => {
    const a = clamp01(t / 500);
    c.save();
    c.globalAlpha = a;
    c.fillStyle = "rgba(4,8,18,0.62)";
    c.fillRect(0, 0, W, H);
    k.spaced(c, `OVER ${reel.over}`, W / 2, 420, 40, 10, k.gold(c, 420, 40), "center");
    // The over's balls.
    const n = reel.balls.length;
    const r = Math.min(62, (W - 160) / (n * 2.3));
    const total = n * r * 2 + (n - 1) * r * 0.3;
    reel.balls.forEach((b, i) => {
      const cx = W / 2 - total / 2 + r + i * r * 2.3;
      const pop = easeOut((t - 250 - i * 140) / 300);
      if (pop <= 0) return;
      const tone = b.chip === "6" || b.chip === "4" ? k.GOLD : b.chip === "W" ? "#ef4444" : "#334155";
      c.save();
      c.translate(cx, 560);
      c.scale(pop, pop);
      c.fillStyle = tone;
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fill();
      k.line(c, b.chip === "." ? "•" : b.chip, 0, 3, { px: r * 0.95, weight: 900, color: tone === k.GOLD ? "#1f1300" : "#ffffff", align: "center", baseline: "middle" });
      c.restore();
    });
    k.line(c, `${reel.runs} run${reel.runs === 1 ? "" : "s"}${reel.wickets ? `, ${reel.wickets} wicket${reel.wickets === 1 ? "" : "s"}` : ""}`, W / 2, 740, { px: 64, weight: 900, color: "#ffffff", align: "center" });
    const last = reel.balls[reel.balls.length - 1];
    k.line(c, `${reel.batting.name} ${last.after.runs}/${last.after.wickets} after ${last.after.overs} overs`, W / 2, 820, { px: 34, weight: 700, color: k.SOFT, align: "center", max: W - 160, min: 18 });
    if (reel.result) k.line(c, reel.result, W / 2, 900, { px: 32, weight: 700, color: k.GOLD, align: "center", max: W - 160, min: 18 });
    k.panel(c, 70, 1120, W - 140, 200, 40, true);
    k.line(c, OVER_REEL_HONEST, W / 2, 1200, { px: 30, weight: 700, color: "#f8fafc", align: "center", max: W - 200, min: 16 });
    k.line(c, o.code ? `tapturf.in/live/${o.code}` : "tapturf.in", W / 2, 1266, { px: 32, weight: 800, color: k.GOLD, align: "center" });
    k.line(c, "Score your own match on TapTurf", W / 2, 1420, { px: 34, weight: 700, color: k.SOFT, align: "center" });
    c.restore();
  };

  const draw = (ms: number) => {
    const m = Math.max(0, Math.min(totalMs - 1, ms));
    const s = segs.find((x) => m >= x.start && m < x.start + x.ms) ?? segs[segs.length - 1];
    const t = m - s.start;
    if (s.seg.kind === "ball") {
      const p = s.seg.plan;
      // A replay runs from just before the hit, slowly.
      const local = s.seg.replay ? T_HIT - 650 + t * 0.42 : t;
      const ball = poseBall(p, local);
      cameraFor(p, local, s.seg.replay, ball);
    } else {
      // Intro: a drone sweep down onto the ground. Outro: hold high and wide.
      const p = plans[s.seg.kind === "intro" ? 0 : plans.length - 1];
      poseBall(p, s.seg.kind === "intro" ? 0 : p.ms - 1);
      const k2 = s.seg.kind === "intro" ? ease(t / INTRO_MS) : 1;
      const ang = lerp(-1.2, -0.25, k2) + (s.seg.kind === "outro" ? t / 9000 : 0);
      const rad = lerp(g.kind === "open" ? 70 : 42, g.kind === "open" ? 46 : 26, k2);
      camera.position.set(Math.sin(ang) * rad, lerp(28, 15, k2), -Math.cos(ang) * rad);
      camera.fov = 48;
      camera.updateProjectionMatrix();
      camera.lookAt(0, 0, 1);
    }
    renderer.render(scene, camera);
    out2d.setTransform(1, 0, 0, 1, 0, 0);
    out2d.globalAlpha = 1;
    out2d.drawImage(glCanvas, 0, 0, out.width, out.height);
    overlay(s.seg, s.seg.kind === "ball" && s.seg.replay ? t : t);
  };

  return {
    totalMs,
    draw,
    cues,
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
