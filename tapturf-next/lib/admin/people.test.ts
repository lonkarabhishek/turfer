import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  GIVEN_DETAIL,
  GIVEN_NOTE,
  HALF_TEXT,
  NO_CITY,
  ago,
  CITY_HOW,
  byCity,
  cityOf,
  cityParam,
  countCities,
  confirmedById,
  duration,
  hasTick,
  inCity,
  initial,
  isVerified,
  istDateTime,
  joinedBetween,
  matches,
  personId,
  rowInCity,
  sitePath,
  sourceOf,
  tickHalves,
  tickText,
  tickTotals,
  tickedIds,
  tickedOnly,
  ticksById,
  toPeople,
  userCity,
  whatsappLink,
  withGiven,
  type DetailsRow,
} from "./people";
import { googleOnlyPeople } from "./links";

const row = (o: Partial<DetailsRow>): DetailsRow => ({
  id: "u1",
  name: "Asha",
  email: null,
  phone: null,
  profile_image_url: null,
  role: "user",
  is_verified: false,
  created_at: "2026-10-22T05:00:00+00:00",
  updated_at: null,
  method: "phone",
  username: null,
  taggable: null,
  logins: 0,
  last_login: null,
  login_methods: [],
  games_hosted: 0,
  requests: 0,
  requests_accepted: 0,
  games_joined: 0,
  reviews: 0,
  contact_taps: 0,
  contacted: [],
  asks: 0,
  recent_asks: [],
  suggestions: 0,
  turfs: [],
  last_active: null,
  signup: null,
  ...o,
});

test("rows become people, newest first, with a shared joined time marked as an import", () => {
  const people = toPeople([
    row({ id: "a", created_at: "2026-01-01T00:00:00+00:00" }),
    row({ id: "c", created_at: "2026-10-22T05:00:00+00:00" }),
    row({ id: "b", created_at: "2026-01-01T00:00:00+00:00" }),
    row({ id: "bad", created_at: null }),
  ]);
  assert.deepEqual(people.map((p) => [p.id, p.imported]), [["c", false], ["a", true], ["b", true]]);
});

test("missing or odd fields never break a person", () => {
  const [p] = toPeople([row({ name: "  ", method: "carrier pigeon", logins: null, login_methods: null, contacted: "nope", turfs: [{ turf: "T", status: "approved" }, 7], signup: [] })]);
  assert.equal(p.name, null);
  assert.equal(p.method, "unknown");
  assert.equal(p.logins, 0);
  assert.deepEqual(p.loginMethods, []);
  assert.deepEqual(p.contacted, []);
  assert.deepEqual(p.claims, [{ turf: "T", slug: null, status: "approved", role: null }]);
  assert.equal(p.before, null);
});

test("the sign-up context is summed up", () => {
  const [p] = toPeople([
    row({
      signup: {
        v: 1,
        first: { at: "2026-10-22T09:47:50.954Z", ref: "www.google.com/", landing: "/amravati", utm: {}, ad_click: false },
        visits: { sessions: 2, days: 1, first_at: "2026-10-22T09:47:50.954Z" },
        interest: { cities: ["amravati", "pune"], sports: ["box cricket"], turfs_opened: 1 },
        funnel: { first_visit: "2026-10-22T09:47:50.957Z", turf_open: "2026-10-22T10:20:03.872Z", signup: "2026-10-22T10:21:03.426Z" },
        device: { os: "Android", type: "mobile", browser: "Chrome", standalone: false },
        at: { lang: "en-IN" },
      },
    }),
  ]);
  assert.deepEqual(p.before, {
    source: "Google",
    landing: "/amravati",
    firstVisit: Date.parse("2026-10-22T09:47:50.957Z"),
    sessions: 2,
    days: 1,
    cities: ["amravati", "pune"],
    sports: ["box cricket"],
    turfsOpened: 1,
    turfOpen: Date.parse("2026-10-22T10:20:03.872Z"),
    contactClick: null,
    signup: Date.parse("2026-10-22T10:21:03.426Z"),
    device: "Android phone, Chrome",
    installed: false,
    lang: "en-IN",
  });
});

