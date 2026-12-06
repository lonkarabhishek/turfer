import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyForm, formSettings, formWhy, readDraft, readForm, writeDraft, type Form } from "./draft";
import { readCreate, readOp, readSettings } from "./payload";
import { toAuction, toSettings } from "./read";
import { settingsWhy } from "./rules";
import { defaultSettings, type Settings } from "./types";
import { AT_MAX_DAY, AT_MIN_DAY, AT_RE, AT_WORD, TIME_RE, atLabel, atLine, atMs, atOf, atParts, atState, indiaDay, readAt } from "./when";
import { dayLabel, timeLabel } from "../tournament/format";

/** A moment on India's clock, as epoch ms (India is UTC+5:30 all year). */
const ist = (y: number, mo: number, d: number, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi) - 330 * 60_000;

test("the auction day: what is a value and what is not", () => {
  for (const good of ["2026-12-13", "2026-12-13T18:30", "2026-12-13T00:00", "2026-12-13T23:59", "2028-02-29", "2020-01-01", "2100-12-31T12:00"]) assert.equal(readAt(good), good, good);
  const bad: unknown[] = [
    "2026-02-31", // no such day
    "2027-02-29", // not a leap year
    "2026-13-01",
    "2026-00-10",
    "2026-12-00",
    "2026-12-32",
    "2026-12-13T24:00",
    "2026-12-13T18:60",
    "2026-12-13T18:30:00",
    "2026-12-13 18:30",
    "2026-12-13T6:30",
    "2026-12-13T",
    "T18:30",
    "18:30",
    "13-12-2026",
    "2026-12-13\n",
    " 2026-12-13",
    "2019-12-31", // before 2020
    "2101-01-01", // after 2100
    "20261-01-01",
    "garbage",
    "",
    20261213,
    1_797_000_000_000,
    null,
    undefined,
    true,
    {},
    ["2026-12-13"],
    new Date(0),
  ];
  for (const v of bad) assert.equal(readAt(v), null, JSON.stringify(v) ?? String(v));
  assert.ok(AT_RE.test("2026-12-13T18:30") && AT_RE.test("2026-02-31"), "the pattern is the shape only: readAt says whether the day is real");
  assert.ok(TIME_RE.test("00:00") && TIME_RE.test("23:59") && !TIME_RE.test("24:00") && !TIME_RE.test("7:30") && !TIME_RE.test("07:60") && !TIME_RE.test("07:30:00"));
  assert.equal(readAt(AT_MIN_DAY), AT_MIN_DAY);
  assert.equal(readAt(AT_MAX_DAY), AT_MAX_DAY);
});

test("the auction day: its parts, and the form's two fields put together", () => {
  assert.deepEqual(atParts("2026-12-13"), { day: "2026-12-13", time: null });
  assert.deepEqual(atParts("2026-12-13T18:30"), { day: "2026-12-13", time: "18:30" });
  assert.equal(atOf("2026-12-13", ""), "2026-12-13");
  assert.equal(atOf("2026-12-13", "18:30"), "2026-12-13T18:30");
  assert.equal(atOf("", "18:30"), null, "a time with no day is no auction day");
  assert.equal(atOf("", ""), null);
});

test("the auction day: the moment on India's clock", () => {
  assert.equal(atMs("2026-12-13T18:30"), Date.UTC(2026, 11, 13, 13, 0), "6:30 pm in India is 1 pm UTC");
  assert.equal(atMs("2026-12-13"), Date.UTC(2026, 11, 12, 18, 30), "a day alone is its first moment in India: 6:30 pm UTC the evening before");
  assert.equal(atMs("2026-12-13T00:00"), atMs("2026-12-13"));
  assert.equal(atMs("2026-12-13T05:30"), Date.UTC(2026, 11, 13, 0, 0));
  assert.equal(atMs("2026-06-01T09:00"), Date.UTC(2026, 5, 1, 3, 30), "no summer time in India");
  assert.ok(Number.isNaN(atMs("garbage")));
});

