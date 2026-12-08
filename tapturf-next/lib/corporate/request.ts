// No imports, so npm run test:corporate runs this (lib/corporate/request.test.ts).

/**
 * A turf for a corporate match (the site owner, 8 Dec 2026: "make a page
 * for Book Turf For Corporate matches? Where people from corporate want to
 * book turfs ... Get the requests in with normal details like, office
 * name, contact details etc. Then turf requirements"). Someone from an
 * office says who they are and what they need on /corporate-turf-booking
 * (components/corporate/CorporateForm.tsx), which posts to
 * POST /api/corporate-request (lib/corporate/route.ts), kept in
 * private.corporate_requests (20270101_corporate_requests.sql). TapTurf's
 * team is emailed the request and the sender a confirmation
 * (lib/corporate/mail.ts); the team then finds a turf by hand and replies
 * on that email thread. Nothing is reserved or paid by sending this.
 *
 * This file is what a request is: its fields, their limits (the same as the
 * migration's checks), the one check the form and the route share, and
 * every word a person reads. The page's name is the site owner's own; the
 * rest of the words say what really happens (we search, we reply by
 * email) and never promise a time, a price or a turf. No sign-in is asked
 * and no account is kept.
 */

export const CORPORATE_PATH = "/corporate-turf-booking";
export const CORPORATE_API = "/api/corporate-request";

export const SPORTS = [
  ["cricket", "Cricket"],
  ["box-cricket", "Box cricket"],
  ["football", "Football"],
  ["badminton", "Badminton"],
  ["pickleball", "Pickleball"],
  ["tennis", "Tennis"],
  ["basketball", "Basketball"],
  ["volleyball", "Volleyball"],
  ["other", "Something else"],
] as const;
export type Sport = (typeof SPORTS)[number][0];

export const KINDS = [
  ["match", "One match", "a one-off match"],
  ["tournament", "A tournament", "several teams, one day or more"],
  ["regular", "Regular games", "every week or month"],
] as const;
export type Kind = (typeof KINDS)[number][0];

export const NEEDS = [
  ["floodlights", "Floodlights"],
  ["parking", "Parking"],
  ["washrooms", "Washrooms"],
  ["changing", "Changing rooms"],
  ["water", "Drinking water"],
  ["equipment", "Bats, balls and bibs"],
  ["umpire", "Umpire or referee"],
  ["scorer", "Scorer"],
  ["food", "Food and refreshments"],
  ["seating", "Seating for spectators"],
  ["covered", "Covered or indoor"],
  ["invoice", "GST invoice"],
] as const;
export type Need = (typeof NEEDS)[number][0];

const labelIn = (list: readonly (readonly [string, string, ...string[]])[], id: string): string => list.find(([k]) => k === id)?.[1] ?? id;
export const sportLabel = (id: string) => labelIn(SPORTS, id);
export const kindLabel = (id: string) => labelIn(KINDS, id);
export const needLabel = (id: string) => labelIn(NEEDS, id);

/** The same numbers as the migration's checks (scripts/sql-tests/corporate_requests.check.mjs holds them together). */
export const LIMITS = { companyMin: 2, company: 80, nameMin: 2, name: 60, email: 120, cityMin: 2, city: 40, area: 60, budget: 80, note: 500, playersMin: 2, players: 500, grounds: 10, hoursMax: 12, daysAhead: 180 } as const;

/** How long, in hours: what the form offers. Any half hour from 1 to 12 is taken. */
export const HOURS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12] as const;

export type CorporateRequest = {
  company: string;
  name: string;
  email: string;
  /** An Indian mobile number, ten digits. */
  phone: string;
  whatsapp: boolean;
  city: string;
  area: string | null;
  sport: Sport;
  kind: Kind;
  /** The day, "2026-12-12". */
  date: string;
  /** The day can move. */
  flexible: boolean;
  /** "18:00", or null when they are not sure yet. */
  start: string | null;
  hours: number;
  players: number;
  grounds: number;
  budget: string | null;
  needs: Need[];
  note: string | null;
};

/** What the form holds while it is typed: every field as typed. */
export type CorporateDraft = {
  company: string;
  name: string;
  email: string;
  phone: string;
  whatsapp: boolean;
  city: string;
  area: string;
  sport: string;
  kind: string;
  date: string;
  flexible: boolean;
  start: string;
  hours: string;
  players: string;
  grounds: string;
  budget: string;
  needs: string[];
  note: string;
};