test("where they came from", () => {
  assert.equal(sourceOf(null), "Not recorded");
  assert.equal(sourceOf({ ref: null, utm: {} }), "Typed the address, or an app");
  assert.equal(sourceOf({ ref: "l.instagram.com/", utm: {} }), "Instagram");
  assert.equal(sourceOf({ ref: "m.facebook.com/", utm: {}, ad_click: true }), "Facebook, from an ad");
  assert.equal(sourceOf({ ref: "www.google.co.in/", utm: {} }), "Google");
  assert.equal(sourceOf({ ref: "blog.example.org/x", utm: {} }), "blog.example.org");
  assert.equal(sourceOf({ ref: "www.google.com/", utm: { source: "insta", medium: "story", campaign: "diwali" } }), "insta / story (diwali)");
});

test("the list follows the chart's window", () => {
  const people = toPeople([row({ id: "a", created_at: "2026-10-01T00:00:00Z" }), row({ id: "b", created_at: "2026-10-15T00:00:00Z" }), row({ id: "c", created_at: "2026-10-22T00:00:00Z" })]);
  assert.deepEqual(joinedBetween(people, Date.parse("2026-10-01T00:00:00Z"), Date.parse("2026-10-22T00:00:00Z")).map((p) => p.id), ["b", "a"], "start included, end left out");
});

test("search by name, email, username, city or phone digits", () => {
  const [p] = toPeople([row({ name: "Asha Rao", email: "asha@x.in", phone: "+919876543210", username: "asha_r", city: "pune", city_source: "picked" })]);
  for (const q of ["asha", "RAO", "@asha_r", "x.in", "98765", "+91 98765", "3210", "  ", "098765 43210", "+91 98765 43210", "0091 9876543210", "9876543210", "pune"]) assert.ok(matches(p, q), q);
  for (const q of ["ravi", "12345", "@ravi", "mumbai"]) assert.ok(!matches(p, q), q);
  // A 10-digit stored number found by its +91 or 0 forms.
  const [bare] = toPeople([row({ phone: "9876543210" })]);
  for (const q of ["+91 98765 43210", "09876543210"]) assert.ok(matches(bare, q), q);
  // Digits also find names and emails.
  const [mail] = toPeople([row({ name: "Team 2024", email: "rahul1995@gmail.com", phone: null })]);
  for (const q of ["1995", "2024"]) assert.ok(matches(mail, q), q);
});

test("an account id finds that person only (admin's Open in people list)", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const [p, q] = toPeople([row({ id: A, name: "Asha" }), row({ id: "22222222-2222-4222-8222-222222222222", name: A })]);
  assert.ok(matches(p, A));
  assert.ok(matches(p, A.toUpperCase()), "any case");
  assert.ok(!matches(q, A), "never by a name that happens to look like one");
  assert.equal(personId(A.toUpperCase()), A);
  for (const x of [undefined, "", "abc", ["x"], `${A}x`]) assert.equal(personId(x), null, String(x));
});

test("a Google sign-up that never finished, and Google-confirmed emails", () => {
  const [u] = toPeople([row({ method: "google", email: "s@gmail.com", logins: 0, last_login: null })]);
  assert.equal(u.signInUnfinished, true);
  assert.equal(u.emailFromGoogle, true);
  const [g] = toPeople([row({ method: "google", email: "s@gmail.com", logins: 2, last_login: "2026-10-24T10:00:00Z" })]);
  assert.equal(g.signInUnfinished, false);
  const [ph] = toPeople([row({ method: "phone", email: null, logins: 0, last_login: null })]);
  assert.equal(ph.signInUnfinished, false, "only Google");
  assert.equal(ph.emailFromGoogle, false);
});

