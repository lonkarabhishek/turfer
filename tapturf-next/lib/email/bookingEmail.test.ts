import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { bannedCopy } from "../seo/defaults";
import { BOOKING_EMAIL_COPY, BOOKING_SWITCH_DETAIL, BOOKING_SWITCH_LABEL, bookingSubject, isBookingWhat, LATE_HOURS, NEW_DELAY_MIN } from "./bookingEmail";
import { TEST_KINDS } from "./mode";
import { offPage } from "./offPage";
import { sampleJobs } from "./samples";
import { jobOf, offUrl } from "./server";
import { renderEmail } from "./templates";
import { offKey, offToken, readOffToken } from "./token";
import { GROUP_DETAIL, GROUP_LABEL, GROUP_OF, type EmailJob } from "./types";

// Emails to a turf's people about booking requests (20261226_booking_emails.sql). Made-up people, places and addresses only.

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-000000000002";
const TURF = "cccccccc-cccc-4ccc-8ccc-000000000001";
const LINKS = { site: "https://www.tapturf.in", off: "https://www.tapturf.in/email/off?t=TOKEN" };
const job = (o: Partial<EmailJob> = {}): EmailJob => ({
  id: "eeeeeeee-eeee-4eee-8eee-000000000001",
  kind: "booking_owner",
  user_id: USER,
  to: "asha.standin@example.com",
  name: "Asha",
  attempt: 1,
  path: `/my/turf/${TURF}`,
  what: "new",
  turf: { id: TURF, name: "Kings Turf Arena" },
  slot: "Sun 8 Nov, 7 PM to 9 PM",
  hours: 2,
  waiting: 0,
  now: "2026-11-07T10:00:00Z",
  ...o,
});
const buttons = (html: string) => [...html.matchAll(/<a href="([^"]+)" data-button="1"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]);

test("the constants are the migration's own: a new request waits 2 minutes, nothing is sent 12 hours late", () => {
  assert.deepEqual([NEW_DELAY_MIN, LATE_HOURS], [2, 12]);
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261226_booking_emails.sql"), "utf8");
  const inSql = (fn: string) => {
    const m = new RegExp(`create or replace function private\\.${fn}\\(\\)\\s+returns integer language sql immutable set search_path = '' as \\$\\$ select (\\d+) \\$\\$;`).exec(sql);
    assert.ok(m, `${fn} is in the migration`);
    return Number(m[1]);
  };
  assert.equal(inSql("booking_email_delay_minutes"), NEW_DELAY_MIN);
  assert.equal(inSql("booking_email_late_hours"), LATE_HOURS);
});