test("India's day turns over at 18:30 UTC", () => {
  assert.equal(indiaDay(Date.UTC(2026, 11, 12, 18, 29, 59, 999)), "2026-12-12");
  assert.equal(indiaDay(Date.UTC(2026, 11, 12, 18, 30)), "2026-12-13");
  assert.equal(indiaDay(Date.UTC(2026, 11, 13, 0, 0)), "2026-12-13");
  assert.equal(indiaDay(Date.UTC(2026, 11, 31, 18, 30)), "2027-01-01", "and so does its year");
  assert.equal(indiaDay(atMs("2026-12-13")), "2026-12-13", "a day's first moment is in that day");
  assert.equal(indiaDay(atMs("2026-12-13") - 1), "2026-12-12");
  assert.equal(indiaDay(ist(2028, 2, 29, 23, 59)), "2028-02-29");
});

test("the auction day in words", () => {
  const now = ist(2026, 12, 12, 10, 0); // Sat 12 Dec 2026, 10 am in India
  assert.equal(atLabel("2026-12-12T18:30", now), "Today, 6:30 pm");
  assert.equal(atLabel("2026-12-13T18:30", now), "Tomorrow, 6:30 pm");
  assert.equal(atLabel("2026-12-14T18:30", now), "Mon 14 Dec, 6:30 pm");
  assert.equal(atLabel("2026-12-12", now), "Today");
  assert.equal(atLabel("2026-12-13", now), "Tomorrow");
  assert.equal(atLabel("2026-12-20", now), "Sun 20 Dec");
  assert.equal(atLabel("2026-12-11T18:30", now), "Fri 11 Dec, 6:30 pm", "a day gone by is its date: there is no word for yesterday");
  // The time: lowercase am and pm, no minutes on the hour, 12 noon.
  assert.equal(atLabel("2026-12-20T18:00", now), "Sun 20 Dec, 6 pm");
  assert.equal(atLabel("2026-12-20T12:00", now), "Sun 20 Dec, 12 noon");
  assert.equal(atLabel("2026-12-20T12:30", now), "Sun 20 Dec, 12:30 pm");
  assert.equal(atLabel("2026-12-20T00:00", now), "Sun 20 Dec, 12 am");
  assert.equal(atLabel("2026-12-20T09:05", now), "Sun 20 Dec, 9:05 am");
  assert.equal(atLabel("2026-12-20T23:59", now), "Sun 20 Dec, 11:59 pm");
  // The year is said only when it is not India's year now.
  assert.equal(atLabel("2027-12-12T18:30", now), "Sun 12 Dec 2027, 6:30 pm");
  assert.equal(atLabel("2027-01-03", now), "Sun 3 Jan 2027");
  assert.equal(atLabel("2025-12-13", now), "Sat 13 Dec 2025");
  assert.equal(atLabel("2026-01-05", now), "Mon 5 Jan");
});

test("the auction day in words: India's midnight, and its new year", () => {
  // 11:59 pm on Sat 12 Dec in India, then midnight: 18:29 and 18:30 UTC.
  const before = Date.UTC(2026, 11, 12, 18, 29);
  const after = Date.UTC(2026, 11, 12, 18, 30);
  assert.equal(atLabel("2026-12-13T18:30", before), "Tomorrow, 6:30 pm");
  assert.equal(atLabel("2026-12-13T18:30", after), "Today, 6:30 pm");
  assert.equal(atLabel("2026-12-12", before), "Today");
  assert.equal(atLabel("2026-12-12", after), "Sat 12 Dec");
  assert.equal(atLabel("2026-12-14", before), "Mon 14 Dec");
  assert.equal(atLabel("2026-12-14", after), "Tomorrow");
  // A UTC date is not India's: at 7 pm UTC on the 12th it is already the 13th there.
  assert.equal(atLabel("2026-12-13", Date.UTC(2026, 11, 12, 19, 0)), "Today");
  // The last evening of the year in India: tomorrow is next year, and needs no year said.
  const eve = ist(2026, 12, 31, 23, 0);
  assert.equal(atLabel("2027-01-01T10:00", eve), "Tomorrow, 10 am");
  assert.equal(atLabel("2027-01-02", eve), "Sat 2 Jan 2027");
  assert.equal(atLabel("2026-12-31", eve), "Today");
  // An hour later it is 2027 in India (still 2026 in UTC): this year's days lose the year, last year's gain it.
  const newYear = ist(2027, 1, 1, 0, 0);
  assert.equal(new Date(newYear).getUTCFullYear(), 2026);
  assert.equal(atLabel("2027-01-02", newYear), "Tomorrow");
  assert.equal(atLabel("2027-01-09", newYear), "Sat 9 Jan");
  assert.equal(atLabel("2026-12-31", newYear), "Thu 31 Dec 2026");
});

