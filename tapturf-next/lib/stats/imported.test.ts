// Run with: npm run test:stats
import { test } from "node:test";
import assert from "node:assert/strict";
import { BANNED_COPY } from "../seo/defaults";
import { IMPORT_COPY, IMPORT_FIELDS, SOURCE_COPY, draftOf, importedAverage, importedEconomy, importedProblem, importedTiles, numbersOfDraft, oversToBalls, readCricheroesLink, readImported, readImportedNumbers, type ImportedNumbers } from "./imported";

const full = { m: 120, i: 104, no: 18, r: 2456, hs: 98, hsno: true, avg: 28.56, sr: 131.4, f4: 210, s6: 96, c50: 11, c100: 0, ob: 1262, wr: 1620, w: 88, bw: 5, br: 14, eco: 7.7, c: 41, st: 2, ro: 9 };
const only = (o: Partial<ImportedNumbers>): ImportedNumbers => readImportedNumbers({ m: 10, ...o })!;

test("a set is rebuilt key by key, within bounds; not given stays not given", () => {
  assert.deepEqual(readImportedNumbers(full), full);
  const some = readImportedNumbers({ m: 12, r: 300, extra: "x", user_id: "someone", sr: "131" })!;
  assert.deepEqual([some.m, some.r, some.i, some.sr, some.c, some.hsno], [12, 300, null, null, null, false]);
  assert.ok(!("extra" in some) && !("user_id" in some));
  const wild = readImportedNumbers({ m: 1e9, r: 1e12, hs: 5000, avg: 12345.678, eco: 7.777, w: -3, i: 3.9, hsno: "yes" })!;
  assert.deepEqual([wild.m, wild.r, wild.hs, wild.avg, wild.eco, wild.w, wild.i, wild.hsno], [5000, 200000, 999, 999.99, 7.78, null, 3, false]);
  // No match count, no set.
  for (const bad of [null, [], "x", {}, { m: 0 }, { m: "12" }, { r: 100 }]) assert.equal(readImportedNumbers(bad), null);
  // Not out is said only of a highest score that was given.
  assert.equal(readImportedNumbers({ m: 3, hsno: true })!.hsno, false);
});

test("a saved set as the database answers it", () => {
  const got = readImported({ source: "cricheroes", link: "https://cricheroes.com/player-profile/123456/asha-rao/stats", method: "screenshot", on: "2026-12-08", n: full });
  assert.deepEqual(got, { source: "cricheroes", link: "https://cricheroes.com/player-profile/123456/asha-rao", method: "screenshot", on: "2026-12-08", n: full });
  assert.equal(readImported({ source: "cricheroes", link: "https://evil.example/x", method: "other", on: "2026-12-08", n: { m: 2 } })!.link, null);
  assert.equal(readImported({ source: "cricheroes", link: null, on: "2026-12-08", n: { m: 2 } })!.method, "typed");
  for (const bad of [null, {}, { source: "other", on: "2026-12-08", n: full }, { source: "cricheroes", on: "8 Dec", n: full }, { source: "cricheroes", on: "2026-12-08", n: { m: 0 } }]) assert.equal(readImported(bad), null);
});

test("only what cannot be true of anyone is refused", () => {
  assert.equal(importedProblem(readImportedNumbers(full)!), null);
  assert.equal(importedProblem(only({})), null);
  assert.equal(importedProblem(only({ i: 11 })), "Innings can't be more than matches.");
  assert.equal(importedProblem(only({ i: 8, no: 9 })), "Not outs can't be more than innings.");
  assert.equal(importedProblem(only({ no: 11 })), "Not outs can't be more than innings.");
  assert.equal(importedProblem(only({ r: 40, hs: 41 })), "Your highest score can't be more than your runs.");
  assert.equal(importedProblem(only({ i: 4, c50: 3, c100: 2, hs: 120, r: 500 })), "Fifties and hundreds can't be more than innings.");
  assert.equal(importedProblem(only({ c100: 1, hs: 99, r: 400 })), "A hundred needs a highest score of 100 or more.");
  assert.equal(importedProblem(only({ w: 3, bw: 4 })), "Your best bowling can't have more wickets than your total.");
  assert.equal(importedProblem(only({ br: 12 })), "Give the wickets of your best bowling too.");
  assert.equal(importedProblem(only({ w: 2, ob: 0 })), "Wickets need some overs bowled.");
  // A big career is nobody's business to doubt.
  assert.equal(importedProblem(readImportedNumbers({ m: 5000, i: 5000, r: 200000, hs: 999, w: 10000, ob: 300000 })!), null);
});

test("overs as a cricketer types them", () => {
  assert.deepEqual(["45", "45.2", "0.5", " 7.0 "].map(oversToBalls), [270, 272, 5, 42]);
  for (const bad of ["45.6", "4.25", "x", "", "-3", "1e3", "50001"]) assert.equal(oversToBalls(bad), null);
});

