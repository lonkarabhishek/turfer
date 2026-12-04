import { AWARD_KEYS } from "./awards";
import { draftSettings, type Draft, type DraftKind } from "./draft";
import { allowedPlayoffs, eachChoices, eachOf, makeFixtures, snapEach } from "./fixtures";
import { whenLabel } from "./format";
import { cleanText, readDay } from "./payload";
import { PLAYOFF_COPY, planSummary, playoffChoices, TRI_MATCHES } from "./plan";
import { MAX_OVERS, MAX_SERIES, MAX_TEAMS, NAME_MAX, TEAM_MAX, type Playoffs, type Settings } from "./types";

/**
 * Setting a tournament up by saying it (the site owner, 4 Dec 2026:
 * "please let AI help here. With anything. Say i want 4 matches per team
 * before playoffs. Or change playoffs things differently etc etc. Whatever
 * the user types help him make the tournament easily. Gen UI can be
 * useful here"). On /tournament/new the organiser types what they want;
 * the model (lib/ai/tournamentDraft.ts) only READS it into the fields
 * below, and everything after that is this file, in code:
 *
 *  - applyAssist puts what was read onto the form as it stands, fitted to
 *    what a tournament can be (a tri-series is three teams, semi-finals
 *    need four, an odd number of teams cannot all play an odd number of
 *    matches), and says in its own words what it set (did) and what it
 *    could not do as asked (notes). No sentence of the model's is shown.
 *  - assistPreview is the plan the form now makes, from the same engine
 *    that will make the fixtures, so the card can never show a match the
 *    tournament will not have.
 *  - assistOffers are the things the message left unsaid, each with the
 *    choices this tournament can take; the card draws them as buttons
 *    (withOffer applies one with no model call).
 *
 * The helper never creates anything: it fills in the form, which the
 * organiser checks and sends as before. Pure, relative imports only,
 * tested in assist.test.ts (npm run test:tournament).
 */

export const ASSIST_TEXT_MAX = 400;
export const ASSIST_TEXT_MIN = 3;

/** Things people ask for that a tournament here cannot be yet. */
export const ASSIST_CANNOT = ["quarter_finals", "groups", "third_place", "knockout", "schedule", "players", "venue", "other"] as const;
export type AssistCannot = (typeof ASSIST_CANNOT)[number];

/** Things people ask the meaning of. */
export const ASSIST_EXPLAIN = ["ipl", "semis", "final", "each", "nrr", "awards", "private"] as const;
export type AssistExplain = (typeof ASSIST_EXPLAIN)[number];

/** What the model read in the message. null: not said, so it stays as it is. */
export type AssistRead = {
  name: string | null;
  format: "league" | "series" | "tri" | null;
  /** Every team's name after the change, in order, when the message names, adds, removes or renames teams. */
  teams: string[] | null;
  /** How many teams, when only a number was said. */
  team_count: number | null;
  /** League matches each team plays (a league or a tri-series). */
  matches_each: number | null;
  /** A two-team series' matches. */
  series_matches: number | null;
  playoffs: Playoffs | null;
  overs: number | null;
  /** YYYY-MM-DD. */
  starts: string | null;
  ends: string | null;
  awards: string[] | null;
  points: { win: number | null; tie: number | null; no_result: number | null; loss: number | null } | null;
  visibility: "public" | "private" | null;
  cannot: string[];
  explain: string[];
};

export const NOTHING_READ: AssistRead = { name: null, format: null, teams: null, team_count: null, matches_each: null, series_matches: null, playoffs: null, overs: null, starts: null, ends: null, awards: null, points: null, visibility: null, cannot: [], explain: [] };

const CANNOT_SAYS: Record<AssistCannot, string> = {
  quarter_finals: "Quarter-finals are not here yet. The playoffs can be semi-finals, IPL style or a final.",
  groups: "Groups are not here yet: it is one table for all the teams. Fewer matches per team keeps it short.",
  third_place: "A third-place match is not made for you. After you create, add it under Matches with Add a match.",
  knockout: "A straight knockout is not here yet: every tournament starts with league matches. Pick few matches per team and semi-finals to keep it short.",
  schedule: "Each match's day and time are set after you create: open Matches and tap the pencil on a match.",
  players: "Players are added when a match is scored, not here.",
  venue: "Pick the venue under Venue, dates and points below.",
  other: "Some of that cannot be set here. Check the form below for what can.",
};

