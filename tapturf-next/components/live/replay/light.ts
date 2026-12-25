/**
 * The light of the match: the sun where it really was over Nashik at the time the first ball was scored (the
 * site owner, 25 Dec 2026: "Use actual match timing when available"), or a preset asked for by name. Pure.
 *
 * The sun's position is the plain solar formula (declination from the day of the year, hour angle from the clock,
 * India Standard Time against Nashik's longitude), good to a degree or two, which is all the shading needs.
 */

export type Preset = "morning" | "afternoon" | "golden" | "blue" | "night";

export type Light = {
  preset: Preset;
  /** The sun (or at night the moon-and-sky key, which casts the floodlights' main shadow instead). */
  sun: { elevation: number; azimuth: number; color: string; intensity: number };
  /** Sky dome: zenith, horizon and the glow near the sun. */
  sky: { top: string; horizon: string; glow: string; stars: number };
  hemi: { sky: string; ground: string; intensity: number };
  fog: { color: string; density: number };
  exposure: number;
  /** Floodlights on (0..1) and how many of the windows around are lit (0..1). */
  floods: number;
  windows: number;
  bloom: { strength: number; threshold: number; radius: number };
};

const NASHIK = { lat: 20.0, lng: 73.79 };
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Sun elevation and azimuth (degrees, azimuth from north through east) at a time, Nashik. */
export function sunAt(ms: number): { elevation: number; azimuth: number } {
  const d = new Date(ms);
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  const day = (ms - start) / 86400000;
  const decl = -23.44 * Math.cos(rad((360 / 365) * (day + 10)));
  // Solar time from UTC and longitude (the equation of time is a few minutes: left out).
  const utcHours = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
  const solar = utcHours + NASHIK.lng / 15;
  const H = rad(15 * (solar - 12));
  const lat = rad(NASHIK.lat);
  const dec = rad(decl);
  const sinEl = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  const el = Math.asin(sinEl);
  const cosAz = (Math.sin(dec) - Math.sin(el) * Math.sin(lat)) / (Math.cos(el) * Math.cos(lat));
  let az = deg(Math.acos(Math.max(-1, Math.min(1, cosAz))));
  if (Math.sin(H) > 0) az = 360 - az;
  return { elevation: deg(el), azimuth: az };
}

export function presetForSun(elevation: number): Preset {
  if (elevation < -6) return "night";
  if (elevation < 0) return "blue";
  if (elevation < 9) return "golden";
  return "afternoon";
}

const PRESETS: Record<Preset, Omit<Light, "preset" | "sun"> & { sun: Omit<Light["sun"], "elevation" | "azimuth"> }> = {
  morning: {
    sun: { color: "#ffe1bd", intensity: 2.6 },
    sky: { top: "#5d8fd0", horizon: "#f3d2b0", glow: "#ffd6a0", stars: 0 },
    hemi: { sky: "#cfe0ff", ground: "#5a6b3c", intensity: 0.8 },
    fog: { color: "#dcc9b4", density: 0.0065 },
    exposure: 1.0,
    floods: 0,
    windows: 0.06,
    bloom: { strength: 0.18, threshold: 0.92, radius: 0.4 },
  },
  afternoon: {
    sun: { color: "#fff0d8", intensity: 3.3 },
    sky: { top: "#3f7fd0", horizon: "#cfe1f0", glow: "#fff2d0", stars: 0 },
    hemi: { sky: "#d6e6ff", ground: "#5d6b3a", intensity: 0.85 },
    fog: { color: "#c9d6e0", density: 0.005 },
    exposure: 0.95,
    floods: 0,
    windows: 0.02,
    bloom: { strength: 0.12, threshold: 0.95, radius: 0.35 },
  },
  golden: {
    sun: { color: "#ffb56b", intensity: 3.0 },
    sky: { top: "#4a6fb0", horizon: "#ffb37a", glow: "#ff9a4a", stars: 0 },
    hemi: { sky: "#ffd3b0", ground: "#4b4a2c", intensity: 0.7 },
    fog: { color: "#e8b48c", density: 0.006 },
    exposure: 1.02,
    floods: 0.35,
    windows: 0.25,
    bloom: { strength: 0.22, threshold: 0.88, radius: 0.45 },
  },
  blue: {
    sun: { color: "#9bb4ff", intensity: 0.9 },
    sky: { top: "#16244d", horizon: "#5b6ea8", glow: "#c48aa0", stars: 0.25 },
    hemi: { sky: "#7f97d8", ground: "#1f2a18", intensity: 0.55 },
    fog: { color: "#3a4777", density: 0.007 },
    exposure: 1.1,
    floods: 1,
    windows: 0.6,
    bloom: { strength: 0.32, threshold: 0.8, radius: 0.5 },
  },
  night: {
    // The key at night is the floodlights' (light.ts gives its direction from the towers, world.ts places them).
    sun: { color: "#f4f6ff", intensity: 1.9 },
    sky: { top: "#030714", horizon: "#13244a", glow: "#1c2f5c", stars: 1 },
    hemi: { sky: "#8ea6ff", ground: "#18240f", intensity: 0.32 },
    fog: { color: "#0d1834", density: 0.0075 },
    exposure: 0.98,
    floods: 1,
    windows: 0.62,
    bloom: { strength: 0.34, threshold: 0.78, radius: 0.5 },
  },
};

/** The light for a time (the match's own) or a preset by name. */
export function lightFor(at: number | null, want?: Preset): Light {
  const s = at ? sunAt(at) : { elevation: 40, azimuth: 200 };
  const preset = want ?? presetForSun(s.elevation);
  const p = PRESETS[preset];
  // At night the key comes from the floodlight tower behind the bowler's left; by day it is the sun, kept above 8 degrees
  // so a late sun still lights the players (the colour carries the hour).
  const sun =
    preset === "night" || preset === "blue"
      ? { elevation: 58, azimuth: 215, ...p.sun }
      : { elevation: Math.max(want ? (preset === "golden" ? 9 : preset === "morning" ? 14 : 40) : s.elevation, 9), azimuth: want ? 235 : s.azimuth, ...p.sun };
  return { preset, ...p, sun };
}
