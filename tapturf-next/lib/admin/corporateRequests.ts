// Relative imports only, so npm run test:corporate runs this (lib/corporate/corporate.test.ts).
import { themSubject } from "../corporate/mail";
import { KINDS, NEEDS, SPORTS, TEAM_EMAIL, contactFacts, dayWords, isDay, needFacts, oneLineOf, type CorporateRequest, type Fact, type Kind, type Need, type Sport } from "../corporate/request";

/**
 * The admin's "Corporate requests" (components/admin/CorporateRequests.tsx,
 * /api/admin/corporate-requests; 20270101_corporate_requests.sql): the turf
 * requests offices sent from /corporate-turf-booking
 * (lib/corporate/request.ts), for the team to work on by hand. Each was
 * also emailed to the team when it came in; this list is the record, and
 * says where each stands. This file is the parse of what the database
 * answers and every word the card says. The site owner only.
 */

export const CORPORATE_FOLD_ID = "corporate-requests";
export const CORPORATE_FOLD_TITLE = "Corporate requests";
export const CORPORATE_FOLD_LINE = "Offices asking for a turf for a match: find one, reply on their email thread, mark it done";

export type CorpStatus = "new" | "working" | "done" | "declined";
const STATUSES: readonly CorpStatus[] = ["new", "working", "done", "declined"];
export const CORP_STATUS_LABEL: Record<CorpStatus, string> = { new: "New", working: "Working on it", done: "Done", declined: "Not taking" };
/** The buttons a row offers, by where it stands. */
export const CORP_STATUS_ACTIONS: Record<CorpStatus, { to: CorpStatus; label: string }[]> = {
  new: [
    { to: "working", label: "Working on it" },
    { to: "done", label: "Mark done" },
    { to: "declined", label: "Not taking" },
  ],
  working: [
    { to: "done", label: "Mark done" },
    { to: "declined", label: "Not taking" },
    { to: "new", label: "Back to new" },
  ],
  done: [{ to: "new", label: "Back to new" }],
  declined: [{ to: "new", label: "Back to new" }],
};

export type CorpRow = { id: string; ref: string; status: CorpStatus; at: number; teamMailed: boolean; themMailed: boolean; request: CorporateRequest };
export type CorpList = { waiting: number; total: number; rows: CorpRow[] };
export type CorpError = "forbidden" | "not_set_up" | "unavailable";
export type CorpListAnswer = { ok: true; list: CorpList } | { ok: false; error: CorpError };
export type CorpSetAnswer = { ok: true; status: CorpStatus } | { ok: false; error: CorpError | "bad" | "gone" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() && v.length <= max ? v : null);
const count = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 0);
const oneOf = <T extends string>(list: readonly (readonly [T, ...string[]])[], v: unknown): T | null => list.find(([id]) => id === v)?.[0] ?? null;

/** One row as the database answers it, or null for anything that isn't one (never shown half read). */
export function toCorpRow(v: unknown): CorpRow | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  const id = typeof r.id === "string" && UUID.test(r.id) ? r.id : null;
  const ref = typeof r.ref === "string" && /^CT-[0-9A-F]{6}$/.test(r.ref) ? r.ref : null;
  const status = STATUSES.find((s) => s === r.status);
  const sport = oneOf<Sport>(SPORTS, r.sport);
  const kind = oneOf<Kind>(KINDS, r.kind);
  const company = str(r.company, 80);
  const name = str(r.name, 60);
  const email = str(r.email, 120);
  const phone = typeof r.phone === "string" && /^[6-9]\d{9}$/.test(r.phone) ? r.phone : null;
  const city = str(r.city, 40);
  const hours = typeof r.hours === "number" && r.hours >= 1 && r.hours <= 12 ? r.hours : null;
  if (!id || !ref || !status || !sport || !kind || !company || !name || !email || !phone || !city || !isDay(r.date) || hours === null || typeof r.at !== "number") return null;
  const needs = Array.isArray(r.needs) ? r.needs.map((n) => oneOf<Need>(NEEDS, n)).filter((n): n is Need => !!n) : [];
  return {
    id,
    ref,
    status,
    at: r.at,
    teamMailed: r.team_mailed === true,
    themMailed: r.them_mailed === true,
    request: {
      company,
      name,
      email,
      phone,
      whatsapp: r.whatsapp === true,
      city,
      area: str(r.area, 60),
      sport,
      kind,
      date: r.date,
      flexible: r.flexible === true,
      start: typeof r.start === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.start) ? r.start : null,
      hours,
      players: count(r.players),
      grounds: count(r.grounds) || 1,
      budget: str(r.budget, 80),
      needs,
      note: str(r.note, 500),
    },
  };
}

