/**
 * The players: one sculpted, rigged and skinned body (Quaternius' Universal Base Characters, CC0) dressed per player
 * in cricket kit, with a look made from the player's own name, so the same player looks the same in every shot and
 * in every video of the match. Animation clips are Quaternius' Universal Animation Library (CC0), same skeleton.
 *
 * The kit is the body itself, reshaped in its bind pose: the jersey and track pants are the torso and legs inflated and
 * smoothed into cloth (no muscle shows through), the feet become shoes, a batter's hands become gloves. Every vertex
 * keeps its own skin weights, so the kit bends exactly as the body does; a shader paints the hems, the team's colours,
 * the name and number on the back, and blends the two skin textures to the player's tone.
 *
 * What the scorecard does not say (how a player looks, his build, his hair) is made up from a hash of his name and
 * never said to be him; the name and number on the jersey are the scorecard's name and a made-up number.
 */
import type * as T from "three";

type Three = typeof import("three");

export const ASSET_BASE = "/replay";

export type Look = {
  /** 0 the light skin texture, 1 the dark one, in between a blend. */
  tone: number;
  hair: "parted" | "buzzed" | "none";
  hairColor: string;
  beard: "full" | "stubble" | "none";
  height: number;
  girth: number;
  belly: number;
  jaw: number;
  cheek: number;
  nose: number;
  brow: number;
};

export type Kit = { jersey: string; trim: string; pants: string; name: string; number: number; gloves: boolean; keeper: boolean };

export type Assets = {
  body: T.Group;
  hair: Record<"parted" | "buzzed" | "beard" | "brows", T.SkinnedMesh>;
  clips: Map<string, T.AnimationClip>;
  skinLight: T.Texture;
  hairMat: T.MeshStandardMaterial;
};

