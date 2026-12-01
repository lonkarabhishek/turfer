import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  LISTING_ADMIN_COPY,
  LISTING_FOLD_ID,
  STATUS_ACTIONS,
  STATUS_LABEL,
  copyText,
  foldLine,
  parseSetBody,
  phoneWords,
  placeLine,
  sentAt,
  sentBy,
  sportsLine,
  telHref,
  toRequestList,
  toRow,
  whatsappHref,
} from "./listingRequests";

// The admin's "Turfs sent in": the parse of what the database answers, and the card's words. Made-up turfs and numbers.

const ID = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
const raw = (o: Record<string, unknown> = {}) => ({
  id: ID,
  at: "2026-12-01T05:12:00+00:00",
  name: "Kings Turf Arena",
  city: "Pune",
  area: "Baner",
  maps: "https://maps.app.goo.gl/AbC123xyz",
  sports: ["football", "box-cricket"],
  phone: "9820000001",
  whatsapp: true,
  hours: "6 AM to 12 AM",
  prices: "₹800 an hour",
  relation: "owner",
  note: null,
  status: "new",
  handled_at: null,
  ...o,
});

test("a row is read whole or not at all", () => {
  const r = toRow(raw());
  assert.ok(r);
  assert.deepEqual(r, { id: ID, at: "2026-12-01T05:12:00+00:00", name: "Kings Turf Arena", city: "Pune", area: "Baner", maps: "https://maps.app.goo.gl/AbC123xyz", sports: ["football", "box-cricket"], phone: "9820000001", whatsapp: true, hours: "6 AM to 12 AM", prices: "₹800 an hour", relation: "owner", note: null, status: "new", handledAt: null });
  for (const bad of [null, "x", raw({ id: "1" }), raw({ at: "soon" }), raw({ name: "" }), raw({ city: null }), raw({ phone: "12345" }), raw({ status: "done" })]) assert.equal(toRow(bad), null);
  // A link that is not Google Maps is never a link here, and a sport the form doesn't offer is left out.
  assert.equal(toRow(raw({ maps: "https://evil.example/maps" }))?.maps, null);
  assert.equal(toRow(raw({ maps: "javascript:alert(1)" }))?.maps, null);
  assert.deepEqual(toRow(raw({ sports: ["football", "<b>", 5] }))?.sports, ["football"]);
});

test("the list, its counts and the fold's line", () => {
  const list = toRequestList({ waiting: 1, total: 3, rows: [raw(), raw({ status: "added", handled_at: "2026-12-01T09:00:00+00:00" }), { junk: true }] });
  assert.ok(list);
  assert.equal(list.rows.length, 2);
  assert.equal(foldLine(list), "1 waiting · 3 in all");
  assert.equal(foldLine({ waiting: 0, total: 3, rows: [] }), "Nothing waiting · 3 in all");
  assert.equal(foldLine({ waiting: 0, total: 0, rows: [] }), "None yet");
  for (const bad of [null, [], { rows: "x" }, "x"]) assert.equal(toRequestList(bad), null);
  assert.deepEqual(toRequestList({ rows: [] }), { waiting: 0, total: 0, rows: [] });
});

test("a row's words", () => {
  const r = toRow(raw({ note: "two grounds" }));
  assert.ok(r);
  assert.equal(placeLine(r), "Baner, Pune");
  assert.equal(sportsLine(r), "Football, Box Cricket");
  assert.equal(phoneWords(r), "98200 00001 · on WhatsApp");
  assert.equal(telHref(r), "tel:+919820000001");
  assert.equal(sentBy(r), "Sent by: the owner");
  assert.equal(sentAt(r.at), "1 Dec, 10:42 am");
  assert.equal(copyText(r), ["Turf: Kings Turf Arena", "City: Pune", "Area: Baner", "Google Maps: https://maps.app.goo.gl/AbC123xyz", "Sports: Football, Box Cricket", "Phone: 9820000001 (on WhatsApp)", "Hours: 6 AM to 12 AM", "Prices: ₹800 an hour", "Sent by: the owner", "Note: two grounds"].join("\n"));
  assert.match(decodeURIComponent(whatsappHref(r)), /^https:\/\/wa\.me\/919820000001\?text=Hi! This is TapTurf \(tapturf\.in\)\. You sent us Kings Turf Arena's details to list it\./);
  const added = toRow(raw({ status: "added" }));
  assert.ok(added);
  assert.match(decodeURIComponent(whatsappHref(added)), /Kings Turf Arena is on TapTurf now\. You can claim its page, free, at https:\/\/www\.tapturf\.in\/my/);
  const least = toRow(raw({ area: null, maps: null, hours: null, prices: null, whatsapp: false, relation: "who" }));
  assert.ok(least);
  assert.equal(placeLine(least), "Pune");
  assert.equal(phoneWords(least), "98200 00001 · not on WhatsApp");
  assert.equal(sentBy(least), "Sent by: someone else");
});

test("marking a row: the three states, and a body that is one", () => {
  assert.deepEqual(parseSetBody({ id: ID, status: "added" }), { id: ID, status: "added" });
  for (const bad of [null, {}, { id: ID }, { id: "1", status: "added" }, { id: ID, status: "done" }, [{ id: ID, status: "new" }]]) assert.equal(parseSetBody(bad), null);
  assert.deepEqual(Object.keys(STATUS_LABEL), ["new", "added", "declined"]);
  assert.deepEqual(STATUS_ACTIONS.new.map((a) => a.to), ["added", "declined"]);
  assert.deepEqual(STATUS_ACTIONS.added.map((a) => a.to), ["new"]);
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261208_listing_requests.sql"), "utf8");
  assert.ok(sql.includes("status in ('new', 'added', 'declined')"));
});

test("the card never says a turf is listed by this, and the fold is where the notification points", () => {
  assert.match(LISTING_ADMIN_COPY.intro, /Nothing here is on TapTurf yet/);
  assert.equal(LISTING_FOLD_ID, "turfs-sent-in");
  for (const w of Object.values(LISTING_ADMIN_COPY)) assert.doesNotMatch(w, /\bbook|customers?\b|[—–]/i, w);
});