test("a phone account's typed email and answers", () => {
  const people = toPeople(
    [row({ id: "a", method: "phone", email: null, name: "Asha" }), row({ id: "b", method: "phone", email: null }), row({ id: "c", method: "phone", email: null })],
    [
      { user_id: "a", email: "asha@gmail.com", answer: "saved", source: "prompt", answered_at: "2026-10-25T05:00:00Z", same_as_other_account: true },
      { user_id: "b", email: null, answer: "skipped", source: "prompt", answered_at: null, same_as_other_account: false },
      { user_id: "x", email: "z@x.in", answer: "bogus", source: "prompt", answered_at: null, same_as_other_account: false },
    ],
  );
  const by = Object.fromEntries(people.map((p) => [p.id, p]));
  assert.deepEqual(by.a.contact, { email: "asha@gmail.com", answer: "saved", source: "prompt", shared: true, at: Date.parse("2026-10-25T05:00:00Z") });
  assert.equal(by.a.email, null, "never shown as their account email");
  assert.equal(by.b.contact?.answer, "skipped");
  assert.equal(by.c.contact, null, "not asked yet");
  assert.ok(matches(by.a, "asha@gmail"), "searchable");
});

test("the sign-up time is the first sign-in, and a late row is noted", () => {
  const [p] = toPeople([row({ created_at: "2025-10-30T12:51:56Z", signed_up_at: "2025-09-01T10:00:00Z" })]);
  assert.equal(p.joinedAt, Date.parse("2025-09-01T10:00:00Z"));
  assert.equal(p.rowAddedAt, Date.parse("2025-10-30T12:51:56Z"));
  const [same] = toPeople([row({ created_at: "2026-10-22T05:00:30Z", signed_up_at: "2026-10-22T05:00:00Z" })]);
  assert.equal(same.rowAddedAt, null, "within a minute is the same moment");
});

test("cities: recorded first, then the best guess, else none", () => {
  const people = toPeople([
    row({ id: "a", city: "pune", city_source: "picked", likely_city: "nashik", likely_share: 0.9 }),
    row({ id: "b", city: null, city_source: "unknown", likely_city: "pune", likely_share: 0.6 }),
    row({ id: "c", likely_city: "nashik", likely_share: 1 }),
    row({ id: "d" }),
    row({ id: "e", city: "Pune!", city_source: "picked" }),
    row({ id: "f", city: "thiruvananthapuram", city_source: "ip", city_ip: "Kazhakkoottam" }),
  ]);
  const by = Object.fromEntries(people.map((p) => [p.id, p]));
  assert.deepEqual(cityOf(by.a), { id: "pune", guessed: false });
  assert.deepEqual(cityOf(by.b), { id: "pune", guessed: true });
  assert.equal(cityOf(by.d), null);
  assert.deepEqual(by.e.city?.source, "unknown", "a bad id reads as unknown");
  assert.equal(by.f.city?.ipCity, "Kazhakkoottam");
  const { cities, unknown } = byCity(people);
  assert.deepEqual(cities.map((c) => [c.label, c.recorded, c.guessed, c.total]), [["Pune", 1, 1, 2], ["Nashik", 0, 1, 1], ["Thiruvananthapuram", 1, 0, 1]]);
  assert.equal(unknown, 2);
  assert.deepEqual(people.filter((p) => inCity(p, "pune")).map((p) => p.id).sort(), ["a", "b"]);
  assert.deepEqual(people.filter((p) => inCity(p, NO_CITY)).map((p) => p.id).sort(), ["d", "e"]);
  assert.equal(people.filter((p) => inCity(p, null)).length, people.length);
});

test("users list cities: recorded with how, else the guess, filtered and counted", () => {
  const people = toPeople([
    row({ id: "a", city: "pune", city_source: "picked", likely_city: "nashik", likely_share: 0.9 }),
    row({ id: "b", city: "pune", city_source: "ip", city_ip: "Hinjawadi" }),
    row({ id: "c", likely_city: "nashik", likely_share: 1 }),
    row({ id: "d" }),
  ]);
  const rows = people.map((p) => ({ id: p.id, city: userCity(p) }));
  assert.deepEqual(rows.map((r) => r.city), [{ id: "pune", how: "picked" }, { id: "pune", how: "ip" }, { id: "nashik", how: "guess" }, null]);
  assert.deepEqual(rows.map((r) => (r.city ? CITY_HOW[r.city.how] : "")), ["picked", "internet", "likely", ""]);
  assert.equal(userCity(undefined), null);
  assert.deepEqual(countCities(rows), { cities: [{ id: "pune", label: "Pune", n: 2 }, { id: "nashik", label: "Nashik", n: 1 }], unknown: 1 });
  assert.deepEqual(rows.filter((r) => rowInCity(r.city, "pune")).map((r) => r.id), ["a", "b"]);
  assert.deepEqual(rows.filter((r) => rowInCity(r.city, NO_CITY)).map((r) => r.id), ["d"]);
  assert.equal(rows.filter((r) => rowInCity(r.city, null)).length, 4);
  // The address: a city id or "none", anything else is every city.
  assert.equal(cityParam("pune"), "pune");
  assert.equal(cityParam(NO_CITY), NO_CITY);
  for (const bad of [undefined, null, "", "Pune!", "../x", "a".repeat(80)]) assert.equal(cityParam(bad), null, String(bad));
});

