/**
 * The venue: a box cricket turf as Indian turfs are built (artificial grass, a pitch mat, nets on poles all round
 * and over the top, floodlight masts with LED heads), and the town around it, so every camera has something true
 * behind the players. Deterministic: the same venue name always builds the same place.
 *
 * Coordinates: metres, y up; the pitch runs along z, the bowler's end at z = -pitch/2, the striker's at +pitch/2.
 *
 * What the scorecard does not say (the turf's real layout, its sponsors, its surroundings) is made up here and is
 * never said as fact; the boards carry only TapTurf's own name, the venue's and the tournament's.
 */
import type * as T from "three";

import type { Light } from "./light";

type Three = typeof import("three");

export type Venue = { halfX: number; halfZ: number; pitch: number; netH: number; name: string; league: string };
export type Quality = "high" | "medium" | "low";

export type Stumps = { group: T.Group; stumps: T.Mesh[]; bails: T.Mesh[] };

export type World = {
  venue: Venue;
  root: T.Group;
  key: T.DirectionalLight;
  stumps: { bowler: Stumps; striker: Stumps };
  /** Fades whatever stands between the camera and what it looks at (poles, masts, the near nets). Pure in time. */
  clear: (cam: T.Vector3, focus: T.Vector3[], o?: { nets?: boolean }) => void;
  /** The net gives where the ball hits it (a damped bulge), from `at` seconds. */
  netHit: (p: T.Vector3, at: number, strength: number) => void;
  /** Net motion at a time (seconds). */
  frame: (t: number) => void;
  /** The crowd's mood at a time: 0 still, 1 on its feet. */
  crowd: (t: number, mood: (t: number) => number) => void;
  dispose: () => void;
};

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const strHash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

export function canvasTex(THREE: Three, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, o: { repeat?: [number, number]; srgb?: boolean; aniso?: number } = {}): T.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = o.aniso ?? 8;
  if (o.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(o.repeat[0], o.repeat[1]);
  }
  return t;
}

/** A tiling normal map from a height field drawn by `height` (0..1 per pixel). */
function normalTex(THREE: Three, n: number, height: (x: number, y: number) => number, strength: number, repeat: [number, number]): T.CanvasTexture {
  const hgt = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) hgt[y * n + x] = height(x, y);
  return canvasTex(
    THREE,
    n,
    n,
    (c) => {
      const img = c.createImageData(n, n);
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const at = (xx: number, yy: number) => hgt[((yy + n) % n) * n + ((xx + n) % n)];
          const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
          const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
          const l = Math.hypot(dx, dy, 1);
          const i = (y * n + x) * 4;
          img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
          img.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
          img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
          img.data[i + 3] = 255;
        }
      c.putImageData(img, 0, 0);
    },
    { repeat, srgb: false },
  );
}

/** Smooth value noise, tiling with period p. */
function noise2(x: number, y: number, p: number, seed: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const h = (a: number, b: number) => hash((((a % p) + p) % p) * 57.3 + (((b % p) + p) % p) * 913.7 + seed);
  const s = (t: number) => t * t * (3 - 2 * t);
  const a = h(xi, yi);
  const b = h(xi + 1, yi);
  const c2 = h(xi, yi + 1);
  const d = h(xi + 1, yi + 1);
  return a + (b - a) * s(xf) + (c2 - a) * s(yf) + (a - b - c2 + d) * s(xf) * s(yf);
}

export function boxVenue(name: string, league: string): Venue {
  return { halfX: 11, halfZ: 17, pitch: 18, netH: 9, name, league };
}