const EXPLAIN_SAYS: Record<AssistExplain, string> = {
  ipl: `IPL style: ${PLAYOFF_COPY.ipl.says}`,
  semis: `Semi-finals: ${PLAYOFF_COPY.semis.says}`,
  final: `Final only: ${PLAYOFF_COPY.final.says}`,
  each: "League matches per team is how many matches every team plays before the playoffs. Everyone playing everyone once is one less than the number of teams.",
  nrr: "Teams level on points are split by net run rate: runs scored per over minus runs given away per over.",
  awards: "Awards are named by you; for matches scored live the page also shows who leads each one.",
  private: "Private means only people with the link can see it. Public also puts it on TapTurf's Live page.",
};

export type AssistResult = {
  form: Draft;
  /** What was set, a few words each, in the order the form has them. */
  did: string[];
  /** What could not be done as asked, and what was done instead; then anything explained. */
  notes: string[];
  /** The fields this message set, so the card does not ask about them again. */
  said: AssistField[];
};

export type AssistField = "teams" | "each" | "playoffs" | "overs";

const formatOf = (kind: DraftKind): Settings["format"] => (kind === "playoffs" ? "league" : kind);
const whole = (x: unknown, lo: number, hi: number): number | null => (typeof x === "number" && Number.isFinite(x) ? Math.max(lo, Math.min(hi, Math.round(x))) : null);
const lower = (s: string) => s.toLowerCase();

/** The playoffs a form has now. */
export function playoffsOf(d: Draft): Playoffs {
  return draftSettings(d).playoffs;
}

/** The league matches each team plays by a form (0 for a series). */
export function eachNow(d: Draft): number {
  return eachOf(draftSettings(d), d.teams.length);
}

const KIND_SAYS: Record<Settings["format"], string> = { league: "League", tri: "Tri-series", bilateral: "Two-team series" };
const PLAYOFF_DID: Record<Playoffs, string> = { semis: "Semi-finals", ipl: "IPL-style playoffs", final: "A final for the top two", none: "No playoffs" };

/** Names as typed: cleaned, none blank, none twice (any case), sixteen at most. */
function readNames(x: unknown): { names: string[]; cut: boolean } | null {
  if (!Array.isArray(x)) return null;
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of x) {
    const n = cleanText(raw, TEAM_MAX);
    if (!n || seen.has(lower(n))) continue;
    seen.add(lower(n));
    names.push(n);
  }
  return names.length >= 2 ? { names: names.slice(0, MAX_TEAMS), cut: names.length > MAX_TEAMS } : null;
}

function resize(rows: Draft["teams"], n: number): Draft["teams"] {
  const next = rows.slice(0, n).map((t) => ({ ...t }));
  while (next.length < n) next.push({ name: "", short: "" });
  return next;
}

/**
 * What was read, put onto the form. today: India's day (YYYY-MM-DD), for
 * the dates it will take (today up to a year on).
 */