const hashS = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const rnd = (seed: number, k: number) => {
  const x = Math.sin(seed * 0.0001 + k * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

/** A player's look from his name (and the team, so two players of the same name in a match still differ). */
export function lookOf(name: string, team: string): Look {
  const s = hashS(`${name.trim().toLowerCase()}|${team.trim().toLowerCase()}`);
  const r = (k: number) => rnd(s, k);
  const hairs: Look["hair"][] = ["parted", "parted", "buzzed", "buzzed", "parted", "none"];
  const beards: Look["beard"][] = ["none", "stubble", "full", "stubble", "none", "full"];
  const hairColors = ["#15110e", "#1d1712", "#2a1e16", "#120e0c", "#3b2a1d"];
  return {
    // Players in Nashik: mostly mid to deep browns.
    tone: 0.35 + r(1) * 0.55,
    hair: hairs[Math.floor(r(2) * hairs.length)],
    hairColor: hairColors[Math.floor(r(3) * hairColors.length)],
    beard: beards[Math.floor(r(4) * beards.length)],
    height: 0.95 + r(5) * 0.08,
    girth: (r(6) - 0.45) * 0.12,
    belly: r(7) < 0.3 ? r(8) * 0.05 : 0,
    jaw: (r(9) - 0.5) * 0.14,
    cheek: (r(10) - 0.5) * 0.1,
    nose: (r(11) - 0.5) * 0.12,
    brow: (r(12) - 0.5) * 0.08,
  };
}

/** A shirt number for a player who has none in the scorecard: stable from his name. */
export const numberOf = (name: string) => 1 + (hashS(name) % 98);

let cache: Promise<Assets> | null = null;

export function loadAssets(THREE: Three): Promise<Assets> {
  if (cache) return cache;
  cache = (async () => {
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
    const { MeshoptDecoder } = await import("three/examples/jsm/libs/meshopt_decoder.module.js");
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const [body, parted, buzzed, beard, brows, c1, c2, skinLight] = await Promise.all([
      loader.loadAsync(`${ASSET_BASE}/ubc-male.glb`),
      loader.loadAsync(`${ASSET_BASE}/hair-parted.glb`),
      loader.loadAsync(`${ASSET_BASE}/hair-buzzed.glb`),
      loader.loadAsync(`${ASSET_BASE}/beard-full.glb`),
      loader.loadAsync(`${ASSET_BASE}/brows.glb`),
      loader.loadAsync(`${ASSET_BASE}/clips-1.glb`),
      loader.loadAsync(`${ASSET_BASE}/clips-2.glb`),
      new THREE.TextureLoader().loadAsync(`${ASSET_BASE}/skin-light.jpg`),
    ]);
    skinLight.colorSpace = THREE.SRGBColorSpace;
    skinLight.flipY = false;
    const firstSkinned = (g: T.Group) => {
      let m: T.SkinnedMesh | null = null;
      g.traverse((o) => {
        if (!m && (o as T.SkinnedMesh).isSkinnedMesh) m = o as T.SkinnedMesh;
      });
      return m as unknown as T.SkinnedMesh;
    };
    let hairMat: T.MeshStandardMaterial | null = null;
    body.scene.traverse((o) => {
      const m = o as T.Mesh;
      if (m.isMesh && (m.material as T.Material).name === "MI_Hair_1") hairMat = m.material as T.MeshStandardMaterial;
    });
    const clips = new Map<string, T.AnimationClip>();
    for (const a of [...c1.animations, ...c2.animations]) clips.set(a.name, a);
    return {
      body: body.scene,
      hair: { parted: firstSkinned(parted.scene), buzzed: firstSkinned(buzzed.scene), beard: firstSkinned(beard.scene), brows: firstSkinned(brows.scene) },
      clips,
      skinLight,
      hairMat: hairMat as unknown as T.MeshStandardMaterial,
    };
  })();
  return cache;
}

export type Player = {
  name: string;
  root: T.Group;
  body: T.SkinnedMesh;
  bones: Map<string, T.Bone>;
  mixer: T.AnimationMixer;
  look: Look;
  kit: Kit;
  /** Bind-pose facts the poser needs: each bone's world rotation and position at bind, in the player's own space. */
  bind: Map<string, { q: T.Quaternion; p: T.Vector3 }>;
  /** A wide-angle camera can tell the player to blink or open his mouth (face morphs are not in this body). */
  dispose: () => void;
};

/* ------------------------------------------------------------------ */
/* Reshaping the body into kit                                          */
/* ------------------------------------------------------------------ */

type Regions = { jersey: Float32Array; pants: Float32Array; shoes: Float32Array; gloves: Float32Array; head: Float32Array };

/** The jersey's neckline in bind space: a V at the front, a crew line at the back, and up over the shoulders. */
const neckLine = (k: { neckY: number }, x: number, z: number) => {
  const ax = Math.abs(x);
  const over = Math.max(0, Math.min(1, (ax - 0.07) / 0.05));
  return k.neckY + (z > 0 ? -0.045 + ax * 0.55 : 0.005) + over * over * (3 - 2 * over) * 0.14;
};

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Landmarks of the bind pose (a T-pose facing +z), from the skeleton. */
type Marks = { hipY: number; neckY: number; headY: number; ankleY: number; shoulderX: number; elbowX: number; wristX: number; crotchY: number; chestY: number; headZ: number; armY: number; armZ: number };

function marksOf(THREE: Three, mesh: T.SkinnedMesh): Marks {
  const at = (name: string) => {
    const i = mesh.skeleton.bones.findIndex((b) => b.name === name);
    const m = new THREE.Matrix4().copy(mesh.skeleton.boneInverses[i]).invert();
    return new THREE.Vector3().setFromMatrixPosition(m);
  };
  const pelvis = at("pelvis");
  return {
    hipY: pelvis.y,
    crotchY: at("thigh_l").y - 0.08,
    chestY: at("spine_03").y,
    neckY: at("neck_01").y,
    headY: at("Head").y,
    headZ: at("Head").z,
    ankleY: at("foot_l").y,
    shoulderX: Math.abs(at("upperarm_l").x),
    elbowX: Math.abs(at("lowerarm_l").x),
    wristX: Math.abs(at("hand_l").x),
    armY: at("upperarm_l").y,
    armZ: at("upperarm_l").z,
  };
}

function regionsOf(pos: ArrayLike<number>, n: number, k: Marks, gloves: boolean): Regions {
  const jersey = new Float32Array(n);
  const pants = new Float32Array(n);
  const shoes = new Float32Array(n);
  const gl = new Float32Array(n);
  const head = new Float32Array(n);
  const sleeveEnd = k.shoulderX + (k.elbowX - k.shoulderX) * 0.62;
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    const ax = Math.abs(x);
    // The jersey: the torso from just below the hips to the collar, and the arms to half way to the elbow.
    const onArm = y > k.chestY - 0.25 && ax > k.shoulderX - 0.06;
    const torso = smoothstep(k.hipY - 0.07, k.hipY - 0.03, y) * (1 - smoothstep(-0.02, 0.015, y - neckLine(k, x, z)));
    const sleeve = onArm ? 1 - smoothstep(sleeveEnd - 0.02, sleeveEnd + 0.02, ax) : 1;
    jersey[i] = Math.max(0, Math.min(1, torso * sleeve));
    // Track pants: the legs from the hips to just above the ankle.
    pants[i] = (1 - smoothstep(k.hipY - 0.02, k.hipY + 0.02, y)) * smoothstep(k.ankleY + 0.02, k.ankleY + 0.07, y) * (ax < 0.35 ? 1 : 0) * (1 - torso);
    shoes[i] = 1 - smoothstep(k.ankleY + 0.03, k.ankleY + 0.07, y);
    gl[i] = gloves ? smoothstep(k.wristX - 0.07, k.wristX - 0.02, ax) * (y > k.chestY - 0.3 ? 1 : 0) : 0;
    head[i] = smoothstep(k.neckY + 0.02, k.neckY + 0.08, y) * (ax < 0.2 ? 1 : 0);
  }
  return { jersey, pants, shoes, gloves: gl, head };
}

/** Taubin smoothing of the masked parts (no shrinking), then a push out along the smoothed normal. */
function reshape(THREE: Three, geo: T.BufferGeometry, push: Float32Array, smooth: Float32Array, iters: number) {
  const pos = geo.attributes.position as T.BufferAttribute;
  const n = pos.count;
  // Weld by position so seams move together.
  const key = new Map<string, number>();
  const canon = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    const c = key.get(k);
    canon[i] = c ?? i;
    if (c === undefined) key.set(k, i);
  }
  const idx = geo.index!;
  const nb: Set<number>[] = Array.from({ length: n }, () => new Set<number>());
  for (let f = 0; f < idx.count; f += 3) {
    const a = canon[idx.getX(f)];
    const b = canon[idx.getX(f + 1)];
    const c = canon[idx.getX(f + 2)];
    nb[a].add(b).add(c);
    nb[b].add(a).add(c);
    nb[c].add(a).add(b);
  }
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    p[i * 3] = pos.getX(i);
    p[i * 3 + 1] = pos.getY(i);
    p[i * 3 + 2] = pos.getZ(i);
  }
  const step = (lam: number) => {
    const q = p.slice();
    for (let i = 0; i < n; i++) {
      if (canon[i] !== i || smooth[i] <= 0) continue;
      let sx = 0;
      let sy = 0;
      let sz = 0;
      for (const j of nb[i]) {
        sx += p[j * 3];
        sy += p[j * 3 + 1];
        sz += p[j * 3 + 2];
      }
      const c = nb[i].size || 1;
      const w = lam * smooth[i];
      q[i * 3] += (sx / c - p[i * 3]) * w;
      q[i * 3 + 1] += (sy / c - p[i * 3 + 1]) * w;
      q[i * 3 + 2] += (sz / c - p[i * 3 + 2]) * w;
    }
    p.set(q);
  };
  for (let it = 0; it < iters; it++) {
    step(0.5);
    step(-0.53);
  }
  // Normals of the smoothed shape, by welded vertex.
  const nrm = new Float32Array(n * 3);
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  for (let f = 0; f < idx.count; f += 3) {
    const a = canon[idx.getX(f)];
    const b = canon[idx.getX(f + 1)];
    const c = canon[idx.getX(f + 2)];
    va.set(p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]);
    vb.set(p[c * 3] - p[a * 3], p[c * 3 + 1] - p[a * 3 + 1], p[c * 3 + 2] - p[a * 3 + 2]);
    vc.crossVectors(va, vb);
    for (const v of [a, b, c]) {
      nrm[v * 3] += vc.x;
      nrm[v * 3 + 1] += vc.y;
      nrm[v * 3 + 2] += vc.z;
    }
  }
  for (let i = 0; i < n; i++) {
    const c = canon[i];
    const l = Math.hypot(nrm[c * 3], nrm[c * 3 + 1], nrm[c * 3 + 2]) || 1;
    const d = push[c];
    pos.setXYZ(i, p[c * 3] + (nrm[c * 3] / l) * d, p[c * 3 + 1] + (nrm[c * 3 + 1] / l) * d, p[c * 3 + 2] + (nrm[c * 3 + 2] / l) * d);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  // Make the welded copies share their normal, so no seam shows on the cloth.
  const normal = geo.attributes.normal as T.BufferAttribute;
  const acc = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const c = canon[i];
    acc[c * 3] += normal.getX(i);
    acc[c * 3 + 1] += normal.getY(i);
    acc[c * 3 + 2] += normal.getZ(i);
  }
  for (let i = 0; i < n; i++) {
    const c = canon[i];
    const l = Math.hypot(acc[c * 3], acc[c * 3 + 1], acc[c * 3 + 2]) || 1;
    normal.setXYZ(i, acc[c * 3] / l, acc[c * 3 + 1] / l, acc[c * 3 + 2] / l);
  }
  normal.needsUpdate = true;
}

