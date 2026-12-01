import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  READY_BANDS,
  READY_COPY,
  READY_LIMITS,
  READY_SPORTS,
  addDays,
  areaWords,
  bandOf,
  bandWords,
  checkDraft,
  countWords,
  dayLabel,
  dayWords,
  draftFrom,
  fitsGame,
  indiaDay,
  isOn,
  parseCounts,
  parseReady,
  readyLine,
  readySportOf,
  sportChips,
  sportWords,
  whenChoices,
  whenOf,
  type ReadyDraft,
} from "./ready";

const CASES = JSON.parse(fs.readFileSync(path.join(process.cwd(), "lib/ready/cases.json"), "utf8")) as { sports: [string, string | null][]; bands: [string, string][] };
// Tue 1 Dec 2026.
const TODAY = "2026-12-01";
const GOOD: ReadyDraft = { city: "pune", sports: ["football"], areas: ["Baner"], from: TODAY, to: "2026-12-03", bands: ["evening"] };

test("ready: the shared cases (the database runs the same file)", () => {
  for (const [label, want] of CASES.sports) assert.equal(readySportOf(label), want, `sport of "${label}"`);
  for (const [start, want] of CASES.bands) assert.equal(bandOf(start), want, `part of the day at ${start}`);
  assert.equal(readySportOf(null), null);
  assert.equal(bandOf(""), null);
  assert.equal(bandOf("19:00:00"), "evening", "a time with seconds, as the database stores it");
});

test("ready: the lists and limits are the migration's", () => {
  assert.deepEqual(READY_SPORTS.map((s) => s.id), ["football", "cricket", "badminton", "pickleball", "tennis", "basketball", "volleyball"]);
  assert.deepEqual(READY_BANDS.map((b) => b.id), ["morning", "afternoon", "evening", "night"]);
  assert.deepEqual(READY_LIMITS, { sports: 3, areas: 3, days: 7, setsPerDay: 10, areaMin: 2, areaMax: 40 });
});

test("ready: India's day", () => {
  assert.equal(indiaDay(Date.parse("2026-12-01T18:29:59Z")), "2026-12-01", "a second before midnight in India");
  assert.equal(indiaDay(Date.parse("2026-12-01T18:30:00Z")), "2026-12-02", "midnight in India");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(dayLabel("2026-12-06"), "Sun 6 Dec");
});

test("ready: the choices of days", () => {
  assert.deepEqual(whenChoices(TODAY), [
    { id: "today", label: "Today", from: "2026-12-01", to: "2026-12-01" },
    { id: "tomorrow", label: "Tomorrow", from: "2026-12-02", to: "2026-12-02" },
    { id: "weekend", label: "This weekend", from: "2026-12-05", to: "2026-12-06" },
    { id: "week", label: "Next 7 days", from: "2026-12-01", to: "2026-12-07" },
  ]);
  assert.deepEqual(whenChoices("2026-12-05").find((c) => c.id === "weekend"), { id: "weekend", label: "This weekend", from: "2026-12-05", to: "2026-12-06" }, "on a Saturday the weekend is today and tomorrow");
  assert.equal(whenChoices("2026-12-06").some((c) => c.id === "weekend"), false, "on a Sunday the weekend would be today alone: not offered");
  for (const day of ["2026-12-01", "2026-12-05", "2026-12-06", "2026-12-31"]) {
    for (const c of whenChoices(day)) assert.equal(checkDraft({ ...GOOD, from: c.from, to: c.to }, day), null, `${c.id} on ${day} is always sendable`);
  }
  assert.equal(whenOf({ from: "2026-12-05", to: "2026-12-06" }, TODAY), "weekend");
  assert.equal(whenOf({ from: "2026-12-02", to: "2026-12-04" }, TODAY), null, "a run that is none of the four");
});

