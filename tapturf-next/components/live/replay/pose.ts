/**
 * Posing a player from targets, not bone angles: where the hips are and which way they face, how the chest turns,
 * where each hand and foot goes (two-bone IK), which way the elbows and knees point, where the head looks, how the
 * fingers close. Every bone's rotation is worked out from its bind pose (a T-pose facing +z), so the same pose works
 * on any body made from the same skeleton, and a hand put on a bat handle is on it, every frame.
 *
 * Everything here is in the player's own space (player.root): +z his front, +y up, +x his left.
 */
import type * as T from "three";

import type { Player } from "./human";

type Three = typeof import("three");
export type V3 = { x: number; y: number; z: number };

export type Limb = { at: V3; pole: V3; /** For a hand: where the fingers point and the palm faces. For a foot: toe direction and up. */ dir?: V3; up?: V3 };
export type Pose = {
  /** The pelvis: its position and its yaw (about y), pitch (forward lean, about x) and roll (about z), radians. */
  hips: { p: V3; yaw: number; pitch: number; roll: number };
  /** The chest's orientation, absolute (the spine shares out the turn from the hips to it). */
  chest: { yaw: number; pitch: number; roll: number };
  /** Where the head looks (a point), and how much it tilts. */
  look: { at: V3; tilt?: number } | null;
  handL: Limb | null;
  handR: Limb | null;
  footL: Limb | null;
  footR: Limb | null;
  /** Finger curl 0 (open) to 1 (closed round a handle), per hand. */
  grip: { l: number; r: number };
  /** Shoulder shrug and reach, -1 to 1. */
  clav?: { l: number; r: number };
};

const ARM = { l: ["upperarm_l", "lowerarm_l", "hand_l"], r: ["upperarm_r", "lowerarm_r", "hand_r"] } as const;
const LEG = { l: ["thigh_l", "calf_l", "foot_l"], r: ["thigh_r", "calf_r", "foot_r"] } as const;
const FINGERS = ["index", "middle", "ring", "pinky"] as const;

export type Poser = {
  /** Every bone back to its bind (rest) rotation. */
  rest: () => void;
  /** Pose from targets. Bones the pose leaves out keep what they have (a clip's, or the rest). */
  apply: (p: Pose) => void;
  /** Where a bone is now, in the player's space. */
  where: (bone: string) => T.Vector3;
  /** The world position of a point given in a bone's bind frame offset (e.g. the ball in the hand). */
  palm: (side: "l" | "r") => T.Vector3;
  /** Snapshot and blend: the locals of every bone now, and a blend of the current pose toward a snapshot. */
  snap: () => Float32Array;
  mix: (from: Float32Array, w: number) => void;
};

