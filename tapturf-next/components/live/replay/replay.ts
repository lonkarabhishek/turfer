/**
 * TapTurf Replay: one delivery, directed. From the scorecard's ball (who bowled to whom, the result, the score
 * either side) it casts the two teams in their kit, plans the delivery (where the bowler lets go, where the ball
 * pitches, where the bat meets it, where it goes), animates everyone on one clock, and cuts it as a broadcast
 * does: the bowler at his mark, the batter at guard, the end-on camera, the shot, the ball's flight, the net, the
 * batter's finish, the dugout, the bowler, then a slow replay of the contact. The score strip moves when the
 * scorecard says it did. The engine of the whole-match highlights (one sequence per moment).
 *
 * What is not in the scorecard (the line and length, the shot, where it landed, who fields where, how anyone looks)
 * is the engine's own deterministic choice and is never shown as recorded; the disclosure line says so on screen.
 */
import type * as T from "three";

import type { Cue } from "../reel3d/overSound";
import { solveDelivery, type Flight } from "./ball";
import { fromGrip, handsOn, onBat, placeBat } from "./bat";
import { loadAssets, lookOf, makeBat, makePlayer, numberOf, type Assets, type Player } from "./human";
import { lightFor } from "./light";
import { batterLoft, bowlerStanding, clamp01, fielder, fielderHands, frontArm, smooth, v } from "./motion";
import { makePoser, type Poser, type V3 } from "./pose";
import { drawBug, drawDisclosure, drawIntro, drawStrip } from "./strip";
import type { ReplayInput } from "./types";
import { boxVenue, buildWorld } from "./world";

type Three = typeof import("three");

export type { ReplayBall, ReplayInput } from "./types";

export type Shot = { name: string; p0: number; p1: number; d0: number; rate: number };
export type QA = { handGap: number; sweetGap: number | null; releaseGap: number | null; ball: V3; bowlerHead: V3 };
/** A QA view: any camera at any moment, looking at a named player's bone. */
export type QAView = { player: "batter" | "bowler" | "keeper" | "fielder" | "runner"; bone: string; from: V3; fov: number };
export type Replay = { totalMs: number; draw: (ms: number, view?: QAView) => void; cues: Cue[]; shots: Shot[]; qa: (ms: number) => QA; events: Record<string, number>; dispose: () => void };

const hashS = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

