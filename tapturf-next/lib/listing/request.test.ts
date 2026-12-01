import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { LIMITS, LISTING_COPY, LISTING_SPORTS, RELATIONS, checkDraft, emptyDraft, mailtoFor, mapsLink, parseRequest, phone10, requestBody, type ListingDraft } from "./request";
import { SENDS_PER_NET, postListingRequest } from "./route";
import { installNet, net, phoneToken, req, testEnv } from "../account/testkit";

testEnv();
installNet();

// What a turf sent in from Ask TapTurf is, and POST /api/listing-request. Made-up turfs and numbers.

const good = (o: Partial<ListingDraft> = {}): ListingDraft =>
  emptyDraft({ name: "Kings Turf Arena", city: "Pune", area: "Baner", maps: "https://maps.app.goo.gl/AbC123xyz", sports: ["football", "box-cricket"], phone: "98200 00001", hours: "6 AM to 12 AM, every day", prices: "₹800 an hour", ...o });

test("a draft as typed becomes a clean request", () => {
  const c = checkDraft(good({ name: "  Kings   Turf\tArena ", phone: "+91 98200-00001", note: " near the\nmetro " }));
  assert.deepEqual(c.request, {
    name: "Kings Turf Arena",
    city: "Pune",
    area: "Baner",
    maps: "https://maps.app.goo.gl/AbC123xyz",
    sports: ["football", "box-cricket"],
    phone: "9820000001",
    whatsapp: true,
    hours: "6 AM to 12 AM, every day",
    prices: "₹800 an hour",
    relation: "owner",
    note: "near the metro",
  });
  // Only the name, city, a sport and a number are needed.
  const least = checkDraft(emptyDraft({ name: "Kings Turf", city: "Pune", sports: ["cricket"], phone: "9820000001", whatsapp: false, relation: "manager" }));
  assert.deepEqual(least.request, { name: "Kings Turf", city: "Pune", area: null, maps: null, sports: ["cricket"], phone: "9820000001", whatsapp: false, hours: null, prices: null, relation: "manager", note: null });
  // A name in another script is a name.
  assert.equal(checkDraft(good({ name: "किंग्स टर्फ" })).request?.name, "किंग्स टर्फ");
});

test("each field's own mistake, in the form's words", () => {
  const errs = (o: Partial<ListingDraft>) => checkDraft(good(o)).errors ?? {};
  assert.deepEqual(errs({ name: " " }), { name: LISTING_COPY.errors.name });
  assert.deepEqual(errs({ name: "12345" }), { name: LISTING_COPY.errors.name });
  assert.deepEqual(errs({ name: "x".repeat(81) }), { name: LISTING_COPY.errors.long });
  assert.deepEqual(errs({ city: "" }), { city: LISTING_COPY.errors.city });
  assert.deepEqual(errs({ area: "x".repeat(61) }), { area: LISTING_COPY.errors.long });
  assert.deepEqual(errs({ maps: "kings turf pune" }), { maps: LISTING_COPY.errors.maps });
  assert.deepEqual(errs({ maps: "https://example.com/maps/place" }), { maps: LISTING_COPY.errors.maps });
  assert.deepEqual(errs({ sports: [] }), { sports: LISTING_COPY.errors.sports });
  assert.deepEqual(errs({ sports: ["kabaddi"] }), { sports: LISTING_COPY.errors.sports });
  assert.deepEqual(errs({ phone: "12345" }), { phone: LISTING_COPY.errors.phone });
  assert.deepEqual(errs({ phone: "5820000001" }), { phone: LISTING_COPY.errors.phone });
  assert.deepEqual(errs({ relation: "player" }), { relation: LISTING_COPY.errors.relation });
  assert.deepEqual(errs({ hours: "x".repeat(81) }), { hours: LISTING_COPY.errors.long });
  assert.deepEqual(errs({ prices: "x".repeat(161) }), { prices: LISTING_COPY.errors.long });
  assert.deepEqual(errs({ note: "x".repeat(301) }), { note: LISTING_COPY.errors.long });
  assert.deepEqual(Object.keys(errs({ name: "", city: "", sports: [], phone: "" })).sort(), ["city", "name", "phone", "sports"]);
  assert.equal(checkDraft(good()).errors, null);
});

