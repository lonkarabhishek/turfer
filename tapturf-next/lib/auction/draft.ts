import { settingsWhy, stepsFor } from "./rules";
import { TIME_RE, atOf, readAt } from "./when";
import { MAX_AMOUNT, MAX_SQUAD, MAX_STEPS, MAX_TEAMS, MAX_TIMER, MIN_TEAMS, NAME_MAX, OWNER_MAX, TEAM_COLORS, TEAM_MAX, defaultSettings, type AutoNext, type Mode, type Settings, type Step, type TeamInput, type Unit } from "./types";

/**
 * The form on /auction/new as it stands, and what it comes to. Starting an
 * auction takes a sign-in, and signing in leaves the page (/login, then
 * back), so what the organiser filled in waits in this tab meanwhile and
 * the form opens with it when they return: Create is then one tap.
 *
 * sessionStorage only (this tab, gone when it closes), 30 minutes, the
 * form's own fields and nothing else: no secret, no account. A draft that
 * does not read whole is no draft. Pure, relative imports only.
 */

export const DRAFT_KEY = "tapturf_auction_draft_v1";
export const DRAFT_FOR_MS = 30 * 60_000;
/** Rows the form opens with. */
export const START_TEAMS = 4;
/** The purse's quick picks: 50,000, 1 L, 5 L, 10 L, 1 Cr. */
export const PURSE_CHIPS = [50_000, 100_000, 500_000, 1_000_000, 10_000_000] as const;
const TOURNAMENT_RE = /^[a-z0-9]{12}$/;

export type TeamRow = { name: string; color: string; owner: string };
/** One bid step as typed: under `upTo` a bid goes up by `by` (the last row's upTo is not read). */
export type StepRow = { upTo: string; by: string };

/** The create form. Amounts and seconds are kept as typed (digits only), so a field can be emptied while it is changed. */
export type Form = {
  name: string;
  /** The auction day as the date field gives it: "" for not said, else YYYY-MM-DD. */
  day: string;
  /** The time as the time field gives it: "" for none, else HH:MM (24 hour). Read only with a day. */
  time: string;
  teams: TeamRow[];
  purse: string;
  unit: Unit;
  minSquad: number;
  maxSquad: number;
  basePrice: string;
  mode: Mode;
  /** null: the steps suggested for the base price, following it as it changes. */
  steps: StepRow[] | null;
  timer: string;
  bidTimer: string;
  /** null: follows how bids arrive (on for owners' phones, off in the room). */
  autoSell: boolean | null;
  autoNext: AutoNext;
  registration: boolean;
  tournament: string | null;
};

/** The words on the create screen about signing in (no hurry, nothing about paying). */
export const SIGN_IN_COPY = {
  button: "Sign in to create",
  why: "Starting an auction needs a sign-in, so it is kept with your account. What you filled in stays here while you sign in.",
  kept: "It is kept with your account. You run it from this phone or computer.",
  back: "You're signed in. Check it over, then create.",
} as const;

/** The first of the offered colours no team has yet (all taken: they go round again). */
export function nextColor(used: readonly string[]): string {
  const taken = new Set(used.map((c) => c.toLowerCase()));
  return TEAM_COLORS.find((c) => !taken.has(c)) ?? TEAM_COLORS[used.length % TEAM_COLORS.length];
}

export function emptyForm(): Form {
  const d = defaultSettings();
  const teams: TeamRow[] = [];
  for (let i = 0; i < START_TEAMS; i++) teams.push({ name: "", color: nextColor(teams.map((t) => t.color)), owner: "" });
  return { name: "", day: "", time: "", teams, purse: String(d.purse), unit: d.unit, minSquad: d.minSquad, maxSquad: d.maxSquad, basePrice: String(d.basePrice), mode: d.mode, steps: null, timer: String(d.timer), bidTimer: String(d.bidTimer), autoSell: null, autoNext: d.autoNext, registration: d.registration, tournament: null };
}

/** What was typed as a number field: digits only, at most `max` of them. */
export const digits = (text: string, max = 11): string => text.replace(/[^0-9]/g, "").slice(0, max);

/** A typed amount as a whole number; 0 for nothing typed. */
export function amountOf(text: string): number {
  const n = Number(digits(text));
  return Number.isSafeInteger(n) ? n : 0;
}

const rowsOf = (steps: Step[]): StepRow[] => steps.map((s) => ({ upTo: s.upTo === null ? "" : String(s.upTo), by: String(s.by) }));

/** The bid steps the form shows: the organiser's own, else the ones suggested for the base price. */
export function stepRows(f: Pick<Form, "steps" | "basePrice">): StepRow[] {
  if (f.steps) return f.steps;
  const base = amountOf(f.basePrice);
  return rowsOf(base > 0 ? stepsFor(base) : defaultSettings().steps);
}

/** Whether the clock closes each player by itself: the organiser's pick, else by how bids arrive. */
export const autoSellOf = (f: Pick<Form, "autoSell" | "mode">): boolean => f.autoSell ?? f.mode === "online";