export function applyAssist(before: Draft, read: AssistRead, today: string): AssistResult {
  const notes: string[] = [];
  const said: AssistField[] = [];
  const was = formatOf(before.kind);

  // The teams: a full list of names, or a number.
  let rows = before.teams.map((t) => ({ ...t }));
  const named = readNames(read.teams);
  const count = named ? null : whole(read.team_count, 2, MAX_TEAMS);
  if (named) {
    const old = new Map(before.teams.filter((t) => t.name.trim()).map((t) => [lower(t.name.trim()), t]));
    rows = named.names.map((n) => ({ name: n, short: old.get(lower(n))?.short ?? "" }));
    // A number said with the names is how many teams there are: "8 teams, two of them Titans and Kings" is eight rows, two named.
    const keep = whole(read.team_count, 2, MAX_TEAMS) ?? 0;
    if (keep > rows.length) rows = resize(rows, keep);
    if (named.cut) notes.push(`A tournament takes up to ${MAX_TEAMS} teams, so the first ${MAX_TEAMS} are in.`);
    said.push("teams");
  } else if (count !== null) {
    if (typeof read.team_count === "number" && read.team_count > MAX_TEAMS) notes.push(`A tournament takes up to ${MAX_TEAMS} teams.`);
    rows = resize(rows, count);
  }
  const teamsSaid = !!named || count !== null;

  // The format: the teams decide when they do not fit what was asked.
  const asked: Settings["format"] | null = read.format === "series" ? "bilateral" : read.format === "league" || read.format === "tri" ? read.format : null;
  let format: Settings["format"] = asked ?? was;
  if (teamsSaid) {
    const n = rows.length;
    const fit: Settings["format"] = n === 2 ? "bilateral" : n === 3 ? (format === "bilateral" ? "tri" : format) : "league";
    if (asked && fit !== asked) {
      notes.push(asked === "tri" ? `A tri-series is three teams, so with ${n} it is ${n === 2 ? "a two-team series" : "a league"}.` : asked === "bilateral" ? `A series is two teams, so with ${n} it is ${n === 3 ? "a tri-series" : "a league"}.` : "A league needs three teams or more, so two is a series.");
    }
    format = fit;
  } else if (format === "bilateral") rows = resize(rows, 2);
  else if (format === "tri") rows = resize(rows, 3);
  else if (rows.length < 3) rows = resize(rows, 4);
  const n = rows.length;

  // What comes after the league.
  let playoffs: Playoffs = read.playoffs === "none" || read.playoffs === "final" || read.playoffs === "semis" || read.playoffs === "ipl" ? read.playoffs : format === was ? playoffsOf(before) : format === "league" ? (was === "tri" && !before.triFinal ? "none" : before.playoffs) : format === "tri" && before.triFinal ? "final" : "none";
  const wanted = read.playoffs !== null && playoffs === read.playoffs;
  if (wanted) said.push("playoffs");
  const allowed = allowedPlayoffs({ format }, n);
  if (!allowed.includes(playoffs)) {
    const fits: Playoffs = allowed.includes("final") ? "final" : "none";
    if (wanted || format === was) {
      notes.push(format === "bilateral" ? "A two-team series has no playoffs: the side with more wins takes it." : format === "tri" ? "A tri-series can have a final for the top two, not semi-finals." : `${PLAYOFF_DID[playoffs]} need four teams, so with ${n} it is a final for the top two.`);
    }
    playoffs = fits;
  }
  const kind: DraftKind = format === "league" ? (playoffs === "none" ? "league" : "playoffs") : format;

  // The league matches each team plays, or a series' length.
  let each: number | null = format === "league" && was === "league" ? (before.each ?? null) : null;
  // A league with no number goes by its legs: 2 is home and away, following the teams.
  let twice = format === "league" && was === "league" && each === null && before.legs === 2;
  let legs = before.legs;
  let series = before.series;
  const want = whole(read.matches_each, 1, 999);
  if (format === "league") {
    if (want !== null) {
      const fits = snapEach(n, want)!;
      if (fits !== want) {
        const most = eachChoices(n).at(-1)!;
        notes.push(want > most ? `The most is ${most} league matches each with ${n} teams.` : `${n} teams cannot all play ${want} (one team would be a match short), so it is ${fits} each.`);
      }
      each = fits;
      twice = false;
      said.push("each");
    } else if (each !== null) {
      const fits = snapEach(n, each)!;
      if (fits !== each) notes.push(`With ${n} teams, ${each} league matches each does not work out, so it is ${fits}.`);
      each = fits;
    }
    // Everyone once and home and away are "follow the teams": they stay what they say as teams are added.
    if (each === 2 * (n - 1)) twice = true;
    if (each === n - 1 || each === 2 * (n - 1)) each = null;
    legs = twice ? 2 : 1;
  } else if (format === "tri") {
    if (want !== null) {
      const fits = TRI_MATCHES.reduce((best, x) => (Math.abs(x.each - want) < Math.abs(best.each - want) ? x : best));
      if (fits.each !== want) notes.push(`In a tri-series each team plays 2, 4, 6 or 8 league matches, so it is ${fits.each}.`);
      legs = fits.legs;
      said.push("each");
    } else if (was !== "tri") legs = 1;
  } else {
    const m = whole(read.series_matches ?? read.matches_each, 1, 999);
    if (m !== null) {
      if (m > MAX_SERIES) notes.push(`A series is up to ${MAX_SERIES} matches.`);
      series = Math.min(MAX_SERIES, m);
      said.push("each");
    }
  }

  const overs = whole(read.overs, 1, 999);
  if (overs !== null) {
    if (overs > MAX_OVERS) notes.push(`A side bats up to ${MAX_OVERS} overs.`);
    said.push("overs");
  }

  // Dates: real days from today to a year on; a tri-series has one.
  const horizon = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  const day = (x: string | null) => {
    const d = x === null ? null : readDay(x);
    if (x !== null && (d === null || d < today || d > horizon)) notes.push("That date did not read as a day from today on. Pick it under Venue, dates and points below.");
    return d !== null && d >= today && d <= horizon ? d : null;
  };
  const starts = day(read.starts) ?? before.starts;
  const endAsked = read.ends === read.starts && read.ends !== null ? null : day(read.ends);
  let ends = endAsked ?? before.ends;
  if (endAsked && starts && endAsked < starts) notes.push("The last day came out before the first, so only the first is set. Pick the other under Venue, dates and points below.");
  if (format === "tri" || (ends && starts && ends < starts)) ends = "";

  const awards = Array.isArray(read.awards) ? AWARD_KEYS.filter((k) => (read.awards as string[]).includes(k)) : null;
  const p = read.points;
  const pt = (x: number | null | undefined, old: number) => whole(x, 0, 99) ?? old;
  const points = p ? { win: pt(p.win, before.points.win), tie: pt(p.tie, before.points.tie), nr: pt(p.no_result, before.points.nr), loss: pt(p.loss, before.points.loss) } : before.points;
  const name = read.name === null ? null : cleanText(read.name, NAME_MAX);

  const form: Draft = {
    name: name || before.name,
    kind,
    legs,
    ...(each !== null ? { each } : {}),
    // The league's own choice is kept while the form is on another format.
    playoffs: format === "league" && playoffs !== "none" ? playoffs : before.playoffs,
    triFinal: format === "tri" ? playoffs === "final" : before.triFinal,
    series,
    teams: rows,
    overs: overs !== null ? Math.min(MAX_OVERS, overs) : before.overs,
    points,
    venue: before.venue,
    starts,
    ends,
    ...(read.visibility === "public" || read.visibility === "private" ? { listed: read.visibility === "public" } : typeof before.listed === "boolean" ? { listed: before.listed } : {}),
    ...(awards ? { awards: [...awards] } : before.awards ? { awards: before.awards } : {}),
  };

  for (const c of new Set(read.cannot)) if ((ASSIST_CANNOT as readonly string[]).includes(c)) notes.push(CANNOT_SAYS[c as AssistCannot]);
  for (const e of new Set(read.explain)) if ((ASSIST_EXPLAIN as readonly string[]).includes(e)) notes.push(EXPLAIN_SAYS[e as AssistExplain]);

  return { form, did: didOf(before, form, said), notes: [...new Set(notes)], said };
}