test("a phone number: ten digits of an Indian mobile, however it is typed", () => {
  for (const p of ["9820000001", "+91 98200 00001", "098200-00001", "91 9820000001", "(98200) 00001"]) assert.equal(phone10(p), "9820000001", p);
  for (const p of ["", "982000000", "98200000011", "1820000001", "+1 415 555 0100", "02212345678", "phone"]) assert.equal(phone10(p), null, p);
});

test("a Google Maps link: only Google's Maps hosts, https, pulled out of what a phone's Share pastes", () => {
  assert.equal(mapsLink("https://maps.app.goo.gl/AbC123xyz"), "https://maps.app.goo.gl/AbC123xyz");
  assert.equal(mapsLink("Kings Turf Arena\nhttps://maps.app.goo.gl/AbC123xyz?g_st=iw"), "https://maps.app.goo.gl/AbC123xyz?g_st=iw");
  assert.equal(mapsLink("https://www.google.com/maps/place/Kings+Turf/@18.5,73.8,17z"), "https://www.google.com/maps/place/Kings+Turf/@18.5,73.8,17z");
  assert.equal(mapsLink("https://google.com/maps?q=18.5,73.8"), "https://google.com/maps?q=18.5,73.8");
  assert.equal(mapsLink("https://MAPS.google.com/?cid=123"), "https://maps.google.com/?cid=123");
  assert.equal(mapsLink("https://goo.gl/maps/abc"), "https://goo.gl/maps/abc");
  for (const bad of [
    "",
    "maps.app.goo.gl/abc",
    "http://maps.app.goo.gl/abc",
    "https://www.google.com/search?q=kings+turf",
    "https://www.google.com/mapsfake",
    "https://maps.app.goo.gl.evil.example/abc",
    "https://evil.example/https://maps.app.goo.gl/abc",
    "https://user:pw@maps.app.goo.gl/abc",
    "https://maps.app.goo.gl:8443/abc",
    "javascript:alert(1)",
    `https://maps.app.goo.gl/${"a".repeat(300)}`,
  ])
    assert.equal(mapsLink(bad), null, bad);
});

test("a POST body: the form's own keys and types, nothing else", () => {
  const body = requestBody(good());
  assert.ok(parseRequest(body)?.request);
  assert.deepEqual(Object.keys(body).sort(), ["area", "city", "hours", "maps", "name", "note", "phone", "prices", "relation", "sports", "whatsapp"]);
  for (const bad of [null, "x", [body], { ...body, user: "u" }, { ...body, email: "a@b.c" }, { ...body, name: 5 }, { ...body, sports: "football" }, { ...body, sports: [1] }, { ...body, whatsapp: "yes" }, { ...body, sports: Array(21).fill("football") }])
    assert.equal(parseRequest(bad), null);
  // A missing optional key is an empty field; a wrong field is said by name.
  assert.ok(parseRequest({ name: "Kings Turf", city: "Pune", sports: ["cricket"], phone: "9820000001", relation: "owner" })?.request);
  assert.deepEqual(Object.keys(parseRequest({ ...body, phone: "123" })?.errors ?? {}), ["phone"]);
});

test("the limits and the lists are the migration's own", () => {
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261208_listing_requests.sql"), "utf8");
  assert.ok(sql.includes(`array[${LISTING_SPORTS.map(([k]) => `'${k}'`).join(", ")}]`), "the sports");
  assert.ok(sql.includes(`relation in (${RELATIONS.map(([k]) => `'${k}'`).join(", ")})`), "who is sending");
  for (const [arg, min, max] of [["p_name", LIMITS.nameMin, LIMITS.name], ["p_city", LIMITS.cityMin, LIMITS.city], ["p_area", 1, LIMITS.area], ["p_hours", 1, LIMITS.hours], ["p_prices", 1, LIMITS.prices], ["p_note", 1, LIMITS.note]] as const)
    assert.ok(sql.includes(`private.listing_line_ok(${arg}, ${min}, ${max})`), arg);
  assert.ok(sql.includes(`char_length(p_maps) > ${LIMITS.maps}`));
  assert.ok(sql.includes(`cardinality(p_sports) > ${LIMITS.sports}`));
  assert.ok(sql.includes("p_phone !~ '^[6-9][0-9]{9}$'"));
});

