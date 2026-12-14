/**
 * The app's Home weather (TapTurf app lib/weather.ts), through tapturf.in so phones never call MET Norway
 * themselves (their terms ask apps to go through a caching proxy, to name themselves in the User-Agent with a
 * contact, to keep coordinates to at most 4 decimals and to credit the data, CC BY 4.0: "Weather data from MET
 * Norway"). Coordinates are rounded to 2 decimals (about 1 km) here as well, so all phones in that square share
 * one cached answer for 30 minutes. Only the next hour's symbol code goes back. Nothing is kept about who asked.
 * Pure parts here; the route is app/api/weather/route.ts. Tests: npm run test:account (lib/weather/met.test.ts).
 */

export const MET_URL = "https://api.met.no/weatherapi/locationforecast/2.0/compact";
export const MET_USER_AGENT = "TapTurf/1.0 (+https://www.tapturf.in; info@tapturf.in)";
export const WEATHER_CACHE_S = 1800;

/** A coordinate as a 2-decimal string inside its range, or null. */
export function roundCoord(raw: string | null, max: number): string | null {
  if (raw === null || !/^-?\d{1,3}(\.\d+)?$/.test(raw.trim())) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || Math.abs(n) > max) return null;
  return n.toFixed(2);
}

/** The next hour's symbol code from a Locationforecast answer, or null. */
export function symbolOf(body: unknown): string | null {
  const ts = (body as { properties?: { timeseries?: { data?: { next_1_hours?: { summary?: { symbol_code?: unknown } } } }[] } } | null)?.properties?.timeseries;
  const code = ts?.[0]?.data?.next_1_hours?.summary?.symbol_code;
  return typeof code === "string" && /^[a-z_]{2,40}$/.test(code) ? code : null;
}