const sameTeams = (a: Draft["teams"], b: Draft["teams"]) => a.length === b.length && a.every((t, i) => t.name.trim() === b[i].name.trim());

/** What changed between two forms, a few words each. said: what the message itself set, which is named even when it was that already (so "4 matches each" is answered). */
export function didOf(a: Draft, b: Draft, said: readonly AssistField[] = []): string[] {
  const out: string[] = [];
  const fa = formatOf(a.kind);
  const fb = formatOf(b.kind);
  if (b.name.trim() !== a.name.trim() && b.name.trim()) out.push(`Named ${b.name.trim()}`);
  if (fa !== fb) out.push(KIND_SAYS[fb]);
  if (!sameTeams(a.teams, b.teams)) {
    const names = b.teams.map((t) => t.name.trim()).filter(Boolean);
    out.push(names.length === b.teams.length && names.join(", ").length <= 60 ? `Teams: ${names.join(", ")}` : `${b.teams.length} teams${names.length ? `, ${names.length} named` : ""}`);
  }
  if (fb === "bilateral") {
    if (fa !== fb || a.series !== b.series || said.includes("each")) out.push(`${b.series} ${b.series === 1 ? "match" : "matches"} in the series`);
  } else if (fa !== fb || eachNow(a) !== eachNow(b) || said.includes("each")) out.push(`${eachNow(b)} league ${eachNow(b) === 1 ? "match" : "matches"} each`);
  if (fb !== "bilateral" && (fa !== fb || playoffsOf(a) !== playoffsOf(b) || said.includes("playoffs"))) out.push(fb === "tri" ? (playoffsOf(b) === "final" ? "A final for the top two" : "No final") : PLAYOFF_DID[playoffsOf(b)]);
  if (a.overs !== b.overs || said.includes("overs")) out.push(`${b.overs} ${b.overs === 1 ? "over" : "overs"} a side`);
  const when = whenLabel({ format: fb, starts: b.starts || null, ends: b.ends || null });
  if ((a.starts !== b.starts || a.ends !== b.ends) && when) out.push(when);
  const aw = (d: Draft) => AWARD_KEYS.filter((k) => (d.awards ?? []).includes(k));
  if (aw(a).join() !== aw(b).join()) out.push(aw(b).length === 0 ? "No awards" : aw(b).length === AWARD_KEYS.length ? "All five awards" : `${aw(b).length} ${aw(b).length === 1 ? "award" : "awards"}`);
  if (a.points.win !== b.points.win || a.points.tie !== b.points.tie || a.points.nr !== b.points.nr || a.points.loss !== b.points.loss) out.push(`Points: win ${b.points.win}, tie ${b.points.tie}, no result ${b.points.nr}${b.points.loss ? `, loss ${b.points.loss}` : ""}`);
  if ((a.listed !== false) !== (b.listed !== false)) out.push(b.listed === false ? "Private: by its link only" : "Public");
  return out;
}

