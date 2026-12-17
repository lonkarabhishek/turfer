// Run with: npm run test:profile
import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_LEADERS, type AwardLeaders } from "../tournament/awards";
import { readTrophies, trophiesIn } from "./trophies";

// The site owner, 17 Dec 2026: "on user profiles, we havent added tournaments awards yet. Those are importance pls add them".

const t = {
  code: "abcdefghijk1",
  name: "Sunday League",
  teams: [
    { id: 1, name: "Titans", short: null },
    { id: 2, name: "Kings", short: null },
  ],
  settings: { format: "league", awards: { has: ["match", "mvp", "batter", "bowler", "fielder"], won: { fielder: { name: "Meera", team: 2 } }, more: [{ name: "Best catch", won: { name: "Asha Rao", team: 1 } }] } },
} as never;
const leaders: AwardLeaders = {
  ...NO_LEADERS,
  matches: 4,
  mvp: { name: "Asha Rao", team: "Titans", text: "120 points" },
  batter: { name: "Asha Rao", team: "Titans", text: "90 runs in 4 innings" },
  bowler: { name: "Ravi", team: "Kings", text: "7 wickets for 40 runs" },
};
const won = { champion: { id: 1 }, played: 6, total: 6 } as never;

test("a player gets the awards whose winner is one of their names on their team, and Champions for their team", () => {
  const got = trophiesIn(t, won, leaders, ["asha rao"], "Titans");
  assert.deepEqual(
    got.map((x) => [x.title, x.text, x.champion]),
    [
      ["Champions", "Titans", true],
      ["MVP", "120 points", false],
      ["Best batter", "90 runs in 4 innings", false],
      ["Best catch", null, false],
    ],
  );
  assert.deepEqual(trophiesIn(t, won, leaders, ["Meera"], "Kings").map((x) => x.title), ["Best fielder"], "named by the organiser");
});

test("nothing until the tournament has a champion, and no award for the same name on another team", () => {
  assert.deepEqual(trophiesIn(t, { champion: null, played: 4, total: 6 } as never, leaders, ["Asha Rao"], "Titans"), []);
  assert.deepEqual(trophiesIn(t, won, leaders, ["Asha Rao"], "Kings"), [], "another Asha Rao on Kings is not this player");
  assert.deepEqual(trophiesIn(t, won, leaders, [], "Titans").map((x) => x.title), ["Champions"], "no names: only the team's title");
  assert.deepEqual(trophiesIn(t, { champion: { shared: [1, 2] }, played: 6, total: 6 } as never, leaders, [], "Titans"), [], "a shared title is not Champions");
});

test("the app reads the answer back, leaving out anything else", () => {
  assert.deepEqual(readTrophies({ trophies: [{ code: "abcdefghijk1", tournament: "Sunday League", title: "MVP", text: "120 points", champion: false }, { code: "bad" }, 3] }), [
    { code: "abcdefghijk1", tournament: "Sunday League", title: "MVP", text: "120 points", champion: false },
  ]);
  assert.deepEqual(readTrophies(null), []);
});