export function makePoser(THREE: Three, pl: Player): Poser {
  const bones = pl.bones;
  const bone = (n: string) => bones.get(n)!;
  const bindQ = (n: string) => pl.bind.get(n)!.q;
  const bindP = (n: string) => pl.bind.get(n)!.p;
  const list = [...bones.values()];
  const restLocal = list.map((b) => b.quaternion.clone());
  const restPos = list.map((b) => b.position.clone());
  const rootInv = new THREE.Matrix4();
  const rootQinv = new THREE.Quaternion();
  const tq = new THREE.Quaternion();
  const tv = new THREE.Vector3();
  const refresh = () => {
    pl.root.updateWorldMatrix(true, false);
    rootInv.copy(pl.root.matrixWorld).invert();
    pl.root.getWorldQuaternion(rootQinv).invert();
  };
  /** A bone's rotation in the player's space. */
  const qOf = (b: T.Object3D, out: T.Quaternion) => b.getWorldQuaternion(out).premultiply(rootQinv);
  const pOf = (b: T.Object3D, out: T.Vector3) => b.getWorldPosition(out).applyMatrix4(rootInv);
  /** Sets a bone's rotation in the player's space, and brings its world matrices (and its children's) up to date. */
  const setQ = (n: string, q: T.Quaternion) => {
    const b = bone(n);
    const parentQ = qOf(b.parent!, new THREE.Quaternion());
    b.quaternion.copy(parentQ.invert().multiply(q));
    b.updateMatrixWorld(true);
  };
  // An orthonormal frame from a direction and an up hint, as a quaternion.
  const m4 = new THREE.Matrix4();
  const frame = (d: T.Vector3, u: T.Vector3, out: T.Quaternion) => {
    const z = d.clone().normalize();
    const y = u.clone().sub(z.clone().multiplyScalar(u.dot(z)));
    if (y.lengthSq() < 1e-8) y.set(z.y === 0 && z.x === 0 ? 1 : 0, 0, z.x === 0 && z.y === 0 ? 0 : 1).sub(z.clone().multiplyScalar(z.z));
    y.normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    m4.makeBasis(x, y, z);
    return out.setFromRotationMatrix(m4);
  };
  /** Turns a bone so that bind vectors (d0, u0) become (d, u). */
  const orient = (n: string, d0: T.Vector3, u0: T.Vector3, d: T.Vector3, u: T.Vector3) => {
    const a = frame(d0, u0, new THREE.Quaternion());
    const b = frame(d, u, new THREE.Quaternion());
    const r = b.multiply(a.invert());
    setQ(n, r.multiply(bindQ(n).clone()));
  };
  const V = (v: V3) => new THREE.Vector3(v.x, v.y, v.z);
  const euler = (yaw: number, pitch: number, roll: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, "YXZ"));
  const dirOf = (a: string, b: string) => bindP(b).clone().sub(bindP(a)).normalize();
  // Lengths from the bones as they are (a player's arms may be longer than the bind's), not from the bind.
  const lenOf = (_a: string, b: string) => bone(b).position.length();

  // The bind's own reference directions.
  const FWD = new THREE.Vector3(0, 0, 1);
  const UP = new THREE.Vector3(0, 1, 0);
  const armUp0 = { l: new THREE.Vector3(0, 0, -1), r: new THREE.Vector3(0, 0, -1) };
  const legUp0 = new THREE.Vector3(0, 0, 1);
  const palm0 = (s: "l" | "r") => {
    // Palm normal at bind, from the knuckles: across the hand and along it.
    const along = dirOf(`hand_${s}`, `middle_01_${s}`);
    const across = bindP(`index_01_${s}`).clone().sub(bindP(`pinky_01_${s}`)).normalize();
    const n = new THREE.Vector3().crossVectors(along, across).normalize();
    // Mannequin T-pose palms face down: pick the sign that does.
    if (n.y > 0) n.negate();
    return n;
  };
  const palms = { l: palm0("l"), r: palm0("r") };

  const twoBone = (names: readonly [string, string, string], target: V3, pole: V3, up0: T.Vector3) => {
    const [a, b, c] = names;
    const la = lenOf(a, b);
    const lb = lenOf(b, c);
    const pa = pOf(bone(a), new THREE.Vector3());
    const t = V(target);
    const D = t.clone().sub(pa);
    let dist = D.length();
    const max = (la + lb) * 0.9995;
    const min = Math.abs(la - lb) + 1e-3;
    dist = Math.max(min, Math.min(max, dist));
    const dir = D.normalize();
    const cosA = (la * la + dist * dist - lb * lb) / (2 * la * dist);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const P = V(pole);
    const bend = P.sub(dir.clone().multiplyScalar(P.dot(dir))).normalize();
    if (bend.lengthSq() < 1e-6) bend.copy(up0);
    const pb = pa.clone().add(dir.clone().multiplyScalar(la * cosA)).add(bend.clone().multiplyScalar(la * sinA));
    const pc = pa.clone().add(dir.clone().multiplyScalar(dist));
    orient(a, dirOf(a, b), up0, pb.clone().sub(pa), bend);
    orient(b, dirOf(b, c), up0, pc.clone().sub(pb), bend);
  };

  const curl = (s: "l" | "r", amount: number) => {
    const n = palms[s];
    for (const f of FINGERS)
      for (let j = 1; j <= 3; j++) {
        const name = `${f}_0${j}_${s}`;
        const child = j < 3 ? `${f}_0${j + 1}_${s}` : `${f}_04_leaf_${s}`;
        if (!bones.has(name) || !pl.bind.has(child)) continue;
        const along = dirOf(name, child);
        const axis = new THREE.Vector3().crossVectors(along, n).normalize();
        // Turn the bind's own axis into the bone's local frame, then bend about it.
        const local = axis.applyQuaternion(bindQ(name).clone().invert());
        const ang = amount * (j === 1 ? 1.25 : j === 2 ? 1.5 : 1.0) * (s === "l" ? 1 : 1);
        const i = list.indexOf(bone(name));
        bone(name).quaternion.copy(restLocal[i]).multiply(tq.setFromAxisAngle(local, ang));
      }
    // The thumb comes round the handle.
    for (let j = 1; j <= 3; j++) {
      const name = `thumb_0${j}_${s}`;
      const child = j < 3 ? `thumb_0${j + 1}_${s}` : `thumb_04_leaf_${s}`;
      if (!bones.has(name) || !pl.bind.has(child)) continue;
      const along = dirOf(name, child);
      const axis = new THREE.Vector3().crossVectors(along, n).normalize();
      const local = axis.applyQuaternion(bindQ(name).clone().invert());
      const i = list.indexOf(bone(name));
      bone(name).quaternion.copy(restLocal[i]).multiply(tq.setFromAxisAngle(local, amount * (j === 1 ? 0.5 : 0.7)));
    }
  };

  return {
    rest: () => {
      for (const [i, b] of list.entries()) {
        b.quaternion.copy(restLocal[i]);
        b.position.copy(restPos[i]);
      }
      pl.root.updateMatrixWorld(true);
    },
    apply: (p: Pose) => {
      refresh();
      // Hips: position (in the player's space) and orientation.
      const pelvis = bone("pelvis");
      const hp = V(p.hips.p);
      const world = hp.clone().applyMatrix4(pl.root.matrixWorld);
      pelvis.position.copy(pelvis.parent!.worldToLocal(world));
      const qh = euler(p.hips.yaw, p.hips.pitch, p.hips.roll);
      setQ("pelvis", qh.clone().multiply(bindQ("pelvis").clone()));
      // The spine shares the turn from the hips to the chest; the neck and head follow the look.
      const qc = euler(p.chest.yaw, p.chest.pitch, p.chest.roll);
      for (const [n, f] of [
        ["spine_01", 0.3],
        ["spine_02", 0.65],
        ["spine_03", 1],
      ] as const)
        setQ(n, qh.clone().slerp(qc, f).multiply(bindQ(n).clone()));
      if (p.look) {
        const head = pOf(bone("Head"), new THREE.Vector3());
        const want = V(p.look.at).sub(head).normalize();
        // The head turns at most 75 degrees from the chest; the neck takes 40% of the turn.
        const chestFwd = FWD.clone().applyQuaternion(qc);
        const ang = chestFwd.angleTo(want);
        const lim = 1.3;
        if (ang > lim) want.copy(chestFwd.clone().lerp(want, lim / ang).normalize());
        const up = UP.clone().applyAxisAngle(want, p.look.tilt ?? 0);
        const qHead = frame(want, up, new THREE.Quaternion()).multiply(frame(FWD, UP, new THREE.Quaternion()).invert());
        setQ("neck_01", qc.clone().slerp(qHead, 0.4).multiply(bindQ("neck_01").clone()));
        setQ("Head", qHead.multiply(bindQ("Head").clone()));
      } else {
        setQ("neck_01", qc.clone().multiply(bindQ("neck_01").clone()));
        setQ("Head", qc.clone().multiply(bindQ("Head").clone()));
      }
      // Shoulders: a little shrug or reach.
      for (const s of ["l", "r"] as const) {
        const c = p.clav?.[s] ?? 0;
        const q = qc.clone().multiply(euler(0, 0, (s === "l" ? 1 : -1) * c * 0.25)).multiply(bindQ(`clavicle_${s}`).clone());
        setQ(`clavicle_${s}`, q);
      }
      // Arms and legs by IK, then the hands and feet turned to their targets.
      for (const s of ["l", "r"] as const) {
        const h = s === "l" ? p.handL : p.handR;
        if (h) {
          twoBone(ARM[s], h.at, h.pole, armUp0[s]);
          if (h.dir && h.up) orient(ARM[s][2], dirOf(`hand_${s}`, `middle_01_${s}`), palms[s], V(h.dir), V(h.up));
        }
        const f = s === "l" ? p.footL : p.footR;
        if (f) {
          twoBone(LEG[s], f.at, f.pole, legUp0);
          if (f.dir) orient(LEG[s][2], dirOf(`foot_${s}`, `ball_${s}`), UP, V(f.dir), V(f.up ?? { x: 0, y: 1, z: 0 }));
        }
        curl(s, s === "l" ? p.grip.l : p.grip.r);
      }
      pl.root.updateMatrixWorld(true);
    },
    where: (n: string) => {
      refresh();
      return pOf(bone(n), new THREE.Vector3());
    },
    palm: (s: "l" | "r") => {
      // A point in the cupped hand: between the palm's middle and the middle finger's first joint, a little off the palm.
      refresh();
      const h = pOf(bone(`hand_${s}`), new THREE.Vector3());
      const m = pOf(bone(`middle_01_${s}`), new THREE.Vector3());
      const q = qOf(bone(`hand_${s}`), new THREE.Quaternion()).multiply(bindQ(`hand_${s}`).clone().invert());
      const n = palms[s].clone().applyQuaternion(q);
      return h.lerp(m, 0.7).add(n.multiplyScalar(0.035));
    },
    snap: () => {
      const a = new Float32Array(list.length * 7);
      for (const [i, b] of list.entries()) {
        a.set([b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w, b.position.x, b.position.y, b.position.z], i * 7);
      }
      return a;
    },
    mix: (from: Float32Array, w: number) => {
      // w 0: keep the current pose; 1: the snapshot.
      for (const [i, b] of list.entries()) {
        tq.set(from[i * 7], from[i * 7 + 1], from[i * 7 + 2], from[i * 7 + 3]);
        b.quaternion.slerp(tq, w);
        tv.set(from[i * 7 + 4], from[i * 7 + 5], from[i * 7 + 6]);
        b.position.lerp(tv, w);
      }
      pl.root.updateMatrixWorld(true);
    },
  };
}