test("only same-site paths become links", () => {
  for (const ok of ["/", "/turfs/pune?x=1", "/turf/the-w-turf-zone"]) assert.equal(sitePath(ok), ok, ok);
  for (const bad of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "https://evil.com", "javascript:alert(1)", " /x", null]) assert.equal(sitePath(bad), null, String(bad));
});

test("avatar initials keep whole characters", () => {
  assert.equal(initial({ name: "🏏 Rahul", username: null, email: null }), "🏏");
  assert.equal(initial({ name: "𝐑𝐚𝐡𝐮𝐥", username: null, email: null }), "𝐑");
  assert.equal(initial({ name: null, username: "asha_r", email: null }), "A");
  assert.equal(initial({ name: "  ", username: null, email: null }), "?");
});

test("India time and durations, without Intl", () => {
  assert.equal(istDateTime(Date.parse("2026-10-22T11:20:00Z")), "22 Oct 2026, 16:50");
  assert.equal(istDateTime(Date.parse("2026-12-31T18:30:00Z")), "1 Jan 2027, 00:00");
  assert.equal(duration(40_000), "40 sec");
  assert.equal(duration(90 * 60_000), "2 h");
  assert.equal(duration(3 * 86_400_000), "3 days");
  assert.equal(duration(20 * 86_400_000), "3 weeks");
  assert.equal(duration(100 * 86_400_000), "3 months");
  const now = Date.parse("2026-10-22T12:00:00Z");
  assert.equal(ago(now - 30_000, now), "just now");
  assert.equal(ago(now + 5_000, now), "just now");
  assert.equal(ago(now - 12 * 60_000, now), "12 min ago");
});

test("WhatsApp links", () => {
  assert.equal(whatsappLink("+91 98765 43210"), "https://wa.me/919876543210");
  assert.equal(whatsappLink("9876543210"), "https://wa.me/919876543210");
  assert.equal(whatsappLink("123"), null);
});

test("verified is what sign-ins confirmed, not the old app's flag", () => {
  const rows = [
    row({ id: "g", method: "google", email: "gita@gmail.com", is_verified: false }),
    row({ id: "p", method: "phone", phone: "+919876543210", is_verified: false }),
    row({ id: "o", method: "phone", phone: "+919876543211", is_verified: true }),
    row({ id: "n", method: "phone", phone: "+919876543212" }),
  ];
  const verified = [
    { user_id: "g", email_by_google: true, email_confirmed: true, phone_by_code: false },
    { user_id: "p", email_by_google: false, email_confirmed: false, phone_by_code: true },
    { user_id: "o", email_by_google: false, email_confirmed: false, phone_by_code: false },
  ];
  const by = Object.fromEntries(toPeople(rows, [], verified).map((x) => [x.id, x]));
  assert.deepEqual(by.g.confirmed, { email: "google", phone: false });
  assert.equal(by.g.verified, true, "a Google sign-in's email is verified, whatever the old flag says");
  assert.deepEqual(by.p.confirmed, { email: null, phone: true });
  assert.equal(by.p.verified, true);
  assert.equal(by.o.verified, false, "the old flag alone doesn't count once the facts are read");
  assert.deepEqual(by.n.confirmed, { email: null, phone: false }, "missing from a read that worked: nothing confirmed");
  // The read failed: the old flag, and nothing claimed as confirmed.
  const old = Object.fromEntries(toPeople(rows).map((x) => [x.id, x]));
  assert.equal(old.g.confirmed, null);
  assert.equal(old.g.verified, false);
  assert.equal(old.o.verified, true);
  // An email confirmed by the old app's link, not by Google.
  assert.deepEqual(confirmedById([{ user_id: "e", email_by_google: false, email_confirmed: true, phone_by_code: null }])?.get("e"), { email: "link", phone: false });
  assert.equal(confirmedById(null), null);
  assert.equal(isVerified({ email: null, phone: false }, true), false);
  assert.equal(isVerified(null, null), false);
});