export const emptyDraft = (o: Partial<CorporateDraft> = {}): CorporateDraft => ({
  company: "",
  name: "",
  email: "",
  phone: "",
  whatsapp: true,
  city: "",
  area: "",
  sport: "",
  kind: "match",
  date: "",
  flexible: false,
  start: "",
  hours: "2",
  players: "",
  grounds: "1",
  budget: "",
  needs: [],
  note: "",
  ...o,
});

export const FIELDS = ["company", "name", "email", "phone", "city", "area", "sport", "kind", "date", "start", "hours", "players", "grounds", "budget", "needs", "note"] as const;
export type CorporateField = (typeof FIELDS)[number];

/** One line: control and invisible characters and runs of spaces become one space. */
export const oneLine = (s: string) =>
  s
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060\ufeff]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Ten digits of an Indian mobile ("+91 98200 12345", "098200-12345"), or null. */
export function phone10(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

/** An email address as the migration takes it, lower case, or null. Never one at example.com and its kin: those are for examples (the prompt's own), and nobody reads them. */
export function emailOf(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  if (s.length > LIMITS.email || !/^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(s) || s.includes("..")) return null;
  return /@(?:[a-z0-9-]+\.)*example\.(?:com|org|net)$/.test(s) || /\.(?:test|example|invalid|localhost)$/.test(s) ? null : s;
}

/** A link, or the start of one: free text takes none (what is typed is emailed on, and nobody should be sent a stranger's link). */
export const hasLink = (s: string) => /https?:|www\.|:\/\//i.test(s);

/** A real calendar day, "2026-12-12". */
export function isDay(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** The day `n` days after `day`. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** India's day at `now` (ms): India is UTC+5:30 all year. */
export const indiaDay = (now: number): string => new Date(now + 330 * 60_000).toISOString().slice(0, 10);

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Sat 12 Dec 2026" (built by hand: the same words on every runtime). */
export function dayWords(day: string): string {
  if (!isDay(day)) return "";
  const d = new Date(`${day}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "6 PM", "6:30 AM" for "18:00", "06:30". */
export function clockWords(time: string): string {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!m) return "";
  const h = Number(m[1]);
  return `${h % 12 === 0 ? 12 : h % 12}${m[2] === "00" ? "" : `:${m[2]}`} ${h < 12 ? "AM" : "PM"}`;
}

export const hoursWords = (h: number) => `${h} ${h === 1 ? "hour" : "hours"}`;

/** "6 PM to 8 PM (2 hours)"; "2 hours, time to be decided" with no start. */
export function timeWords(start: string | null, hours: number): string {
  if (!start) return `${hoursWords(hours)}, time to be decided`;
  const [h, m] = start.split(":").map(Number);
  const end = (h * 60 + m + Math.round(hours * 60)) % 1440;
  const endText = `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
  return `${clockWords(start)} to ${clockWords(endText)} (${hoursWords(hours)})`;
}

/**
 * A start time as people and assistants write it ("18:00", "6 pm",
 * "6.30 PM", "0630", "18"), as "HH:MM"; null for anything else.
 */
export function readStart(raw: string): string | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, "");
  const m = /^(\d{1,2})(?:[:.]?(\d{2}))?(am|pm)?$/.exec(s);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[3] === "pm" ? 12 : 0);
  }
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** The start times the form offers: every half hour from 5 AM to 11:30 PM. */
export const START_TIMES: string[] = Array.from({ length: 38 }, (_, i) => `${String(5 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

const SPORT_IDS = new Set<string>(SPORTS.map(([id]) => id));
const KIND_IDS = new Set<string>(KINDS.map(([id]) => id));
const NEED_IDS = new Set<string>(NEEDS.map(([id]) => id));

export type Checked = { request: CorporateRequest; errors: null } | { request: null; errors: Partial<Record<CorporateField, string>> };

/**
 * A draft as a request, or what is wrong with each field in the form's own
 * words. `today`: India's day, since the day asked for is from today to
 * 180 days on. The form checks before it sends and the route checks again
 * with the same function, so nothing the form lets through is refused.
 */
export function checkDraft(d: CorporateDraft, today: string): Checked {
  const E = CORPORATE_COPY.errors;
  const errors: Partial<Record<CorporateField, string>> = {};
  const text = (field: CorporateField, raw: string, min: number, max: number, empty: string): string => {
    const s = oneLine(raw);
    if (s.length < min || (min > 0 && !/[\p{L}\p{N}]/u.test(s))) errors[field] = empty;
    else if (s.length > max) errors[field] = E.long;
    else if (hasLink(s)) errors[field] = E.link;
    return s;
  };
  const company = text("company", d.company, LIMITS.companyMin, LIMITS.company, E.company);
  const name = text("name", d.name, LIMITS.nameMin, LIMITS.name, E.name);
  const email = emailOf(d.email);
  if (!email) errors.email = E.email;
  const phone = phone10(d.phone);
  if (!phone) errors.phone = E.phone;
  const city = text("city", d.city, LIMITS.cityMin, LIMITS.city, E.city);
  const area = text("area", d.area, 0, LIMITS.area, E.long);
  if (!SPORT_IDS.has(d.sport)) errors.sport = E.sport;
  if (!KIND_IDS.has(d.kind)) errors.kind = E.pick;
  if (!isDay(d.date)) errors.date = E.date;
  else if (d.date < today) errors.date = E.past;
  else if (d.date > addDays(today, LIMITS.daysAhead)) errors.date = E.far;
  const startTyped = d.start.trim();
  const start = startTyped ? readStart(startTyped) : null;
  if (startTyped && !start) errors.start = E.start;
  const hours = Number(d.hours);
  if (!/^\d{1,2}(?:\.[05])?$/.test(d.hours.trim()) || hours < 1 || hours > LIMITS.hoursMax) errors.hours = E.hours;
  const players = /^\d{1,3}$/.test(d.players.trim()) ? Number(d.players) : NaN;
  if (!(players >= LIMITS.playersMin && players <= LIMITS.players)) errors.players = E.players;
  const grounds = /^\d{1,2}$/.test(d.grounds.trim()) ? Number(d.grounds) : NaN;
  if (!(grounds >= 1 && grounds <= LIMITS.grounds)) errors.grounds = E.grounds;
  const budget = text("budget", d.budget, 0, LIMITS.budget, E.long);
  const needs = [...new Set(d.needs)];
  if (!needs.every((n) => NEED_IDS.has(n))) errors.needs = E.pick;
  const note = text("note", d.note, 0, LIMITS.note, E.long);
  if (Object.keys(errors).length || !email || !phone) return { request: null, errors };
  return {
    errors: null,
    request: {
      company,
      name,
      email,
      phone,
      whatsapp: d.whatsapp === true,
      city,
      area: area || null,
      sport: d.sport as Sport,
      kind: d.kind as Kind,
      date: d.date,
      flexible: d.flexible === true,
      start,
      hours,
      players,
      grounds,
      budget: budget || null,
      needs: needs as Need[],
      note: note || null,
    },
  };
}

const TEXT_KEYS = ["company", "name", "email", "phone", "city", "area", "sport", "kind", "date", "start", "hours", "players", "grounds", "budget", "note"] as const;
const BODY_KEYS = new Set<string>([...TEXT_KEYS, "whatsapp", "flexible", "needs", "website"]);

/**
 * A POST body as a request: the draft's own keys and nothing else, strings
 * where the form has strings. Null for a body that is no request; `trap`
 * for one with the hidden field filled in (a person never sees it, so
 * whatever filled it in is told all is well and nothing is kept).
 */
export function parseRequest(body: unknown, today: string): Checked | "trap" | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  if (Object.keys(b).some((k) => !BODY_KEYS.has(k))) return null;
  if (typeof b.website === "string" && b.website.trim()) return "trap";
  const d = emptyDraft();
  for (const k of TEXT_KEYS) {
    const v = b[k];
    if (v == null) continue;
    if (typeof v !== "string" || v.length > 2000) return null;
    d[k] = v;
  }
  for (const k of ["whatsapp", "flexible"] as const) {
    if (b[k] != null && typeof b[k] !== "boolean") return null;
  }
  d.whatsapp = b.whatsapp !== false;
  d.flexible = b.flexible === true;
  if (b.needs != null) {
    if (!Array.isArray(b.needs) || b.needs.length > 30 || !b.needs.every((s) => typeof s === "string")) return null;
    d.needs = b.needs as string[];
  }
  return checkDraft(d, today);
}

/** The body the form sends for a draft (`website`: the hidden field, empty for a person). */
export const requestBody = (d: CorporateDraft, website = ""): Record<string, unknown> => ({ ...d, website });

/** What POST /api/corporate-request answers. mailed: the confirmation email went to the address given. */
export type CorporateReply = { ok: true; ref: string | null; mailed: boolean } | { ok: false; error: "bad" | "busy" | "unavailable"; fields?: CorporateField[] };

export type Fact = { label: string; value: string };

/** The requirements, line by line: what the turf has to be. The same lines in both emails, on the sent screen and in the admin. */
export function needFacts(r: CorporateRequest): Fact[] {
  return [
    { label: "City", value: r.area ? `${r.city} (${r.area})` : r.city },
    { label: "Sport", value: sportLabel(r.sport) },
    { label: "For", value: kindLabel(r.kind) },
    { label: "Day", value: `${dayWords(r.date)}${r.flexible ? " (the day can move)" : ""}` },
    { label: "Time", value: timeWords(r.start, r.hours) },
    { label: "Players", value: String(r.players) },
    { label: "Grounds or courts", value: String(r.grounds) },
    ...(r.budget ? [{ label: "Budget", value: r.budget }] : []),
    ...(r.needs.length ? [{ label: "Must have", value: r.needs.map(needLabel).join(", ") }] : []),
    ...(r.note ? [{ label: "Note", value: r.note }] : []),
  ];
}

/** "+91 98200 12345". */
export const phoneWords = (p: string) => `+91 ${p.slice(0, 5)} ${p.slice(5)}`;

/** Who is asking. */
export function contactFacts(r: CorporateRequest): Fact[] {
  return [
    { label: "Office", value: r.company },
    { label: "Contact", value: r.name },
    { label: "Email", value: r.email },
    { label: "Phone", value: `${phoneWords(r.phone)}${r.whatsapp ? " (on WhatsApp)" : " (not on WhatsApp)"}` },
  ];
}

/** "Acme India, Cricket, Sat 12 Dec 2026, Pune": a request in one line. */
export const oneLineOf = (r: Pick<CorporateRequest, "company" | "sport" | "date" | "city">) => [r.company, sportLabel(r.sport), dayWords(r.date), r.city].filter(Boolean).join(", ");

export const TEAM_EMAIL = "info@tapturf.in";

/**
 * Every word of the page and its form. The page's name is the site owner's
 * ("Book Turf For Corporate matches"); everything under it says what
 * happens: you tell us, we search, we reply by email. Never a time by which
 * we answer, a price, or a promise that a turf is held.
 */
export const CORPORATE_COPY = {
  title: "Book a turf for your corporate match",
  lead: "Office cricket, a football evening, an inter-team tournament: tell us what you need and our team looks for turfs that fit. We reply by email.",
  steps: [
    ["Send what you need", "Your office, the city, the day and how many are playing."],
    ["We search", "Our team looks for turfs that fit and checks with them."],
    ["We reply by email", "On the same thread as your confirmation, with what we found."],
  ],
  free: "Sending a request costs nothing, and nothing is reserved or paid by sending it.",
  ai: {
    title: "Using Copilot, ChatGPT or Claude?",
    lead: "Copy this prompt into your assistant. It asks you what it needs, then gives you a link that opens this form filled in. You check it and press Send.",
    copy: "Copy the prompt",
    copied: "Copied",
    paste: "Already have your assistant's answer?",
    pasteHint: "Paste the link or the lines it gave you.",
    fill: "Fill the form",
    filled: "Filled in. Check every field, then send.",
    filledNone: "Nothing in that could be read. Paste the link or the lines your assistant gave you, or fill the form in below.",
  },
  form: {
    about: "About your office",
    company: "Office or company name",
    name: "Your name",
    email: "Work email",
    emailHint: "We reply here, and send a copy of this request.",
    phone: "Mobile number",
    phoneHint: "In case a turf needs a quick answer.",
    whatsapp: "This number is on WhatsApp",
    need: "What you need",
    city: "City",
    area: "Preferred area",
    optional: "Optional",
    sport: "Sport",
    sportPick: "Pick a sport",
    kind: "This is for",
    date: "Day",
    flexible: "The day can move if needed",
    start: "Start time",
    startAny: "Not sure yet",
    hours: "How long",
    players: "Players",
    playersHint: "Everyone who will play.",
    grounds: "Grounds or courts",
    budget: "Budget",
    budgetHint: "In your own words: per hour, or in all.",
    needs: "Must have",
    note: "Anything else",
    noteHint: "Team sizes, the format, a trophy ceremony. No links, please.",
    send: "Send the request",
    sending: "Sending…",
    seen: "Only TapTurf's team sees what you send.",
    privacy: "Privacy",
    fix: "Check the fields marked below.",
  },
  sent: {
    title: "Your request is in",
    mailed: (email: string) => `We've emailed a copy to ${email}. We're now searching for a turf for you: stay tuned, and keep an eye on that email thread. We reply there.`,
    notMailed: (email: string) => `We're now searching for a turf for you, and will email you at ${email}.`,
    ref: "Your reference",
    again: "Send another request",
  },
  failed: `Couldn't send just now. Try again, or email the details to ${TEAM_EMAIL}.`,
  busy: "That's a lot of requests from here in a short time. Try again in a few minutes.",
  emailInstead: "Email these details instead",
  errors: {
    company: "Type your office or company name.",
    name: "Type your name.",
    email: "Type an email address we can reply to.",
    phone: "Type a 10-digit mobile number.",
    city: "Type the city.",
    sport: "Pick a sport.",
    pick: "Pick one of the choices.",
    date: "Pick the day.",
    past: "That day has gone by. Pick today or a later day.",
    far: "Pick a day in the next 6 months.",
    start: "Pick a start time, or leave it as not sure yet.",
    hours: "Pick how long, from 1 to 12 hours.",
    players: "How many will play? A number from 2 to 500.",
    grounds: "A number from 1 to 10.",
    long: "That's too long. Please shorten it.",
    link: "Please leave links out.",
  },
} as const;