/** The settings the form comes to, as the create call sends them. */
export function formSettings(f: Form): Settings {
  const rows = stepRows(f);
  return {
    purse: amountOf(f.purse),
    minSquad: f.minSquad,
    maxSquad: f.maxSquad,
    basePrice: amountOf(f.basePrice),
    steps: rows.map((r, i) => ({ upTo: i === rows.length - 1 ? null : amountOf(r.upTo), by: amountOf(r.by) })),
    timer: amountOf(f.timer),
    bidTimer: amountOf(f.bidTimer),
    mode: f.mode,
    autoSell: autoSellOf(f),
    autoNext: f.autoNext,
    unit: f.unit,
    registration: f.registration,
    tournament: f.tournament && TOURNAMENT_RE.test(f.tournament) ? f.tournament : null,
    // A time typed with no day is no auction day.
    at: atOf(f.day, f.time),
  };
}

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** The teams as the create call sends them: each on the auction's purse, no short code yet (the desk's Teams tab has both). */
export function formTeams(f: Form): TeamInput[] {
  return f.teams.map((t) => ({ name: tidy(t.name), short: null, color: t.color, owner: tidy(t.owner) || null, purse: null }));
}

/** What stops the form from being sent, as the field the server would name; null when it holds together. */
export function formWhy(f: Form): string | null {
  if (!tidy(f.name)) return "name";
  const names = f.teams.map((t) => tidy(t.name).toLowerCase());
  if (f.teams.length < MIN_TEAMS || f.teams.length > MAX_TEAMS || names.some((n) => !n) || new Set(names).size !== names.length) return "team_names";
  return settingsWhy(formSettings(f));
}

/** A tournament's code from a page address's query (?tournament=<12 characters>), or null. */
export function tournamentFrom(search: string): string | null {
  const m = /[?&]tournament=([a-z0-9]{12})(?:&|$)/.exec(search);
  return m ? m[1] : null;
}

/* ------------------------------------------------------------------ */
/* Kept across the sign-in                                             */
/* ------------------------------------------------------------------ */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string | null => (typeof v === "string" && v.length <= max ? v : null);
const num = (v: unknown): string | null => (typeof v === "string" && /^[0-9]{0,11}$/.test(v) ? v : null);
const whole = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/** The create form from anything that claims to be one: every field of the right kind and size, or null. */
export function readForm(v: unknown): Form | null {
  if (!isObj(v)) return null;
  const name = text(v.name, NAME_MAX * 2);
  const purse = num(v.purse);
  const basePrice = num(v.basePrice);
  const timer = num(v.timer);
  const bidTimer = num(v.bidTimer);
  const minSquad = whole(v.minSquad, 1, MAX_SQUAD);
  const maxSquad = whole(v.maxSquad, 1, MAX_SQUAD);
  const unit = v.unit === "rupees" || v.unit === "points" ? v.unit : null;
  const mode = v.mode === "room" || v.mode === "online" ? v.mode : null;
  const autoNext = v.autoNext === "off" || v.autoNext === "order" || v.autoNext === "random" ? v.autoNext : null;
  if (name === null || purse === null || basePrice === null || timer === null || bidTimer === null || minSquad === null || maxSquad === null || !unit || !mode || !autoNext) return null;
  if (typeof v.registration !== "boolean" || (v.autoSell !== null && typeof v.autoSell !== "boolean")) return null;
  if (v.tournament !== null && !(typeof v.tournament === "string" && TOURNAMENT_RE.test(v.tournament))) return null;
  if (!Array.isArray(v.teams) || v.teams.length < MIN_TEAMS || v.teams.length > MAX_TEAMS) return null;
  const teams: TeamRow[] = [];
  for (const t of v.teams) {
    if (!isObj(t)) return null;
    const n = text(t.name, TEAM_MAX * 2);
    const o = text(t.owner, OWNER_MAX * 2);
    const c = typeof t.color === "string" && /^#[0-9a-f]{6}$/.test(t.color) ? t.color : null;
    if (n === null || o === null || !c) return null;
    teams.push({ name: n, color: c, owner: o });
  }
  let steps: StepRow[] | null = null;
  if (v.steps !== null) {
    if (!Array.isArray(v.steps) || v.steps.length < 1 || v.steps.length > MAX_STEPS) return null;
    steps = [];
    for (const s of v.steps) {
      if (!isObj(s)) return null;
      const upTo = num(s.upTo);
      const by = num(s.by);
      if (upTo === null || by === null) return null;
      steps.push({ upTo, by });
    }
  }
  // The auction day: a draft kept before the form had one reads back with none, and one that is no day or time is dropped, not the whole draft.
  const day = typeof v.day === "string" && v.day.length === 10 && readAt(v.day) !== null ? v.day : "";
  const time = day && typeof v.time === "string" && TIME_RE.test(v.time) ? v.time : "";
  return { name, day, time, teams, purse, unit, minSquad, maxSquad, basePrice, mode, steps, timer, bidTimer, autoSell: v.autoSell as boolean | null, autoNext, registration: v.registration, tournament: v.tournament as string | null };
}

/** The draft kept in the tab, or null: none, not whole, or older than 30 minutes (or from a clock ahead of this one). */
export function readDraft(raw: string | null, now: number): Form | null {
  if (!raw || raw.length > 20_000) return null;
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(o) || o.v !== 1 || typeof o.at !== "number" || !isObj(o.form)) return null;
  if (now - o.at > DRAFT_FOR_MS || o.at - now > 60_000) return null;
  return readForm(o.form);
}

/** What is kept in the tab for a draft made at `now`. */
export function writeDraft(form: Form, now: number): string {
  return JSON.stringify({ v: 1, at: now, form });
}

/** The limits a field's helper text and steppers go by. */
export const LIMITS = { amount: MAX_AMOUNT, squad: MAX_SQUAD, timer: MAX_TIMER, steps: MAX_STEPS, teams: MAX_TEAMS, minTeams: MIN_TEAMS } as const;
