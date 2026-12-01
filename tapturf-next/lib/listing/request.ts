// Relative imports only (none today), so npm run test:ask runs this (lib/listing/request.test.ts).

/**
 * "Send your turf's details" (the site owner, 1 Dec 2026: "people are asking
 * if they can list turf through ask tapturf ... if someone asks then allow
 * them to send"). Ask TapTurf is for players; when someone asks how to list
 * a turf, the owner's answer (lib/ask/ownerHelp.ts) offers a short form in
 * the chat (components/ask/ListingForm.tsx), which posts here:
 * POST /api/listing-request (lib/listing/route.ts), kept in
 * private.listing_requests (20261208_listing_requests.sql) for TapTurf's
 * team, who check it and add the turf by hand. Nothing is listed by itself.
 *
 * This file is what a request is: its fields, their limits (the same as the
 * migration's checks), the one check both the form and the route use, and
 * every word a person reads. No sign-in is asked and no account is kept.
 */

/** The sports the form offers: the id kept, and what the chip says. */
export const LISTING_SPORTS = [
  ["football", "Football"],
  ["box-cricket", "Box Cricket"],
  ["cricket", "Cricket"],
  ["badminton", "Badminton"],
  ["pickleball", "Pickleball"],
  ["tennis", "Tennis"],
  ["basketball", "Basketball"],
  ["volleyball", "Volleyball"],
  ["table-tennis", "Table Tennis"],
  ["padel", "Padel"],
  ["swimming", "Swimming"],
  ["other", "Other"],
] as const;
export type ListingSport = (typeof LISTING_SPORTS)[number][0];
const SPORT_IDS = new Set<string>(LISTING_SPORTS.map(([id]) => id));
export const sportLabel = (id: string): string => LISTING_SPORTS.find(([k]) => k === id)?.[1] ?? id;

export const RELATIONS = [
  ["owner", "The owner"],
  ["manager", "The manager"],
  ["other", "Someone else"],
] as const;
export type Relation = (typeof RELATIONS)[number][0];
const RELATION_IDS = new Set<string>(RELATIONS.map(([id]) => id));

/** The same numbers as the migration's checks (scripts/sql-tests/listing_requests.check.mjs holds them together). */
export const LIMITS = { nameMin: 2, name: 80, cityMin: 2, city: 40, area: 60, maps: 300, hours: 80, prices: 160, note: 300, sports: 8 } as const;

export type ListingRequest = {
  name: string;
  city: string;
  area: string | null;
  /** A Google Maps link, https, or none. */
  maps: string | null;
  sports: ListingSport[];
  /** An Indian mobile number, ten digits. */
  phone: string;
  whatsapp: boolean;
  hours: string | null;
  prices: string | null;
  relation: Relation;
  note: string | null;
};

/** What the form holds while it is typed: every field a string as typed. */
export type ListingDraft = {
  name: string;
  city: string;
  area: string;
  maps: string;
  sports: string[];
  phone: string;
  whatsapp: boolean;
  hours: string;
  prices: string;
  relation: string;
  note: string;
};
export const emptyDraft = (o: Partial<ListingDraft> = {}): ListingDraft => ({
  name: "",
  city: "",
  area: "",
  maps: "",
  sports: [],
  phone: "",
  whatsapp: true,
  hours: "",
  prices: "",
  relation: "owner",
  note: "",
  ...o,
});

export type ListingField = "name" | "city" | "area" | "maps" | "sports" | "phone" | "hours" | "prices" | "relation" | "note";

/** One line: control characters and runs of spaces become one space. */
const oneLine = (s: string) =>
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

const MAPS_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "g.co", "share.google", "maps.google.com"]);
const GOOGLE_HOSTS = new Set(["www.google.com", "google.com", "www.google.co.in", "google.co.in"]);

/**
 * The Google Maps link in what was pasted ("Kings Turf https://maps.app.goo.gl/abc":
 * a phone's Share adds the name), as the migration takes it: https, one of
 * Google's Maps hosts, no spaces. Null for anything else.
 */