test("a new request: the turf and the hours, where to answer it, and nothing of the player", () => {
  const e = renderEmail(job(), LINKS);
  assert.ok(e);
  assert.equal(e.subject, "New booking request: Sun 8 Nov, 7 PM to 9 PM at Kings Turf Arena");
  assert.equal(e.subject, bookingSubject("new", "Sun 8 Nov, 7 PM to 9 PM", "Kings Turf Arena"));
  assert.match(e.text, /Hi Asha,/);
  assert.match(e.text, /A player asked for Sun 8 Nov, 7 PM to 9 PM at Kings Turf Arena\./);
  assert.match(e.text, /Confirm or decline it on myTapturf\. You'll see who asked and their number there\./);
  assert.match(e.text, /A request nobody answers ends at its start time\./);
  assert.ok(!/more requests? (is|are) waiting/.test(e.text), "no line about others when none wait");
  assert.deepEqual(buttons(e.html), [[`https://www.tapturf.in/my/turf/${TURF}`, "Open the request"]]);
  assert.match(e.text, /You run this turf's page on TapTurf and take booking requests there\./);
  assert.match(e.html, /Turn off these emails/);
  assert.ok(e.text.includes(`Turn off these emails: ${LINKS.off}`));
});

test("a new request while others wait says how many, from the real number only", () => {
  assert.match(renderEmail(job({ waiting: 1 }), LINKS)!.text, /1 more request is waiting at this turf\./);
  assert.match(renderEmail(job({ waiting: 3 }), LINKS)!.text, /3 more requests are waiting at this turf\./);
  for (const waiting of [0, -1, 1.5, undefined]) {
    assert.ok(!/waiting at this turf/.test(renderEmail(job({ waiting }), LINKS)!.text), String(waiting));
  }
});

test("a cancelled one: the hours are free again, and the button opens the slots", () => {
  const e = renderEmail(job({ what: "cancelled" }), LINKS);
  assert.ok(e);
  assert.equal(e.subject, "Booking cancelled: Sun 8 Nov, 7 PM to 9 PM at Kings Turf Arena");
  assert.match(e.text, /A player cancelled Sun 8 Nov, 7 PM to 9 PM at Kings Turf Arena\./);
  assert.match(e.text, /Those hours are free again on your slots\./);
  assert.ok(!/Confirm or decline/.test(e.text));
  assert.ok(!/ends at its start time/.test(e.text));
  assert.deepEqual(buttons(e.html), [[`https://www.tapturf.in/my/turf/${TURF}`, "Open your slots"]]);
});

test("the email can hold nothing of the player: the job has no field for a name, a number or a note, and extra ones are never drawn", () => {
  const withMore = { ...job(), requester_name: "Rohan Patil", requester_phone: "+919800000001", note: "Bringing 12 friends", player: { name: "Rohan Patil" } } as unknown as EmailJob;
  for (const what of ["new", "cancelled"] as const) {
    const e = renderEmail({ ...withMore, what }, LINKS)!;
    for (const out of [e.subject, e.html, e.text]) {
      assert.ok(!out.includes("Rohan"), `${what}: no name`);
      assert.ok(!out.includes("9800000001"), `${what}: no number`);
      assert.ok(!out.includes("friends"), `${what}: no note`);
    }
  }
});

test("a job that is not whole is not written, and not taken from the database either", () => {
  for (const bad of [{ what: undefined }, { what: "confirmed" as never }, { turf: undefined }, { turf: { id: TURF, name: " " } }, { slot: "" }, { slot: undefined }]) {
    assert.equal(renderEmail(job(bad), LINKS), null, JSON.stringify(bad));
    assert.equal(jobOf(job(bad)), null, JSON.stringify(bad));
  }
  assert.equal(jobOf(job({ turf: { id: "not-an-id", name: "Kings Turf Arena" } })), null, "the turf's id is an id");
  assert.equal(jobOf(job({ slot: "x".repeat(81) })), null, "the hours are one short line");
  assert.ok(jobOf(job()));
  assert.ok(jobOf(job({ what: "cancelled" })));
  assert.ok(isBookingWhat("new") && isBookingWhat("cancelled") && !isBookingWhat("declined") && !isBookingWhat(null));
});

test("a long or odd name is one plain line, escaped", () => {
  const e = renderEmail(job({ turf: { id: TURF, name: "Kings <b>Turf</b>\nArena & Sons" } }), LINKS)!;
  assert.ok(!e.html.includes("<b>Turf</b>"));
  assert.ok(!e.subject.includes("\n"));
});

test("its own switch: the group, the label, the link that turns off only this kind", () => {
  assert.equal(GROUP_OF.booking_owner, "bookings");
  assert.equal(GROUP_LABEL.bookings, BOOKING_SWITCH_LABEL);
  assert.equal(GROUP_DETAIL.bookings, BOOKING_SWITCH_DETAIL);
  const key = offKey("test-account-key");
  const url = offUrl(key, job());
  const token = new URL(url).searchParams.get("t");
  assert.deepEqual(readOffToken(key, token), { userId: USER, group: "bookings" });
  assert.notEqual(offToken(key, USER, "bookings"), offToken(key, USER, "slots"));
  const ask = offPage({ state: "ask", group: "bookings", token: token! });
  assert.equal(ask.status, 200);
  assert.match(ask.html, /Turn off emails about booking requests at your turf\?/);
  assert.ok(ask.html.includes("an email when a player sends a booking request, or cancels one you confirmed."));
});

test("the two samples the admin's test send has: tomorrow evening at a made-up turf, opening myTapturf", () => {
  const keys = TEST_KINDS.map((k) => k.key);
  assert.deepEqual(keys.slice(-2), ["booking_new", "booking_cancelled"]);
  const s = sampleJobs({ userId: USER, to: "asha.standin@example.com", name: "Asha" }, new Date("2026-11-10T13:10:00Z"), () => "eeeeeeee-eeee-4eee-8eee-000000000009");
  const two = s.filter((x) => x.job.kind === "booking_owner");
  assert.deepEqual(two.map((x) => [x.key, x.job.what, x.job.path]), [["booking_new", "new", "/my"], ["booking_cancelled", "cancelled", "/my"]]);
  const subjects = two.map((x) => renderEmail(x.job, LINKS)!.subject);
  assert.deepEqual(subjects, ["New booking request: Wed 11 Nov, 7 PM to 9 PM at Green Valley Turf", "Booking cancelled: Wed 11 Nov, 7 PM to 9 PM at Green Valley Turf"]);
});

test("the words: no exclamation mark, no hurry, and the house's banned words pass", () => {
  const c = BOOKING_EMAIL_COPY;
  const all = [
    c.new.preheader, c.new.title, c.new.asked("Sun 8 Nov, 7 PM to 9 PM", "Kings Turf Arena"), c.new.act, c.new.ends, c.new.waiting(1), c.new.waiting(4), c.new.button,
    c.cancelled.preheader, c.cancelled.title, c.cancelled.said("Sun 8 Nov, 7 PM to 9 PM", "Kings Turf Arena"), c.cancelled.free, c.cancelled.button,
    c.why, c.offLabel, BOOKING_SWITCH_LABEL, BOOKING_SWITCH_DETAIL,
  ];
  for (const line of all) {
    assert.ok(!line.includes("!"), line);
    assert.ok(!/hurry|quick|now or|don't miss|last chance|instant|guaranteed/i.test(line), line);
    // These go to a turf's own people, about the app's "booking requests": that word is the feature's name here.
    assert.equal(bannedCopy(line.replace(/booking/gi, "")), null, line);
  }
});