export async function buildDeliveryReplay(inp: ReplayInput, out: HTMLCanvasElement): Promise<Replay> {
  const THREE: Three = await import("three");
  const W = inp.width;
  const H = inp.height;
  const q = inp.quality ?? "high";
  const gl = document.createElement("canvas");
  gl.width = W;
  gl.height = H;
  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const light = lightFor(inp.at, inp.preset);
  renderer.toneMappingExposure = light.exposure;
  const scene = new THREE.Scene();
  const venue = boxVenue(inp.venue, inp.title.split("·")[0].trim());
  const world = await buildWorld(THREE, scene, venue, light, q, { a: inp.batting.color, b: inp.bowling.color });
  const assets: Assets = await loadAssets(THREE);
  const L = venue.pitch / 2;

  /* ---------------- The cast ---------------- */
  const players: Player[] = [];
  // Shirt numbers are made up (the scorecard has none): stable from the name, and never the same twice in a team.
  const taken = { bat: new Set<number>(), bowl: new Set<number>() };
  const shirt = (name: string, side: "bat" | "bowl") => {
    let n = numberOf(name);
    while (taken[side].has(n)) n = (n % 98) + 1;
    taken[side].add(n);
    return n;
  };
  const mk = async (name: string, side: "bat" | "bowl", o: { gloves?: boolean; keeper?: boolean } = {}) => {
    const team = side === "bat" ? inp.batting : inp.bowling;
    const p = await makePlayer(THREE, assets, lookOf(name, team.name), { jersey: team.color, trim: team.trim, pants: "#121828", name, number: shirt(name, side), gloves: !!o.gloves, keeper: !!o.keeper });
    scene.add(p.root);
    players.push(p);
    return p;
  };
  const b = inp.ball;
  const batter = await mk(b.striker, "bat", { gloves: true });
  const runner = await mk(b.nonStriker, "bat", { gloves: true });
  const bowler = await mk(b.bowler, "bowl");
  const others = inp.bowling.players.filter((n) => n !== b.bowler);
  // Who keeps wicket is not in the scorecard: the engine picks one, the same one every time.
  const keeperName = others.length ? others[hashS(inp.bowling.name) % others.length] : "Keeper";
  const keeper = await mk(keeperName, "bowl", { gloves: true, keeper: true });
  const fieldNames = others.filter((n) => n !== keeperName).slice(0, 6);
  // Fielding spots for a right-hander in a box (off side +x): point, cover, long-off by the net, mid-on, mid-wicket, fine leg.
  const spots: V3[] = [v(6.4, 0, 6.4), v(5.8, 0, 1.5), v(2.6, 0, -11.8), v(-3.6, 0, -4.2), v(-6.2, 0, 2.8), v(-6.6, 0, 11.6)];
  const fielders: { p: Player; at: V3; react: "watch" | "chase" | "hands-head" | "hips" }[] = [];
  for (const [i, n] of fieldNames.entries()) fielders.push({ p: await mk(n, "bowl"), at: spots[i], react: i === 2 ? "chase" : i === 3 ? "hands-head" : i % 2 ? "hips" : "watch" });
  const mates = inp.batting.players.filter((n) => n !== b.striker && n !== b.nonStriker).slice(0, 6);
  const bench: Player[] = [];
  for (const n of mates) bench.push(await mk(n, "bat"));

  // Places in the world.
  const place = (p: Player, at: V3, yaw: number) => {
    p.root.position.set(at.x, at.y, at.z);
    p.root.rotation.set(0, yaw, 0);
  };
  const BATTER_AT = v(-0.32, 0, L - 1.05);
  place(batter, BATTER_AT, Math.PI / 2);
  const RUNNER_AT = v(-0.95, 0, -L + 1.35);
  place(runner, RUNNER_AT, 0);
  const BOWLER_AT = v(0.42, 0, -L - 3.7);
  place(bowler, BOWLER_AT, 0);
  const KEEPER_AT = v(-0.15, 0, L + 1.75);
  place(keeper, KEEPER_AT, Math.PI);
  for (const f of fielders) place(f.p, f.at, Math.atan2(BATTER_AT.x - f.at.x, BATTER_AT.z - f.at.z));
  const benchX = -venue.halfX - 2.25;
  for (const [i, p] of bench.entries()) place(p, v(benchX, 0, 0.1 + i * 0.64 - 0.9), Math.PI / 2);

  const posers = new Map<Player, Poser>();
  for (const p of players) posers.set(p, makePoser(THREE, p));
  const P = (p: Player) => posers.get(p)!;
  const hipY = batter.bind.get("pelvis")!.p.y;
  const ankleY = batter.bind.get("foot_l")!.p.y;
  const armLen = (p: Player) => p.bones.get("lowerarm_r")!.position.length() + p.bones.get("hand_r")!.position.length();

  // The bats: the batter's and the non-striker's.
  const bat = makeBat(THREE, { trim: inp.batting.trim });
  batter.root.add(bat.group);
  const bat2 = makeBat(THREE, { trim: inp.batting.trim });
  runner.root.add(bat2.group);
  const grip = { top: v(bat.grip.top.x, bat.grip.top.y, bat.grip.top.z), bottom: v(bat.grip.bottom.x, bat.grip.bottom.y, bat.grip.bottom.z) };
  const sweet = v(bat.sweet.x, bat.sweet.y, bat.sweet.z);

  // The ball: yellow felt with its white seam, a soft shadow under it.
  const ballTex = (() => {
    const cv = document.createElement("canvas");
    cv.width = 256;
    cv.height = 128;
    const c = cv.getContext("2d")!;
    c.fillStyle = "#e6ec3a";
    c.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 1600; i++) {
      c.fillStyle = `rgba(${200 + (i % 50)},${210 + (i % 40)},40,0.35)`;
      c.fillRect((i * 97) % 256, (i * 53) % 128, 2, 2);
    }
    c.strokeStyle = "#f6f6ee";
    c.lineWidth = 6;
    c.beginPath();
    for (let x = 0; x <= 256; x += 4) {
      const y = 64 + Math.sin((x / 256) * Math.PI * 2) * 30;
      if (x === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.033, 24, 16), new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.85, emissive: "#3a3a00", emissiveIntensity: 0.25 }));
  ballMesh.castShadow = true;
  scene.add(ballMesh);
  // A faint glow round the ball, only on shots where it is far away and small: so the eye can follow it, never a trail.
  const halo = (() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const c = cv.getContext("2d")!;
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, "rgba(255,255,200,0.75)");
    g.addColorStop(0.35, "rgba(240,250,120,0.28)");
    g.addColorStop(1, "rgba(240,250,120,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(cv);
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.visible = false;
    scene.add(m);
    return m;
  })();
  const streak = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.006, 1, 10, 1, true), new THREE.MeshBasicMaterial({ color: "#eef25a", transparent: true, opacity: 0.4, depthWrite: false }));
  scene.add(streak);
  const blob = (() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const c = cv.getContext("2d")!;
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, "rgba(0,0,0,0.55)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(cv);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    scene.add(m);
    return m;
  })();

  /* ---------------- The plan of the delivery ---------------- */
  const R = 4.45; // release, seconds on the delivery's clock
  const crease = -L + 1.05 - BOWLER_AT.z; // the front foot lands just behind the popping crease
  const bowl = bowlerStanding({ release: R, hipY, ankleY, armLen: armLen(bowler) * 0.995, crease });
  const loftTarget = v(1.6, 6.3, -venue.halfZ + 0.3);
  // Where the bowler's hand lets go: the bowler posed at the release frame.
  const poseBowler = (d: number, watch: V3) => {
    const f = bowl(d, watch);
    const pz = P(bowler);
    pz.rest();
    pz.apply({ ...f.pose, handL: null, handR: null });
    const shR = pz.where("upperarm_r");
    const shL = pz.where("upperarm_l");
    // The bowling arm: held at the chest at the mark and on the run up, then the straight arm over the top.
    const phi = f.armAngle;
    const r = f.armRadius;
    const wind = v(shR.x + f.armCross * 0.42, shR.y - Math.cos(phi) * r, shR.z - Math.sin(phi) * r);
    const held = v(shR.x + 0.2, shR.y - 0.34, shR.z + 0.26);
    const w = smooth(R - 0.62, R - 0.4, d);
    const at = v(held.x + (wind.x - held.x) * w, held.y + (wind.y - held.y) * w, held.z + (wind.z - held.z) * w);
    const along = { x: at.x - shR.x, y: at.y - shR.y, z: at.z - shR.z };
    const fl = frontArm(d, R, { x: shL.x, y: shL.y, z: shL.z });
    pz.rest();
    pz.apply({
      ...f.pose,
      // Held: the ball sits in the palm, palm up, fingers closed round it. Bowling: the palm faces the batter, the
      // fingers behind the ball (checked close up, 26 Dec 2026).
      handR: { at, pole: w > 0.5 ? v(1, 0, 0) : v(-0.3, -0.6, -0.8), dir: w > 0.5 ? along : v(0.25, -0.15, 1), up: w > 0.5 ? v(0, 0.15, 1) : v(-0.25, 0.95, 0.1) },
      handL: { at: fl.at, pole: fl.pole },
    });
    return f;
  };
  poseBowler(R, v(0, 1.6, 30));
  const releaseLocal = P(bowler).palm("r");
  const releaseW = releaseLocal.clone().applyMatrix4(bowler.root.matrixWorld);
  const contactZ = BATTER_AT.z - 0.68;
  const flight: Flight = solveDelivery({
    kind: "tennis",
    releaseAt: R,
    releaseP: { x: releaseW.x, y: releaseW.y, z: releaseW.z },
    speed: 23,
    pitchP: v(0.06, 0, L - 3.1),
    shot: b.runs >= 6 ? { kind: "loft", target: loftTarget, speed: 31 } : { kind: "ground", target: v(4, 0, -6), speed: 18 },
    contactZ,
    box: { halfX: venue.halfX, halfZ: venue.halfZ, netH: venue.netH },
  });
  const C = flight.contact;
  const toLocal = (p: Player, w: V3) => p.root.worldToLocal(new THREE.Vector3(w.x, w.y, w.z));
  batter.root.updateMatrixWorld(true);
  const ballAtContact = flight.at(C).p;
  const cl = toLocal(batter, ballAtContact);
  const loft = batterLoft({ release: R, pitch: flight.pitch, contact: C, ball: { x: cl.x, y: cl.y, z: cl.z }, hipY, ankleY, handed: "r" });
  if (flight.impact != null) world.netHit(new THREE.Vector3(loftTarget.x, loftTarget.y, loftTarget.z), flight.impact, 0.75);
  const keepF = fielder({ hipY, ankleY, walkIn: R - 0.4, set: R + 0.2, hit: C, phase: 1.3, react: "watch" });
  const fieldF = fielders.map((f, i) => fielder({ hipY, ankleY, walkIn: R - 0.95 + (hashS(f.p.name) % 7) * 0.03, set: R + 0.3, hit: C, phase: i * 1.7, react: f.react }));
  const runnerF = fielder({ hipY, ankleY, walkIn: R - 0.6, set: R + 0.6, hit: C, phase: 2.1, react: "watch" });

  /* ---------------- One frame of the world, at delivery time d ---------------- */
  let contactFixCache: V3 | null = null;
  let lastQA: QA = { handGap: 0, sweetGap: null, releaseGap: null, ball: v(0, 0, 0), bowlerHead: v(0, 0, 0) };
  const ballAt = (d: number): { p: V3; spin: number } => {
    if (d < R) {
      const pl = P(bowler).palm("r").applyMatrix4(bowler.root.matrixWorld);
      return { p: { x: pl.x, y: pl.y, z: pl.z }, spin: d * 2 };
    }
    const s = flight.at(d);
    return { p: s.p, spin: s.spin };
  };
  const scratch = new THREE.Vector3();
  let shutter = 1 / 60;
  /** Turns a player by `yaw` about a point of his own (his hips), so he turns on the spot, not round where he started. */
  const turnAbout = (p: Player, base: V3, baseYaw: number, yaw: number, pivot: V3) => {
    const s0 = p.look.height;
    const rot = (y: number) => new THREE.Vector3(pivot.x * s0, 0, pivot.z * s0).applyAxisAngle(new THREE.Vector3(0, 1, 0), y);
    const a = rot(baseYaw);
    const b2 = rot(baseYaw + yaw);
    p.root.rotation.set(0, baseYaw + yaw, 0);
    p.root.position.set(base.x + a.x - b2.x, base.y, base.z + a.z - b2.z);
  };
  const set = (d: number) => {
    // The bowler, his reaction after the ball has gone over him: a turn to watch it, then hands on his head.
    const behind = smooth(C + 0.2, C + 0.9, d);
    const hipsNow = bowl(d, v(0, 1.5, 10)).pose.hips.p;
    turnAbout(bowler, BOWLER_AT, 0, behind * Math.PI * 0.85, { x: hipsNow.x, y: 0, z: hipsNow.z });
    const bowlerWatch = d < R ? toLocal(bowler, { x: BATTER_AT.x, y: 1.5, z: BATTER_AT.z }) : toLocal(bowler, flight.at(Math.min(d, flight.end)).p);
    poseBowler(d, { x: bowlerWatch.x, y: bowlerWatch.y, z: bowlerWatch.z });
    if (d > C + 1.5) {
      const pz = P(bowler);
      const f = bowl(d, bowlerWatch);
      const shL = pz.where("upperarm_l");
      const shR = pz.where("upperarm_r");
      const hands = fielderHands("head", { l: shL, r: shR }, { l: v(0, 0, 0), r: v(0, 0, 0) }, d, 0);
      pz.rest();
      pz.apply({ ...f.pose, hips: { ...f.pose.hips }, look: { at: v(0, 1.2, 6) }, handL: hands.l, handR: hands.r });
    }
    const ball = ballAt(d);
    // The batter: the bat posed from his hands, the hands on its handle, then the bat set from where the palms are.
    const watchW = d < R ? P(bowler).palm("r").applyMatrix4(bowler.root.matrixWorld) : new THREE.Vector3(ball.p.x, ball.p.y, ball.p.z);
    const watchL = toLocal(batter, watchW);
    const pb = P(batter);
    let fix = v(0, 0, 0);
    const solveBatter = (dd = d) => {
      const f = loft(dd, { x: watchL.x, y: watchL.y, z: watchL.z });
      const mid = { x: f.bat.mid.x + fix.x, y: f.bat.mid.y + fix.y, z: f.bat.mid.z + fix.z };
      const bp = fromGrip(mid, f.bat.axis, f.bat.face, grip);
      const hands = handsOn(bp, grip, "l", f.elbows);
      pb.rest();
      pb.apply({ ...f.pose, handL: hands.l, handR: hands.r });
      // The bat follows the hands as they are: from the bottom palm to the top palm.
      const top = pb.palm("l");
      const bot = pb.palm("r");
      const axis = { x: top.x - bot.x, y: top.y - bot.y, z: top.z - bot.z };
      const al = Math.hypot(axis.x, axis.y, axis.z);
      const realAxis = al > 0.03 ? axis : f.bat.axis;
      const midNow = { x: (top.x + bot.x) / 2, y: (top.y + bot.y) / 2, z: (top.z + bot.z) / 2 };
      const real = fromGrip(midNow, realAxis, f.bat.face, grip);
      placeBat(THREE, bat.group, real);
      const want = { top: onBat(bp, grip.top), bottom: onBat(bp, grip.bottom) };
      const gap = Math.max(top.distanceTo(scratch.set(want.top.x, want.top.y, want.top.z)), bot.distanceTo(scratch.set(want.bottom.x, want.bottom.y, want.bottom.z)));
      return { real, gap };
    };
    const contactFix = (): V3 => {
      if (contactFixCache) return contactFixCache;
      let acc = v(0, 0, 0);
      for (let it = 0; it < 4; it++) {
        fix = acc;
        const r0 = solveBatter(C);
        const sw = onBat(r0.real, sweet);
        const bl = toLocal(batter, flight.at(C).p);
        acc = { x: acc.x + (bl.x - sw.x), y: acc.y + (bl.y - sw.y), z: acc.z + (bl.z - sw.z) };
      }
      fix = v(0, 0, 0);
      contactFixCache = acc;
      return acc;
    };
    // Near contact the hands carry the small correction, found once at the contact frame, that puts the middle of the
    // bat exactly on the ball; it fades in and out over a quarter of a second either side.
    const near = 1 - smooth(0, 0.25, Math.abs(d - C));
    if (near > 0) {
      const fx = contactFix();
      fix = { x: fx.x * near, y: fx.y * near, z: fx.z * near };
    }
    const res = solveBatter();
    let sweetGap: number | null = null;
    if (Math.abs(d - C) < 1 / 60) {
      const sw = onBat(res.real, sweet);
      const bl = toLocal(batter, flight.at(C).p);
      sweetGap = Math.hypot(sw.x - bl.x, sw.y - bl.y, sw.z - bl.z);
    }
    // The non-striker backs up with his bat in his right hand, then watches.
    const turn = smooth(C + 0.15, C + 0.75, d);
    const rf0 = runnerF(d, v(0, 1.5, 5), v(0, 0, -1)).hips.p;
    turnAbout(runner, RUNNER_AT, 0, turn * Math.PI * 0.8, { x: rf0.x, y: 0, z: rf0.z });
    runner.root.updateMatrixWorld(true);
    const rw = toLocal(runner, ball.p);
    const rf = runnerF(d, { x: rw.x, y: rw.y, z: rw.z }, v(0, 0, -1));
    const pr = P(runner);
    pr.rest();
    pr.apply({ ...rf, handL: null, handR: null });
    const rsh = { l: pr.where("upperarm_l"), r: pr.where("upperarm_r") };
    const rh = fielderHands("side", rsh, { l: v(0, 0, 0), r: v(0, 0, 0) }, d, 2);
    pr.rest();
    pr.apply({ ...rf, handL: rh.l, handR: rh.r, grip: { l: 0.3, r: 1 } });
    const rp = pr.palm("r");
    placeBat(THREE, bat2.group, fromGrip({ x: rp.x, y: rp.y, z: rp.z }, v(0.05, 1, -0.45), v(1, 0, 0), grip));
    // The keeper: down in his crouch until the ball is hit, then up and turning to watch it go.
    const kw = toLocal(keeper, ball.p);
    const pk = P(keeper);
    const kf = keepF(d, { x: kw.x, y: kw.y, z: kw.z }, v(0, 0, 0));
    const deep = 1 - smooth(C + 0.05, C + 0.5, d);
    pk.rest();
    pk.apply({
      ...kf,
      hips: { p: v(0, hipY - 0.42 * deep - 0.03, -0.1 * deep), yaw: 0, pitch: 0.5 * deep, roll: 0 },
      chest: { yaw: 0, pitch: 0.55 * deep + 0.05, roll: 0 },
      footL: { at: v(0.3, ankleY, 0.05), pole: v(0.5, 0, 1), dir: v(0.3, 0, 1) },
      footR: { at: v(-0.3, ankleY, 0.05), pole: v(-0.5, 0, 1), dir: v(-0.3, 0, 1) },
      handL: null,
      handR: null,
    });
    const ksh = { l: pk.where("upperarm_l"), r: pk.where("upperarm_r") };
    pk.rest();
    pk.apply({
      ...kf,
      hips: { p: v(0, hipY - 0.42 * deep - 0.03, -0.1 * deep), yaw: 0, pitch: 0.5 * deep, roll: 0 },
      chest: { yaw: 0, pitch: 0.55 * deep + 0.05, roll: 0 },
      footL: { at: v(0.3, ankleY, 0.05), pole: v(0.5, 0, 1), dir: v(0.3, 0, 1) },
      footR: { at: v(-0.3, ankleY, 0.05), pole: v(-0.5, 0, 1), dir: v(-0.3, 0, 1) },
      handL: deep > 0.5 ? { at: v(0.06, ksh.l.y - 0.62, ksh.l.z + 0.42), pole: v(1, -0.3, 0), dir: v(0, -0.4, 1), up: v(-0.5, 0.2, 0.5) } : fielderHands("hips", ksh, ksh, d, 1).l,
      handR: deep > 0.5 ? { at: v(-0.06, ksh.r.y - 0.62, ksh.r.z + 0.42), pole: v(-1, -0.3, 0), dir: v(0, -0.4, 1), up: v(0.5, 0.2, 0.5) } : fielderHands("hips", ksh, ksh, d, 1).r,
      grip: { l: 0.3, r: 0.3 },
    });
    // Fielders: in, set, then each his own reaction.
    for (const [i, f] of fielders.entries()) {
      const pf = P(f.p);
      const lw = toLocal(f.p, ball.p);
      const back = v(0.6, ankleY, -1.8);
      const fr = fieldF[i](d, { x: lw.x, y: lw.y, z: lw.z }, back);
      pf.rest();
      pf.apply({ ...fr, handL: null, handR: null });
      const sh = { l: pf.where("upperarm_l"), r: pf.where("upperarm_r") };
      const kn = { l: pf.where("calf_l"), r: pf.where("calf_r") };
      const hd = fielderHands(fr.hands, sh, kn, d, i);
      pf.rest();
      pf.apply({ ...fr, handL: hd.l, handR: hd.r });
    }
    // The batting side on its bench: seated, then up for the six, each in his own time.
    for (const [i, p] of bench.entries()) {
      const up = C + 0.55 + (hashS(p.name) % 9) * 0.06;
      clipPose(p, d, up, i);
    }
    // The ball and its contact shadow.
    ballMesh.position.set(ball.p.x, ball.p.y, ball.p.z);
    ballMesh.rotation.set(ball.spin, 0, ball.spin * 0.3);
    // The streak: where the ball was a sixtieth of a second ago to where it is now (a camera's shutter), faint.
    if (d > R && d < flight.end) {
      const back = flight.at(d - shutter).p;
      const dir = new THREE.Vector3(ball.p.x - back.x, ball.p.y - back.y, ball.p.z - back.z);
      const len = dir.length();
      streak.visible = len > 0.12;
      if (streak.visible) {
        streak.position.set((ball.p.x + back.x) / 2, (ball.p.y + back.y) / 2, (ball.p.z + back.z) / 2);
        streak.scale.set(1, len, 1);
        streak.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
      }
    } else streak.visible = false;
    blob.position.set(ball.p.x, 0.006, ball.p.z);
    const hgt = Math.max(0, ball.p.y);
    blob.scale.setScalar(1 + hgt * 0.8);
    (blob.material as T.MeshBasicMaterial).opacity = clamp01(1 - hgt / 3.5);
    world.frame(d);
    world.crowd(d, (t) => smooth(C + 0.3, C + 1.2, t) * (1 - smooth(C + 6, C + 8, t)) + 0.15);
    const releaseGap = Math.abs(d - R) < 1 / 60 ? new THREE.Vector3(releaseW.x, releaseW.y, releaseW.z).distanceTo(new THREE.Vector3(ball.p.x, ball.p.y, ball.p.z)) : null;
    const bh = headOf(bowler);
    lastQA = { handGap: res.gap, sweetGap, releaseGap, ball: ball.p, bowlerHead: { x: bh.x, y: bh.y, z: bh.z } };
  };
  // Clip-driven bench players: sampled at an exact time, so any frame is the same whoever draws it.
  const actions = new Map<Player, Map<string, T.AnimationAction>>();
  const act = (p: Player, name: string) => {
    let m = actions.get(p);
    if (!m) actions.set(p, (m = new Map()));
    let a = m.get(name);
    if (!a) {
      a = p.mixer.clipAction(assets.clips.get(name)!);
      a.play();
      m.set(name, a);
    }
    return a;
  };
  const clipPose = (p: Player, d: number, up: number, i: number) => {
    const sit = act(p, "Sitting_Idle_Loop");
    const exit = act(p, "Sitting_Exit");
    const cheer = act(p, i % 2 ? "Yes" : "Jump_Loop");
    const ed = exit.getClip().duration;
    const k = d - up;
    const wSit = k < 0 ? 1 : 1 - clamp01(k / 0.25);
    const wExit = k < 0 ? 0 : k < ed * 0.8 ? 1 - wSit : 1 - clamp01((k - ed * 0.8) / 0.3);
    const wCheer = 1 - wSit - wExit;
    sit.time = (d + i * 0.7) % sit.getClip().duration;
    exit.time = clamp01(k / ed) * ed;
    cheer.time = Math.max(0, k - ed * 0.8) % cheer.getClip().duration;
    sit.setEffectiveWeight(wSit);
    exit.setEffectiveWeight(Math.max(0, wExit));
    cheer.setEffectiveWeight(Math.max(0, wCheer));
    p.mixer.update(0);
  };

  /* ---------------- The director ---------------- */
  const E = { release: R, pitch: flight.pitch, contact: C, impact: flight.impact ?? C + 1, rest: flight.end };
  const shots: Shot[] = [];
  let pAt = 0;
  const shot = (name: string, d0: number, d1: number, rate = 1) => {
    const len = (d1 - d0) / rate;
    shots.push({ name, p0: pAt, p1: pAt + len, d0, rate });
    pAt += len;
  };
  shot("bowler-mark", 0.4, 2.0);
  shot("batter-guard", 2.0, 3.35);
  shot("end-on", 3.35, R + 0.3);
  shot("end-on-tight", R + 0.3, C + 0.25);
  shot("ball-flight", C + 0.25, E.impact - 0.12);
  shot("net", E.impact - 0.12, E.impact + 1.25);
  shot("batter-finish", C + 0.45, C + 2.25);
  shot("dugout", C + 1.0, C + 2.5);
  shot("bowler-react", C + 1.6, C + 3.0);
  shot("replay", C - 0.42, C + 0.3, 0.22);
  shot("end", C + 3.0, C + 3.6);
  const totalMs = Math.round(pAt * 1000);
  const shotAt = (p: number) => shots.find((s) => p >= s.p0 && p < s.p1) ?? shots[shots.length - 1];

  const cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 900);
  const look = new THREE.Vector3();
  const lerp3 = (a: V3, b: V3, t: number) => new THREE.Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
  const headOf = (p: Player) => P(p).where("Head").applyMatrix4(p.root.matrixWorld);
  const rigs: Record<string, (d: number, k: number) => { pos: T.Vector3; at: T.Vector3; fov: number; focus: T.Vector3[]; keepNets?: boolean }> = {
    // A close front three-quarter of the bowler at his mark, ball in hand, a slow push in.
    "bowler-mark": (_d, k) => {
      const h = headOf(bowler);
      const pos = new THREE.Vector3(BOWLER_AT.x - 1.35 + k * 0.1, 1.62, BOWLER_AT.z + 2.7 - k * 0.3);
      return { pos, at: new THREE.Vector3(h.x - 0.02, h.y - 0.24, h.z), fov: 25, focus: [h] };
    },
    // The batter at guard from the off side, low, his head and hands in frame.
    "batter-guard": (_d, k) => {
      const h = headOf(batter);
      return { pos: new THREE.Vector3(BATTER_AT.x + 3.4 - k * 0.2, 1.15, BATTER_AT.z - 1.5), at: new THREE.Vector3(h.x - 0.05, h.y - 0.58, h.z), fov: 33, focus: [h] };
    },
    // The broadcast end-on camera, high behind the bowler, long lens on the batter.
    // Low enough to hold the bowler and the batter in one frame, off to the leg side of the stumps so the bowler does
    // not cover the batter; then a tighter lens from further across, past the bowler's follow-through.
    "end-on": () => ({ pos: new THREE.Vector3(-0.35, 4.3, -venue.halfZ - 5.4), at: new THREE.Vector3(0.15, 0.25, 0.5), fov: 19, focus: [new THREE.Vector3(BATTER_AT.x, 1, BATTER_AT.z), headOf(bowler)] }),
    "end-on-tight": (_d, k) => ({ pos: new THREE.Vector3(-2.9, 3.6, -venue.halfZ - 4.2), at: new THREE.Vector3(BATTER_AT.x + 0.4, 0.95 + k * 0.4, BATTER_AT.z - 0.5), fov: 6.4 - k * 0.6, focus: [new THREE.Vector3(BATTER_AT.x, 1, BATTER_AT.z)] }),
    // Behind and above the batter, panning up after the ball as it goes back over the bowler.
    "ball-flight": (d) => {
      const bp = flight.at(d - 0.05).p;
      const at = lerp3(v(0.6, 1.2, -6), bp, 0.9);
      return { pos: new THREE.Vector3(-1.6, 3.2, L + 6.4), at, fov: 28, focus: [new THREE.Vector3(bp.x, bp.y, bp.z)] };
    },
    // Low by long-off, looking up at the net as the ball goes into it, the fielder in the corner of the frame.
    net: (d, k) => {
      const f = fielders.find((x) => x.react === "chase")?.p ?? bowler;
      const fh = headOf(f);
      // Inside the box, low behind long-off: the fielder looking up in the foreground, the ball into the back net.
      const at = lerp3({ x: loftTarget.x + 0.2, y: loftTarget.y - 1.6, z: loftTarget.z + 1 }, { x: fh.x, y: fh.y + 0.5, z: fh.z }, smooth(0.5, 1, k) * 0.6);
      return { pos: new THREE.Vector3(fh.x + 2.7, 1.55, fh.z + 6.2), at, fov: 42, focus: [fh], keepNets: true };
    },
    // The batter's finish, close and low from the off side: the bat over his shoulder, his eyes on the ball.
    "batter-finish": (_d, k) => {
      const h = headOf(batter);
      // In front of him and low, from the bowler's side: his face up, watching it go, the bat over his shoulder.
      return { pos: new THREE.Vector3(BATTER_AT.x + 1.25, 0.7 + k * 0.06, BATTER_AT.z - 3.2 + k * 0.2), at: new THREE.Vector3(h.x + 0.05, h.y - 0.3, h.z), fov: 30, focus: [h] };
    },
    // The dugout from just outside the side net.
    dugout: (_d, k) => ({ pos: new THREE.Vector3(benchX + 1.55, 1.4, 3.2 + k * 0.3), at: new THREE.Vector3(benchX - 0.1, 1.1, 0.7), fov: 42, focus: [new THREE.Vector3(benchX, 1.2, 0.7)] }),
    // The bowler, turned to watch it go, hands on his head.
    "bowler-react": () => {
      const h = headOf(bowler);
      return { pos: new THREE.Vector3(h.x + 0.9, 1.55, h.z - 2.6), at: new THREE.Vector3(h.x, h.y - 0.3, h.z), fov: 28, focus: [h] };
    },
    // The replay: side on from point, low, on the bat meeting the ball.
    replay: (d, k) => {
      const bl = flight.at(C).p;
      const mz = (bl.z + BATTER_AT.z) / 2;
      return { pos: new THREE.Vector3(bl.x + 4.6 - k * 0.3, 0.8, mz + 0.1), at: new THREE.Vector3(bl.x - 0.3, 0.62 + smooth(C, C + 0.4, d) * 0.35, mz), fov: 27, focus: [new THREE.Vector3(bl.x, 0.8, bl.z)] };
    },
    end: () => ({ pos: new THREE.Vector3(-7, 6, L + 9), at: new THREE.Vector3(0, 1, 0), fov: 42, focus: [] }),
  };

  /* ---------------- Sound cues ---------------- */
  const cues: Cue[] = [];
  const atP = (d: number, name?: string) => {
    for (const s of shots) {
      if (name && s.name !== name) continue;
      const p = s.p0 + (d - s.d0) / s.rate;
      if (p >= s.p0 && p < s.p1) return Math.round(p * 1000);
    }
    return null;
  };
  const cue = (d: number, mk: (at: number) => Cue, only?: string) => {
    const at = atP(d, only);
    if (at != null) cues.push(mk(at));
  };
  for (const st of [R - 1.25, R - 1.0, R - 0.72, R - 0.3, R - 0.06]) cue(st, (at) => ({ at, k: "step", gain: 0.8 }));
  cue(R - 0.08, (at) => ({ at, k: "whoosh", gain: 0.6 }));
  cue(E.pitch, (at) => ({ at, k: "bounce", gain: 0.9 }));
  cue(C, (at) => ({ at, k: "crack", power: 1 }));
  cue(E.impact, (at) => ({ at, k: "net", gain: 1 }));
  cue(E.impact - 0.05, (at) => ({ at, k: "cheer", ms: 4200, gain: 1 }));
  cue(C + 1.2, (at) => ({ at, k: "claps", ms: 3200, gain: 0.8 }));
  cue(C + 1.5, (at) => ({ at, k: "dhol", ms: 3000 }));
  for (const s of shots.filter((x) => x.name === "replay")) {
    cues.push({ at: Math.round((s.p0 + (C - s.d0) / s.rate) * 1000), k: "crack", power: 0.9, slow: true });
    cues.push({ at: Math.round(s.p0 * 1000), k: "whoosh", gain: 0.5, ms: 500, low: true });
  }

  /* ---------------- Drawing ---------------- */
  const c2 = out.getContext("2d")!;
  const sixAt = (shots.find((s) => s.name === "net")!.p0 + 0.15) as number;
  const draw = (ms: number, view?: QAView) => {
    const p = ms / 1000;
    const s = shotAt(p);
    const k = clamp01((p - s.p0) / (s.p1 - s.p0));
    const d = s.d0 + (p - s.p0) * s.rate;
    // A slow replay has a slow shutter's streak, a short one.
    shutter = s.rate < 1 ? (1 / 60) * s.rate : 1 / 60;
    set(d);
    const far = s.name === "ball-flight" || s.name === "net";
    halo.visible = far && d > C;
    if (halo.visible) {
      halo.position.copy(ballMesh.position);
      halo.scale.setScalar(0.16 + ballMesh.position.distanceTo(cam.position) * 0.012);
    }
    let rig = rigs[s.name](d, k);
    if (view) {
      const who = view.player === "batter" ? batter : view.player === "bowler" ? bowler : view.player === "keeper" ? keeper : view.player === "runner" ? runner : fielders[0].p;
      const at = P(who).where(view.bone).applyMatrix4(who.root.matrixWorld);
      rig = { pos: at.clone().add(new THREE.Vector3(view.from.x, view.from.y, view.from.z)), at, fov: view.fov, focus: [at] };
    }
    cam.position.copy(rig.pos);
    look.copy(rig.at);
    cam.lookAt(look);
    cam.fov = rig.fov;
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    world.clear(cam.position, rig.focus.length ? rig.focus : [look], { nets: !rig.keepNets });
    renderer.render(scene, cam);
    c2.drawImage(gl, 0, 0);
    // Graphics: the bug always, the strip once the bowler is on his way, the introductions on their shots.
    const replay = s.name === "replay" ? clamp01((p - s.p0) / 0.3) * (1 - clamp01((p - s.p1 + 0.3) / 0.3)) : 0;
    drawBug(c2, W, { title: inp.title, match: inp.match, replay, alpha: 1 });
    if (s.name === "bowler-mark") drawIntro(c2, W, H, { name: b.bowler, team: inp.bowling.name, color: inp.bowling.color, line: `${b.before.bowler.wickets}-${b.before.bowler.runs} (${b.before.bowler.overs})` }, p - s.p0, s.p1 - s.p0, H - 690);
    if (s.name === "batter-guard") drawIntro(c2, W, H, { name: b.striker, team: inp.batting.name, color: inp.batting.color, line: `${b.before.striker.runs} (${b.before.striker.balls})${b.before.freeHit ? "  ·  FREE HIT" : ""}` }, p - s.p0, s.p1 - s.p0, H - 690);
    const stripShow = s.name === "bowler-mark" || s.name === "batter-guard" ? 0 : s.name === "end" ? 1 : 1;
    const enter = shots.find((x) => x.name === "end-on")!.p0;
    drawStrip(c2, W, H, { before: b.before, after: b.after }, p, b.runs >= 6 ? { kind: "six", at: sixAt } : b.runs === 4 ? { kind: "four", at: sixAt } : null, { show: stripShow * clamp01((p - enter) / 0.45) });
    drawDisclosure(c2, W, H);
  };

  return {
    totalMs,
    draw,
    cues,
    shots,
    events: E,
    qa: (ms: number) => {
      const p = ms / 1000;
      const s = shotAt(p);
      set(s.d0 + (p - s.p0) * s.rate);
      return lastQA;
    },
    dispose: () => {
      for (const p of players) p.dispose();
      bat.dispose();
      bat2.dispose();
      world.dispose();
      renderer.dispose();
    },
  };
}