test("ready: a draft is checked as the database checks it", () => {
  assert.equal(checkDraft(GOOD, TODAY), null);
  assert.equal(checkDraft({ ...GOOD, areas: [], bands: [] }, TODAY), null, "anywhere, any time");
  assert.equal(checkDraft({ ...GOOD, city: "Pune" }, TODAY), "city");
  assert.equal(checkDraft({ ...GOOD, sports: [] }, TODAY), "sports");
  assert.equal(checkDraft({ ...GOOD, sports: ["football", "cricket", "tennis", "badminton"] }, TODAY), "sports");
  assert.equal(checkDraft({ ...GOOD, sports: ["football", "football"] }, TODAY), "sports");
  assert.equal(checkDraft({ ...GOOD, sports: ["kabaddi" as never] }, TODAY), "sports");
  assert.equal(checkDraft({ ...GOOD, areas: ["A", "Baner"] }, TODAY), "areas", "one letter is no locality");
  assert.equal(checkDraft({ ...GOOD, areas: ["Baner", "Baner"] }, TODAY), "areas");
  assert.equal(checkDraft({ ...GOOD, areas: ["a", "b", "c", "d"].map((x) => x + x) }, TODAY), "areas");
  assert.equal(checkDraft({ ...GOOD, areas: [" Baner"] }, TODAY), "areas", "not trimmed");
  assert.equal(checkDraft({ ...GOOD, bands: ["dawn" as never] }, TODAY), "bands");
  assert.equal(checkDraft({ ...GOOD, from: "2026-11-30" }, TODAY), "when", "yesterday");
  assert.equal(checkDraft({ ...GOOD, to: "2026-12-08" }, TODAY), "when", "seven days on is one too many");
  assert.equal(checkDraft({ ...GOOD, to: "2026-12-07" }, TODAY), null, "six days on is the last");
  assert.equal(checkDraft({ ...GOOD, from: "2026-12-03", to: "2026-12-02" }, TODAY), "when");
  assert.equal(checkDraft({ ...GOOD, from: "2026-02-30" }, TODAY), "when", "not a real day");
});

test("ready: a request body becomes a draft of six keys, or nothing", () => {
  assert.deepEqual(draftFrom({ ...GOOD, user_id: "x", rid: "y" }), GOOD, "anything else sent is not read");
  assert.deepEqual(draftFrom({ city: "pune", sports: ["football"], from: TODAY, to: TODAY }), { city: "pune", sports: ["football"], areas: [], from: TODAY, to: TODAY, bands: [] });
  assert.equal(draftFrom(null), null);
  assert.equal(draftFrom({ ...GOOD, sports: "football" }), null);
  assert.equal(draftFrom({ ...GOOD, areas: [1] }), null);
  assert.equal(draftFrom({ ...GOOD, from: 20261201 }), null);
});

test("ready: what the database answers is parsed strictly", () => {
  assert.deepEqual(parseReady({ ...GOOD, at: "2026-12-01T10:00:00Z" }), { ...GOOD, at: "2026-12-01T10:00:00Z" });
  assert.equal(parseReady({ ...GOOD, sports: ["kabaddi"] }), null);
  assert.equal(parseReady({ ...GOOD, to: "2026-11-30" }), null);
  assert.equal(parseReady(undefined), null);
  assert.equal(isOn({ to: TODAY }, TODAY), true, "on its last day it still counts");
  assert.equal(isOn({ to: "2026-11-30" }, TODAY), false, "the day after, it has ended");
});

test("ready: whether someone's days and times take in a game", () => {
  const r = { from: "2026-12-01", to: "2026-12-03", bands: ["evening" as const] };
  assert.equal(fitsGame(r, { date: "2026-12-02", start_time: "19:00:00" }), true);
  assert.equal(fitsGame(r, { date: "2026-12-02", start_time: "07:00" }), false, "the wrong part of the day");
  assert.equal(fitsGame(r, { date: "2026-12-04", start_time: "19:00" }), false, "after their last day");
  assert.equal(fitsGame({ ...r, bands: [] }, { date: "2026-12-01", start_time: "07:00" }), true, "any time");
});

