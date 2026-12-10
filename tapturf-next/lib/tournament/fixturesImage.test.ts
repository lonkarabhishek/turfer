// Run with: npm run test:tournament
import { test } from "node:test";
import assert from "node:assert/strict";
import { FIXTURES_COPY, PER_PAGE, SHARE_ALL_MAX, fixtureWhen, fixturesImage, savedNote, severalNote, type FixtureItem, type FixturesImage, type FixturesInput } from "./fixturesImage";
import { makeFixtures } from "./fixtures";
import { groupFixtures } from "./format";
import { resolve } from "./standings";
import type { Fixture, ManualResult, Settings, Team } from "./types";

// The "Share fixtures" picture: what it says. Made-up tournaments.

const CODE = "abcdefghijkl";
const base: Settings = { format: "league", legs: 1, matches: 0, playoffs: "final", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: { id: "v1", slug: null, name: "Kings Turf Arena", area: "Nashik" }, starts: null, ends: null };
const NAMES = ["Titans", "Kings", "Strikers", "Royals", "Chargers", "Warriors", "Lions", "Falcons"];
const teamsOf = (n: number, names: string[] = NAMES): Team[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: names[i] ?? `Team ${i + 1}`, short: null }));

/** What the page hands over: its tournament, whose settings resolve() reads whole. */
type Tour = FixturesInput & { settings: Settings };

function tour(n: number, s: Settings = base, names?: string[]): Tour {
  const teams = teamsOf(n, names);
  return { code: CODE, name: "Nashik Winter Cup 2026", settings: s, teams, fixtures: makeFixtures(s, teams.map((t) => t.id)).map((f): Fixture => ({ ...f, live: null, liveResult: null })) };
}
const image = (t: Tour): FixturesImage => {
  const im = fixturesImage(t, resolve(t).fixtures);
  assert.ok(im, "a picture");
  return im;
};
type MatchItem = Extract<FixtureItem, { kind: "match" }>;
const matchesOf = (items: FixtureItem[]): MatchItem[] => items.filter((x): x is MatchItem => x.kind === "match");
const won = (runsA: number, runsB: number): ManualResult => ({ a: { runs: runsA, wickets: 4, balls: 36 }, b: { runs: runsB, wickets: 6, balls: 36 }, result: "auto", battedFirst: "a" });
/** Every word a picture carries, in one string. */
const words = (im: FixturesImage) => JSON.stringify(im.pages.map((p) => [p.eyebrow, p.title, p.detail, p.marker, p.items, p.versus, p.footer, p.alt]));

test("one picture: the name, the format's line, every match in the page's order, the foot", () => {
  const t = tour(4);
  const im = image(t);
  assert.equal(im.matches, 7);
  assert.equal(im.pages.length, 1);
  const p = im.pages[0];
  assert.equal(p.eyebrow, "FIXTURES");
  assert.equal(p.title, "Nashik Winter Cup 2026");
  assert.equal(p.detail, "League + final · 6 overs a side · Kings Turf Arena");
  assert.equal(p.marker, null);
  assert.equal(p.versus, "v");
  assert.equal(p.link, "tapturf.in/tournament/abcdefghijkl");
  assert.equal(p.footer, "Fixtures on TapTurf");
  assert.equal(p.fileName, "fixtures-nashik-winter-cup-2026.png");
  // No days set: the league matches as one list with no round over them, as the Matches list has them, then the final.
  assert.deepEqual(
    p.items.map((x) => (x.kind === "heading" ? x.text : x.name)),
    ["Match 1", "Match 2", "Match 3", "Match 4", "Match 5", "Match 6", "Final", "Final"],
  );
  // The same order and sides as the page's own groups.
  const page = groupFixtures(resolve(t).fixtures, t.settings.playoffs).flatMap((g) => g.items);
  assert.deepEqual(
    matchesOf(p.items).map((x) => [x.home, x.away]),
    page.map((r) => [r.homeLabel, r.awayLabel]),
  );
  for (const x of matchesOf(p.items)) assert.ok(x.when === "" && x.result === null, "no day set, nothing played: neither is said");
  assert.match(p.alt, /^Nashik Winter Cup 2026, fixtures\. Match 1: /);
  assert.ok(!/round/i.test(p.alt), "no round is said");
});