export async function buildWorld(THREE: Three, scene: T.Scene, v: Venue, light: Light, q: Quality, colors: { a: string; b: string }): Promise<World> {
  const root = new THREE.Group();
  scene.add(root);
  const disposables: { dispose: () => void }[] = [];
  const keep = <X extends { dispose: () => void }>(x: X) => (disposables.push(x), x);
  const L = v.pitch / 2;
  const seed = strHash(v.name) * 1000;
  const night = light.floods > 0.5;
  const texScale = q === "high" ? 1 : q === "medium" ? 0.75 : 0.5;

  /* ---------------- Sky ---------------- */
  const sunDir = new THREE.Vector3(
    Math.sin((light.sun.azimuth * Math.PI) / 180) * Math.cos((light.sun.elevation * Math.PI) / 180),
    Math.sin((light.sun.elevation * Math.PI) / 180),
    -Math.cos((light.sun.azimuth * Math.PI) / 180) * Math.cos((light.sun.elevation * Math.PI) / 180),
  ).normalize();
  const skyMat = keep(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(light.sky.top) },
        horizon: { value: new THREE.Color(light.sky.horizon) },
        glow: { value: new THREE.Color(light.sky.glow) },
        sun: { value: sunDir.clone() },
        stars: { value: light.sky.stars },
        day: { value: night ? 0 : 1 },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
      fragmentShader: `
        uniform vec3 top; uniform vec3 horizon; uniform vec3 glow; uniform vec3 sun; uniform float stars; uniform float day;
        varying vec3 vDir;
        float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float e = max(d.y, 0.0);
          vec3 col = mix(horizon, top, pow(e, 0.45));
          float s = max(dot(d, normalize(sun)), 0.0);
          col += glow * (pow(s, 6.0) * 0.55 + pow(s, 64.0) * 0.6) * (0.35 + 0.65 * day);
          col += vec3(1.0, 0.96, 0.85) * pow(s, 900.0) * 3.0 * day;
          if (stars > 0.0) {
            vec3 g = floor(d * 420.0);
            float r = h(g);
            float tw = step(0.9965, r) * smoothstep(0.08, 0.35, d.y);
            col += vec3(0.85, 0.9, 1.0) * tw * stars * (0.35 + 0.65 * h(g + 3.1));
          }
          // A little haze sits on the horizon.
          col = mix(col, horizon, smoothstep(0.12, 0.0, d.y) * 0.6);
          if (d.y < 0.0) col = mix(horizon * 0.55, horizon * 0.25, clamp(-d.y * 4.0, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(420, 48, 24)), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  root.add(sky);
  scene.fog = new THREE.FogExp2(light.fog.color, light.fog.density);

  /* ---------------- Light ---------------- */
  const hemi = new THREE.HemisphereLight(light.hemi.sky, light.hemi.ground, light.hemi.intensity);
  root.add(hemi);
  const key = new THREE.DirectionalLight(light.sun.color, light.sun.intensity);
  key.position.copy(sunDir).multiplyScalar(60);
  key.target.position.set(0, 0, 2);
  key.castShadow = true;
  const sm = q === "high" ? 2048 : q === "medium" ? 1536 : 1024;
  key.shadow.mapSize.set(sm, sm);
  const sc = key.shadow.camera;
  sc.left = -19;
  sc.right = 19;
  sc.top = 22;
  sc.bottom = -22;
  sc.near = 1;
  sc.far = 140;
  key.shadow.bias = -0.00025;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3;
  root.add(key, key.target);

  /* ---------------- The turf ---------------- */
  const ppm = Math.round(46 * texScale); // texture pixels per metre
  const fw = Math.round(v.halfX * 2 * ppm);
  const fh = Math.round(v.halfZ * 2 * ppm);
  const turfTex = canvasTex(THREE, fw, fh, (c) => {
    const img = c.createImageData(fw, fh);
    for (let y = 0; y < fh; y++)
      for (let x = 0; x < fw; x++) {
        const mx = x / ppm;
        const mz = y / ppm;
        const n1 = noise2(mx * 0.35, mz * 0.35, 1e6, seed);
        const n2 = noise2(mx * 2.1, mz * 2.1, 1e6, seed + 9);
        const n3 = hash(x * 0.913 + y * 7.17 + seed);
        // Rolls of artificial grass are laid lengthwise, 4 m wide: a faint change of shade at each seam.
        const roll = Math.floor(mx / 4);
        const rollTint = (hash(roll + seed) - 0.5) * 0.05;
        const seam = Math.abs((mx % 4) - 0) < 0.03 ? -0.06 : 0;
        // Worn ground: the creases, where the bowler lands, and the middle of the pitch, where the rubber crumb shows.
        const zc = mz - v.halfZ;
        const xc = mx - v.halfX;
        const wear = Math.max(
          Math.exp(-((zc - (L - 1.22)) ** 2) / 0.5 - (xc * xc) / 2.2),
          Math.exp(-((zc + (L - 1.22)) ** 2) / 0.7 - (xc * xc) / 1.6),
          Math.exp(-((zc - (L + 1.2)) ** 2) / 1.2 - (xc * xc) / 3.5) * 0.7,
        );
        const shade = 0.92 + (n1 - 0.5) * 0.12 + (n2 - 0.5) * 0.08 + (n3 - 0.5) * 0.1 + rollTint + seam;
        let r = 54 * shade;
        let g = 118 * shade;
        let b = 44 * shade;
        const w = Math.min(1, wear * (0.65 + n2 * 0.5));
        // Worn turf goes paler and yellower, with black rubber specks.
        r = r + (150 - r) * w * 0.45;
        g = g + (146 - g) * w * 0.4;
        b = b + (92 - b) * w * 0.4;
        if (n3 > 1 - w * 0.25) {
          r *= 0.35;
          g *= 0.35;
          b *= 0.35;
        }
        const i = (y * fw + x) * 4;
        img.data[i] = r;
        img.data[i + 1] = g;
        img.data[i + 2] = b;
        img.data[i + 3] = 255;
      }
    c.putImageData(img, 0, 0);
    const X = (m: number) => (m + v.halfX) * ppm;
    const Z = (m: number) => (m + v.halfZ) * ppm;
    // The football lines of a multisports turf, faded, under the cricket mat.
    c.strokeStyle = "rgba(235,240,225,0.38)";
    c.lineWidth = Math.max(2, 0.08 * ppm);
    c.strokeRect(X(-v.halfX + 0.6), Z(-v.halfZ + 0.6), (v.halfX * 2 - 1.2) * ppm, (v.halfZ * 2 - 1.2) * ppm);
    c.beginPath();
    c.moveTo(X(-v.halfX + 0.6), Z(0));
    c.lineTo(X(-1.7), Z(0));
    c.moveTo(X(1.7), Z(0));
    c.lineTo(X(v.halfX - 0.6), Z(0));
    c.stroke();
    for (const s of [-1, 1]) {
      c.strokeRect(X(-4.5), s < 0 ? Z(-v.halfZ + 0.6) : Z(v.halfZ - 0.6 - 4), 9 * ppm, 4 * ppm);
      c.beginPath();
      c.arc(X(0), Z(0), 3 * ppm, s < 0 ? Math.PI * 0.62 : -Math.PI * 0.38, s < 0 ? Math.PI * 1.38 : Math.PI * 0.38);
      c.stroke();
    }
  });
  turfTex.anisotropy = 16;
  const grassN = normalTex(
    THREE,
    256,
    (x, y) => {
      // Tufts of fibres: a fine noise and short blades.
      const a = noise2(x / 6, y / 6, 256 / 6, 3) * 0.6 + noise2(x / 2, y / 2, 128, 5) * 0.4;
      return a;
    },
    3.2,
    [v.halfX * 2 * 3, v.halfZ * 2 * 3],
  );
  const turfMat = keep(new THREE.MeshStandardMaterial({ map: turfTex, normalMap: grassN, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.92, metalness: 0 }));
  const turf = new THREE.Mesh(keep(new THREE.PlaneGeometry(v.halfX * 2, v.halfZ * 2)), turfMat);
  turf.rotation.x = -Math.PI / 2;
  turf.receiveShadow = true;
  root.add(turf);

  // The pitch mat: a strip of shorter, paler synthetic grass, stitched at its edges, its creases painted on.
  const pw = 2.8;
  const plen = v.pitch + 4.4;
  const ppx = Math.round(120 * texScale);
  const pitchTex = canvasTex(THREE, Math.round(pw * ppx), Math.round(plen * ppx), (c) => {
    const w = Math.round(pw * ppx);
    const h = Math.round(plen * ppx);
    const img = c.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const mx = x / ppx - pw / 2;
        const mz = y / ppx - plen / 2;
        const n = noise2(x / 9, y / 9, 1e6, seed + 4) * 0.5 + noise2(x / 2.5, y / 2.5, 1e6, seed + 7) * 0.3 + hash(x * 3.1 + y * 0.7) * 0.2;
        // Scuffs where batters stand and bowlers land; a darker line down the middle where the ball pitches.
        const scuff = Math.max(Math.exp(-((mz - (L - 1.3)) ** 2) / 0.35 - (mx * mx) / 0.5), Math.exp(-((mz + (L - 1.4)) ** 2) / 0.4 - ((mx + 0.25) ** 2) / 0.3), Math.exp(-((mz - 2) ** 2) / 9 - (mx * mx) / 0.2) * 0.4);
        const s = 0.9 + (n - 0.5) * 0.22;
        let r = 92 * s;
        let g = 136 * s;
        let b = 70 * s;
        r += (172 - r) * scuff * 0.5;
        g += (160 - g) * scuff * 0.45;
        b += (110 - b) * scuff * 0.45;
        const edge = Math.abs(Math.abs(mx) - pw / 2) < 0.03 ? 0.75 : 1;
        const i = (y * w + x) * 4;
        img.data[i] = r * edge;
        img.data[i + 1] = g * edge;
        img.data[i + 2] = b * edge;
        img.data[i + 3] = 255;
      }
    c.putImageData(img, 0, 0);
    const X = (m: number) => (m + pw / 2) * ppx;
    const Z = (m: number) => (m + plen / 2) * ppx;
    c.fillStyle = "rgba(250,250,244,0.93)";
    const line = 0.05 * ppx;
    for (const s of [-1, 1]) {
      const stumpsZ = s * L;
      const popping = s * (L - 1.22);
      c.fillRect(X(-1.32), Z(stumpsZ) - line / 2, 2.64 * ppx, line); // bowling crease
      c.fillRect(X(-pw / 2 + 0.02), Z(popping) - line / 2, (pw - 0.04) * ppx, line); // popping crease
      for (const sx of [-1.32, 1.32]) {
        // return creases, from the popping crease back past the stumps
        const z0 = Math.min(Z(popping), Z(stumpsZ + s * 1.2));
        const z1 = Math.max(Z(popping), Z(stumpsZ + s * 1.2));
        c.fillRect(X(sx) - line / 2, z0, line, z1 - z0);
      }
    }
    // Scuff marks over the paint where feet have dragged across it.
    c.globalCompositeOperation = "multiply";
    for (let i = 0; i < 40; i++) {
      const z = (i % 2 ? 1 : -1) * (L - 1.22 + (hash(i + seed) - 0.5) * 0.5);
      c.fillStyle = `rgba(170,160,120,${0.25 + hash(i * 3) * 0.3})`;
      c.beginPath();
      c.ellipse(X((hash(i * 7) - 0.5) * 1.2), Z(z), 0.04 * ppx + hash(i) * 0.06 * ppx, 0.02 * ppx, hash(i * 5) * 3, 0, Math.PI * 2);
      c.fill();
    }
  });
  pitchTex.anisotropy = 16;
  const pitchN = normalTex(THREE, 128, (x, y) => noise2(x / 1.5, y / 1.5, 128 / 1.5, 11), 2.0, [pw * 6, plen * 6]);
  const pitch = new THREE.Mesh(keep(new THREE.PlaneGeometry(pw, plen)), keep(new THREE.MeshStandardMaterial({ map: pitchTex, normalMap: pitchN, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.9 })));
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.y = 0.004;
  pitch.receiveShadow = true;
  root.add(pitch);

  /* ---------------- Stumps ---------------- */
  const stumpMat = keep(new THREE.MeshStandardMaterial({ color: "#f3efe4", roughness: 0.45 }));
  const stumpTopMat = keep(new THREE.MeshStandardMaterial({ color: "#d9d2c0", roughness: 0.5 }));
  const stumpGeo = keep(new THREE.CylinderGeometry(0.019, 0.019, 0.71, 16));
  const spikeGeo = keep(new THREE.ConeGeometry(0.019, 0.06, 12));
  const bailGeo = keep(new THREE.CapsuleGeometry(0.009, 0.09, 4, 8));
  const makeStumps = (z: number): Stumps => {
    const group = new THREE.Group();
    const stumps: T.Mesh[] = [];
    for (const x of [-0.1143 + 0.019, 0, 0.1143 - 0.019]) {
      const s = new THREE.Mesh(stumpGeo, stumpMat);
      s.position.set(x, 0.355, 0);
      s.castShadow = true;
      const top = new THREE.Mesh(spikeGeo, stumpTopMat);
      top.position.y = 0.37;
      top.scale.y = 0.4;
      s.add(top);
      stumps.push(s);
      group.add(s);
    }
    const bails: T.Mesh[] = [];
    for (const x of [-0.05, 0.05]) {
      const b = new THREE.Mesh(bailGeo, stumpMat);
      b.rotation.z = Math.PI / 2;
      b.position.set(x, 0.722, 0);
      b.castShadow = true;
      bails.push(b);
      group.add(b);
    }
    group.position.z = z;
    root.add(group);
    return { group, stumps, bails };
  };
  const stumps = { bowler: makeStumps(-L), striker: makeStumps(L) };

  /* ---------------- Boards along the foot of the nets ---------------- */
  const boardWords = ["TAPTURF", v.name.toUpperCase(), v.league.toUpperCase(), "TAPTURF REPLAY"];
  const boardTex = (word: string, i: number) =>
    canvasTex(THREE, 1024, 128, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, "#0b1530");
      g.addColorStop(1, "#071022");
      c.fillStyle = g;
      c.fillRect(0, 0, 1024, 128);
      c.fillStyle = i % 2 ? colors.a : "#c6f432";
      c.fillRect(0, 112, 1024, 16);
      c.font = "800 62px system-ui, -apple-system, Segoe UI, sans-serif";
      c.fillStyle = "#f4f7fb";
      c.textAlign = "center";
      c.textBaseline = "middle";
      let size = 62;
      while (c.measureText(word).width > 940 && size > 28) {
        size -= 4;
        c.font = `800 ${size}px system-ui, -apple-system, Segoe UI, sans-serif`;
      }
      c.fillText(word, 512, 58);
    });
  const boardMats = boardWords.map((w, i) => keep(new THREE.MeshStandardMaterial({ map: boardTex(w, i), roughness: 0.6, emissive: "#ffffff", emissiveIntensity: night ? 0.08 : 0, emissiveMap: null })));
  const boardGeo = keep(new THREE.BoxGeometry(5.4, 0.9, 0.06));
  let bi = 0;
  const boardAlong = (axis: "x" | "z", fixed: number, from: number, to: number, face: number) => {
    for (let p = from + 2.75; p <= to - 2.6; p += 5.6) {
      const m = new THREE.Mesh(boardGeo, boardMats[bi++ % boardMats.length]);
      if (axis === "x") {
        m.position.set(p, 0.45, fixed);
        m.rotation.y = face > 0 ? 0 : Math.PI;
      } else {
        m.position.set(fixed, 0.45, p);
        m.rotation.y = face > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
    }
  };
  boardAlong("z", -v.halfX + 0.05, -v.halfZ, v.halfZ, 1);
  boardAlong("z", v.halfX - 0.05, -v.halfZ, v.halfZ, -1);
  boardAlong("x", -v.halfZ + 0.05, -v.halfX, v.halfX, 1);
  boardAlong("x", v.halfZ - 0.05, -v.halfX, v.halfX, -1);

  /* ---------------- Nets and poles ---------------- */
  const cell = 0.05; // knot to knot, metres
  const netTex = canvasTex(
    THREE,
    256,
    256,
    (c) => {
      c.clearRect(0, 0, 256, 256);
      c.strokeStyle = "rgba(20,26,22,0.95)";
      c.lineWidth = 2.2;
      const n = 8;
      const s = 256 / n;
      for (let i = -n; i <= 2 * n; i++) {
        c.beginPath();
        c.moveTo(i * s, 0);
        c.lineTo(i * s + 256, 256);
        c.stroke();
        c.beginPath();
        c.moveTo(i * s, 256);
        c.lineTo(i * s + 256, 0);
        c.stroke();
      }
      c.fillStyle = "rgba(14,18,15,1)";
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) c.fillRect(i * s - 1.6, j * s - 1.6, 3.2, 3.2);
    },
    { srgb: true, aniso: 8 },
  );
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  type Panel = { mesh: T.Mesh; base: Float32Array; normal: T.Vector3; center: T.Vector3; w: number; h: number; mat: T.MeshStandardMaterial; hits: { p: T.Vector3; at: number; s: number }[]; axis: "x" | "z" | "roof" };
  const panels: Panel[] = [];
  const netMatBase = { map: netTex, alphaMap: null, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.8, color: "#ffffff" } as const;
  const addPanel = (w: number, h: number, pos: T.Vector3, rotY: number, axis: Panel["axis"], segW: number, segH: number) => {
    const geo = keep(new THREE.PlaneGeometry(w, h, segW, segH));
    const tex = netTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(w / (cell * 8), h / (cell * 8));
    keep(tex);
    const mat = keep(new THREE.MeshStandardMaterial({ ...netMatBase, map: tex }));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    if (axis === "roof") mesh.rotation.x = -Math.PI / 2;
    else mesh.rotation.y = rotY;
    mesh.renderOrder = 2;
    root.add(mesh);
    const normal = axis === "roof" ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY));
    // The net hangs a little between poles.
    const pa = geo.attributes.position.array as Float32Array;
    for (let i = 0; i < pa.length; i += 3) {
      const u = pa[i] / (w / 2);
      const vv = axis === "roof" ? pa[i + 1] / (h / 2) : (pa[i + 1] + h / 2) / h;
      pa[i + 2] += axis === "roof" ? -(1 - u * u) * (1 - vv * vv) * 0.45 : (1 - u * u) * Math.sin(vv * Math.PI) * 0.06;
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
    panels.push({ mesh, base: Float32Array.from(pa), normal, center: pos.clone(), w, h, mat, hits: [], axis });
  };
  const span = 5.6;
  const sideSpans = Math.round((v.halfZ * 2) / span);
  const endSpans = Math.round((v.halfX * 2) / span);
  const poleXs: { x: number; z: number }[] = [];
  for (let i = 0; i < sideSpans; i++) {
    const len = (v.halfZ * 2) / sideSpans;
    const z = -v.halfZ + len * (i + 0.5);
    addPanel(len, v.netH, new THREE.Vector3(-v.halfX, v.netH / 2, z), Math.PI / 2, "z", 14, 18);
    addPanel(len, v.netH, new THREE.Vector3(v.halfX, v.netH / 2, z), -Math.PI / 2, "z", 14, 18);
  }
  for (let i = 0; i < endSpans; i++) {
    const len = (v.halfX * 2) / endSpans;
    const x = -v.halfX + len * (i + 0.5);
    addPanel(len, v.netH, new THREE.Vector3(x, v.netH / 2, -v.halfZ), 0, "x", 14, 18);
    addPanel(len, v.netH, new THREE.Vector3(x, v.netH / 2, v.halfZ), Math.PI, "x", 14, 18);
  }
  addPanel(v.halfX * 2, v.halfZ * 2, new THREE.Vector3(0, v.netH, 0), 0, "roof", 22, 34);
  for (let i = 0; i <= sideSpans; i++) {
    const z = -v.halfZ + ((v.halfZ * 2) / sideSpans) * i;
    poleXs.push({ x: -v.halfX, z }, { x: v.halfX, z });
  }
  for (let i = 1; i < endSpans; i++) {
    const x = -v.halfX + ((v.halfX * 2) / endSpans) * i;
    poleXs.push({ x, z: -v.halfZ }, { x, z: v.halfZ });
  }
  const poleGeo = keep(new THREE.CylinderGeometry(0.055, 0.065, v.netH + 0.4, 14));
  type Blocker = { mesh: T.Object3D; mats: T.Material[]; x: number; z: number; r: number; h: number };
  const blockers: Blocker[] = [];
  for (const p of poleXs) {
    const mat = keep(new THREE.MeshStandardMaterial({ color: "#2b3035", roughness: 0.42, metalness: 0.75, transparent: true }));
    const m = new THREE.Mesh(poleGeo, mat);
    m.position.set(p.x, (v.netH + 0.4) / 2, p.z);
    m.castShadow = true;
    root.add(m);
    blockers.push({ mesh: m, mats: [mat], x: p.x, z: p.z, r: 0.07, h: v.netH + 0.4 });
  }
  // The pipe along the top of the nets.
  const railMat = keep(new THREE.MeshStandardMaterial({ color: "#2b3035", roughness: 0.42, metalness: 0.75 }));
  for (const [len, pos, rot] of [
    [v.halfZ * 2, new THREE.Vector3(-v.halfX, v.netH, 0), 0],
    [v.halfZ * 2, new THREE.Vector3(v.halfX, v.netH, 0), 0],
    [v.halfX * 2, new THREE.Vector3(0, v.netH, -v.halfZ), Math.PI / 2],
    [v.halfX * 2, new THREE.Vector3(0, v.netH, v.halfZ), Math.PI / 2],
  ] as const) {
    const r = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.04, 0.04, len, 10)), railMat);
    r.rotation.x = Math.PI / 2;
    r.rotation.y = rot;
    r.position.copy(pos);
    root.add(r);
  }

  /* ---------------- Floodlight masts ---------------- */
  const ledTex = canvasTex(THREE, 256, 160, (c) => {
    c.fillStyle = "#0b0d10";
    c.fillRect(0, 0, 256, 160);
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 8; x++) {
        const cx = 16 + x * 32;
        const cy = 16 + y * 32;
        const g = c.createRadialGradient(cx, cy, 1, cx, cy, 12);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.5, "#eef4ff");
        g.addColorStop(1, "#2a3038");
        c.fillStyle = g;
        c.beginPath();
        c.arc(cx, cy, 11, 0, Math.PI * 2);
        c.fill();
      }
  });
  const ledMat = keep(new THREE.MeshStandardMaterial({ color: "#20252b", map: ledTex, emissive: "#ffffff", emissiveMap: ledTex, emissiveIntensity: light.floods * 5.5, roughness: 0.5, metalness: 0.4 }));
  const housingMat = keep(new THREE.MeshStandardMaterial({ color: "#3a4048", roughness: 0.5, metalness: 0.7 }));
  const mastMat = keep(new THREE.MeshStandardMaterial({ color: "#59606a", roughness: 0.55, metalness: 0.6 }));
  const masts = [
    { x: -v.halfX - 3.2, z: -v.halfZ + 4 },
    { x: v.halfX + 3.2, z: -v.halfZ + 4 },
    { x: -v.halfX - 3.2, z: v.halfZ - 4 },
    { x: v.halfX + 3.2, z: v.halfZ - 4 },
  ];
  const mastH = 15.5;
  const floodLights: T.SpotLight[] = [];
  for (const [mi, m] of masts.entries()) {
    const g = new THREE.Group();
    g.position.set(m.x, 0, m.z);
    const pole = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.16, 0.28, mastH, 12)), mastMat);
    pole.position.y = mastH / 2;
    pole.castShadow = true;
    g.add(pole);
    // The head: a frame of LED panels tilted at the middle of the turf.
    const head = new THREE.Group();
    head.position.y = mastH + 0.2;
    head.lookAt(new THREE.Vector3(-m.x * 0.6, -mastH * 0.9, -m.z * 0.6).add(new THREE.Vector3(m.x, 0, m.z)));
    for (let r = 0; r < 2; r++)
      for (let c2 = 0; c2 < 3; c2++) {
        const panel = new THREE.Group();
        const box = new THREE.Mesh(keep(new THREE.BoxGeometry(0.95, 0.62, 0.14)), housingMat);
        const face = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.88, 0.55)), ledMat);
        face.position.z = 0.072;
        panel.add(box, face);
        panel.position.set((c2 - 1) * 1.0, (r - 0.5) * 0.68, 0);
        head.add(panel);
      }
    g.add(head);
    root.add(g);
    blockers.push({ mesh: g, mats: [mastMat, housingMat], x: m.x, z: m.z, r: 0.3, h: mastH + 1 });
    if (light.floods > 0.2 && mi > 0) {
      // Three masts light without shadows; the fourth is the key (the directional light above).
      const s = new THREE.SpotLight("#f2f5ff", 210 * light.floods, 70, 0.75, 0.6, 1.6);
      s.position.set(m.x, mastH, m.z);
      s.target.position.set(0, 0, 0);
      root.add(s, s.target);
      floodLights.push(s);
    }
  }
  // The masts share their material: fading one fades them all, so fade by the nearest only through `clear` below.

  /* ---------------- Outside the box ---------------- */
  const outer = 60;
  const pavingTex = canvasTex(
    THREE,
    256,
    256,
    (c) => {
      c.fillStyle = "#7c7a74";
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) {
        c.fillStyle = `rgba(${40 + hash(i) * 60},${40 + hash(i * 2) * 60},${38 + hash(i * 3) * 50},${0.1 + hash(i * 5) * 0.2})`;
        c.fillRect(hash(i * 7) * 256, hash(i * 11) * 256, 2 + hash(i * 13) * 3, 2 + hash(i * 17) * 3);
      }
      c.strokeStyle = "rgba(40,40,40,0.35)";
      c.lineWidth = 2;
      c.strokeRect(0, 0, 256, 256);
    },
    { repeat: [outer / 2, outer / 2] },
  );
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(outer * 2, outer * 2)), keep(new THREE.MeshStandardMaterial({ map: pavingTex, roughness: 0.95 })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  root.add(ground);
  const far = new THREE.Mesh(keep(new THREE.CircleGeometry(400, 48)), keep(new THREE.MeshStandardMaterial({ color: night ? "#1b2416" : "#4f5a33", roughness: 1 })));
  far.rotation.x = -Math.PI / 2;
  far.position.y = -0.05;
  root.add(far);

  // The compound wall, painted, with the club's lime band.
  const wallMat = keep(new THREE.MeshStandardMaterial({ color: "#d9d2c3", roughness: 0.9 }));
  const bandMat = keep(new THREE.MeshStandardMaterial({ color: "#8fbf2a", roughness: 0.8 }));
  const wallD = { x: v.halfX + 9, z: v.halfZ + 9 };
  for (const [w, x, z, ry] of [
    [wallD.z * 2, -wallD.x, 0, Math.PI / 2],
    [wallD.z * 2, wallD.x, 0, Math.PI / 2],
    [wallD.x * 2, 0, -wallD.z, 0],
    [wallD.x * 2, 0, wallD.z, 0],
  ] as const) {
    const wall = new THREE.Mesh(keep(new THREE.BoxGeometry(w, 2.4, 0.25)), wallMat);
    wall.position.set(x, 1.2, z);
    wall.rotation.y = ry;
    wall.castShadow = true;
    wall.receiveShadow = true;
    root.add(wall);
    const band = new THREE.Mesh(keep(new THREE.BoxGeometry(w, 0.18, 0.27)), bandMat);
    band.position.set(x, 2.1, z);
    band.rotation.y = ry;
    root.add(band);
  }

  // Dugouts: a roofed bench on each side, each team's kit bags, bottles and spare bats.
  const woodMat = keep(new THREE.MeshStandardMaterial({ color: "#8a6440", roughness: 0.75 }));
  const metalMat = keep(new THREE.MeshStandardMaterial({ color: "#9aa3ad", roughness: 0.4, metalness: 0.8 }));
  const roofMat = keep(new THREE.MeshStandardMaterial({ color: "#1d2a44", roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }));
  const bottleMat = keep(new THREE.MeshPhysicalMaterial({ color: "#5fa8e8", roughness: 0.15, transmission: 0.0, transparent: true, opacity: 0.75 }));
  const capMat = keep(new THREE.MeshStandardMaterial({ color: "#1b4fb8", roughness: 0.5 }));
  const willowMat = keep(new THREE.MeshStandardMaterial({ color: "#e4cf9f", roughness: 0.55 }));
  const gripMat = keep(new THREE.MeshStandardMaterial({ color: "#20242b", roughness: 0.8 }));
  const bagMats = [keep(new THREE.MeshStandardMaterial({ color: colors.a, roughness: 0.7 })), keep(new THREE.MeshStandardMaterial({ color: colors.b, roughness: 0.7 }))];
  const { RoundedBoxGeometry } = await import("three/examples/jsm/geometries/RoundedBoxGeometry.js");
  const bagGeo = keep(new RoundedBoxGeometry(0.9, 0.32, 0.34, 4, 0.08));
  const bottleGeo = keep(new THREE.CylinderGeometry(0.038, 0.038, 0.24, 16));
  const benchSpots: T.Vector3[] = [];
  for (const [side, sx] of [
    [0, -1],
    [1, 1],
  ] as const) {
    const g = new THREE.Group();
    g.position.set(sx * (v.halfX + 2.4), 0, 2 - side * 4);
    g.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    const seat = new THREE.Mesh(keep(new THREE.BoxGeometry(4.2, 0.06, 0.42)), woodMat);
    seat.position.y = 0.46;
    const back = new THREE.Mesh(keep(new THREE.BoxGeometry(4.2, 0.36, 0.05)), woodMat);
    back.position.set(0, 0.78, -0.22);
    g.add(seat, back);
    for (const x of [-1.9, 0, 1.9]) {
      const leg = new THREE.Mesh(keep(new THREE.BoxGeometry(0.05, 0.46, 0.4)), metalMat);
      leg.position.set(x, 0.23, 0);
      g.add(leg);
    }
    const roof = new THREE.Mesh(keep(new THREE.BoxGeometry(5, 0.05, 1.8)), roofMat);
    roof.position.set(0, 2.45, -0.1);
    roof.rotation.x = -0.12;
    g.add(roof);
    for (const x of [-2.3, 2.3])
      for (const z of [-0.85, 0.75]) {
        const p = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.04, 0.04, 2.45, 8)), metalMat);
        p.position.set(x, 1.22, z);
        g.add(p);
      }
    for (let i = 0; i < 3; i++) {
      const bag = new THREE.Mesh(bagGeo, bagMats[side]);
      bag.position.set(-1.4 + i * 1.05, 0.16, 0.55);
      bag.rotation.y = (hash(i + side * 9) - 0.5) * 0.4;
      bag.castShadow = true;
      g.add(bag);
    }
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(bottleGeo, bottleMat);
      b.position.set(-1.6 + i * 0.95 + hash(i + side) * 0.3, 0.61, 0.08);
      const cap = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 10)), capMat);
      cap.position.y = 0.135;
      b.add(cap);
      g.add(b);
    }
    for (let i = 0; i < 2; i++) {
      const bat = new THREE.Group();
      const blade = new THREE.Mesh(keep(new THREE.BoxGeometry(0.108, 0.56, 0.05)), willowMat);
      blade.position.y = 0.28;
      const handle = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.017, 0.017, 0.3, 10)), gripMat);
      handle.position.y = 0.71;
      bat.add(blade, handle);
      bat.position.set(1.6 + i * 0.3, 0, -0.32);
      bat.rotation.x = -0.25;
      bat.rotation.z = 0.08 * (i ? 1 : -1);
      g.add(bat);
    }
    root.add(g);
    for (let i = 0; i < 7; i++) benchSpots.push(new THREE.Vector3().copy(g.position).add(new THREE.Vector3(sx > 0 ? 0 : 0, 0, -1.9 + i * 0.62).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0)));
  }

  /* ---------------- People outside the nets ---------------- */
  // Simple, lit, varied figures: far enough that a capsule and a head read as people.
  const crowdN = q === "low" ? 18 : 34;
  const bodyGeo = keep(new THREE.CapsuleGeometry(0.2, 0.62, 4, 10));
  const headGeo = keep(new THREE.SphereGeometry(0.115, 14, 10));
  const bodies = new THREE.InstancedMesh(bodyGeo, keep(new THREE.MeshStandardMaterial({ roughness: 0.8 })), crowdN);
  const heads = new THREE.InstancedMesh(headGeo, keep(new THREE.MeshStandardMaterial({ roughness: 0.7 })), crowdN);
  bodies.castShadow = true;
  const shirt = ["#e8e6df", "#2f4f8f", "#a83b3b", "#3b7a57", "#f0c64a", "#353a44", "#6a4c93", "#d9732c", colors.a, colors.b];
  const skinT = ["#8d5a3b", "#a66b45", "#c48a62", "#6f442a", "#b7794e"];
  type Fan = { x: number; z: number; y: number; ry: number; phase: number; seated: boolean; lean: number };
  const fans: Fan[] = [];
  for (let i = 0; i < crowdN; i++) {
    const side = i % 3;
    let x: number;
    let z: number;
    let seated = false;
    if (side < 2 && i < 14) {
      const s = benchSpots[i % benchSpots.length];
      x = s.x + (hash(i) - 0.5) * 0.2;
      z = s.z + (hash(i * 3) - 0.5) * 0.2;
      seated = true;
    } else {
      // Standing along the side nets and behind the bowler's end.
      const along = hash(i * 7 + seed);
      if (side === 2) {
        x = (along - 0.5) * v.halfX * 1.7;
        z = -v.halfZ - 1.6 - hash(i * 5) * 2.5;
      } else {
        x = (side ? 1 : -1) * (v.halfX + 1.3 + hash(i * 5) * 2.2);
        z = (along - 0.5) * v.halfZ * 1.6;
      }
    }
    fans.push({ x, z, y: 0, ry: Math.atan2(-x, -z), phase: hash(i * 13 + seed) * 6.28, seated, lean: (hash(i * 17) - 0.5) * 0.12 });
    bodies.setColorAt(i, new THREE.Color(shirt[Math.floor(hash(i * 19 + seed) * shirt.length)]));
    heads.setColorAt(i, new THREE.Color(skinT[Math.floor(hash(i * 23 + seed) * skinT.length)]));
  }
  root.add(bodies, heads);
  const dummy = new THREE.Object3D();
  const crowd = (t: number, mood: (t: number) => number) => {
    for (const [i, f] of fans.entries()) {
      const m = Math.max(0, Math.min(1, mood(t - (hash(i * 29) * 0.35))));
      const stand = f.seated ? m : 1;
      const jump = m > 0.6 ? Math.max(0, Math.sin(t * 9 + f.phase)) * 0.12 * (m - 0.6) * 2.5 : 0;
      const sway = Math.sin(t * 1.3 + f.phase) * 0.03;
      const baseY = f.seated ? 0.46 + 0.2 + stand * 0.5 : 0.92;
      dummy.position.set(f.x, baseY + jump, f.z);
      dummy.rotation.set(f.lean + sway, f.ry, sway * 0.5);
      dummy.scale.set(1, f.seated ? 0.72 + stand * 0.28 : 1, 1);
      dummy.updateMatrix();
      bodies.setMatrixAt(i, dummy.matrix);
      dummy.position.y += (f.seated ? 0.27 + stand * 0.2 : 0.55) + 0.06;
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      heads.setMatrixAt(i, dummy.matrix);
    }
    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
  };
  crowd(0, () => 0);

  /* ---------------- Trees ---------------- */
  const treeN = q === "low" ? 18 : 34;
  const trunkGeo = keep(new THREE.CylinderGeometry(0.16, 0.26, 4, 8));
  const leafGeo = (() => {
    const g = new THREE.IcosahedronGeometry(1, 3);
    const p = g.attributes.position.array as Float32Array;
    for (let i = 0; i < p.length; i += 3) {
      const n = noise2(p[i] * 2 + 7, p[i + 2] * 2 + p[i + 1] * 1.3, 1e6, 21);
      const s = 0.85 + n * 0.35;
      p[i] *= s;
      p[i + 1] *= s * 0.85;
      p[i + 2] *= s;
    }
    g.computeVertexNormals();
    return keep(g);
  })();
  const trunks = new THREE.InstancedMesh(trunkGeo, keep(new THREE.MeshStandardMaterial({ color: "#4a3626", roughness: 0.95 })), treeN);
  const leaves = new THREE.InstancedMesh(leafGeo, keep(new THREE.MeshStandardMaterial({ color: night ? "#1f3a22" : "#3f6b2e", roughness: 0.9, flatShading: false })), treeN * 3);
  for (let i = 0; i < treeN; i++) {
    const a = hash(i * 3.7 + seed) * Math.PI * 2;
    const r = 30 + hash(i * 5.1) * 26;
    const x = Math.cos(a) * r * 0.85;
    const z = Math.sin(a) * r;
    const s = 0.8 + hash(i * 9) * 0.7;
    dummy.position.set(x, 2 * s, z);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    for (let k = 0; k < 3; k++) {
      dummy.position.set(x + (hash(i * 11 + k) - 0.5) * 2.2 * s, (4.2 + k * 0.8 + hash(i + k) * 0.8) * s, z + (hash(i * 13 + k) - 0.5) * 2.2 * s);
      const ls = (2.0 + hash(i * 17 + k) * 1.2) * s;
      dummy.scale.set(ls, ls * 0.85, ls);
      dummy.updateMatrix();
      leaves.setMatrixAt(i * 3 + k, dummy.matrix);
      leaves.setColorAt(i * 3 + k, new THREE.Color().setHSL(0.27 + hash(i * 31 + k) * 0.06, 0.45, (night ? 0.12 : 0.24) + hash(i * 37 + k) * 0.08));
    }
  }
  leaves.castShadow = true;
  root.add(trunks, leaves);

  /* ---------------- Apartment blocks ---------------- */
  const windowTex = (lit: number, s: number) =>
    canvasTex(THREE, 256, 512, (c) => {
      c.fillStyle = "#cfc6b4";
      c.fillRect(0, 0, 256, 512);
      for (let fl = 0; fl < 16; fl++)
        for (let w = 0; w < 6; w++) {
          const on = hash(fl * 31 + w * 7 + s) < lit;
          c.fillStyle = on ? (hash(fl + w * 3 + s) > 0.4 ? "#ffcf86" : "#fff1cf") : "#2d3440";
          c.fillRect(14 + w * 40, 10 + fl * 32, 26, 18);
          c.fillStyle = "rgba(60,60,60,0.5)";
          c.fillRect(10 + w * 40, 28 + fl * 32, 34, 3); // the balcony's ledge
        }
    });
  const emissiveTex = (lit: number, s: number) =>
    canvasTex(THREE, 256, 512, (c) => {
      c.fillStyle = "#000";
      c.fillRect(0, 0, 256, 512);
      for (let fl = 0; fl < 16; fl++)
        for (let w = 0; w < 6; w++)
          if (hash(fl * 31 + w * 7 + s) < lit) {
            c.fillStyle = hash(fl + w * 3 + s) > 0.4 ? "#ffb86a" : "#ffe9c4";
            c.fillRect(14 + w * 40, 10 + fl * 32, 26, 18);
          }
    });
  const blocks = 12;
  for (let i = 0; i < blocks; i++) {
    const a = (i / blocks) * Math.PI * 2 + hash(i + seed) * 0.4;
    const r = 70 + hash(i * 7 + seed) * 50;
    const floors = 5 + Math.floor(hash(i * 3 + seed) * 9);
    const h = floors * 3.1;
    const w = 14 + hash(i * 5) * 12;
    const mapT = windowTex(light.windows, i);
    mapT.repeat.set(w / 40, floors / 16);
    mapT.wrapS = mapT.wrapT = THREE.RepeatWrapping;
    const em = emissiveTex(light.windows, i);
    em.repeat.copy(mapT.repeat);
    em.wrapS = em.wrapT = THREE.RepeatWrapping;
    const mat = keep(new THREE.MeshStandardMaterial({ map: mapT, emissive: "#ffffff", emissiveMap: em, emissiveIntensity: light.windows > 0.1 ? 1.6 : 0, roughness: 0.9 }));
    const b = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, 12)), mat);
    b.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
    b.rotation.y = -a + Math.PI / 2;
    root.add(b);
    // A water tank on the roof, as on every block in Nashik.
    const tank = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.9, 0.9, 1.4, 14)), keep(new THREE.MeshStandardMaterial({ color: "#1d1f22", roughness: 0.7 })));
    tank.position.set(b.position.x, h + 0.7, b.position.z);
    root.add(tank);
  }

  /* ---------------- Clearing the view ---------------- */
  const seg = new THREE.Vector3();
  const clear = (cam: T.Vector3, focus: T.Vector3[], o: { nets?: boolean } = {}) => {
    // A pole or mast within 0.9 m of a line of sight, between the camera and the subject, fades out.
    for (const b of blockers) {
      let block = 0;
      for (const f of focus) {
        seg.subVectors(f, cam);
        const len2 = seg.x * seg.x + seg.z * seg.z;
        if (len2 < 1e-6) continue;
        const t = Math.max(0, Math.min(1, ((b.x - cam.x) * seg.x + (b.z - cam.z) * seg.z) / len2));
        const px = cam.x + seg.x * t - b.x;
        const pz = cam.z + seg.z * t - b.z;
        const y = cam.y + seg.y * t;
        const d = Math.hypot(px, pz) - b.r;
        if (t > 0.02 && t < 0.98 && y < b.h + 0.5) block = Math.max(block, 1 - Math.max(0, Math.min(1, (d - 0.15) / 0.75)));
      }
      const o = 1 - block;
      b.mesh.visible = o > 0.03;
      for (const m of b.mats) {
        m.transparent = o < 0.999;
        m.opacity = o;
        m.depthWrite = o > 0.5;
      }
    }
    // A net panel the camera looks through from close by goes faint, so the players are not seen through a near net.
    for (const p of panels) {
      let op = 1;
      if (o.nets === false) {
        p.mat.opacity = 1;
        continue;
      }
      const toCam = new THREE.Vector3().subVectors(cam, p.center);
      const side = toCam.dot(p.normal);
      if (p.axis === "roof") {
        if (cam.y > v.netH - 0.3) op = 0.28;
      } else {
        // The panel's inside faces the turf; a camera outside it (side < 0) looks through it.
        const along = p.axis === "z" ? Math.abs(cam.z - p.center.z) : Math.abs(cam.x - p.center.x);
        if (side < 0) op = along < p.w / 2 + 2 ? 0.12 : 0.55;
      }
      p.mat.opacity = op;
    }
  };

  /* ---------------- The net giving ---------------- */
  const netHit = (pt: T.Vector3, at: number, strength: number) => {
    let best: Panel | null = null;
    let bd = Infinity;
    for (const p of panels) {
      const d = Math.abs(new THREE.Vector3().subVectors(pt, p.center).dot(p.normal));
      const local = p.mesh.worldToLocal(pt.clone());
      if (Math.abs(local.x) <= p.w / 2 + 0.3 && Math.abs(local.y) <= p.h / 2 + 0.3 && d < bd) {
        bd = d;
        best = p;
      }
    }
    best?.hits.push({ p: best.mesh.worldToLocal(pt.clone()), at, s: strength });
  };
  const frame = (t: number) => {
    for (const p of panels) {
      if (!p.hits.length) continue;
      const pa = p.mesh.geometry.attributes.position.array as Float32Array;
      pa.set(p.base);
      for (const h of p.hits) {
        const dt = t - h.at;
        if (dt < 0 || dt > 3) continue;
        // A damped push back and a sway, widest where it was hit.
        const amp = h.s * Math.exp(-dt * 2.6) * (dt < 0.08 ? dt / 0.08 : Math.cos((dt - 0.08) * 11) * 0.65 + 0.35);
        for (let i = 0; i < pa.length; i += 3) {
          const dx = pa[i] - h.p.x;
          const dy = pa[i + 1] - h.p.y;
          pa[i + 2] -= amp * Math.exp(-(dx * dx + dy * dy) / 1.1);
        }
      }
      p.mesh.geometry.attributes.position.needsUpdate = true;
    }
  };

  return {
    venue: v,
    root,
    key,
    stumps,
    clear,
    netHit,
    frame,
    crowd,
    dispose: () => {
      for (const d of disposables) d.dispose();
      for (const l of floodLights) l.dispose();
      root.removeFromParent();
    },
  };
}
