// Relative imports only, so npm run test:outreach runs this (lib/admin/listingRequests.test.ts).
import { LISTING_SPORTS, RELATIONS, mapsLink, phone10, sportLabel } from "../listing/request";

/**
 * The admin's "Turfs sent in" (components/admin/ListingRequests.tsx,
 * /api/admin/listing-requests; 20261208_listing_requests.sql): the turfs
 * people sent from Ask TapTurf's owner answer (lib/listing/request.ts), for
 * the team to check and add by hand. This file is the parse of what the
 * database answers and every word the card says. The site owner only.
 */

export const LISTING_FOLD_ID = "turfs-sent-in";
export const LISTING_FOLD_TITLE = "Turfs sent in";
export const LISTING_FOLD_LINE = "Turfs people sent from Ask TapTurf to be listed: check each, add it, mark it done";

export type RequestStatus = "new" | "added" | "declined";
const STATUSES: readonly RequestStatus[] = ["new", "added", "declined"];
export const STATUS_LABEL: Record<RequestStatus, string> = { new: "New", added: "Added", declined: "Not adding" };
/** The buttons a row offers, by where it stands. */
export const STATUS_ACTIONS: Record<RequestStatus, { to: RequestStatus; label: string }[]> = {
  new: [
    { to: "added", label: "Mark added" },
    { to: "declined", label: "Not adding" },
  ],
  added: [{ to: "new", label: "Back to new" }],
  declined: [{ to: "new", label: "Back to new" }],
};

export type RequestRow = {
  id: string;
  at: string;
  name: string;
  city: string;
  area: string | null;
  maps: string | null;
  sports: string[];
  phone: string;
  whatsapp: boolean;
  hours: string | null;
  prices: string | null;
  relation: string;
  note: string | null;
  status: RequestStatus;
  handledAt: string | null;
};
export type RequestList = { waiting: number; total: number; rows: RequestRow[] };
export type ListingError = "forbidden" | "not_set_up" | "unavailable";
export type ListingListAnswer = { ok: true; list: RequestList } | { ok: false; error: ListingError };
export type ListingSetAnswer = { ok: true; status: RequestStatus } | { ok: false; error: ListingError | "bad" | "gone" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const text = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() && v.length <= max ? v : null);
const when = (v: unknown): string | null => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);
const count = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 0);

/** One row as the database answers it, or null for anything that isn't one (never shown half read). */
export function toRow(v: unknown): RequestRow | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  const id = typeof r.id === "string" && UUID.test(r.id) ? r.id : null;
  const at = when(r.at);
  const name = text(r.name, 80);
  const city = text(r.city, 40);
  const phone = typeof r.phone === "string" ? phone10(r.phone) : null;
  const status = STATUSES.find((s) => s === r.status);
  if (!id || !at || !name || !city || !phone || !status) return null;
  const known = new Set<string>(LISTING_SPORTS.map(([k]) => k));
  return {
    id,
    at,
    name,
    city,
    area: text(r.area, 60),
    // Only a link the form itself would have taken is ever a link here.
    maps: typeof r.maps === "string" ? mapsLink(r.maps) : null,
    sports: Array.isArray(r.sports) ? r.sports.filter((s): s is string => typeof s === "string" && known.has(s)) : [],
    phone,
    whatsapp: r.whatsapp === true,
    hours: text(r.hours, 80),
    prices: text(r.prices, 160),
    relation: typeof r.relation === "string" ? r.relation : "other",
    note: text(r.note, 300),
    status,
    handledAt: when(r.handled_at),
  };
}

/** The list as admin_listing_requests answers it, or null. */
export function toRequestList(v: unknown): RequestList | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o.rows)) return null;
  return { waiting: count(o.waiting), total: count(o.total), rows: o.rows.map(toRow).filter((r): r is RequestRow => r !== null) };
}

/** A POST body: { id, status }. */
export function parseSetBody(v: unknown): { id: string; status: RequestStatus } | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const status = STATUSES.find((s) => s === o.status);
  return typeof o.id === "string" && UUID.test(o.id) && status ? { id: o.id, status } : null;
}

/** "3 waiting · 12 in all", "Nothing waiting · 12 in all", "None yet". */
export function foldLine(l: RequestList): string {
  if (!l.total) return "None yet";
  return `${l.waiting ? `${l.waiting} waiting` : "Nothing waiting"} · ${l.total} in all`;
}

const relationWords = (k: string) => RELATIONS.find(([id]) => id === k)?.[1] ?? "Someone else";
export const sentBy = (r: RequestRow) => `Sent by: ${relationWords(r.relation).toLowerCase()}`;
export const placeLine = (r: RequestRow) => [r.area, r.city].filter(Boolean).join(", ");
export const sportsLine = (r: RequestRow) => r.sports.map(sportLabel).join(", ");
/** "98200 12345", as a person reads a number. */
export const phoneWords = (r: RequestRow) => `${r.phone.slice(0, 5)} ${r.phone.slice(5)}${r.whatsapp ? " · on WhatsApp" : " · not on WhatsApp"}`;
export const telHref = (r: RequestRow) => `tel:+91${r.phone}`;

/** WhatsApp to the number sent, with a first line that says who is writing and why. */
export function whatsappHref(r: RequestRow): string {
  const msg =
    r.status === "added"
      ? `Hi! This is TapTurf (tapturf.in). ${r.name} is on TapTurf now. You can claim its page, free, at https://www.tapturf.in/my to keep its prices, hours and photos up to date.`
      : `Hi! This is TapTurf (tapturf.in). You sent us ${r.name}'s details to list it. We have a quick question before we add it.`;
  return `https://wa.me/91${r.phone}?text=${encodeURIComponent(msg)}`;
}

/** Everything sent, as plain lines, for whoever adds the turf. */
export function copyText(r: RequestRow): string {
  return [
    `Turf: ${r.name}`,
    `City: ${r.city}`,
    r.area ? `Area: ${r.area}` : null,
    r.maps ? `Google Maps: ${r.maps}` : null,
    r.sports.length ? `Sports: ${sportsLine(r)}` : null,
    `Phone: ${r.phone}${r.whatsapp ? " (on WhatsApp)" : ""}`,
    r.hours ? `Hours: ${r.hours}` : null,
    r.prices ? `Prices: ${r.prices}` : null,
    sentBy(r),
    r.note ? `Note: ${r.note}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/** "1 Dec, 10:42 am", India time. */
export function sentAt(iso: string): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(d);
  const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(d).toLowerCase();
  return `${day}, ${time}`;
}

export const LISTING_ADMIN_COPY = {
  intro: "People who asked Ask TapTurf how to list a turf can send its details from the chat. Nothing here is on TapTurf yet: check each one (call or WhatsApp the number, open the Maps link), add the turf as you add any other, then mark it added.",
  empty: "Nobody has sent a turf yet.",
  notSetUp: "This isn't available yet.",
  failed: "Couldn't load this. Try again.",
  setFailed: "Couldn't save that. Try again.",
  call: "Call",
  whatsapp: "WhatsApp",
  maps: "Open in Maps",
  copy: "Copy details",
  copied: "Copied",
  noMaps: "No Maps link sent",
  more: "Showing the latest 200.",
} as const;

export const errorWords = (e: ListingError): string => (e === "not_set_up" ? LISTING_ADMIN_COPY.notSetUp : LISTING_ADMIN_COPY.failed);