test("the email it falls back to carries the same details", () => {
  const href = mailtoFor(good({ note: "two grounds" }));
  assert.match(href, /^mailto:info@tapturf\.in\?subject=List%20my%20turf%3A%20Kings%20Turf%20Arena&body=/);
  const body = decodeURIComponent(href.split("&body=")[1]);
  assert.equal(body, ["Turf: Kings Turf Arena", "City: Pune", "Area: Baner", "Google Maps: https://maps.app.goo.gl/AbC123xyz", "Sports: Football, Box Cricket", "Phone: 98200 00001", "On WhatsApp: yes", "Hours: 6 AM to 12 AM, every day", "Prices: ₹800 an hour", "I am: The owner", "Note: two grounds"].join("\n"));
  assert.match(mailtoFor(emptyDraft()), /^mailto:info@tapturf\.in\?subject=List%20my%20turf&body=I%20am%3A%20The%20owner$/);
});

// ── The route ──

const PHONE_UA = "Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
const page = { "user-agent": PHONE_UA, "sec-fetch-site": "same-origin" };
const post = (b: unknown, o: { headers?: Record<string, string>; token?: string; limit?: (net: string) => boolean } = {}) =>
  postListingRequest(req("/api/listing-request", { method: "POST", body: b, token: o.token, headers: { ...page, ...o.headers } }), { limit: o.limit });
function reset(answer: unknown = { r: "ok" }) {
  net.reset();
  net.rpc.listing_request_add = () => answer;
}
const added = () => net.calls("listing_request_add").map((c) => c.args);

test("route: a request is kept with the server key and nothing about who sent it", async () => {
  reset();
  const res = await post(requestBody(good({ phone: "+91 98200 00001" })), { token: phoneToken() });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("x-robots-tag"), "noindex");
  assert.deepEqual(added(), [
    { p_key: "test-account-key", p_name: "Kings Turf Arena", p_city: "Pune", p_area: "Baner", p_maps: "https://maps.app.goo.gl/AbC123xyz", p_sports: ["football", "box-cricket"], p_phone: "9820000001", p_whatsapp: true, p_hours: "6 AM to 12 AM, every day", p_prices: "₹800 an hour", p_relation: "owner", p_note: null },
  ]);
  assert.equal(net.rpcCalls.length, 1, "no sign-in is checked and no account is looked up, even when a token is sent");
});

test("route: what isn't a request is refused with its fields, and nothing is kept", async () => {
  reset();
  const wrong = await post(requestBody(good({ phone: "123", sports: [] })));
  assert.equal(wrong.status, 400);
  assert.deepEqual(await wrong.json(), { ok: false, error: "bad", fields: ["sports", "phone"] });
  assert.equal((await post({ ...requestBody(good()), user: "u" })).status, 400);
  assert.equal((await post("x".repeat(4000))).status, 400);
  assert.deepEqual(added(), []);
});

test("route: only a person on this site's own page", async () => {
  reset();
  const not: Record<string, string>[] = [{ "user-agent": "Googlebot/2.1" }, { "sec-fetch-site": "cross-site" }, { purpose: "prefetch" }];
  for (const headers of not) {
    const res = await post(requestBody(good()), { headers });
    assert.equal(res.status, 204, JSON.stringify(headers));
  }
  assert.deepEqual(added(), []);
});

test("route: a network's limit, the day's cap, and a database that can't take it", async () => {
  reset();
  let n = 0;
  const limit = () => ++n <= SENDS_PER_NET;
  for (let i = 0; i < SENDS_PER_NET; i++) assert.equal((await post(requestBody(good()), { limit })).status, 200);
  const over = await post(requestBody(good()), { limit });
  assert.equal(over.status, 429);
  assert.deepEqual(await over.json(), { ok: false, error: "busy" });
  assert.equal(added().length, SENDS_PER_NET);
  reset({ r: "capped" });
  assert.deepEqual(await (await post(requestBody(good()))).json(), { ok: false, error: "busy" });
  reset({ r: "bad" });
  assert.equal((await post(requestBody(good()))).status, 400);
  reset({ r: "unavailable" });
  assert.equal((await post(requestBody(good()))).status, 503);
  // Before the migration: the function isn't there.
  for (const a of [new Response(JSON.stringify({ code: "PGRST202", message: "no function" }), { status: 404 }), new Response("{}", { status: 500 }), null, "x"]) {
    reset(a);
    const before = await post(requestBody(good()));
    assert.equal(before.status, 503);
    assert.deepEqual(await before.json(), { ok: false, error: "unavailable" });
  }
});
