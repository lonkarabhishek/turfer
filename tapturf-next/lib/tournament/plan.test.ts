// Run with: npm run test:tournament
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { eachChoices, fixtureCount, makeFixtures } from "./fixtures";
import { EACH_LABEL, eachNote, eachSays, leagueEach, pickEach, PLAYOFF_COPY, playoffChoices, planSummary, SERIES_MATCHES, TRI_FINAL_DEFAULT, TRI_FINAL_LABEL, TRI_FINAL_SAYS, TRI_MATCHES } from "./plan";
import { MAX_SERIES } from "./types";

test("a tri-series is offered by its league matches, and each offer makes exactly that many", () => {
  assert.deepEqual(TRI_MATCHES.map((x) => [x.legs, x.matches]), [[1, 3], [2, 6], [3, 9], [4, 12]]);
  for (const x of TRI_MATCHES) {
    assert.equal(fixtureCount({ format: "tri", legs: x.legs, matches: 0, playoffs: "none" }, 3).league, x.matches, x.says);
    assert.equal(makeFixtures({ format: "tri", legs: x.legs, matches: 0, playoffs: "final" }, [1, 2, 3]).length, x.matches + 1);
  }
  assert.equal(TRI_FINAL_DEFAULT, true, "the final for the top two is on unless it is taken off");
  assert.equal(TRI_FINAL_LABEL, "A final for the top two?", "asked, not assumed");
  assert.doesNotMatch(TRI_FINAL_SAYS.no, /final for/);
  assert.ok(SERIES_MATCHES.every((n) => n >= 1 && n <= MAX_SERIES));
});

test("the playoffs on offer: by how many teams there are, in the screens' order", () => {
  assert.deepEqual(playoffChoices(5, false), ["semis", "ipl", "final"]);
  assert.deepEqual(playoffChoices(4, true), ["semis", "ipl", "final", "none"]);
  assert.deepEqual(playoffChoices(3, false), ["final"]);
  assert.deepEqual(playoffChoices(3, true), ["final", "none"]);
  assert.deepEqual(playoffChoices(2, true), ["none"]);
  for (const p of ["semis", "ipl", "final", "none"] as const) assert.ok(PLAYOFF_COPY[p].label && PLAYOFF_COPY[p].says.endsWith("."));
});

test("what the choices come to, in a sentence", () => {
  const s = (format: "league" | "tri" | "bilateral", legs: 1 | 2 | 3 | 4, playoffs: "none" | "final" | "semis" | "ipl", matches = 0) => ({ format, legs, matches, playoffs });
  assert.equal(planSummary(s("tri", 1, "final"), 3), "4 matches in all: 3 in the league, then the final.");
  assert.equal(planSummary(s("tri", 2, "final"), 3), "7 matches in all: 6 in the league, then the final.");
  assert.equal(planSummary(s("tri", 4, "none"), 3), "12 matches in all.");
  assert.equal(planSummary(s("league", 1, "semis"), 4), "9 matches in all: 6 in the league, then 2 semi-finals and the final.");
  assert.equal(planSummary(s("league", 1, "ipl"), 5), "14 matches in all: 10 in the league, then Qualifier 1, the Eliminator, Qualifier 2 and the final.");
  assert.equal(planSummary(s("league", 2, "none"), 4), "12 matches in all.");
  // Playoffs the teams are too few for are not counted.
  assert.equal(planSummary(s("league", 1, "ipl"), 3), "3 matches in all.");
  assert.equal(planSummary(s("bilateral", 1, "none", 3), 2), "3 matches in the series.");
  assert.equal(planSummary(s("bilateral", 1, "none", 1), 2), "1 match in the series.");
  assert.equal(planSummary(s("league", 1, "none"), 1), "Add the teams to see the matches.");
});

test("nothing a player reads here says book, and both setup screens draw the one list of choices", () => {
  const words = [...TRI_MATCHES.map((x) => x.says), TRI_FINAL_LABEL, TRI_FINAL_SAYS.yes, TRI_FINAL_SAYS.no, EACH_LABEL, eachSays(8, 4), eachSays(5, 4), eachSays(4, 4), eachSays(4, 6), eachNote(5) ?? "", ...Object.values(PLAYOFF_COPY).flatMap((x) => [x.label, x.says])].join(" ");
  assert.doesNotMatch(words, /\bbook/i);
  const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  for (const screen of ["components/tournament/TournamentCreate.tsx", "components/tools/TournamentScorer.tsx"]) assert.match(read(screen), /<FixtureChoices\b/, screen);
  assert.match(read("components/tournament/FixtureChoices.tsx"), /from "@\/lib\/tournament\/plan"/);
});