test("the auction day's words are the tournament page's own", () => {
  const far = ist(2026, 6, 1, 12, 0);
  for (const day of ["2026-12-13", "2026-11-08", "2026-01-31", "2026-08-15"]) assert.equal(atLabel(day, far), dayLabel(day), day);
  for (const time of ["00:00", "00:05", "06:30", "11:59", "12:00", "12:01", "13:00", "18:30", "19:30", "23:59"]) assert.equal(atLabel(`2026-12-13T${time}`, far), `${dayLabel("2026-12-13")}, ${timeLabel(time)}`, time);
});

test("where the auction day stands: gone by, today, or still to come", () => {
  const now = ist(2026, 12, 12, 10, 0);
  assert.equal(atState("2026-12-12", now), "today");
  assert.equal(atState("2026-12-12T06:00", now), "today", "the time is not looked at: earlier today is still today");
  assert.equal(atState("2026-12-12T23:59", now), "today");
  assert.equal(atState("2026-12-11T23:59", now), "past");
  assert.equal(atState("2025-12-31", now), "past");
  assert.equal(atState("2026-12-13", now), "soon");
  assert.equal(atState("2027-01-01T00:00", now), "soon");
  // Around India's midnight.
  assert.equal(atState("2026-12-13", Date.UTC(2026, 11, 12, 18, 29, 59)), "soon");
  assert.equal(atState("2026-12-13", Date.UTC(2026, 11, 12, 18, 30)), "today");
  assert.equal(atState("2026-12-13", Date.UTC(2026, 11, 13, 18, 29, 59)), "today");
  assert.equal(atState("2026-12-13", Date.UTC(2026, 11, 13, 18, 30)), "past");
  // A page works from the first moment of India's today (components/auction/ui.tsx useToday): the same answers.
  const start = atMs(indiaDay(now));
  for (const at of ["2026-12-11", "2026-12-12T18:30", "2026-12-13", "2027-03-01T12:00"]) {
    assert.equal(atState(at, start), atState(at, now), at);
    assert.equal(atLabel(at, start), atLabel(at, now), at);
  }
});

test("the line a page shows: only for an auction still to start", () => {
  const now = ist(2026, 12, 12, 10, 0);
  assert.equal(AT_WORD, "Auction day");
  assert.equal(atLine("2026-12-13T18:30", "setup", now), "Auction day: Tomorrow, 6:30 pm");
  assert.equal(atLine("2026-12-12T18:30", "setup", now), "Auction day: Today, 6:30 pm");
  assert.equal(atLine("2026-12-20", "setup", now), "Auction day: Sun 20 Dec");
  assert.equal(atLine("2026-12-12T06:00", "setup", now), "Auction day: Today, 6 am", "today, even past its time, until the organiser starts it");
  for (const status of ["live", "done", "removed"] as const) assert.equal(atLine("2026-12-13T18:30", status, now), null, `${status}: no stale day`);
  assert.equal(atLine(null, "setup", now), null, "no day given: no line");
  assert.equal(atLine(undefined, "setup", now), null);
  assert.equal(atLine("2026-02-31", "setup", now), null, "what is no day is never shown");
  assert.equal(atLine("2026-12-11T18:30", "setup", now), null, "a day gone by is not told to followers");
  assert.equal(atLine("2026-12-11T18:30", "setup", now, true), "Auction day: Fri 11 Dec, 6:30 pm", "the organiser's desk still shows it, to be put right");
  assert.equal(atLine("2026-12-11T18:30", "live", now, true), null);
  for (const line of [atLine("2026-12-13T18:30", "setup", now), atLine("2027-12-12T12:00", "setup", now)]) assert.ok(line && !/[\u2013\u2014]/.test(line) && !/book/i.test(line));
});

