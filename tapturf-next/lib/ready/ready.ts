/**
 * Ready to Play (the site owner, 1 Dec 2026: "Players can mark themselves as
 * available based on sport, city, preferred locality and timings. Display
 * actual available player counts by city ... Availability should
 * automatically expire. Protect player privacy and prevent invitation
 * spam."; supabase/migrations/20261210_ready_players.sql).
 *
 * A signed-in player says they are ready: one city, one to three sports, up
 * to three localities (none: anywhere in the city), a run of days from
 * today to six days on, and parts of the day (none: any time). It ends by
 * itself after its last day. Anyone can read how many players are ready in
 * a city; who they are is read only by the host of an open game there
 * (lib/ready/invites.ts).
 *
 * Pure: the rules, the limits (the same as the migration's; both sides run
 * lib/ready/cases.json) and every word a person reads. No "book" in any
 * form, no number that is not the real one.
 */

export const READY_SPORTS = [
  { id: "football", label: "Football" },
  { id: "cricket", label: "Cricket" },
  { id: "badminton", label: "Badminton" },
  { id: "pickleball", label: "Pickleball" },
  { id: "tennis", label: "Tennis" },
  { id: "basketball", label: "Basketball" },
  { id: "volleyball", label: "Volleyball" },
] as const;
export type ReadySport = (typeof READY_SPORTS)[number]["id"];

export const READY_BANDS = [
  { id: "morning", label: "Morning", plural: "mornings", hint: "5 am to 12 pm" },
  { id: "afternoon", label: "Afternoon", plural: "afternoons", hint: "12 to 4 pm" },
  { id: "evening", label: "Evening", plural: "evenings", hint: "4 to 8 pm" },
  { id: "night", label: "Night", plural: "nights", hint: "8 pm onwards" },
] as const;
export type ReadyBand = (typeof READY_BANDS)[number]["id"];

/** The same numbers as the migration. */
export const READY_LIMITS = { sports: 3, areas: 3, days: 7, setsPerDay: 10, areaMin: 2, areaMax: 40 } as const;

export type Ready = { city: string; sports: ReadySport[]; areas: string[]; from: string; to: string; bands: ReadyBand[]; at?: string };
export type ReadyDraft = Omit<Ready, "at">;
export type ReadyField = "city" | "sports" | "areas" | "bands" | "when";

const SPORT_IDS: readonly string[] = READY_SPORTS.map((s) => s.id);
const BAND_IDS: readonly string[] = READY_BANDS.map((b) => b.id);
const CITY_ID = /^[a-z][a-z0-9-]{1,39}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const isReadySport = (v: unknown): v is ReadySport => typeof v === "string" && SPORT_IDS.includes(v);
export const isReadyBand = (v: unknown): v is ReadyBand => typeof v === "string" && BAND_IDS.includes(v);

/** Which Ready sport a game's own sport words are ("Box Cricket", "5v5 Football"); null for any other. */
export function readySportOf(label: string | null | undefined): ReadySport | null {
  const s = (label ?? "").toLowerCase();
  if (!s) return null;
  if (s.includes("cricket")) return "cricket";
  if (s.includes("football") || s.includes("futsal") || s.includes("soccer")) return "football";
  if (s.includes("badminton")) return "badminton";
  if (s.includes("pickle")) return "pickleball";
  if (s.includes("table tennis") || s.includes("table-tennis")) return null;
  if (s.includes("tennis")) return "tennis";
  if (s.includes("basket")) return "basketball";
  if (s.includes("volley")) return "volleyball";
  return null;
}

/** The part of the day a start time ("19:00", "19:00:00") is in. */
export function bandOf(start: string | null | undefined): ReadyBand | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(start ?? "");
  if (!m) return null;
  const mins = Number(m[1]) * 60 + Number(m[2]);
  if (mins >= 300 && mins < 720) return "morning";
  if (mins >= 720 && mins < 960) return "afternoon";
  if (mins >= 960 && mins < 1200) return "evening";
  return "night";
}