test("every tournament is asked its league matches per team: a tri-series 2, 4, 6 or 8, a league any number its teams can all be given", () => {
  // The site owner, 4 Dec 2026: "ask how many matches per side in any tournament before you make the fixtures".
  assert.deepEqual(TRI_MATCHES.map((x) => [x.each, x.matches]), [[2, 3], [4, 6], [6, 9], [8, 12]]);
  for (const x of TRI_MATCHES) {
    const made = makeFixtures({ format: "tri", legs: x.legs, matches: 0, playoffs: "none" }, [1, 2, 3]);
    for (const id of [1, 2, 3]) assert.equal(made.filter((f) => f.home === id || f.away === id).length, x.each);
  }
  assert.equal(EACH_LABEL, "League matches per team");
  // Nothing asked: everyone plays everyone once, and it follows the teams as they are added.
  assert.deepEqual(leagueEach(6, null), { each: 5, settings: { legs: 1 } });
  assert.deepEqual(leagueEach(7, null), { each: 6, settings: { legs: 1 } });
  // Once and twice round are kept as they always were, so nothing changes for them anywhere.
  assert.deepEqual(leagueEach(6, 5), { each: 5, settings: { legs: 1 } });
  assert.deepEqual(leagueEach(6, 10), { each: 10, settings: { legs: 2 } });
  // "4 matches per team before playoffs."
  assert.deepEqual(leagueEach(8, 4), { each: 4, settings: { legs: 1, each: 4 } });
  // A number the teams cannot all be given moves to the nearest they can, upwards on a tie.
  assert.deepEqual(leagueEach(5, 3), { each: 4, settings: { legs: 1 } });
  assert.deepEqual(leagueEach(7, 3), { each: 4, settings: { legs: 1, each: 4 } });
  assert.deepEqual(leagueEach(4, 99), { each: 12, settings: { legs: 1, each: 12 } });
  for (let n = 3; n <= 16; n++) for (const k of eachChoices(n)) assert.equal(leagueEach(n, k).each, k);
  // No number and legs 2 is home and away, whatever the teams become (a league from before this, and "Home and away" picked).
  assert.deepEqual(leagueEach(5, null, 2), { each: 8, settings: { legs: 2 } });
  assert.deepEqual(leagueEach(6, null, 2), { each: 10, settings: { legs: 2 } });
  assert.deepEqual(leagueEach(6, null, 4), { each: 5, settings: { legs: 1 } });
  // Picked on the control: everyone once and home and away are kept as "follow the teams", any other number as it is.
  assert.deepEqual(pickEach(5, 4), { each: null, legs: 1 });
  assert.deepEqual(pickEach(5, 8), { each: null, legs: 2 });
  assert.deepEqual(pickEach(5, 6), { each: 6, legs: 1 });
});

test("the line under the number says what it means", () => {
  assert.equal(eachSays(8, 7), "Everyone plays everyone once.");
  assert.equal(eachSays(8, 14), "Everyone plays everyone twice, home and away.");
  assert.equal(eachSays(4, 9), "Everyone plays everyone 3 times.");
  assert.equal(eachSays(8, 4), "Each team plays 4 of the other 7.");
  assert.equal(eachSays(4, 4), "Everyone plays everyone once, then 1 more match each.");
  assert.equal(eachSays(5, 6), "Everyone plays everyone once, then 2 more matches each.");
  assert.equal(eachNote(5), "With 5 teams it is an even number, so every team plays the same.");
  assert.equal(eachNote(6), null);
  assert.equal(planSummary({ format: "league", legs: 1, each: 4, matches: 0, playoffs: "ipl" }, 8), "20 matches in all: 16 in the league, then Qualifier 1, the Eliminator, Qualifier 2 and the final.");
  assert.equal(planSummary({ format: "league", legs: 1, each: 2, matches: 0, playoffs: "none" }, 5), "5 matches in all.");
});