export type AssistPreview = {
  /** "20 matches in all: 16 in the league, then ..." */
  summary: string;
  /** The first league round, as "Titans v Kings". */
  opens: string[];
  /** League matches after those. */
  more: number;
  /** What comes after the league, in the setup screen's own words; null for none. */
  after: string | null;
};

/** The plan a form makes now, from the engine that makes the fixtures. */
export function assistPreview(d: Draft): AssistPreview {
  const settings = draftSettings(d);
  const ids = d.teams.map((_, i) => i + 1);
  const nameOf = (id: number | null) => (id === null ? "" : d.teams[id - 1]?.name.trim() || `Team ${id}`);
  const league = makeFixtures(settings, ids).filter((f) => f.stage === "league");
  const first = league.filter((f) => f.round === league[0]?.round).slice(0, 4);
  return {
    summary: planSummary(settings, d.teams.length),
    opens: first.map((f) => `${nameOf(f.home)} v ${nameOf(f.away)}`),
    more: league.length - first.length,
    after: settings.format === "bilateral" ? null : settings.format === "tri" ? (settings.playoffs === "final" ? "Then a final for the top two." : "No final: the team on top of the table wins.") : PLAYOFF_COPY[settings.playoffs].says,
  };
}

export type AssistOffer =
  | { field: "each"; label: string; value: number; choices: { value: number; label: string }[] }
  | { field: "playoffs"; label: string; value: Playoffs; choices: { value: Playoffs; label: string }[] }
  | { field: "overs"; label: string; value: number; choices: { value: number; label: string }[] }
  | { field: "teams"; label: string; unnamed: number };

export const ASSIST_OVERS: readonly number[] = [5, 6, 8, 10, 20];

/**
 * What is still worth a look after a message: each thing it did not say
 * (settled: said by this message or any before it, or picked on a card),
 * with the choices this tournament can take. A series has its length and
 * overs only.
 */
