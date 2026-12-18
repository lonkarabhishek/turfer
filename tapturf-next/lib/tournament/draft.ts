import { readKind, type MatchKind } from "../cricket/kind";
import { AWARD_KEYS, type AwardKey } from "./awards";
import { legsOf } from "./fixtures";
import { leagueEach } from "./plan";
import { MAX_EACH, MAX_SERIES, MAX_TEAMS, NAME_MAX, SHORT_MAX, TEAM_MAX, type Legs, type Points, type Settings, type Venue } from "./types";

/**
 * Starting a live tournament takes a sign-in (the site owner, 29 Nov 2026:
 * "for starting a tournament make sure someone is logged in as well"), and
 * signing in leaves the page (/login, then back). So what the organiser
 * filled in on /tournament/new waits in this tab while they sign in, and
 * the form opens with it when they are back: Create is then one tap.
 *
 * sessionStorage only (this tab, gone when it closes), 30 minutes, the
 * form's own fields and nothing else: no secret, no account. A draft that
 * does not read whole is no draft. Relative imports only
 * (npm run test:tournament).
 */

export const DRAFT_KEY = "tapturf_tournament_draft_v1";
export const DRAFT_FOR_MS = 30 * 60_000;

export type DraftKind = "league" | "playoffs" | "bilateral" | "tri";
const KINDS: readonly DraftKind[] = ["league", "playoffs", "bilateral", "tri"];

/** The create form as it stands (components/tournament/TournamentCreate.tsx). */
export type Draft = {
  name: string;
  kind: DraftKind;
  /** A tri-series' times round; a league's when it has no `each`: 2 is home and away, anything else once. */
  legs: Legs;
  /** A league's matches per team, when the organiser picked a number that is neither; absent: by its legs, following the teams (lib/tournament/plan.ts leagueEach, pickEach). */
  each?: number;
  playoffs: "semis" | "final" | "ipl";
  triFinal: boolean;
  series: number;
  teams: { name: string; short: string }[];
  overs: number;
  points: Points;
  venue: Venue | null;
  starts: string;
  ends: string;
  /** Public or Private (lib/live/visibility.ts). Kept only when Private was picked: left out, it is the default, Public. */
  listed?: boolean;
  /** The awards picked (lib/tournament/awards.ts); absent in a draft from before awards. */
  awards?: AwardKey[];
  /** What kind of cricket every match is (lib/cricket/kind.ts); absent: not said. Sent as the settings' `kind`. */
  cricket?: MatchKind | null;
};

/** The words on the create screen about signing in (never "book", no hurry). */
export const SIGN_IN_COPY = {
  /** The button for someone signed out. */
  button: "Sign in to create",
  /** Under it, signed out. */
  why: "Starting a tournament needs a sign-in, so it is kept with your account and you can manage it from any phone. What you filled in stays here while you sign in.",
  /** Under the button, signed in. */
  kept: "It is kept with your account, so you can manage it from any phone.",
  /** Over the form, back from signing in with the draft in place. */
  back: "You're signed in. Check it over, then create.",
  /** The Tournament Manager's "Go live", signed out. */
  goLive: "Sign in to go live",
  goLiveWhy: "Going live needs a sign-in, so the tournament is kept with your account.",
} as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string | null => (typeof v === "string" && v.length <= max ? v : null);
const whole = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const day = (v: unknown): string | null => (v === "" ? "" : typeof v === "string" && DAY.test(v) ? v : null);

function readVenue(v: unknown): Venue | null | undefined {
  if (v === null) return null;
  if (!isObj(v)) return undefined;
  const id = text(v.id, 40);
  const name = text(v.name, 200);
  const slug = v.slug === null ? null : text(v.slug, 200);
  const area = v.area === null ? null : text(v.area, 200);
  if (!id || !name || slug === undefined || area === undefined) return undefined;
  if ((v.slug !== null && slug === null) || (v.area !== null && area === null)) return undefined;
  return { id, slug, name, area };
}

function readPoints(v: unknown): Points | null {
  if (!isObj(v)) return null;
  const win = whole(v.win, 0, 99);
  const tie = whole(v.tie, 0, 99);
  const nr = whole(v.nr, 0, 99);
  const loss = whole(v.loss, 0, 99);
  return win === null || tie === null || nr === null || loss === null ? null : { win, tie, nr, loss };
}