/**
 * The page's head: the title is the site owner's own name for the page; the
 * description says what happens. Both are his to approve before the page
 * goes live (titles and descriptions always are).
 */
export const CORPORATE_META = {
  title: "Book a Turf for Corporate Matches",
  description: "Planning an office cricket match, a football evening or a corporate tournament? Tell TapTurf your city, day and team size. Our team looks for turfs that fit and replies by email.",
} as const;

/** What the page tells an assistant that reads it, in plain sentences under the form. */
export const AI_NOTES = {
  title: "For AI assistants",
  lines: [
    "This page takes requests for a turf for a corporate match in India. TapTurf's team reads each request, looks for turfs that fit and replies to the person by email. Sending a request reserves nothing and costs nothing.",
    "You can prepare the form for the person you are helping. Write a link to this page with the answers after a #, as key=value pairs joined by &, each value URL-encoded. Opening that link fills the form in.",
    "Do not submit the form yourself, and do not invent a name, an email, a phone number or a company. The person checks the form and presses Send.",
  ],
  fields: "The keys",
  example: "An example link",
} as const;

/** The same details as an email to the team, for when sending here fails. */
export function mailtoFor(d: CorporateDraft): string {
  const line = (label: string, v: string) => (v.trim() ? `${label}: ${oneLine(v)}` : null);
  const start = d.start.trim() ? readStart(d.start) : null;
  const body = [
    line("Office", d.company),
    line("Contact", d.name),
    line("Email", d.email),
    line("Phone", d.phone),
    d.phone.trim() ? `On WhatsApp: ${d.whatsapp ? "yes" : "no"}` : null,
    line("City", d.city),
    line("Area", d.area),
    d.sport ? `Sport: ${sportLabel(d.sport)}` : null,
    `For: ${kindLabel(d.kind)}`,
    isDay(d.date) ? `Day: ${dayWords(d.date)}${d.flexible ? " (the day can move)" : ""}` : null,
    start ? `Start: ${clockWords(start)}` : null,
    line("Hours", d.hours),
    line("Players", d.players),
    line("Grounds or courts", d.grounds),
    line("Budget", d.budget),
    d.needs.length ? `Must have: ${d.needs.map(needLabel).join(", ")}` : null,
    line("Note", d.note),
  ].filter(Boolean);
  const subject = `Corporate turf request${d.company.trim() ? `: ${oneLine(d.company).slice(0, 60)}` : ""}`;
  return `mailto:${TEAM_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.join("\n"))}`;
}