/** The face and build of one player, in bind space: small, smooth changes, the same for everything on the head. */
function shapeOf(look: Look, k: Marks) {
  const headMid = (k.headY + k.neckY) / 2 + 0.08;
  return (x: number, y: number, z: number): [number, number, number] => {
    let X = x;
    let Y = y;
    let Z = z;
    // Build: the torso a little wider or slimmer, a belly for some.
    const torso = smoothstep(k.hipY - 0.15, k.hipY, y) * (1 - smoothstep(k.chestY + 0.05, k.neckY, y)) * (Math.abs(x) < k.shoulderX ? 1 : 0);
    X *= 1 + look.girth * torso;
    Z *= 1 + look.girth * 0.8 * torso;
    // The base sculpt is a superhero's: a turf cricketer has a fuller waist, smaller shoulders and slimmer arms.
    const waist = Math.exp(-((y - (k.hipY + 0.16)) ** 2) / 0.012) * (Math.abs(x) < k.shoulderX - 0.05 ? 1 : 0);
    X *= 1 + 0.07 * waist;
    Z *= 1 + 0.05 * waist;
    const delt = Math.exp(-((y - k.armY) ** 2) / 0.008) * smoothstep(0.1, 0.2, Math.abs(x)) * (1 - smoothstep(k.shoulderX + 0.04, k.shoulderX + 0.12, Math.abs(x)));
    X -= Math.sign(x) * 0.022 * delt;
    if (Math.abs(x) > k.shoulderX - 0.02 && Math.abs(y - k.armY) < 0.2) {
      // Stylised and slim (the site owner, 26 Dec 2026: "Stylised players", after "too muscular"): thin arms.
      const t = smoothstep(k.shoulderX, k.wristX, Math.abs(x));
      const f = 0.76 + 0.08 * t;
      Y = k.armY + (Y - k.armY) * f;
      Z = k.armZ + (Z - k.armZ) * f;
    }
    // A flat, narrow chest and slimmer shoulders, a thinner neck, slimmer thighs.
    const chest = smoothstep(k.chestY - 0.22, k.chestY - 0.1, y) * (1 - smoothstep(k.armY + 0.02, k.armY + 0.1, y)) * (Math.abs(x) < k.shoulderX ? 1 : 0);
    X *= 1 - 0.07 * chest;
    if (z > -0.02) Z = -0.02 + (Z + 0.02) * (1 - 0.16 * chest);
    // The sculpt's chest muscles, smoothed, would read as a rounded chest under the jersey: flatten them.
    const ax0 = Math.abs(x);
    const pec = Math.exp(-((y - (k.chestY + 0.02)) ** 2) / 0.006) * smoothstep(0.01, 0.05, ax0) * (1 - smoothstep(0.15, 0.21, ax0)) * smoothstep(0.02, 0.08, z);
    Z -= 0.035 * pec;
    X -= Math.sign(x) * 0.018 * delt;
    const neck = smoothstep(k.neckY - 0.06, k.neckY - 0.02, y) * (1 - smoothstep(k.neckY + 0.05, k.neckY + 0.09, y)) * (Math.abs(x) < 0.1 ? 1 : 0);
    X *= 1 - 0.12 * neck;
    Z = k.headZ + (Z - k.headZ) * (1 - 0.12 * neck);
    if (y < k.hipY - 0.06 && y > k.ankleY + 0.12 && Math.abs(x) < 0.3) {
      const cx = Math.sign(x) * 0.114;
      const thigh = smoothstep(k.ankleY + 0.3, k.hipY - 0.15, y);
      const f = 1 - 0.1 * thigh;
      X = cx + (X - cx) * f;
      Z = -0.036 + (Z + 0.036) * f;
    }
    if (z > 0) Z += look.belly * Math.exp(-((y - (k.hipY + 0.12)) ** 2) / 0.012) * torso;
    // The face: jaw width, cheeks, nose length, brow, by where on the head the point is.
    const onHead = smoothstep(k.neckY + 0.02, k.neckY + 0.08, y) * (Math.abs(x) < 0.16 ? 1 : 0);
    if (onHead > 0) {
      const dy = y - headMid;
      const jaw = smoothstep(0.02, -0.09, dy);
      X += x * look.jaw * jaw * onHead;
      const cheek = Math.exp(-((dy + 0.02) ** 2) / 0.0012) * smoothstep(0.02, 0.07, Math.abs(x));
      X += Math.sign(x) * look.cheek * 0.08 * cheek * onHead;
      const front = smoothstep(k.headZ + 0.04, k.headZ + 0.1, z);
      const nose = Math.exp(-(dy ** 2) / 0.0009 - (x * x) / 0.0006) * front;
      Z += look.nose * 0.12 * nose * onHead;
      const brow = Math.exp(-((dy - 0.045) ** 2) / 0.0006) * front;
      Z += look.brow * 0.08 * brow * onHead;
    }
    return [X, Y, Z];
  };
}