test("the verified tick: shown only with both halves; the old flag never gives it", () => {
  const rows = [
    row({ id: "t", method: "google", email: "t@gmail.com", phone: "+919876543210" }),
    row({ id: "p", method: "phone", phone: "+919876543211" }),
    row({ id: "e", method: "google", email: "e@gmail.com" }),
    row({ id: "o", method: "phone", phone: "+919876543212", email: "typed@x.in", is_verified: true }),
    row({ id: "n", method: "phone", phone: "+919876543213" }),
  ];
  const ticks = [
    { user_id: "t", verified: true, phone_proven: true, email_proven: true },
    { user_id: "p", verified: false, phone_proven: true, email_proven: false },
    { user_id: "e", verified: false, phone_proven: false, email_proven: true },
    { user_id: "o", verified: false, phone_proven: false, email_proven: false },
    { user_id: "x", verified: true, phone_proven: false, email_proven: false },
  ];
  const by = Object.fromEntries(toPeople(rows, [], null, [], ticks).map((x) => [x.id, x]));
  assert.deepEqual(by.t.tick, { verified: true, phone: true, email: true });
  assert.equal(tickText(by.t.tick), "Shown: phone and email proven");
  assert.equal(tickText(by.p.tick), "Not yet: phone proven, email not");
  assert.equal(tickText(by.e.tick), "Not yet: email proven, phone not");
  assert.equal(tickText(by.o.tick), "Not yet: neither proven", "the old app's flag says nothing about the tick");
  assert.deepEqual(by.n.tick, { verified: false, phone: false, email: false }, "missing from a read that worked: no tick");
  assert.equal(ticksById(ticks)?.get("x")?.verified, false, "a tick without both halves is never shown");
  // The read failed (or the database is from before the tick).
  const failed = Object.fromEntries(toPeople(rows, [], null, []).map((x) => [x.id, x]));
  assert.equal(failed.t.tick, null);
  assert.equal(tickText(null), "Couldn't read");
  assert.equal(ticksById(null), null);
});