test("ready: the words", () => {
  assert.equal(sportWords(["football"]), "Football");
  assert.equal(sportWords(["football", "cricket"]), "Football and cricket");
  assert.equal(sportWords(["football", "cricket", "tennis"]), "Football, cricket and tennis");
  assert.equal(bandWords([]), "Any time");
  assert.equal(bandWords(["morning", "afternoon", "evening", "night"]), "Any time");
  assert.equal(bandWords(["evening"]), "Evenings");
  assert.equal(bandWords(["evening", "morning"]), "Mornings and evenings", "in the day's order");
  assert.equal(dayWords(TODAY, TODAY, TODAY), "Today");
  assert.equal(dayWords("2026-12-02", "2026-12-02", TODAY), "Tomorrow");
  assert.equal(dayWords(TODAY, "2026-12-07", TODAY), "Today to Mon 7 Dec");
  assert.equal(dayWords("2026-12-05", "2026-12-06", TODAY), "Sat 5 Dec and Sun 6 Dec");
  assert.equal(dayWords("2026-12-02", "2026-12-03", TODAY), "Tomorrow and Thu 3 Dec");
  assert.equal(dayWords(TODAY, "2026-12-02", TODAY), "Today to Wed 2 Dec");
  assert.equal(areaWords([], "Pune"), "Anywhere in Pune");
  assert.equal(readyLine({ ...GOOD, areas: ["Baner", "Aundh"] }, TODAY, "Pune"), "Football · Evenings · Today to Thu 3 Dec · Baner, Aundh");
});

test("ready: counts are only ever the real number", () => {
  const list = parseCounts([
    { city: "nashik", n: 1, sports: { football: 1 } },
    { city: "pune", n: 3, sports: { cricket: 2, football: 2, kabaddi: 9, tennis: 0 } },
    { city: "Bad City", n: 5 },
    { city: "goa", n: 0, sports: {} },
    { city: "delhi", n: 2.5 },
    null,
  ]);
  assert.deepEqual(list, [
    { city: "pune", n: 3, sports: { cricket: 2, football: 2 } },
    { city: "nashik", n: 1, sports: { football: 1 } },
  ], "the most first; a row that is not a count, or counts nobody, is left out");
  assert.deepEqual(parseCounts("x"), []);
  assert.deepEqual(sportChips(list[0]), [{ id: "football", label: "Football", n: 2 }, { id: "cricket", label: "Cricket", n: 2 }]);
  assert.deepEqual(sportChips(null), []);
  assert.equal(countWords(3, "Pune"), "3 players are ready to play in Pune this week");
  assert.equal(countWords(1, "Pune"), "1 player is ready to play in Pune this week");
  assert.equal(countWords(0, "Pune"), "Nobody has said they're ready in Pune yet");
  assert.equal(countWords(4, null, 2), "4 players are ready to play this week, across 2 cities");
  assert.equal(countWords(4, null, 1), "4 players are ready to play this week");
  assert.equal(countWords(0, null), "Nobody has said they're ready yet");
});

test("ready: no word a person reads says book, or hurries anyone", () => {
  const words: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") words.push(v);
    else if (typeof v === "function") words.push(String((v as (a: string, b: string) => string)("2026-12-03", TODAY)));
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(READY_COPY);
  words.push(countWords(3, "Pune"), countWords(0, "Pune"), countWords(2, null, 2));
  for (const w of words) {
    assert.ok(!/\bbook/i.test(w), `no "book": ${w}`);
    assert.ok(!/hurry|only \d+ left|last chance|filling fast/i.test(w), `no urgency: ${w}`);
    assert.ok(!/[—–]/.test(w), `no long dashes: ${w}`);
  }
  assert.equal(READY_COPY.ends("2026-12-03", TODAY), "It turns off by itself after Thu 3 Dec.");
  assert.equal(READY_COPY.ends(TODAY, TODAY), "It turns off by itself after today.");
  assert.ok(/never your photo or number/i.test(READY_COPY.privacy), "the form says the photo and the number are never shown");
});