test("settings: the auction day is read kindly, and checked when it is sent", () => {
  const d = defaultSettings();
  assert.equal(d.at, null, "not said, unless the organiser says");
  // An auction from before the day existed has no such key: it reads whole, with none.
  const old: Record<string, unknown> = { ...d };
  delete old.at;
  assert.equal(toSettings(old)?.at, null);
  assert.equal(toSettings(old)?.purse, d.purse);
  assert.equal(toSettings({ ...d, at: "2026-12-13T18:30" })?.at, "2026-12-13T18:30");
  assert.equal(toSettings({ ...d, at: "2026-12-13" })?.at, "2026-12-13");
  for (const v of ["2026-02-31", "2026-12-13T24:00", "garbage", "", 5, {}, [], true]) {
    const s = toSettings({ ...d, at: v });
    assert.ok(s, `${JSON.stringify(v)}: the settings still read`);
    assert.equal(s?.at, null, `${JSON.stringify(v)}: read as not said`);
  }
  // The rule every form and the routes go by.
  assert.equal(settingsWhy(d), null);
  assert.equal(settingsWhy({ ...d, at: "2026-12-13" }), null);
  assert.equal(settingsWhy({ ...d, at: "2026-12-13T18:30" }), null);
  assert.equal(settingsWhy({ ...d, at: "2026-02-31" }), "at");
  assert.equal(settingsWhy({ ...d, at: "2026-12-13T24:00" }), "at");
  assert.equal(settingsWhy({ ...d, at: "2019-06-01" }), "at");
  assert.equal(settingsWhy({ ...d, at: "2101-06-01" }), "at");
  assert.equal(settingsWhy({ ...d, at: "" }), "at");
  assert.equal(settingsWhy({ ...d, at: 20261213 as unknown as string }), "at");
  assert.equal(settingsWhy(old as unknown as Settings), null, "settings with no such key are settings with no day");
  // The rules from before keep their order: each is named before the day is looked at, and the small purse stays last.
  assert.equal(settingsWhy({ ...d, purse: 0, at: "nope" }), "purse");
  assert.equal(settingsWhy({ ...d, tournament: "nope", at: "nope" }), "tournament");
  assert.equal(settingsWhy({ ...d, minSquad: 11, maxSquad: 11, basePrice: 10_000, at: "nope" }), "at");
  assert.equal(settingsWhy({ ...d, minSquad: 11, maxSquad: 11, basePrice: 10_000, at: "2026-12-13" }), "purse_small");
});

const SECRET = "ab".repeat(32);
const TEAMS = [
  { name: "Titans", short: null, color: "#e11d48", owner: null, purse: null },
  { name: "Kings", short: null, color: "#0ea5e9", owner: null, purse: null },
];

test("a posted auction day reaches the stored settings, and one that is no day is refused", () => {
  const create = (settings: unknown) => readCreate({ secret: SECRET, name: "Sunday League", settings, teams: TEAMS });
  const d = defaultSettings();
  const withTime = create({ ...d, at: "2026-12-13T18:30" });
  assert.ok("ok" in withTime && withTime.ok.settings.at === "2026-12-13T18:30");
  const dayOnly = create({ ...d, at: "2026-12-13" });
  assert.ok("ok" in dayOnly && dayOnly.ok.settings.at === "2026-12-13");
  const none = create(d);
  assert.ok("ok" in none && none.ok.settings.at === null);
  // A browser from before the day existed sends no such key: taken, with none.
  const old: Record<string, unknown> = { ...d };
  delete old.at;
  const before = create(old);
  assert.ok("ok" in before && before.ok.settings.at === null);
  assert.ok("ok" in before && "at" in before.ok.settings, "and what is stored says so: at null");
  for (const v of ["2026-02-31", "2026-12-13T24:00", "garbage", "", 0, false, {}, ["2026-12-13"]]) {
    const r = create({ ...d, at: v });
    assert.ok("error" in r && r.error === "bad" && r.field === "at", `${JSON.stringify(v)} is refused as the day`);
  }
  assert.deepEqual(readSettings({ ...d, at: "nope" }), { error: "bad", field: "at" });
  assert.deepEqual(readSettings("nope"), { error: "bad", field: "settings" });
  // The desk's Settings save: the same reading.
  const save = (settings: unknown) => readOp({ secret: SECRET, op: "settings", name: "Sunday League", settings });
  const saved = save({ ...d, at: "2026-12-13T09:00" });
  assert.ok("ok" in saved && saved.ok.op.op === "settings" && saved.ok.op.settings.at === "2026-12-13T09:00");
  const cleared = save({ ...d, at: null });
  assert.ok("ok" in cleared && cleared.ok.op.op === "settings" && cleared.ok.op.settings.at === null, "clearing the day stores none");
  const refused = save({ ...d, at: "2026-04-31" });
  assert.ok("error" in refused && refused.field === "at");
});