export function mapsLink(raw: string): string | null {
  const m = /https:\/\/[^\s<>"']+/i.exec(raw);
  if (!m) return null;
  let u: URL;
  try {
    u = new URL(m[0]);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (!MAPS_HOSTS.has(host) && !(GOOGLE_HOSTS.has(host) && (u.pathname === "/maps" || u.pathname.startsWith("/maps/")))) return null;
  const href = `https://${host}${u.pathname}${u.search}`;
  return href.length <= LIMITS.maps && !/[\s\u0000-\u001f]/.test(href) ? href : null;
}

export type Checked = { request: ListingRequest; errors: null } | { request: null; errors: Partial<Record<ListingField, string>> };

/**
 * A draft as a request, or what is wrong with each field in the form's own
 * words. The form checks before it sends and the route checks again with
 * the same function, so nothing the form lets through is refused.
 */
export function checkDraft(d: ListingDraft): Checked {
  const errors: Partial<Record<ListingField, string>> = {};
  const name = oneLine(d.name);
  if (name.length < LIMITS.nameMin || !/\p{L}/u.test(name)) errors.name = LISTING_COPY.errors.name;
  else if (name.length > LIMITS.name) errors.name = LISTING_COPY.errors.long;
  const city = oneLine(d.city);
  if (city.length < LIMITS.cityMin || !/\p{L}/u.test(city)) errors.city = LISTING_COPY.errors.city;
  else if (city.length > LIMITS.city) errors.city = LISTING_COPY.errors.long;
  const area = oneLine(d.area);
  if (area.length > LIMITS.area) errors.area = LISTING_COPY.errors.long;
  const mapsTyped = d.maps.trim();
  const maps = mapsTyped ? mapsLink(mapsTyped) : null;
  if (mapsTyped && !maps) errors.maps = LISTING_COPY.errors.maps;
  const sports = [...new Set(d.sports)];
  if (!sports.length || sports.length > LIMITS.sports || !sports.every((s) => SPORT_IDS.has(s))) errors.sports = LISTING_COPY.errors.sports;
  const phone = phone10(d.phone);
  if (!phone) errors.phone = LISTING_COPY.errors.phone;
  const hours = oneLine(d.hours);
  if (hours.length > LIMITS.hours) errors.hours = LISTING_COPY.errors.long;
  const prices = oneLine(d.prices);
  if (prices.length > LIMITS.prices) errors.prices = LISTING_COPY.errors.long;
  if (!RELATION_IDS.has(d.relation)) errors.relation = LISTING_COPY.errors.relation;
  const note = oneLine(d.note);
  if (note.length > LIMITS.note) errors.note = LISTING_COPY.errors.long;
  if (Object.keys(errors).length || !phone) return { request: null, errors };
  return {
    errors: null,
    request: {
      name,
      city,
      area: area || null,
      maps,
      sports: sports as ListingSport[],
      phone,
      whatsapp: d.whatsapp === true,
      hours: hours || null,
      prices: prices || null,
      relation: d.relation as Relation,
      note: note || null,
    },
  };
}

const KEYS = new Set(["name", "city", "area", "maps", "sports", "phone", "whatsapp", "hours", "prices", "relation", "note"]);
const str = (v: unknown): string | null => (v == null ? "" : typeof v === "string" ? v : null);

/**
 * A POST body as a request: the draft's own keys and nothing else (a body
 * with a key the form never sends is no request), strings where the form
 * has strings. Null, or the fields that are wrong.
 */
export function parseRequest(body: unknown): Checked | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  if (Object.keys(b).some((k) => !KEYS.has(k))) return null;
  const texts = { name: str(b.name), city: str(b.city), area: str(b.area), maps: str(b.maps), phone: str(b.phone), hours: str(b.hours), prices: str(b.prices), relation: str(b.relation), note: str(b.note) };
  if (Object.values(texts).some((v) => v === null)) return null;
  if (!Array.isArray(b.sports) || b.sports.length > 20 || !b.sports.every((s) => typeof s === "string")) return null;
  if (b.whatsapp != null && typeof b.whatsapp !== "boolean") return null;
  return checkDraft({ ...(texts as Record<keyof typeof texts, string>), sports: b.sports as string[], whatsapp: b.whatsapp !== false });
}

/** The body the form sends for a draft. */
export const requestBody = (d: ListingDraft): Record<string, unknown> => ({
  name: d.name,
  city: d.city,
  area: d.area,
  maps: d.maps,
  sports: d.sports,
  phone: d.phone,
  whatsapp: d.whatsapp,
  hours: d.hours,
  prices: d.prices,
  relation: d.relation,
  note: d.note,
});

export const TEAM_EMAIL = "info@tapturf.in";

/** Every word of the form and of what it says back. Never a promise of when, and never the word for reserving a slot. */
export const LISTING_COPY = {
  open: "Send your turf's details",
  title: "Your turf's details",
  lead: "We check them and add your turf to TapTurf. It's free.",
  name: "Turf's name",
  city: "City",
  area: "Area",
  areaHint: "Optional",
  maps: "Google Maps link",
  mapsHint: "In Google Maps, open your turf, tap Share and paste the link here.",
  sports: "Sports",
  phone: "Phone number for players",
  phoneHint: "This number goes on your turf's page for players to call. We may also call or WhatsApp it about the listing.",
  whatsapp: "This number is on WhatsApp",
  hours: "Hours",
  hoursHint: "6 AM to 12 AM, every day",
  prices: "Prices",
  pricesHint: "₹800 an hour on weekdays, ₹1,000 on weekends",
  relation: "You are",
  note: "Anything else",
  noteHint: "Optional",
  send: "Send",
  sending: "Sending…",
  cancel: "Not now",
  seen: "Only TapTurf's team sees what you send.",
  privacy: "Privacy",
  sent: "Sent. We check the details and add your turf to TapTurf. Once it's listed, claim its page at tapturf.in/my.",
  sentAgain: "Send another turf",
  failed: `Couldn't send just now. Try again, or email the details to ${TEAM_EMAIL}.`,
  emailInstead: "Email these details instead",
  fix: "Check the fields marked below.",
  errors: {
    name: "Type the turf's name.",
    city: "Type the city.",
    maps: "That isn't a Google Maps link. Paste the one from Maps' Share button, or leave this empty.",
    sports: "Pick at least one sport.",
    phone: "Type a 10-digit mobile number.",
    relation: "Pick one.",
    long: "That's too long. Please shorten it.",
  },
} as const;

/** The same details as an email to the team, for when sending here fails. */
export function mailtoFor(d: ListingDraft): string {
  const line = (label: string, v: string) => (v.trim() ? `${label}: ${oneLine(v)}` : null);
  const body = [
    line("Turf", d.name),
    line("City", d.city),
    line("Area", d.area),
    line("Google Maps", d.maps),
    d.sports.length ? `Sports: ${d.sports.map(sportLabel).join(", ")}` : null,
    line("Phone", d.phone),
    d.phone.trim() ? `On WhatsApp: ${d.whatsapp ? "yes" : "no"}` : null,
    line("Hours", d.hours),
    line("Prices", d.prices),
    line("I am", RELATIONS.find(([k]) => k === d.relation)?.[1] ?? ""),
    line("Note", d.note),
  ].filter(Boolean);
  const subject = `List my turf${d.name.trim() ? `: ${oneLine(d.name).slice(0, 60)}` : ""}`;
  return `mailto:${TEAM_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.join("\n"))}`;
}

/** What POST /api/listing-request answers. */
export type ListingReply = { ok: true } | { ok: false; error: "bad" | "busy" | "unavailable"; fields?: ListingField[] };