/* ------------------------------------------------------------------ */
/* The kit's shader                                                     */
/* ------------------------------------------------------------------ */

function jerseyTexture(THREE: Three, kit: Kit): T.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 1024;
  cv.height = 512;
  const c = cv.getContext("2d")!;
  c.fillStyle = kit.jersey;
  c.fillRect(0, 0, 1024, 512);
  // A sublimated pattern: fine diagonal pinstripes and a darker band at the sides, as turf teams' jerseys have.
  c.globalAlpha = 0.08;
  c.strokeStyle = "#000";
  c.lineWidth = 6;
  for (let i = -512; i < 1024 + 512; i += 22) {
    c.beginPath();
    c.moveTo(i, 512);
    c.lineTo(i + 300, 0);
    c.stroke();
  }
  c.globalAlpha = 1;
  const sides = c.createLinearGradient(0, 0, 1024, 0);
  sides.addColorStop(0.18, "rgba(0,0,0,0)");
  sides.addColorStop(0.25, kit.trim);
  sides.addColorStop(0.27, "rgba(0,0,0,0)");
  sides.addColorStop(0.73, "rgba(0,0,0,0)");
  sides.addColorStop(0.75, kit.trim);
  sides.addColorStop(0.82, "rgba(0,0,0,0)");
  c.fillStyle = sides;
  c.globalAlpha = 0.85;
  c.fillRect(0, 0, 1024, 512);
  c.globalAlpha = 1;
  // The back (u 0.5): the name over the number.
  const surname = (kit.name.trim().split(/\s+/).slice(-1)[0] ?? "").toUpperCase();
  c.fillStyle = "#ffffff";
  c.textAlign = "center";
  c.textBaseline = "middle";
  let px = 54;
  c.font = `800 ${px}px system-ui, -apple-system, Segoe UI, sans-serif`;
  while (c.measureText(surname).width > 230 && px > 26) {
    px -= 2;
    c.font = `800 ${px}px system-ui, -apple-system, Segoe UI, sans-serif`;
  }
  c.save();
  c.translate(512, 0);
  c.scale(1, 1);
  c.fillText(surname, 0, 104);
  c.font = "900 190px system-ui, -apple-system, Segoe UI, sans-serif";
  c.lineWidth = 8;
  c.strokeStyle = kit.trim;
  c.strokeText(String(kit.number), 0, 250);
  c.fillText(String(kit.number), 0, 250);
  c.restore();
  // The front (u 0 and 1, wrapping): TapTurf on the chest and a small number.
  for (const x of [0, 1024]) {
    c.font = "800 34px system-ui, -apple-system, Segoe UI, sans-serif";
    c.fillStyle = "#ffffff";
    c.fillText("TAPTURF", x, 118);
  }
  c.font = "800 46px system-ui, -apple-system, Segoe UI, sans-serif";
  c.fillText(String(kit.number), 1024 - 78, 200);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function kitMaterial(THREE: Three, base: T.MeshStandardMaterial, a: Assets, look: Look, kit: Kit, k: Marks, eyes: { l: T.Vector3; r: T.Vector3 }): T.MeshStandardMaterial {
  const m = base.clone();
  // Stylised: no sculpted muscle or pores in the light, the smoothed shape's own normals only.
  m.normalMap = null;
  const jersey = jerseyTexture(THREE, kit);
  // Skin: one clean tone per player, light brown to deep brown (the sculpt's two textures are the same tone).
  const tones = ["#d29a72", "#b97f58", "#9c6544", "#7f4e33", "#643b26"].map((h) => new THREE.Color(h));
  const tt = Math.min(0.999, Math.max(0, (look.tone - 0.35) / 0.55)) * (tones.length - 1);
  const skinTone = tones[Math.floor(tt)].clone().lerp(tones[Math.min(tones.length - 1, Math.floor(tt) + 1)], tt - Math.floor(tt));
  const uniforms = {
    uSkinLight: { value: a.skinLight },
    uSkin: { value: skinTone },
    uTone: { value: look.tone },
    uJersey: { value: jersey },
    uTrim: { value: new THREE.Color(kit.trim) },
    uPants: { value: new THREE.Color(kit.pants) },
    uStubble: { value: look.beard === "stubble" ? 1 : look.beard === "full" ? 0.6 : 0 },
    uGloves: { value: kit.gloves ? 1 : 0 },
    uKeeper: { value: kit.keeper ? 1 : 0 },
    uM: { value: new THREE.Vector4(k.hipY, k.neckY, k.ankleY, k.shoulderX) },
    uM2: { value: new THREE.Vector4(k.elbowX, k.wristX, k.chestY, k.headY) },
    uEyeL: { value: eyes.l },
    uEyeR: { value: eyes.r },
    uHair: { value: new THREE.Color(look.hairColor) },
    uIris: { value: new THREE.Color(["#3b2414", "#2a1a10", "#4a3018"][Math.floor(look.tone * 7) % 3]) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vBind;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvBind = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vBind;
        uniform sampler2D uSkinLight; uniform float uTone; uniform sampler2D uJersey; uniform vec3 uTrim; uniform vec3 uPants;
        uniform float uStubble; uniform float uGloves; uniform float uKeeper; uniform vec4 uM; uniform vec4 uM2;
        uniform vec3 uEyeL; uniform vec3 uEyeR; uniform vec3 uHair; uniform vec3 uIris; uniform vec3 uSkin;
        // A simple painted eye: white, iris, pupil and a catch light, soft edged.
        vec3 eyePaint(vec3 col, vec3 b, vec3 E, float side) {
          vec2 d = b.xy - E.xy;
          float aa = 0.0012;
          // Small, friendly eyes: mostly a dark iris, a sliver of white each side, one catch light.
          float white = 1.0 - smoothstep(1.0 - aa / 0.008, 1.0, length(d / vec2(0.0094, 0.0066)));
          col = mix(col, vec3(0.9, 0.88, 0.85), white);
          float iris = 1.0 - smoothstep(0.0052 - aa, 0.0052, length(d / vec2(1.0, 1.1)));
          col = mix(col, uIris, iris * white);
          float pupil = 1.0 - smoothstep(0.0026 - aa, 0.0026, length(d));
          col = mix(col, vec3(0.02), pupil * white);
          float glint = 1.0 - smoothstep(0.0008, 0.0012, length(d - vec2(0.0014 * side, 0.0016)));
          col = mix(col, vec3(1.0), glint * white);
          // The upper lid line, and the brow above, a soft arc in the hair's colour.
          float lid = smoothstep(0.0014, 0.0, abs(length(d / vec2(0.0094, 0.0066)) - 1.0) * 0.0066) * step(0.0, d.y);
          col = mix(col, vec3(0.06, 0.04, 0.03), lid * 0.8);
          float bx = d.x / 0.017;
          float browY = E.y + 0.021 + 0.004 * (1.0 - bx * bx) + d.x * side * 0.05;
          float brow = smoothstep(0.0032, 0.0018, abs(b.y - browY)) * step(abs(bx), 1.0) * (1.0 - smoothstep(0.75, 1.0, abs(bx)));
          col = mix(col, uHair * 0.9, brow);
          return col;
        }
        float kitJersey; float kitPants; float kitShoes; float kitGlove;`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          vec3 b = vBind; float ax = abs(b.x);
          float hipY = uM.x, neckY = uM.y, ankleY = uM.z, shX = uM.w, elX = uM2.x, wrX = uM2.y, chY = uM2.z;
          float sleeveEnd = shX + (elX - shX) * 0.62;
          float onArm = step(chY - 0.25, b.y) * step(shX - 0.06, ax);
          float over = smoothstep(0.07, 0.12, ax);
          float neckCut = neckY + (b.z > 0.0 ? -0.045 + ax * 0.55 : 0.005) + over * 0.14;
          float torso = step(hipY - 0.05, b.y) * step(b.y, neckCut);
          float sleeve = onArm > 0.5 ? step(ax, sleeveEnd) : 1.0;
          kitJersey = torso * sleeve;
          kitPants = step(b.y, hipY + 0.0) * step(ankleY + 0.05, b.y) * step(ax, 0.35) * (1.0 - kitJersey);
          kitShoes = step(b.y, ankleY + 0.05);
          kitGlove = uGloves * step(wrX - 0.055, ax) * step(chY - 0.3, b.y);
          // The skin: the light and dark textures blended to the player's tone; a shadow of beard on the jaw.
          // Flat stylised skin, a touch warmer on the cheeks.
          vec3 skin = uSkin;
          float cheeks = exp(-pow((abs(b.x) - 0.042) / 0.016, 2.0) - pow((b.y - (uEyeL.y - 0.03)) / 0.016, 2.0)) * step(0.0, b.z - uEyeL.z + 0.05);
          skin = mix(skin, skin * vec3(1.08, 0.9, 0.86), cheeks * 0.35);
          float jawArea = smoothstep(0.035, 0.0, b.y - (uM2.w + 0.0)) * smoothstep(-0.09, -0.02, b.y - uM2.w) * step(0.0, b.z) * step(ax, 0.075);
          skin = mix(skin, skin * vec3(0.55, 0.5, 0.48), uStubble * jawArea * 0.65);
          vec3 col = skin;
          // The face: painted on the front of the head, eyes, brows and a mouth.
          float front = step(min(uEyeL.z, uEyeR.z) - 0.035, b.z) * step(uEyeL.y - 0.11, b.y) * step(b.y, uEyeL.y + 0.05);
          if (front > 0.5) {
            col = eyePaint(col, b, uEyeL, 1.0);
            col = eyePaint(col, b, uEyeR, -1.0);
            float my = (uEyeL.y + uEyeR.y) * 0.5 - 0.071;
            float mx = b.x / 0.017;
            float mouth = smoothstep(0.0022, 0.0009, abs(b.y - (my + 0.003 * mx * mx))) * step(abs(mx), 1.0) * (1.0 - smoothstep(0.7, 1.0, abs(mx)));
            col = mix(col, col * vec3(0.45, 0.3, 0.28), mouth);
            float nose = exp(-pow(b.x / 0.006, 2.0) - pow((b.y - (my + 0.034)) / 0.004, 2.0));
            col = mix(col, col * 0.78, nose * 0.6);
          }
          // The jersey, wrapped round the torso: u from the angle about the spine (0.5 the back), v up the shirt.
          float u = atan(-b.x, -b.z) / 6.2831853 + 0.5;
          float v = clamp((b.y - (hipY - 0.05)) / (neckY - hipY + 0.05), 0.0, 1.0);
          vec3 shirt = texture2D(uJersey, vec2(u, v)).rgb;
          if (onArm > 0.5) shirt = mix(texture2D(uJersey, vec2(0.3, 0.6)).rgb, uTrim, step(sleeveEnd - 0.03, ax));
          float collar = smoothstep(neckCut - 0.03, neckCut - 0.012, b.y);
          shirt = mix(shirt, uTrim, collar * step(b.y, neckCut));
          col = mix(col, shirt, kitJersey);
          // Track pants with a stripe down each side.
          float stripe = smoothstep(0.012, 0.004, abs(abs(b.x) - 0.17 + (hipY - b.y) * 0.05) ) * step(0.0, -abs(b.z) + 0.05);
          col = mix(col, mix(uPants, uTrim, stripe * 0.9), kitPants);
          // Shoes: white uppers, a grey sole, a darker toe cap.
          float sole = step(b.y, 0.028);
          col = mix(col, mix(vec3(0.92, 0.93, 0.95), vec3(0.32, 0.33, 0.36), sole), kitShoes);
          // Batting or keeping gloves.
          vec3 gloveCol = uKeeper > 0.5 ? mix(vec3(0.92), uTrim, 0.35) : vec3(0.95, 0.95, 0.93);
          col = mix(col, gloveCol, kitGlove);
          diffuseColor.rgb = col;
        }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.82, max(kitJersey, kitPants));
        roughnessFactor = mix(roughnessFactor, 0.55, kitShoes);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `vec3 nGeo = normal;
        #include <normal_fragment_maps>
        // No muscle shows through cloth: the cloth keeps the smoothed shape's own normal.
        normal = normalize(mix(normal, nGeo, max(max(kitJersey, kitPants), max(kitShoes, kitGlove))));`,
      );
  };
  m.customProgramCacheKey = () => "tapturf-kit";
  return m;
}

/* ------------------------------------------------------------------ */
/* One player                                                           */
/* ------------------------------------------------------------------ */

/** A copy of a loaded geometry with every attribute in its own plain array (the loader interleaves them). */
function plainCopy(geo: T.BufferGeometry): T.BufferGeometry {
  const g = geo.clone();
  for (const [name, attr] of Object.entries(g.attributes)) {
    const a = attr as T.BufferAttribute & { isInterleavedBufferAttribute?: boolean };
    if (a.isInterleavedBufferAttribute) g.setAttribute(name, (a as unknown as T.InterleavedBufferAttribute).clone());
  }
  return g;
}

export async function makePlayer(THREE: Three, a: Assets, look: Look, kit: Kit): Promise<Player> {
  const { clone } = await import("three/examples/jsm/utils/SkeletonUtils.js");
  const root = new THREE.Group();
  const scene = clone(a.body) as T.Group;
  root.add(scene);
  const disposables: { dispose: () => void }[] = [];
  let body: T.SkinnedMesh | null = null;
  const others: T.SkinnedMesh[] = [];
  scene.traverse((o) => {
    const m = o as T.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    if ((m.material as T.Material).name === "MI_Superhero_Male") body = m;
    else others.push(m);
  });
  const b = body as unknown as T.SkinnedMesh;
  const k = marksOf(THREE, b);
  // The body, reshaped into this player's build, face and kit.
  const geo = plainCopy(b.geometry);
  disposables.push(geo);
  const shape = shapeOf(look, k);
  const pos = geo.attributes.position as T.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = shape(pos.getX(i), pos.getY(i), pos.getZ(i));
    pos.setXYZ(i, x, y, z);
  }
  const rg = regionsOf(pos.array as Float32Array, pos.count, k, kit.gloves);
  const push = new Float32Array(pos.count);
  const smooth = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const ax = Math.abs(pos.getX(i));
    const sleeve = ax > k.shoulderX ? smoothstep(k.shoulderX, k.elbowX, ax) : 0;
    const ankle = 1 - smoothstep(k.ankleY + 0.05, k.ankleY + 0.45, y);
    const hem = 1 - smoothstep(k.hipY - 0.1, k.hipY + 0.05, y);
    push[i] = rg.jersey[i] * (0.024 + sleeve * 0.014 + hem * 0.012) + rg.pants[i] * (0.026 + ankle * 0.014) + rg.shoes[i] * 0.012 + rg.gloves[i] * 0.014;
    const hand = smoothstep(k.wristX - 0.06, k.wristX - 0.01, ax) * (y > k.chestY - 0.3 ? 1 : 0);
    const skin = hand > 0.5 ? 0.15 : rg.head[i] > 0.5 ? 0.8 : 0.85;
    smooth[i] = Math.min(1, Math.max(skin, rg.jersey[i] * 0.9 + rg.pants[i] + rg.shoes[i] + rg.gloves[i]));
  }
  reshape(THREE, geo, push, smooth, 12);
  // A simple face: the head smoothed again on its own, so no sculpted cheekbone or jaw line is left under the paint.
  const headOnly = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) headOnly[i] = rg.head[i];
  reshape(THREE, geo, new Float32Array(pos.count), headOnly, 14);
  b.geometry = geo;
  // Where the sculpt's eyes are, in bind space: the painted face is placed from them.
  const eyes = (() => {
    const m = others.find((o) => (o.material as T.Material).name === "MI_Eyes");
    const out = { l: new THREE.Vector3(0.032, k.headY + 0.09, k.headZ + 0.1), r: new THREE.Vector3(-0.032, k.headY + 0.09, k.headZ + 0.1) };
    if (!m) return out;
    const p = m.geometry.attributes.position as T.BufferAttribute;
    const sum = { l: new THREE.Vector3(), r: new THREE.Vector3() };
    const n = { l: 0, r: 0 };
    for (let i = 0; i < p.count; i++) {
      const sd = p.getX(i) > 0 ? "l" : "r";
      sum[sd].add(new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)));
      n[sd]++;
    }
    if (n.l) out.l.copy(sum.l.divideScalar(n.l));
    if (n.r) out.r.copy(sum.r.divideScalar(n.r));
    return out;
  })();
  const mat = kitMaterial(THREE, b.material as T.MeshStandardMaterial, a, look, kit, k, eyes);
  disposables.push(mat);
  b.material = mat;
  b.castShadow = true;
  b.receiveShadow = true;
  // Hair, beard and brows: the shared geometry reshaped with the face, bound to this player's skeleton.
  const hairMat = a.hairMat.clone();
  hairMat.color.set(look.hairColor);
  hairMat.roughness = 0.62;
  disposables.push(hairMat);
  const attach = (tpl: T.SkinnedMesh) => {
    const g = plainCopy(tpl.geometry);
    const p = g.attributes.position as T.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = shape(p.getX(i), p.getY(i), p.getZ(i));
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    disposables.push(g);
    const m = new THREE.SkinnedMesh(g, hairMat);
    m.bind(b.skeleton, tpl.bindMatrix.clone());
    m.castShadow = true;
    m.frustumCulled = false;
    b.parent!.add(m);
    return m;
  };
  if (look.hair !== "none") attach(a.hair[look.hair]);
  if (look.beard === "full") attach(a.hair.beard);
  for (const o of others) {
    // A stylised player has a painted face (the shader): the sculpted eyes and brows are not drawn.
    o.visible = false;
    if ((o.material as T.Material).name === "MI_Hair_1") o.material = hairMat;
    const g = plainCopy(o.geometry);
    const p = g.attributes.position as T.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = shape(p.getX(i), p.getY(i), p.getZ(i));
      p.setXYZ(i, x, y, z);
    }
    disposables.push(g);
    o.geometry = g;
    o.castShadow = true;
  }
  scene.traverse((o) => (o.frustumCulled = false));
  const bones = new Map<string, T.Bone>();
  for (const bone of b.skeleton.bones) bones.set(bone.name, bone);
  // The sculpt's arms are a stylised hero's, short for a cricketer (shoulder to wrist 0.49 m): 8% longer reaches a bat.
  for (const s of ["l", "r"]) for (const n of [`lowerarm_${s}`, `hand_${s}`]) bones.get(n)?.position.multiplyScalar(1.08);
  // Stylised proportions: the head a little larger, so a face reads on a phone.
  bones.get("Head")?.scale.setScalar(1.08);
  // Bind facts in the player's own space (root at the origin, facing +z).
  const bind = new Map<string, { q: T.Quaternion; p: T.Vector3 }>();
  for (const [i, bone] of b.skeleton.bones.entries()) {
    const m = new THREE.Matrix4().copy(b.skeleton.boneInverses[i]).invert();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    m.decompose(p, q, new THREE.Vector3());
    bind.set(bone.name, { q, p });
  }
  root.scale.setScalar(look.height);
  const mixer = new THREE.AnimationMixer(scene);
  return {
    name: kit.name,
    root,
    body: b,
    bones,
    mixer,
    look,
    kit,
    bind,
    dispose: () => {
      mixer.stopAllAction();
      for (const d of disposables) d.dispose();
      root.removeFromParent();
    },
  };
}

/* ------------------------------------------------------------------ */
/* The bat                                                              */
/* ------------------------------------------------------------------ */

/**
 * A cricket bat: a willow blade with a flat face, a ridged back (spine, swell low down), rounded edges and toe,
 * shoulders and a rubber-gripped cane handle. Length 0.86 m (a short-handle bat), blade 0.56 m, 108 mm wide.
 * The bat's own frame: y up the bat (0 at the toe), -z the face, x across.
 */
export function makeBat(THREE: Three, colors: { trim: string }): { group: T.Group; grip: { top: T.Vector3; bottom: T.Vector3 }; sweet: T.Vector3; dispose: () => void } {
  const group = new THREE.Group();
  const disp: { dispose: () => void }[] = [];
  const blade = 0.56;
  const width = 0.108;
  const rows = 28;
  const cols = 18;
  const positions: number[] = [];
  const index: number[] = [];
  // The cross-section: a flat face (z = 0) and a back that rises to the spine; thicker at the swell (0.12 to 0.3 m up).
  for (let r = 0; r <= rows; r++) {
    const y = (r / rows) * blade;
    const yt = y / blade;
    const swell = 0.034 + 0.026 * Math.exp(-((yt - 0.33) ** 2) / 0.05) - (yt > 0.85 ? (yt - 0.85) * 0.12 : 0);
    const edge = 0.02 + 0.016 * Math.exp(-((yt - 0.3) ** 2) / 0.08);
    const toeRound = y < 0.02 ? Math.sqrt(1 - ((0.02 - y) / 0.02) ** 2) : 1;
    for (let c = 0; c <= cols; c++) {
      const a = (c / cols) * Math.PI * 2;
      const cx = Math.cos(a);
      const sz = Math.sin(a);
      const x = (cx * width) / 2;
      // Face side (sz < 0): almost flat. Back side: from the edge thickness up to the spine.
      const back = Math.max(0, sz);
      const z = sz < 0 ? sz * 0.004 : edge * (1 - back) * 0.6 + back * (edge * 0.6 + (swell - edge * 0.6) * (1 - cx * cx));
      positions.push(x * toeRound, y, z * toeRound);
    }
  }
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b2 = a + cols + 1;
      index.push(a, b2, a + 1, a + 1, b2, b2 + 1);
    }
  const bladeGeo = new THREE.BufferGeometry();
  bladeGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  bladeGeo.setIndex(index);
  bladeGeo.computeVertexNormals();
  disp.push(bladeGeo);
  // The willow: pale, with a grain and a TapTurf sticker on the back.
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 512;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#e6d3a6";
  c.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 14; i++) {
    c.strokeStyle = `rgba(150,110,60,${0.12 + (i % 3) * 0.05})`;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(8 + i * 8.5, 0);
    c.bezierCurveTo(14 + i * 8, 170, 4 + i * 9, 340, 10 + i * 8.5, 512);
    c.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  disp.push(tex);
  const uv: number[] = [];
  for (let r = 0; r <= rows; r++) for (let cc = 0; cc <= cols; cc++) uv.push(cc / cols, r / rows);
  bladeGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  const willow = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48, metalness: 0 });
  disp.push(willow);
  const bladeMesh = new THREE.Mesh(bladeGeo, willow);
  bladeMesh.castShadow = true;
  group.add(bladeMesh);
  // The sticker on the back, over the swell.
  const st = document.createElement("canvas");
  st.width = 128;
  st.height = 256;
  const s = st.getContext("2d")!;
  s.fillStyle = "#0b1530";
  s.fillRect(10, 0, 108, 256);
  s.fillStyle = colors.trim;
  s.fillRect(10, 0, 108, 14);
  s.fillRect(10, 242, 108, 14);
  s.save();
  s.translate(64, 128);
  s.rotate(-Math.PI / 2);
  s.fillStyle = "#c6f432";
  s.font = "900 40px system-ui, sans-serif";
  s.textAlign = "center";
  s.textBaseline = "middle";
  s.fillText("TAPTURF", 0, 0);
  s.restore();
  const stTex = new THREE.CanvasTexture(st);
  stTex.colorSpace = THREE.SRGBColorSpace;
  disp.push(stTex);
  const stMat = new THREE.MeshStandardMaterial({ map: stTex, roughness: 0.35, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
  disp.push(stMat);
  const sticker = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.2), stMat);
  sticker.position.set(0, 0.25, 0.061);
  group.add(sticker);
  // Shoulders and the handle with its rubber grip.
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.05, 14, 1), willow);
  shoulder.scale.z = 0.6;
  shoulder.position.set(0, blade + 0.02, 0.018);
  group.add(shoulder);
  const gripTex = (() => {
    const g = document.createElement("canvas");
    g.width = 64;
    g.height = 256;
    const x = g.getContext("2d")!;
    x.fillStyle = "#1b1f27";
    x.fillRect(0, 0, 64, 256);
    x.strokeStyle = colors.trim;
    x.lineWidth = 3;
    for (let i = -64; i < 256; i += 12) {
      x.beginPath();
      x.moveTo(0, i);
      x.lineTo(64, i + 40);
      x.stroke();
    }
    const t = new THREE.CanvasTexture(g);
    t.colorSpace = THREE.SRGBColorSpace;
    disp.push(t);
    return t;
  })();
  const gripMat = new THREE.MeshStandardMaterial({ map: gripTex, roughness: 0.85 });
  disp.push(gripMat);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.017, 0.28, 14), gripMat);
  handle.position.set(0, blade + 0.045 + 0.14, 0.018);
  handle.castShadow = true;
  group.add(handle);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), gripMat);
  knob.position.set(0, blade + 0.045 + 0.28, 0.018);
  group.add(knob);
  return {
    group,
    // Where the hands go on the handle: the top hand near the top, the bottom hand just above the shoulders.
    grip: { top: new THREE.Vector3(0, blade + 0.045 + 0.215, 0.018), bottom: new THREE.Vector3(0, blade + 0.045 + 0.135, 0.018) },
    // The middle of the sweet spot, on the face.
    sweet: new THREE.Vector3(0, 0.17, -0.004),
    dispose: () => {
      for (const d of disp) d.dispose();
      group.traverse((o) => (o as T.Mesh).geometry?.dispose());
    },
  };
}