test("the create form: a day, a day and a time, or neither", () => {
  const f = (over: Partial<Form>): Form => ({ ...emptyForm(), name: "Sunday League", teams: [{ name: "Titans", color: "#e11d48", owner: "" }, { name: "Kings", color: "#0ea5e9", owner: "" }], ...over });
  assert.deepEqual([emptyForm().day, emptyForm().time], ["", ""]);
  assert.equal(formSettings(f({})).at, null);
  assert.equal(formSettings(f({ day: "2026-12-13" })).at, "2026-12-13");
  assert.equal(formSettings(f({ day: "2026-12-13", time: "18:30" })).at, "2026-12-13T18:30");
  assert.equal(formSettings(f({ time: "18:30" })).at, null, "a time alone is no auction day");
  assert.equal(formWhy(f({ day: "2026-12-13", time: "18:30" })), null);
  assert.equal(formWhy(f({ time: "18:30" })), null);
  assert.equal(formWhy(f({ day: "20261-12-13" })), "at", "a year a date field can be made to give is named, not dropped");
  assert.equal(formWhy(f({ day: "2026-02-31" })), "at");
  // What the form comes to is what the server takes.
  const sent = readCreate({ secret: SECRET, name: "Sunday League", settings: formSettings(f({ day: "2026-12-13", time: "18:30" })), teams: TEAMS });
  assert.ok("ok" in sent && sent.ok.settings.at === "2026-12-13T18:30");
});

test("the draft kept across the sign-in: the day goes with it, and an old draft still reads", () => {
  const now = 1_800_000_000_000;
  const form: Form = { ...emptyForm(), name: "Sunday League", day: "2026-12-13", time: "18:30" };
  assert.deepEqual(readDraft(writeDraft(form, now), now + 60_000), form);
  assert.deepEqual(readDraft(writeDraft({ ...form, time: "" }, now), now), { ...form, time: "" });
  // A draft kept before the form had a day: every other field as it was, the day not said.
  const before: Record<string, unknown> = { ...emptyForm(), name: "Sunday League" };
  delete before.day;
  delete before.time;
  const old = readDraft(JSON.stringify({ v: 1, at: now, form: before }), now);
  assert.ok(old, "it still reads");
  assert.deepEqual(old, { ...emptyForm(), name: "Sunday League" });
  assert.deepEqual([old?.day, old?.time], ["", ""]);
  // A day or time that is not one is dropped; the rest of the draft is kept.
  assert.deepEqual([readForm({ ...form, day: "2026-02-31" })?.day, readForm({ ...form, day: "2026-02-31" })?.time], ["", ""], "no day: its time goes too");
  assert.equal(readForm({ ...form, day: "2026-12-13T18:30" })?.day, "", "the day field holds a day alone");
  assert.equal(readForm({ ...form, day: 5 })?.name, "Sunday League");
  assert.equal(readForm({ ...form, time: "24:00" })?.time, "");
  assert.equal(readForm({ ...form, time: "24:00" })?.day, "2026-12-13");
  assert.equal(readForm({ ...form, time: null })?.time, "");
});

test("an auction's view carries its day to every page", () => {
  const settings = { ...defaultSettings(), at: "2026-12-13T18:30" };
  const view = { code: "a00000000001", name: "League", status: "setup", paused: false, rev: 1, now: 1_800_000_000_000, settings, lot: null, nextAt: null, last: null, teams: [], players: [], feed: [], created: 1, updated: 1 };
  assert.equal(toAuction(view)?.settings.at, "2026-12-13T18:30");
  assert.equal(toAuction({ ...view, settings: { ...settings, at: "soon" } })?.settings.at, null, "a day that does not read never makes the auction unreadable");
  const old: Record<string, unknown> = { ...settings };
  delete old.at;
  assert.equal(toAuction({ ...view, settings: old })?.settings.at, null);
  assert.equal(toAuction({ code: "a00000000001", name: "League", status: "removed", rev: 3 })?.settings.at, null);
});