export function assistOffers(d: Draft, settled: readonly AssistField[]): AssistOffer[] {
  const out: AssistOffer[] = [];
  const format = formatOf(d.kind);
  const n = d.teams.length;
  const open = (f: AssistField) => !settled.includes(f);
  if (open("each") && format === "league") {
    const now = eachNow(d);
    const all = eachChoices(n);
    const pick = [...new Set([2, 3, 4, 5, 6, n - 1, now].filter((k) => all.includes(k)))].sort((x, y) => x - y);
    out.push({ field: "each", label: "League matches per team", value: now, choices: pick.map((k) => ({ value: k, label: k === n - 1 ? `${k} (everyone once)` : String(k) })) });
  }
  if (open("each") && format === "tri") out.push({ field: "each", label: "League matches per team", value: eachNow(d), choices: TRI_MATCHES.map((x) => ({ value: x.each, label: String(x.each) })) });
  if (open("playoffs") && format === "league") out.push({ field: "playoffs", label: "After the league", value: playoffsOf(d), choices: playoffChoices(n, true).map((p) => ({ value: p, label: PLAYOFF_COPY[p].label })) });
  if (open("playoffs") && format === "tri") out.push({ field: "playoffs", label: "A final for the top two?", value: playoffsOf(d), choices: [{ value: "final", label: "Yes" }, { value: "none", label: "No" }] });
  if (open("overs")) out.push({ field: "overs", label: "Overs a side", value: d.overs, choices: [...new Set([...ASSIST_OVERS, d.overs])].sort((x, y) => x - y).map((o) => ({ value: o, label: String(o) })) });
  const unnamed = d.teams.filter((t) => !t.name.trim()).length;
  if (open("teams") && unnamed) out.push({ field: "teams", label: `${unnamed === n ? "The teams have" : unnamed === 1 ? "One team has" : `${unnamed} teams have`} no name yet. Type them here ("teams are Titans, Kings...") or in the form below.`, unnamed });
  return out;
}

/** One choice picked on the card, put onto the form through the same rules as a message. */
export function withOffer(d: Draft, field: "each" | "playoffs" | "overs", value: number | Playoffs, today: string): Draft {
  const read: AssistRead = { ...NOTHING_READ, ...(field === "each" ? (formatOf(d.kind) === "bilateral" ? { series_matches: value as number } : { matches_each: value as number }) : field === "playoffs" ? { playoffs: value as Playoffs } : { overs: value as number }) };
  return applyAssist(d, read, today).form;
}

/** The form as the model is told it, a few plain lines. */
export function assistContext(d: Draft): string {
  const s = draftSettings(d);
  const n = d.teams.length;
  const names = d.teams.map((t, i) => (t.name.trim() ? `"${cleanText(t.name, TEAM_MAX)}"` : `(team ${i + 1}, no name yet)`));
  const awards = AWARD_KEYS.filter((k) => (d.awards ?? []).includes(k));
  return [
    `name: ${d.name.trim() ? `"${cleanText(d.name, NAME_MAX)}"` : "(none yet)"}`,
    `format: ${s.format === "bilateral" ? "series" : s.format}`,
    `teams (${n}): ${names.join(", ")}`,
    s.format === "bilateral" ? `series_matches: ${d.series}` : `matches_each: ${eachOf(s, n)}${s.format === "league" ? ` (everyone once is ${n - 1})` : ""}`,
    `playoffs: ${s.playoffs}`,
    `overs: ${d.overs}`,
    `starts: ${d.starts || "(not set)"}`,
    `ends: ${s.ends || "(not set)"}`,
    `awards: ${awards.length ? awards.join(", ") : "(none)"}`,
    `points: win ${d.points.win}, tie ${d.points.tie}, no_result ${d.points.nr}, loss ${d.points.loss}`,
    `visibility: ${d.listed === false ? "private" : "public"}`,
  ].join("\n");
}

/** The words on the helper itself (never "book", no hurry). */
export const ASSIST_COPY = {
  title: "Describe it, and it is set up",
  hint: "Say it your way: teams, matches per team, what comes after the league, overs, the date.",
  again: "Anything to change? Say it.",
  button: "Set it up",
  examples: ["6 teams, 4 matches each, then IPL-style playoffs, 8 overs", "Tri-series: Titans, Kings and Royals this Sunday, no final", "Best of 5 between Warriors and Coolers, 10 overs"],
  did: "Set",
  nothing: "I could not find anything to set in that. Say the teams, the matches per team, or what comes after the league.",
  pick: "Still yours to pick",
  check: "The form below has all of it. Check it over, then create.",
  undo: "Undo",
  signIn: "Sign in to keep using this",
  signInWhy: "You have used today's free tries. What you filled in stays here while you sign in.",
  busy: "Too many tries just now. Give it a few minutes, or fill in the form below.",
  failed: "That did not go through. Try once more, or fill in the form below.",
  off: "The helper is not available right now. The form below works as always.",
} as const;