/** India's calendar day at a moment, as YYYY-MM-DD. */
export function indiaDay(ms: number): string {
  return new Date(ms + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

const realDay = (day: unknown): day is string => typeof day === "string" && DAY.test(day) && addDays(day, 0) === day;
const weekday = (day: string): number => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Sun 7 Dec". */
export function dayLabel(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${WEEKDAYS[weekday(day)]} ${d} ${MONTHS[m - 1]}`;
}

export type WhenId = "today" | "tomorrow" | "weekend" | "week";
export type WhenChoice = { id: WhenId; label: string; from: string; to: string };

/**
 * The four choices of days, from India's today. "This weekend" is the
 * coming Saturday and Sunday (on a Saturday, today and tomorrow); on a
 * Sunday it would be today alone, so it is not offered.
 */
export function whenChoices(today: string): WhenChoice[] {
  const wd = weekday(today);
  const out: WhenChoice[] = [
    { id: "today", label: "Today", from: today, to: today },
    { id: "tomorrow", label: "Tomorrow", from: addDays(today, 1), to: addDays(today, 1) },
  ];
  if (wd !== 0) {
    const sat = addDays(today, 6 - wd);
    out.push({ id: "weekend", label: "This weekend", from: sat, to: addDays(sat, 1) });
  }
  out.push({ id: "week", label: "Next 7 days", from: today, to: addDays(today, READY_LIMITS.days - 1) });
  return out;
}

/** Which choice a run of days is, if any. */
export function whenOf(r: Pick<Ready, "from" | "to">, today: string): WhenId | null {
  return whenChoices(today).find((c) => c.from === r.from && c.to === r.to)?.id ?? null;
}

const distinct = (list: readonly string[]) => new Set(list).size === list.length;

/** The first thing wrong with a draft, as the database would say it; null when it can be sent. Localities are checked against the city's own list by the caller that has it (and again by the database). */
export function checkDraft(d: ReadyDraft, today: string): ReadyField | null {
  if (typeof d.city !== "string" || !CITY_ID.test(d.city)) return "city";
  if (!Array.isArray(d.sports) || d.sports.length < 1 || d.sports.length > READY_LIMITS.sports || !d.sports.every(isReadySport) || !distinct(d.sports)) return "sports";
  if (
    !Array.isArray(d.areas) ||
    d.areas.length > READY_LIMITS.areas ||
    !d.areas.every((a) => typeof a === "string" && a === a.trim() && a.length >= READY_LIMITS.areaMin && a.length <= READY_LIMITS.areaMax) ||
    !distinct(d.areas)
  )
    return "areas";
  if (!Array.isArray(d.bands) || d.bands.length > READY_BANDS.length || !d.bands.every(isReadyBand) || !distinct(d.bands)) return "bands";
  if (!realDay(d.from) || !realDay(d.to) || d.from < today || d.to < d.from || d.to > addDays(today, READY_LIMITS.days - 1)) return "when";
  return null;
}

/** A request's body as a draft: only the six keys, nothing else read. Null when it is not shaped like one. */
export function draftFrom(raw: unknown): ReadyDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const list = (v: unknown): string[] | null => (v === undefined || v === null ? [] : Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : null);
  const sports = list(o.sports);
  const areas = list(o.areas);
  const bands = list(o.bands);
  if (typeof o.city !== "string" || typeof o.from !== "string" || typeof o.to !== "string" || !sports || !areas || !bands) return null;
  return { city: o.city, sports: sports as ReadySport[], areas, from: o.from, to: o.to, bands: bands as ReadyBand[] };
}

/** What the database answers for one player's own choice. Null for anything not shaped like it. */
export function parseReady(raw: unknown): Ready | null {
  const d = draftFrom(raw);
  if (!d) return null;
  if (!CITY_ID.test(d.city) || !d.sports.length || !d.sports.every(isReadySport) || !d.bands.every(isReadyBand) || !realDay(d.from) || !realDay(d.to) || d.to < d.from) return null;
  const at = (raw as { at?: unknown }).at;
  return { ...d, areas: d.areas.slice(0, READY_LIMITS.areas), ...(typeof at === "string" ? { at } : {}) };
}

/** Whether a choice still counts on an India day: it ends after its last day. */
export const isOn = (r: Pick<Ready, "to">, today: string): boolean => r.to >= today;

/** Whether a ready player's days and parts of the day take in a game. */
export function fitsGame(r: Pick<Ready, "from" | "to" | "bands">, game: { date: string; start_time: string }): boolean {
  if (game.date < r.from || game.date > r.to) return false;
  const band = bandOf(game.start_time);
  return r.bands.length === 0 || (band !== null && r.bands.includes(band));
}

const andList = (words: string[]): string => (words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);
const sportLabel = (id: ReadySport) => READY_SPORTS.find((s) => s.id === id)?.label ?? id;

/** "Football and cricket". */
export function sportWords(sports: readonly ReadySport[]): string {
  const labels = sports.map(sportLabel);
  return andList(labels.map((l, i) => (i === 0 ? l : l.toLowerCase())));
}

/** "Any time", "Evenings", "Mornings and evenings". */
export function bandWords(bands: readonly ReadyBand[]): string {
  if (bands.length === 0 || bands.length === READY_BANDS.length) return "Any time";
  const words = READY_BANDS.filter((b) => bands.includes(b.id)).map((b) => b.plural);
  const s = andList(words);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "Today", "Tomorrow", "Today to Sun 7 Dec", "Sat 6 Dec and Sun 7 Dec". */
export function dayWords(from: string, to: string, today: string): string {
  const name = (day: string) => (day === today ? "Today" : day === addDays(today, 1) ? "Tomorrow" : dayLabel(day));
  if (from === to) return name(from);
  if (addDays(from, 1) === to && from !== today) return `${name(from)} and ${dayLabel(to)}`;
  return `${name(from)} to ${dayLabel(to)}`;
}

/** "Anywhere in Pune", "Baner", "Baner, Aundh". */
export const areaWords = (areas: readonly string[], cityLabel: string): string => (areas.length ? areas.join(", ") : `Anywhere in ${cityLabel}`);

/** One line for a choice: "Football · Evenings · Today to Sun 7 Dec · Baner, Aundh". */
export function readyLine(r: Ready, today: string, cityLabel: string): string {
  return [sportWords(r.sports), bandWords(r.bands), dayWords(r.from, r.to, today), areaWords(r.areas, cityLabel)].join(" · ");
}

export type CityCount = { city: string; n: number; sports: Partial<Record<ReadySport, number>> };

/** The counts the database answers: cities with at least one ready player, the most first. Anything else is left out. */
export function parseCounts(raw: unknown): CityCount[] {
  if (!Array.isArray(raw)) return [];
  const out: CityCount[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    if (typeof o.city !== "string" || !CITY_ID.test(o.city) || typeof o.n !== "number" || !Number.isInteger(o.n) || o.n < 1) continue;
    const sports: CityCount["sports"] = {};
    if (o.sports && typeof o.sports === "object") {
      for (const [k, v] of Object.entries(o.sports as Record<string, unknown>)) {
        if (isReadySport(k) && typeof v === "number" && Number.isInteger(v) && v > 0) sports[k] = v;
      }
    }
    out.push({ city: o.city, n: o.n, sports });
  }
  return out.sort((a, b) => b.n - a.n || a.city.localeCompare(b.city));
}

/** A city's sports with someone ready, the most first: for the chips. */
export function sportChips(c: CityCount | null | undefined): { id: ReadySport; label: string; n: number }[] {
  if (!c) return [];
  return READY_SPORTS.map((s) => ({ id: s.id, label: s.label, n: c.sports[s.id] ?? 0 }))
    .filter((s) => s.n > 0)
    .sort((a, b) => b.n - a.n);
}

const players = (n: number) => `${n} player${n === 1 ? " is" : "s are"}`;

/** The headline number: only ever the real one. */
export function countWords(n: number, cityLabel: string | null, cities = 0): string {
  if (cityLabel) return n > 0 ? `${players(n)} ready to play in ${cityLabel} this week` : `Nobody has said they're ready in ${cityLabel} yet`;
  if (n <= 0) return "Nobody has said they're ready yet";
  return cities > 1 ? `${players(n)} ready to play this week, across ${cities} cities` : `${players(n)} ready to play this week`;
}

export const READY_COPY = {
  title: "Ready to Play",
  pitch: "Say when you're free and hosts with open spots can invite you.",
  first: "Be the first: hosts with open spots can invite you.",
  cta: "I'm ready to play",
  mine: "You're ready to play",
  change: "Change",
  off: "Turn off",
  offDone: "Turned off. Hosts no longer see you as ready.",
  signIn: "Sign in to say you're ready",
  sheetTitle: "Ready to play?",
  sheetLead: "Tell hosts when you're free. If a game has an open spot, its host can invite you.",
  city: "City",
  sports: "Sports",
  sportsHint: "Up to 3",
  areas: "Where in the city",
  areasHint: "Up to 3 localities, or leave it as anywhere",
  anywhere: "Anywhere",
  areaSearch: "Search localities",
  noAreas: "No localities to pick here yet: you'll be ready anywhere in the city.",
  when: "When",
  bands: "Time of day",
  bandsHint: "Leave all off for any time",
  save: "I'm ready",
  saving: "Saving…",
  saved: "You're marked ready.",
  privacy: "Hosts of open games in your city and sport see your first name, localities and timings, and can invite you. Never your photo or number. You can turn it off any time.",
  ends: (to: string, today: string) => `It turns off by itself after ${to === today ? "today" : dayLabel(to)}.`,
  failed: "That didn't save. Check your connection and try again.",
  limit: "You've changed this a lot today. Try again tomorrow.",
  notYet: "Ready to Play isn't available yet.",
  otherCities: "Other cities",
  fieldProblem: {
    city: "Pick a city.",
    sports: "Pick 1 to 3 sports.",
    areas: "Pick up to 3 localities from the list.",
    bands: "Pick the times of day again.",
    when: "Pick the days again.",
  } satisfies Record<ReadyField, string>,
} as const;

/** What the routes answer (app/api/ready). */
export type ReadyMineResponse = { ready: Ready | null; last: Ready | null; on: boolean };
export type ReadySetResponse = { r: "ok"; ready: Ready } | { r: "bad"; field?: ReadyField } | { r: "limit" | "off" | "unavailable" | "login" };
/** on: false before the database has Ready to Play: nothing of it is shown. */
export type ReadyCountsResponse = { on: boolean; cities: CityCount[] };
export type ReadyAreasResponse = { areas: string[] };