test("a playoff still waiting says its places, exactly as the page does", () => {
  const final = image(tour(4)).pages[0].items.at(-1);
  assert.deepEqual(final, { kind: "match", name: "Final", home: "1st", away: "2nd", when: "", result: null });
  const semis = tour(4, { ...base, playoffs: "semis" });
  const last = matchesOf(image(semis).pages[0].items).slice(-3);
  assert.deepEqual(
    last.map((x) => `${x.name}: ${x.home} v ${x.away}`),
    ["Semi-final 1: 1st v 4th", "Semi-final 2: 2nd v 3rd", "Final: Winner SF1 v Winner SF2"],
  );
  assert.deepEqual(
    last.map((x) => [x.home, x.away]),
    resolve(semis).fixtures.slice(-3).map((r) => [r.homeLabel, r.awayLabel]),
  );
  // Once the league is over the page names the teams, and so does the picture.
  for (const f of semis.fixtures) if (f.stage === "league") f.result = won(60, 40);
  const filled = resolve(semis).fixtures.find((r) => r.fixture.slot === "s1")!;
  assert.ok(filled.homeName && filled.awayName);
  const sf1 = matchesOf(image(semis).pages[0].items).find((x) => x.name === "Semi-final 1");
  assert.deepEqual([sf1?.home, sf1?.away], [filled.homeName, filled.awayName]);
});

test("a played match says its result in the page's own words, on one line", () => {
  const t = tour(4);
  t.fixtures[0].result = won(62, 50);
  t.fixtures[1].result = { ...won(40, 40), text: "Kings won by\n3 wickets" };
  const res = resolve(t).fixtures;
  const im = image(t);
  const [m1, m2, m3] = matchesOf(im.pages[0].items);
  assert.equal(m1.result, res[0].text);
  assert.match(m1.result ?? "", / won by 12 runs$/);
  assert.equal(m2.result, "Kings won by 3 wickets", "the sender's own words, on one line");
  assert.equal(m3.result, null);
  assert.equal(im.pages[0].eyebrow, "FIXTURES AND RESULTS");
  assert.match(im.pages[0].alt, /fixtures and results\./);
  assert.match(im.pages[0].alt, new RegExp(`Match 1: ${m1.home} v ${m1.away}\\. ${m1.result}\\.`));
  // A match being scored right now has no result yet, and the picture says none.
  const live = fixturesImage(t, resolve(t, { "3": { status: "live", closed: false, headline: "Titans 20/1 (2.0 ov)", a: { score: "20/1", overs: "2.0" }, b: null, batting: "a", updatedAt: null, result: null } }).fixtures);
  assert.equal(matchesOf(live!.pages[0].items)[2].result, null);
});

test("when: the day and time as the match's card says them, or nothing", () => {
  assert.equal(fixtureWhen({ day: "2026-12-12", time: "17:00" }), "Sat 12 Dec, 5 pm");
  assert.equal(fixtureWhen({ day: "2026-12-12", time: null }), "Sat 12 Dec");
  assert.equal(fixtureWhen({ day: null, time: null }), "");
  // With days the page lists by day, the ones without a day last; each match says its own day, so no heading repeats it.
  const t = tour(4);
  t.fixtures[3].day = "2026-12-12";
  t.fixtures[3].time = "17:00";
  t.fixtures[0].day = "2026-12-13";
  t.fixtures[0].time = "19:30";
  const p = image(t).pages[0];
  assert.ok(p.items.every((x) => x.kind === "match"), "one list");
  assert.deepEqual(
    p.items.map((x) => (x.kind === "match" ? `${x.name}|${x.when}` : "")),
    ["Match 4|Sat 12 Dec, 5 pm", "Match 1|Sun 13 Dec, 7:30 pm", "Match 2|", "Match 3|", "Match 5|", "Match 6|", "Final|"],
  );
  assert.match(p.alt, /Match 4: \S+ v \S+, Sat 12 Dec, 5 pm\./);
});