test("the tick's two halves as chips: proved, old, typed or none, never the number or the address", () => {
  const L = "11111111-2222-4333-8444-555555555555";
  const rows = [
    row({ id: "t", method: "google", email: "t@gmail.com", phone: "+919876543210", created_at: "2026-10-22T06:00:00+00:00" }),
    row({ id: "p", method: "phone", phone: "+919876543211", created_at: "2026-10-22T05:00:00+00:00" }),
    row({ id: "e", method: "google", email: "e@gmail.com", created_at: "2026-10-22T04:00:00+00:00" }),
    row({ id: "c", method: "phone", phone: "+919876543212", created_at: "2026-10-22T03:00:00+00:00" }),
    row({ id: L, method: "phone", phone: "+919876543213", created_at: "2026-10-22T02:00:00+00:00" }),
    row({ id: "n", method: "email", email: null, phone: null, created_at: "2026-10-22T01:00:00+00:00" }),
    row({ id: "g", method: "google", email: "g@gmail.com", phone: "+919876543214", created_at: "2026-10-22T00:00:00+00:00" }),
  ];
  const contacts = [{ user_id: "c", email: "typed@x.in", answer: "saved", source: "prompt", answered_at: null, same_as_other_account: false }];
  const links = [{ user_id: L, google_email: "linked@gmail.com", google_linked_at: null, google_links: 1, google_removed_at: null, phone_added_at: null, phone_opens: null }];
  const ticks = [
    { user_id: "t", verified: true, phone_proven: true, email_proven: true },
    { user_id: "p", verified: false, phone_proven: true, email_proven: false },
    { user_id: "e", verified: false, phone_proven: false, email_proven: true },
  ];
  const people = toPeople(rows, contacts, null, links, ticks);
  const by = Object.fromEntries(people.map((x) => [x.id, x]));
  assert.deepEqual(tickHalves(by.t), { phone: "proved", email: "proved" });
  assert.deepEqual(tickHalves(by.p), { phone: "proved", email: "none" });
  assert.deepEqual(tickHalves(by.e), { phone: "none", email: "proved" });
  // A phone sign-up's own number signed in by OTP, only before the log could be trusted: old, never "typed".
  assert.deepEqual(tickHalves(by.c), { phone: "old", email: "typed" }, "an address a phone account typed is typed, not proved");
  assert.deepEqual(tickHalves(by[L]), { phone: "old", email: "typed" }, "a Google account added but not proved (yet) is typed");
  assert.deepEqual(tickHalves(by.n), { phone: "none", email: "none" });
  assert.deepEqual(tickHalves(by.g), { phone: "typed", email: "typed" }, "a number typed onto a Google account is typed");
  assert.deepEqual(
    people.map((p) => tickHalves(p)).map((h) => h && [HALF_TEXT.phone[h.phone].text, HALF_TEXT.email[h.email].text]),
    [
      ["Phone ✓ proved", "Email ✓ Google"],
      ["Phone ✓ proved", "No email"],
      ["No phone", "Email ✓ Google"],
      ["Phone: old OTP", "Email typed"],
      ["Phone: old OTP", "Email typed"],
      ["No phone", "No email"],
      ["Phone typed", "Email typed"],
    ],
  );
  // The chips and their tooltips say what, never which number or address.
  const words = Object.values(HALF_TEXT).flatMap((k) => Object.values(k).flatMap((v) => [v.text, v.title]));
  for (const w of words) assert.doesNotMatch(w, /@|\d/);
  // No chips when the ticks couldn't be read, or for a Google sign-in that made no account.
  assert.equal(tickHalves(toPeople(rows, contacts, null, links)[0]), null);
  const [ghost] = googleOnlyPeople([{ auth_uid: L, email: "ravi@example.com", name: "Ravi", created_at: "2026-10-26T04:00:00Z", last_sign_in_at: null, state: "not_finished" }]);
  assert.equal(tickHalves(ghost), null);
  assert.equal(tickHalves({ ...ghost, tick: { verified: false, phone: false, email: true } }), null);
});

test("Verified only, the admin home's tick count and the tool users' ticks", () => {
  const ticks = [
    { user_id: "a", verified: true, phone_proven: true, email_proven: true },
    { user_id: "B", verified: true, phone_proven: true, email_proven: true },
    { user_id: "c", verified: false, phone_proven: true, email_proven: false },
    { user_id: "d", verified: false, phone_proven: false, email_proven: true },
    { user_id: "e", verified: null, phone_proven: null, email_proven: null },
    // A tick without both halves is never counted, and a row read twice counts once.
    { user_id: "f", verified: true, phone_proven: true, email_proven: false },
    { user_id: "a", verified: true, phone_proven: true, email_proven: true },
    { user_id: 7 } as never,
  ];
  assert.deepEqual(tickTotals(ticks), { accounts: 6, verified: 2, phone: 4, email: 3 });
  assert.equal(tickTotals(null), null, "a failed read says so, not zero");
  assert.deepEqual(tickTotals([]), { accounts: 0, verified: 0, phone: 0, email: 0 });
  assert.deepEqual([...tickedIds(ticks)].sort(), ["a", "b"]);
  assert.equal(tickedIds(null).size, 0, "no ticks when the read failed");

  const people = toPeople([row({ id: "a" }), row({ id: "c" }), row({ id: "z" })], [], null, [], ticks);
  assert.deepEqual(people.filter(hasTick).map((p) => p.id), ["a"]);
  assert.equal(hasTick({ tick: null }), false);

  assert.equal(tickedOnly("verified"), true);
  assert.equal(tickedOnly(["verified", "x"]), true);
  for (const x of [undefined, null, "", "Verified", "1", ["x", "verified"], 1]) assert.equal(tickedOnly(x), false);
});