test("the link: a CricHeroes player profile and nothing else", () => {
  const want = "https://cricheroes.com/player-profile/6610560/asha-rao";
  for (const raw of [
    "https://cricheroes.com/player-profile/6610560/asha-rao/stats",
    "http://www.cricheroes.com/player-profile/6610560/asha-rao/matches?x=1#y",
    "Check out my profile on CricHeroes https://cricheroes.in/player-profile/6610560/asha-rao/profile and download the app",
    "https://example.com/a https://www.cricheroes.in/player-profile/6610560/asha-rao",
  ]) assert.equal(readCricheroesLink(raw), want, raw);
  assert.equal(readCricheroesLink("https://cricheroes.com/player-profile/42"), "https://cricheroes.com/player-profile/42");
  for (const bad of [
    "",
    "cricheroes.com/player-profile/6610560/asha-rao",
    "https://cricheroes.com/team-profile/6610560/titans",
    "https://cricheroes.com/player-profile/abc/asha",
    "https://cricheroes.com.evil.example/player-profile/6610560/asha-rao",
    "https://evil.example/?u=https://cricheroes.com/player-profile/6610560/asha-rao".replace("https://cricheroes.com", "//cricheroes.com"),
    "https://notcricheroes.com/player-profile/6610560/asha-rao",
    "javascript:alert(1)",
  ]) assert.equal(readCricheroesLink(bad), null, bad);
});

test("tiles: only what was given, the rates declared or worked out", () => {
  const t = importedTiles(readImportedNumbers(full)!);
  assert.deepEqual(t.head, [{ label: "Matches", value: "120" }, { label: "Runs", value: "2,456" }, { label: "Wickets", value: "88" }]);
  assert.deepEqual(t.batting.map((x) => `${x.label} ${x.value}`), ["Innings 104", "Not out 18", "Highest 98*", "Average 28.56", "Strike rate 131.4", "Fours 210", "Sixes 96", "Fifties 11", "Hundreds 0"]);
  assert.deepEqual(t.bowling.map((x) => `${x.label} ${x.value}`), ["Overs 210.2", "Runs given 1,620", "Best 5/14", "Economy 7.70"]);
  assert.deepEqual(t.fielding.map((x) => `${x.label} ${x.value}`), ["Catches 41", "Stumpings 2", "Run outs 9"]);
  // Matches alone: one tile, and no block.
  assert.deepEqual(importedTiles(only({})), { head: [{ label: "Matches", value: "10" }], batting: [], bowling: [], fielding: [] });
  // Not declared, but the parts are: worked out the tournament summary's way. Not declared and no parts: not said.
  assert.equal(importedAverage(only({ i: 10, no: 2, r: 240 })), "30.00");
  assert.equal(importedAverage(only({ i: 3, no: 3, r: 40 })), null);
  assert.equal(importedAverage(only({ r: 240 })), null);
  assert.equal(importedEconomy(only({ ob: 60, wr: 75 })), "7.50");
  assert.equal(importedEconomy(only({ wr: 75 })), null);
  assert.equal(importedTiles(only({ w: 1, c: 1, st: 1, ro: 1 })).head[1].label, "Wicket");
});

test("the form: a draft to a set and back", () => {
  const n = readImportedNumbers(full)!;
  const d = draftOf(n);
  assert.equal(d.overs, "210.2");
  assert.deepEqual(numbersOfDraft(d), { ok: n });
  assert.deepEqual(numbersOfDraft({ m: "12", hsno: false }), { ok: readImportedNumbers({ m: 12 }) });
  assert.deepEqual(numbersOfDraft({ m: "", hsno: false }), { error: IMPORT_COPY.matchesNeeded });
  assert.deepEqual(numbersOfDraft({ m: "0", hsno: false }), { error: IMPORT_COPY.matchesNeeded });
  assert.deepEqual(numbersOfDraft({ m: "12", hsno: false, r: "2,456" }), { error: "Runs should be a whole number." });
  assert.deepEqual(numbersOfDraft({ m: "12", hsno: false, sr: "abc" }), { error: "Strike rate should be a number like 24.5." });
  assert.deepEqual(numbersOfDraft({ m: "12", hsno: false, overs: "4.7" }), { error: "Overs look like 45 or 45.2 (the last digit is balls, 0 to 5)." });
  assert.deepEqual(numbersOfDraft({ m: "12", hsno: false, i: "13" }), { error: "Innings can't be more than matches." });
  // Every field of the form is a key of a set (overs is its balls).
  const keys = new Set(Object.keys(n));
  for (const f of IMPORT_FIELDS) assert.ok(f.key === "overs" || keys.has(f.key), f.key);
});

test("words", () => {
  assert.equal(IMPORT_COPY.line("Asha"), "Asha entered these from their CricHeroes profile. TapTurf did not score or check them.");
  assert.equal(IMPORT_COPY.asOf("Tue 8 Dec 2026"), "As of Tue 8 Dec 2026");
  assert.equal(SOURCE_COPY.tapturfLine("Asha"), "Scored ball by ball on TapTurf's Live Cricket Scorer, in matches where Asha was tagged.");
  assert.deepEqual(SOURCE_COPY.from(6, "Asha"), ["From 6 matches scored ball by ball on TapTurf's ", ", where Asha was tagged."]);
  assert.deepEqual(SOURCE_COPY.from(1, null), ["From 1 match scored ball by ball on TapTurf's ", ", where you were tagged with your profile."]);
  assert.equal(SOURCE_COPY.scorerHref, "/tools/cricket-live-scorer");
  const say = (v: unknown): string => (typeof v === "function" ? [(v as (a: never, b: never) => unknown)(v.length > 1 ? (6 as never) : ("Asha" as never), "Asha" as never)].flat().join(" ") : String(v));
  const said = [...Object.values(IMPORT_COPY), ...Object.values(SOURCE_COPY)].map(say).join(" ");
  for (const re of BANNED_COPY) assert.ok(!re.test(said), `${re}: ${said}`);
  assert.ok(!said.includes("!"));
});