/** admin_corporate_requests' answer, or null. */
export function toCorpList(v: unknown): CorpList | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (o.r !== "ok" || !Array.isArray(o.list)) return null;
  const rows = o.list.map(toCorpRow).filter((r): r is CorpRow => !!r);
  return { waiting: count(o.waiting), total: Math.max(count(o.total), rows.length), rows };
}

export function parseCorpSetBody(v: unknown): { id: string; status: CorpStatus } | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const status = STATUSES.find((s) => s === o.status);
  return typeof o.id === "string" && UUID.test(o.id) && status ? { id: o.id, status } : null;
}

/** "3 waiting · 12 in all", "Nothing waiting · 12 in all", "None yet". */
export function corpFoldLine(l: CorpList): string {
  if (!l.total) return "None yet";
  return `${l.waiting ? `${l.waiting} waiting` : "Nothing waiting"} · ${l.total} in all`;
}

export const corpTitle = (r: CorpRow) => `${r.request.company} · ${r.ref}`;
export const corpLine = (r: CorpRow) => oneLineOf(r.request).split(", ").slice(1).join(", ");
export const corpFacts = (r: CorpRow): Fact[] => [...needFacts(r.request), ...contactFacts(r.request)];
export const corpTel = (r: CorpRow) => `tel:+91${r.request.phone}`;

/** An email to the sender with the confirmation's own subject, so a mail app that threads by subject keeps it with the thread they were told to watch. */
export function corpMailto(r: CorpRow): string {
  return `mailto:${r.request.email}?cc=${encodeURIComponent(TEAM_EMAIL)}&subject=${encodeURIComponent(`Re: ${themSubject(r.request, r.ref)}`)}`;
}

/** Which of the two emails went: said only when one did not. */
export function corpMailLine(r: CorpRow): string | null {
  if (r.teamMailed && r.themMailed) return null;
  if (!r.teamMailed && !r.themMailed) return "No email went out for this one: the team was not emailed and neither was the sender. Write to them yourself.";
  return r.teamMailed ? "The sender got no confirmation email (it could not be sent). Write to them yourself." : "The team's email did not go out; the sender has their confirmation.";
}

/** "8 Dec, 3:05 pm" in India. */
export function corpSentAt(ms: number): string {
  const d = new Date(ms);
  const day = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(d);
  const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(d).toLowerCase();
  return `${day}, ${time}`;
}

/** Everything about one request as plain lines, to paste to a turf or a colleague. */
export const corpCopyText = (r: CorpRow) => [`Corporate turf request ${r.ref}`, ...corpFacts(r).map((f) => `${f.label}: ${f.value}`)].join("\n");

/** What to paste to a turf: what is needed, and nothing about who is asking but the office's name. */
export const corpTurfText = (r: CorpRow) => [`Hi, this is TapTurf. An office (${r.request.company}) is looking for a turf:`, ...needFacts(r.request).filter((f) => f.label !== "Budget").map((f) => `${f.label}: ${f.value}`), "Is it free then, and what would it cost?"].join("\n");

export const CORPORATE_ADMIN_COPY = {
  intro: "Offices that asked for a turf on the corporate matches page. Each one was emailed to the team when it came in, and the sender was told we are searching. Find a turf, answer with Reply all on their confirmation email (it is in the info@ inbox) so it stays in the thread they are watching, then mark it done. Marking tells nobody.",
  empty: "No office has sent a request yet.",
  notSetUp: "This isn't available yet.",
  failed: "Couldn't load this. Try again.",
  setFailed: "Couldn't save that. Try again.",
  copied: "Copied.",
  call: "Call",
  whatsapp: "WhatsApp",
  email: "Email them",
  copy: "Copy details",
  copyTurf: "Copy for a turf",
  more: "Showing the newest 200.",
} as const;

export const corpErrorWords = (e: CorpError) => (e === "not_set_up" ? CORPORATE_ADMIN_COPY.notSetUp : e === "forbidden" ? "Only the site owner can see this." : CORPORATE_ADMIN_COPY.failed);
export const corpDayLine = (r: CorpRow) => dayWords(r.request.date);