test("a username TapTurf gave shows in the admin as given, not kept yet, and never as a public one", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";
  const C = "33333333-3333-4333-8333-333333333333";
  const L = "44444444-4444-4444-8444-444444444444";
  const people = [
    ...toPeople([row({ id: A, name: "Asha", username: null }), row({ id: B, name: "Vikram", username: "vik", taggable: true }), row({ id: C, name: "Meera", username: null })]),
    ...googleOnlyPeople([{ auth_uid: L, email: "ravi@example.com", name: "Ravi", created_at: "2026-10-26T04:00:00Z", last_sign_in_at: null, state: "not_finished" }]),
  ];
  const by = (list: ReturnType<typeof withGiven>, id: string) => list.find((p) => p.id === id)!;

  // The read failed, or its file is not applied: everyone as they were (the list says what it said before).
  const before = withGiven(people, null);
  assert.deepEqual(before, people);
  assert.ok(before.every((p) => !("given" in p)));

  const out = withGiven(people, [
    { user_id: A.toUpperCase(), username: "asha_rao" },
    // A row for someone with a public username is never shown as waiting.
    { user_id: B, username: "vikram" },
    // Not a name, not an account, a sign-in that made no account: nothing.
    { user_id: C, username: "  " },
    { user_id: "99999999-9999-4999-8999-999999999999", username: "ghost" },
    { user_id: L, username: "ravi" },
  ]);
  assert.equal(by(out, A).given, "asha_rao");
  assert.equal(by(out, A).username, null, "a given name is never put where the public one goes");
  assert.equal(by(out, B).given, null);
  assert.equal(by(out, B).username, "vik");
  assert.equal(by(out, C).given, null);
  assert.ok(!("given" in by(out, L)), "a sign-in with no account is left as it was");
  assert.equal(out.length, people.length);
  assert.ok(!("given" in people[0]), "the list it was given is not changed");

  // Search finds a given name, with or without the @.
  assert.ok(matches(by(out, A), "asha_r"));
  assert.ok(matches(by(out, A), "@asha_rao"));
  assert.ok(!matches(by(out, C), "asha_rao"));

  // The words: plain, no hurry, and they say it is private.
  assert.equal(GIVEN_NOTE, "given, not kept yet");
  assert.match(GIVEN_DETAIL, /stays private until they tap Keep it or save another/);
  assert.doesNotMatch(`${GIVEN_NOTE} ${GIVEN_DETAIL}`, /book|hurry|[\u2014\u2013]/i);

  // The list: a given name is muted text beside the note, and the only profile link is to a public username.
  const ui = readFileSync(join(process.cwd(), "components/admin/SignupPeople.tsx"), "utf8");
  assert.match(ui, /\{!p\.username && p\.given && \(\s+<span title=\{GIVEN_DETAIL\}[^>]*>\s+@\{p\.given\} <span className="text-\[11px\]">\(\{GIVEN_NOTE\}\)<\/span>/);
  assert.match(ui, /\) : p\.given \? \(\s+<>\s+<span className="text-primary-700">@\{p\.given\}<\/span>\s+<span className="text-primary-500">, \{GIVEN_NOTE\}<\/span>\s+<span className="block text-\[12px\] text-primary-500">\{GIVEN_DETAIL\}<\/span>/);
  assert.equal(ui.split("/u/${p.").length - 1, 1, "one profile link");
  assert.match(ui, /href=\{`\/u\/\$\{p\.username\}`\}/);
  assert.doesNotMatch(ui, /\/u\/\$\{p\.given/);

  // The read: owner only, by the owner's own session, and the list still builds without it.
  const q = readFileSync(join(process.cwd(), "lib/queries/adminUsers.ts"), "utf8");
  assert.match(q, /ownerRead\("admin_usernames_given", \(\{ supabase, token \}, signal\) =>\s+readAllPages<GivenRow>\(\(from, to\) => supabase\.rpc\("admin_usernames_given", \{ p_firebase_token: token \}\)\.range\(from, to\)\.abortSignal\(signal\), "admin_usernames_given"\),\s+\);\s+return s\.ok \? s\.data : null;/);
  assert.match(q, /withGiven\(toPeople\(rows\.data, contacts\.ok \? contacts\.data : \[\], verified, links, ticks\), given\)/);
});
