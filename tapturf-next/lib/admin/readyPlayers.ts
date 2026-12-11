import { cityInfo } from "../city";
import { areaWords, bandWords, dayWords, parseReady, sportWords, type Ready } from "../ready/ready";

/**
 * The admin's "Ready to play" section (the site owner, 11 Dec 2026: "add Im
 * ready to play people list in admin"): who said they are ready to play,
 * as public.admin_ready_players answers it
 * (20270109_admin_ready_players.sql, the site owner only), read without
 * trusting it, and every word the section says. What someone picked is
 * said in Ready to Play's own words (lib/ready/ready.ts), so the admin
 * reads what a host reads. Names and usernames only: the read carries no
 * phone number and no email address. Pure and relative imports only
 * (npm run test:outreach).
 */

export const READY_FOLD_ID = "ready-to-play";
export const READY_FOLD_TITLE = "Ready to play";
export const READY_FOLD_LINE = "Who said they are ready to play, by city";
export const READY_ADMIN_COPY = {
  intro: "Players who tapped “I'm ready to play” on the Games page. It ends by itself after the last day they picked.",
  empty: "Nobody is ready to play right now.",
  past: "Show the past ones too",
  pastOn: "Showing past ones too",
  notSetUp: "This list isn't set up yet (its database file has not been applied).",
  unavailable: "Couldn't read the list just now. Try again in a minute.",
  forbidden: "Only the site owner can see this.",
} as const;

export type ReadyRow = Ready & { name: string; username: string | null; public: boolean; on: boolean; off: boolean; at: string };
export type ReadyCity = { city: string; label: string; n: number };
export type ReadyList = { on: number; all: number; cities: ReadyCity[]; rows: ReadyRow[] };
export type ReadyError = "forbidden" | "not_set_up" | "unavailable";
export type ReadyAnswer = { ok: true; list: ReadyList } | { ok: false; error: ReadyError };

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const num = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);

/** A city's name as the site says it; a city the code does not know yet is its id with capitals. */
export const cityName = (id: string): string => cityInfo(id).label;

/** What public.admin_ready_players answered. null: not an answer. A row that is no Ready to Play choice is left out. */
export function toReadyList(data: unknown): ReadyList | null {
  const d = obj(data);
  if (!d || !Array.isArray(d.rows) || !Array.isArray(d.cities)) return null;
  const rows: ReadyRow[] = [];
  for (const raw of d.rows) {
    const o = obj(raw);
    const ready = o ? parseReady(o) : null;
    const name = o && typeof o.name === "string" ? o.name.replace(/\s+/g, " ").trim().slice(0, 80) : "";
    if (!o || !ready || typeof o.at !== "string") continue;
    const username = typeof o.username === "string" && /^[a-z][a-z0-9_]{2,19}$/.test(o.username) ? o.username : null;
    rows.push({ ...ready, at: o.at, name: name || "No name", username, public: username !== null && o.public === true, on: o.on === true, off: o.off === true });
  }
  const cities: ReadyCity[] = [];
  for (const raw of d.cities) {
    const o = obj(raw);
    if (o && typeof o.city === "string" && /^[a-z][a-z0-9-]{1,39}$/.test(o.city) && num(o.n) > 0) cities.push({ city: o.city, label: cityName(o.city), n: num(o.n) });
  }
  return { on: num(d.on), all: num(d.all), cities, rows };
}

/** "Football and cricket · Evenings · Today to Sun 13 Dec · Baner, Aundh": what a host reads. */
export const pickedLine = (r: ReadyRow, today: string): string => [sportWords(r.sports), bandWords(r.bands), dayWords(r.from, r.to, today), areaWords(r.areas, cityName(r.city))].join(" · ");

/** Where a row stands. */
export const stateWords = (r: ReadyRow): string => (r.on ? "Ready now" : r.off ? "Turned off" : "Days passed");

export const foldLine = (l: ReadyList): string => (l.on === 0 ? "Nobody is ready right now" : `${l.on} ready now${l.cities.length > 1 ? ` in ${l.cities.length} cities` : l.cities[0] ? ` in ${l.cities[0].label}` : ""}`);

export const citiesLine = (l: ReadyList): string => l.cities.map((c) => `${c.label} ${c.n}`).join(" · ");

export const errorWords = (e: ReadyError): string => (e === "forbidden" ? READY_ADMIN_COPY.forbidden : e === "not_set_up" ? READY_ADMIN_COPY.notSetUp : READY_ADMIN_COPY.unavailable);
