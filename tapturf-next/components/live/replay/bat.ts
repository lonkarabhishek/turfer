/**
 * The bat in the batter's hands: the bat is posed first (where its toe is, which way it points and faces), and the
 * hands are put on its handle, top hand above bottom hand, with the wrists set back from the grip by the palm's own
 * depth so the handle sits in the palm. A right-hander's top hand is his left.
 */
import type * as T from "three";

import type { Limb, V3 } from "./pose";

type Three = typeof import("three");

export type BatPose = {
  /** Where the toe of the bat is, in the batter's space. */
  toe: V3;
  /** Along the bat, toe to handle. */
  axis: V3;
  /** Which way the face points. */
  face: V3;
};

const v = (x: number, y: number, z: number) => ({ x, y, z });
const norm = (a: V3) => {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return v(a.x / l, a.y / l, a.z / l);
};
const cross = (a: V3, b: V3) => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const add = (a: V3, b: V3, s = 1) => v(a.x + b.x * s, a.y + b.y * s, a.z + b.z * s);
const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;

/** The bat's own frame for a pose: y along the bat, -z the face. */
export function batFrame(p: BatPose) {
  const Y = norm(p.axis);
  let F = add(p.face, Y, -dot(p.face, Y));
  F = norm(F);
  const Z = v(-F.x, -F.y, -F.z);
  const X = cross(Y, Z);
  return { X, Y, Z, F };
}

/** Puts the bat group at a pose (in the batter's space; the group must be a child of the batter's root). */
export function placeBat(THREE: Three, g: T.Object3D, p: BatPose) {
  const { X, Y, Z } = batFrame(p);
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(X.x, X.y, X.z), new THREE.Vector3(Y.x, Y.y, Y.z), new THREE.Vector3(Z.x, Z.y, Z.z));
  g.quaternion.setFromRotationMatrix(m);
  g.position.set(p.toe.x, p.toe.y, p.toe.z);
}

/** A point given in the bat's frame, in the batter's space. */
export function onBat(p: BatPose, local: V3): V3 {
  const { X, Y, Z } = batFrame(p);
  return add(add(add(p.toe, X, local.x), Y, local.y), Z, local.z);
}

/**
 * The hands on the handle. `top` and `bottom` are the grip points in the bat's frame. The palm of each hand faces the
 * handle; the top hand's knuckles face the way the bat faces turned toward the off side, the bottom hand's the other
 * way, as a normal grip has them. `hand` says which is the batter's top hand ("l" for a right-hander).
 */
export function handsOn(p: BatPose, grip: { top: V3; bottom: V3 }, top: "l" | "r", poles: { l: V3; r: V3 }): { l: Limb; r: Limb } {
  const { X, Y, F } = batFrame(p);
  const wrap = (at: V3, palmIn: V3, fingers: V3, pole: V3): Limb => {
    // The wrist sits back from the handle: along the fingers by the palm's length, away from it by its depth.
    const wrist = add(add(at, fingers, -0.072), palmIn, -0.036);
    return { at: wrist, pole, dir: fingers, up: palmIn };
  };
  const topAt = onBat(p, grip.top);
  const botAt = onBat(p, grip.bottom);
  // The top hand wraps from the leg side, the bottom hand from the off side: their palms face each other across the
  // handle, both fingers coming round to the face side. Its wrist above, the hand angled down the handle a little.
  const side = top === "l" ? 1 : -1;
  const palmTop = norm(add(X, F, 0.35 * side));
  const palmTopIn = v(-palmTop.x * side, -palmTop.y * side, -palmTop.z * side);
  const fingersTop = norm(add(cross(Y, palmTopIn), Y, -0.25));
  const palmBotIn = norm(add(v(-palmTopIn.x, -palmTopIn.y, -palmTopIn.z), F, 0.4));
  const fingersBot = norm(add(cross(palmBotIn, Y), Y, -0.2));
  const t = wrap(topAt, palmTopIn, top === "l" ? fingersTop : v(-fingersTop.x, -fingersTop.y, -fingersTop.z), poles[top]);
  const bottomSide = top === "l" ? "r" : "l";
  const b = wrap(botAt, palmBotIn, top === "l" ? fingersBot : v(-fingersBot.x, -fingersBot.y, -fingersBot.z), poles[bottomSide]);
  return top === "l" ? { l: t, r: b } : { l: b, r: t };
}

/**
 * A bat pose from where the hands are: the middle of the grip, the bat's direction (toe to handle) and its face.
 * Strokes are authored this way, hands first, so the hands are always on the handle and the bat follows them.
 */
export function fromGrip(mid: V3, axis: V3, face: V3, grip: { top: V3; bottom: V3 }): BatPose {
  const a = norm(axis);
  const along = (grip.top.y + grip.bottom.y) / 2;
  return { toe: add(mid, a, -along), axis: a, face };
}