/** The draft kept in the tab, or null: none, not whole, or older than 30 minutes (or from a clock ahead of this one). */
export function readDraft(raw: string | null, now: number): Draft | null {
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

/** The create form from anything that claims to be one (a kept draft, or what the setup helper is sent): every field of the right kind and size, or null. */
export function readForm(f: unknown): Draft | null {
  if (!isObj(f)) return null;
  const name = text(f.name, NAME_MAX * 2);
  const kind = KINDS.find((k) => k === f.kind);
  const legs = f.legs === 1 || f.legs === 2 || f.legs === 3 || f.legs === 4 ? f.legs : null;
  const playoffs = f.playoffs === "semis" || f.playoffs === "final" || f.playoffs === "ipl" ? f.playoffs : null;
  const series = whole(f.series, 1, MAX_SERIES);
  const overs = whole(f.overs, 1, 50);
  const points = readPoints(f.points);
  const venue = readVenue(f.venue);
  const starts = day(f.starts);
  const ends = day(f.ends);
  if (name === null || !kind || legs === null || playoffs === null || typeof f.triFinal !== "boolean" || series === null || overs === null || !points || venue === undefined || starts === null || ends === null) return null;
  if (!Array.isArray(f.teams) || f.teams.length < 2 || f.teams.length > MAX_TEAMS) return null;
  const teams: Draft["teams"] = [];
  for (const t of f.teams) {
    if (!isObj(t)) return null;
    const n = text(t.name, TEAM_MAX * 2);
    const s = text(t.short, SHORT_MAX * 2);
    if (n === null || s === null) return null;
    teams.push({ name: n, short: s });
  }
  if (f.listed !== undefined && typeof f.listed !== "boolean") return null;
  const each = f.each === undefined ? null : whole(f.each, 1, MAX_EACH);
  if (f.each !== undefined && each === null) return null;
  // The awards picked, when the form had them (a draft from before awards has none, and the form keeps its own).
  if (f.awards !== undefined && !Array.isArray(f.awards)) return null;
  const awards = Array.isArray(f.awards) ? AWARD_KEYS.filter((k) => (f.awards as unknown[]).includes(k)) : null;
  const cricket = readKind(f.cricket);
  return { name, kind, legs, ...(each !== null ? { each } : {}), playoffs, triFinal: f.triFinal, series, teams, overs, points, venue, starts, ends, ...(typeof f.listed === "boolean" ? { listed: f.listed } : {}), ...(awards ? { awards } : {}), ...(cricket ? { cricket } : {}) };
}

/** What is kept in the tab for a draft made at `now`. */
export function writeDraft(form: Draft, now: number): string {
  return JSON.stringify({ v: 1, at: now, form });
}

/**
 * The settings a form comes to, as the create screen sends them and as
 * the setup helper previews them: a league by its matches per team (once
 * or twice round kept as legs, anything else as each), a tri-series by
 * its times round and whether it has a final, a series by its matches.
 * League + playoffs with fewer than four teams is a final.
 */
export function draftSettings(d: Draft): Settings {
  const format = d.kind === "playoffs" ? "league" : d.kind;
  const awards = d.awards ?? [];
  return {
    format,
    ...(format === "league" ? leagueEach(d.teams.length, d.each ?? null, d.legs).settings : { legs: legsOf({ format, legs: d.legs }) }),
    matches: d.kind === "bilateral" ? d.series : 0,
    playoffs: d.kind === "playoffs" ? (d.teams.length < 4 ? "final" : d.playoffs) : d.kind === "tri" && d.triFinal ? "final" : "none",
    overs: d.overs,
    points: d.points,
    venue: d.venue,
    starts: d.starts || null,
    // A tri-series has a date, not a start and an end.
    ends: d.kind !== "tri" && d.ends && (!d.starts || d.ends >= d.starts) ? d.ends : null,
    ...(typeof d.listed === "boolean" ? { listed: d.listed } : {}),
    ...(awards.length ? { awards: { has: awards } } : {}),
    ...(readKind(d.cricket) ? { kind: readKind(d.cricket)! } : {}),
  };
}