test("a tournament with no day set, no overs and no venue says only what it has", () => {
  const im = image(tour(3, { ...base, playoffs: "none", overs: null, venue: null }));
  assert.equal(im.pages[0].detail, "League");
  assert.doesNotMatch(words(im), /\d{1,2} (am|pm)|noon|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec/);
  assert.equal(image(tour(2, { ...base, format: "bilateral", matches: 3, playoffs: "none", overs: 1 })).pages[0].detail, "3-match series · 1 over a side · Kings Turf Arena");
  // A series with no days is one list: its "Matches" heading says nothing the top does not.
  const series = image(tour(2, { ...base, format: "bilateral", matches: 3, playoffs: "none" })).pages[0];
  assert.deepEqual(
    series.items.map((x) => (x.kind === "match" ? x.name : x.text)),
    ["Match 1", "Match 2", "Match 3"],
  );
});

test("a match with overs of its own says so, as its card does", () => {
  const t = tour(4, { ...base, fixtureOvers: { "7": 7 } });
  const final = image(t).pages[0].items.at(-1);
  assert.ok(final?.kind === "match" && final.name === "Final · 7 overs");
});

test("the cap: at most twelve matches a picture, several pictures marked 1 of 2, nothing lost or said twice", () => {
  assert.equal(PER_PAGE, 12);
  // A double round robin of four with days: 12 matches and a final, one list.
  const t = tour(4, { ...base, legs: 2 });
  t.fixtures.forEach((f, i) => {
    f.day = `2026-12-${String(10 + i).padStart(2, "0")}`;
  });
  assert.equal(t.fixtures.length, 13);
  const im = image(t);
  assert.deepEqual(im.pages.map((p) => p.marker), ["1 of 2", "2 of 2"]);
  assert.deepEqual(im.pages.map((p) => matchesOf(p.items).length), [7, 6], "as even as they can be, never 12 and 1");
  assert.deepEqual(im.pages.map((p) => p.fileName), ["fixtures-nashik-winter-cup-2026-1.png", "fixtures-nashik-winter-cup-2026-2.png"]);
  assert.match(im.pages[1].alt, /, picture 2 of 2\. /);
  // Twelve fit on one.
  const twelve = tour(4, { ...base, legs: 2, playoffs: "none" });
  twelve.fixtures.forEach((f) => (f.day = "2026-12-12"));
  assert.equal(image(twelve).pages.length, 1);
  assert.equal(matchesOf(image(twelve).pages[0].items).length, 12);

  // Eight teams home and away with semi-finals, by round: 56 league matches, 3 playoffs.
  const big = tour(8, { ...base, legs: 2, playoffs: "semis" });
  const all = image(big);
  assert.equal(all.matches, 59);
  const order = groupFixtures(resolve(big).fixtures, "semis").flatMap((g) => g.items.map((r) => `${r.homeLabel} v ${r.awayLabel}`));
  assert.deepEqual(
    all.pages.flatMap((p) => matchesOf(p.items).map((x) => `${x.home} v ${x.away}`)),
    order,
    "every match once, in the page's order",
  );
  all.pages.forEach((p, i) => {
    const n = matchesOf(p.items).length;
    const headings = p.items.length - n;
    assert.ok(n >= 1 && n <= PER_PAGE, `picture ${i + 1} holds ${n}`);
    assert.ok(n + headings / 2 <= PER_PAGE, "headings take room too");
    assert.equal(p.marker, `${i + 1} of ${all.pages.length}`);
    assert.ok(p.items.every((x) => x.kind !== "heading" || !/round/i.test(x.text)), "no round is named");
    assert.equal(p.items.at(-1)?.kind, "match", "a heading never ends a picture");
    assert.equal(p.title, "Nashik Winter Cup 2026");
    assert.equal(p.link, "tapturf.in/tournament/abcdefghijkl");
  });
  assert.equal(new Set(all.pages.map((p) => p.fileName)).size, all.pages.length);
  // A long list runs on to the next picture with no heading over it: there are no rounds to name.
  const long = tour(2, { ...base, format: "league", legs: 1, playoffs: "none" });
  long.fixtures = Array.from({ length: 14 }, (_, i): Fixture => ({ ...long.fixtures[0], id: i + 1, seq: i }));
  const run = image(long);
  assert.deepEqual(run.pages.map((p) => [p.items[0].kind, p.items[0].kind === "match" ? p.items[0].name : ""]), [["match", "Match 1"], ["match", "Match 8"]]);
  assert.ok(run.pages.every((p) => p.items.every((x) => x.kind === "match")), "no heading at all");
  assert.deepEqual(run.pages.map((p) => matchesOf(p.items).length), [7, 7]);
});

