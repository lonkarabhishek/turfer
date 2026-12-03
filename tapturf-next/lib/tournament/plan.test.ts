// Run with: npm run test:tournament
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fixtureCount, makeFixtures } from "./fixtures";
import { LEAGUE_LEGS, PLAYOFF_COPY, playoffChoices, planSummary, SERIES_MATCHES, TRI_FINAL_DEFAULT, TRI_FINAL_LABEL, TRI_FINAL_SAYS, TRI_MATCHES } from "./plan";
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
  assert.deepEqual(LEAGUE_LEGS.map((x) => x.legs), [1, 2]);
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
  const words = [...TRI_MATCHES.map((x) => x.says), TRI_FINAL_LABEL, TRI_FINAL_SAYS.yes, TRI_FINAL_SAYS.no, ...LEAGUE_LEGS.map((x) => x.label), ...Object.values(PLAYOFF_COPY).flatMap((x) => [x.label, x.says])].join(" ");
  assert.doesNotMatch(words, /\bbook/i);
  const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  for (const screen of ["components/tournament/TournamentCreate.tsx", "components/tools/TournamentScorer.tsx"]) assert.match(read(screen), /<FixtureChoices\b/, screen);
  assert.match(read("components/tournament/FixtureChoices.tsx"), /from "@\/lib\/tournament\/plan"/);
});