test("long names and odd ones are kept whole, on one line, and only ever text", () => {
  const long = "The Extraordinarily Long Named XI";
  const t = tour(4, base, [long.slice(0, 30), "विकास इलेवन", "<b>Kings</b>", "Royal\n  Strikers"]);
  t.name = `  Nashik   Winter Cup ${"x".repeat(100)}`;
  const im = image(t);
  assert.equal(im.pages[0].title.length, 80);
  assert.match(im.pages[0].title, /^Nashik Winter Cup x+$/);
  const sides = new Set(matchesOf(im.pages[0].items).flatMap((x) => [x.home, x.away]));
  // The picture cuts a long name by measuring it (components/tournament/drawFixtures.ts): the words here are never cut short of the team's own.
  for (const name of [long.slice(0, 30), "विकास इलेवन", "<b>Kings</b>", "Royal Strikers"]) assert.ok(sides.has(name), name);
  for (const side of sides) assert.doesNotMatch(side, /[\n\r\t]|\s{2}/);
  // A name with no Latin letter still gets a safe file name.
  assert.equal(image({ ...t, name: "नाशिक कप" }).pages[0].fileName, "fixtures-tapturf.png");
  assert.equal(image({ ...t, name: "Sunday / League: 2026" }).pages[0].fileName, "fixtures-sunday-league-2026.png");
});

test("no picture without a name, a match or a real code", () => {
  const t = tour(4);
  const res = resolve(t).fixtures;
  assert.equal(fixturesImage({ ...t, name: "  " }, res), null);
  assert.equal(fixturesImage(t, []), null);
  for (const code of ["ABC", "abcdefghijkl/../x", ""]) assert.equal(fixturesImage({ ...t, code }, res), null);
});

test("the words: never 'book', no exclamation mark, no long dash, and only numbers that were counted", () => {
  const t = tour(8, { ...base, legs: 2, playoffs: "ipl" });
  t.fixtures[0].result = won(70, 55);
  t.fixtures[1].day = "2026-12-12";
  t.fixtures[1].time = "12:00";
  const im = image(t);
  const said = words(im);
  assert.doesNotMatch(said, /book|!|[—–]/i);
  assert.doesNotMatch(said, /hurry|last chance|don't miss|only \d+ left|limited/i);
  for (const w of [...Object.values(FIXTURES_COPY), severalNote(1), severalNote(2), severalNote(SHARE_ALL_MAX + 1), savedNote(null), savedNote("2 of 3")]) assert.doesNotMatch(w, /book|!|[—–]/i);
  // The Qualifiers and the Eliminator carry the page's own names.
  const names = im.pages.flatMap((p) => matchesOf(p.items).map((x) => x.name));
  assert.deepEqual(names.slice(-4).sort(), ["Eliminator", "Final", "Qualifier 1", "Qualifier 2"]);
  // The sheet's line for several pictures says how many there are, and what each button does with them.
  assert.equal(severalNote(1), "");
  assert.equal(severalNote(2), "2 pictures. Share sends them all where your phone takes several at once, else the one you see. Save image saves the one you see.");
  assert.equal(severalNote(SHARE_ALL_MAX + 1), "11 pictures. Share and Save image take the one you see.");
  assert.equal(savedNote(null), "Saved the picture to your downloads.");
  assert.equal(savedNote("2 of 3"), "Saved picture 2 of 3 to your downloads.");
  assert.equal(FIXTURES_COPY.open, "Share fixtures");
  assert.equal(FIXTURES_COPY.share, "Share");
  assert.equal(FIXTURES_COPY.save, "Save image");
});
