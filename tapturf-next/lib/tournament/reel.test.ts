// Run with: npm run test:tournament
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeFixtures } from "./fixtures";
import { resolve } from "./standings";
import type { AwardRow } from "./awards";
import { NO_SUMMARY, type TournamentSummary } from "./summary";
import type {
  Fixture,
  ManualResult,
  Settings,
  Team,
  Tournament,
} from "./types";
import {
  REEL_COLORS,
  REEL_MAX_MS,
  REEL_MS,
  RESULTS_SHOWN,
  reelBlurb,
  reelFileName,
  reelMs,
  reelSceneAt,
  reelScenes,
  scoreWords,
  type ReelScene,
} from "./reel";

const settings = (over: Partial<Settings> = {}): Settings => ({
  format: "league",
  legs: 1,
  matches: 0,
  playoffs: "semis",
  overs: 6,
  points: { win: 2, tie: 1, nr: 1, loss: 0 },
  venue: null,
  starts: null,
  ends: null,
  ...over,
});
const NAMES = [
  "Titans",
  "Strikers",
  "Royals",
  "Kings",
  "Blasters",
  "Warriors",
  "Chargers",
  "Riders",
];
const teams = (n: number): Team[] =>
  NAMES.slice(0, n).map((name, i) => ({ id: i + 1, name, short: null }));
const inn = (runs: number, balls = 36, wickets = 5) => ({
  runs,
  wickets,
  balls,
  allOut: false,
});
const won = (home: number, away: number): ManualResult => ({
  a: inn(home),
  b: inn(away),
  result: "auto",
  battedFirst: "a",
});

function tour(
  n = 5,
  s = settings(),
): Pick<Tournament, "code" | "name" | "settings" | "teams" | "fixtures"> {
  const fixtures: Fixture[] = makeFixtures(
    s,
    teams(n).map((t) => t.id),
  ).map((f) => ({ ...f, live: null, liveResult: null }));
  return {
    code: "abcdefabcdef",
    name: "Sunday Box Cricket League",
    settings: s,
    teams: teams(n),
    fixtures,
  };
}
/** The league played (the lower id always wins), then the playoffs as the table fills them. */
function playAll(t: ReturnType<typeof tour>, upTo: "league" | "all" = "all") {
  for (const f of t.fixtures)
    if (f.stage === "league")
      f.result = f.home! < f.away! ? won(120, 100) : won(100, 120);
  if (upTo === "league") return;
  for (const stage of ["semi", "final"] as const) {
    const r = resolve(t);
    for (const x of r.fixtures)
      if (x.fixture.stage === stage && x.home && x.away) {
        const f = t.fixtures.find((y) => y.id === x.fixture.id)!;
        f.home = x.home;
        f.away = x.away;
        f.result = won(150, 140);
      }
  }
}

const SUMMARY: TournamentSummary = {
  ...NO_SUMMARY,
  played: 13,
  total: 13,
  scored: 6,
  champion: "Titans",
  totals: { runs: 1840, wickets: 96, fours: 140, sixes: 61 },
  batting: [
    {
      name: "Asha Rao",
      team: "Titans",
      inns: 6,
      no: 1,
      runs: 287,
      balls: 190,
      avg: "57.40",
      sr: "151.05",
      hs: "78*",
      fours: 22,
      sixes: 9,
    },
    {
      name: "Vikram S",
      team: "Kings",
      inns: 5,
      no: 0,
      runs: 201,
      balls: 150,
      avg: "40.20",
      sr: "134.00",
      hs: "64",
      fours: 15,
      sixes: 14,
    },
  ],
  bowling: [
    {
      name: "Kunal J",
      team: "Strikers",
      inns: 6,
      overs: "22",
      runs: 160,
      wickets: 14,
      econ: "7.27",
      avg: "11.42",
      best: "4/12",
    },
  ],
  records: [
    {
      label: "Highest score",
      text: "Asha Rao (Titans) 78* off 41 balls v Kings",
    },
    { label: "Best bowling", text: "Kunal J (Strikers) 4/12 v Royals" },
  ],
};
const AWARDS: AwardRow[] = [
  {
    key: "mvp",
    title: "MVP",
    name: "Asha Rao",
    team: "Titans",
    label: "Top of the scorecards",
    text: "347 points",
    empty: null,
  },
  {
    key: "bowler",
    title: "Best bowler",
    name: "Kunal J",
    team: "Strikers",
    label: null,
    text: null,
    empty: null,
  },
  {
    key: "fielder",
    title: "Best fielder",
    name: null,
    team: null,
    label: null,
    text: null,
    empty: "To be named",
  },
];
const scenesOf = (
  t: ReturnType<typeof tour>,
  summary: TournamentSummary | null = SUMMARY,
  awards = AWARDS,
) => reelScenes({ t, res: resolve(t), summary, awards });
const kinds = (s: ReelScene[]) => s.map((x) => x.kind);

test("a finished tournament: the story from the title to the champions and the awards", () => {
  const t = tour();
  playAll(t);
  const s = scenesOf(t);
  const k = kinds(s);
  assert.equal(k[0], "intro");
  assert.equal(k[k.length - 1], "outro");
  for (const want of [
    "numbers",
    "result",
    "table",
    "player",
    "records",
    "final",
    "champion",
    "awards",
  ] as const)
    assert.ok(k.includes(want), want);
  // In order: results, table, players, records, the final, the champions, the awards.
  const at = (x: ReelScene["kind"]) => k.indexOf(x);
  assert.ok(
    at("numbers") < at("result") &&
      at("result") < at("table") &&
      at("table") < at("player") &&
      at("player") < at("records") &&
      at("records") < at("final") &&
      at("final") < at("champion") &&
      at("champion") < at("awards"),
  );
  const intro = s[0];
  assert.ok(
    intro.kind === "intro" &&
      intro.done &&
      intro.champion?.name === "Titans" &&
      intro.leader === null,
  );
  const champ = s.find((x) => x.kind === "champion");
  assert.ok(
    champ &&
      champ.kind === "champion" &&
      champ.team.name === "Titans" &&
      champ.runnerUp !== null &&
      champ.runnerUp.name !== "Titans",
  );
  const final = s.find((x) => x.kind === "final");
  assert.ok(
    final &&
      final.kind === "final" &&
      /won by/.test(final.match.text) &&
      final.match.homeScore === "150/5 (6)",
  );
  // Only awards with a name; the leaders as the Summary has them.
  const aw = s.find((x) => x.kind === "awards");
  assert.ok(
    aw &&
      aw.kind === "awards" &&
      aw.rows.length === 2 &&
      aw.rows[0].title === "MVP",
  );
  const players = s
    .filter((x) => x.kind === "player")
    .map((x) =>
      x.kind === "player" ? `${x.head}:${x.player.name}:${x.player.big}` : "",
    );
  assert.deepEqual(players, [
    "MOST RUNS:Asha Rao:287",
    "MOST WICKETS:Kunal J:14",
    "MOST SIXES:Vikram S:14",
  ]);
  // The latest results only, the final not among them, counted 1 of N.
  const results = s.filter(
    (x): x is Extract<ReelScene, { kind: "result" }> => x.kind === "result",
  );
  assert.ok(results.length <= RESULTS_SHOWN && results.length > 0);
  assert.deepEqual(
    results.map((r) => r.index),
    results.map((_, i) => i + 1),
  );
  assert.ok(
    results.every((r) => r.of === results.length && r.match.title !== "Final"),
  );
  assert.ok(reelMs(s) <= REEL_MAX_MS, `${reelMs(s)}`);
});

test("part of the way: so far, the leaders of the table, no final or champions", () => {
  const t = tour();
  playAll(t, "league");
  const s = scenesOf(t, { ...SUMMARY, champion: null });
  const intro = s[0];
  assert.ok(
    intro.kind === "intro" &&
      !intro.done &&
      intro.champion === null &&
      intro.leader?.name === "Titans",
  );
  assert.ok(!kinds(s).includes("final") && !kinds(s).includes("champion"));
  const out = s[s.length - 1];
  assert.ok(out.kind === "outro" && !out.done);
  assert.ok(
    s.some((x) => x.kind === "player" && x.head === "LEADING RUN SCORER"),
  );
});

test("nothing to make before a result; typed results only: no numbers or players, the rest stands", () => {
  assert.deepEqual(scenesOf(tour()), []);
  const t = tour();
  playAll(t);
  const s = scenesOf(t, { ...NO_SUMMARY, played: 13, total: 13 }, []);
  assert.ok(
    !kinds(s).includes("numbers") &&
      !kinds(s).includes("player") &&
      !kinds(s).includes("records") &&
      !kinds(s).includes("awards"),
  );
  assert.ok(kinds(s).includes("table") && kinds(s).includes("champion"));
  assert.deepEqual(
    kinds(scenesOf(t, null, [])).filter((x) => x === "numbers"),
    [],
  );
});

test("a big tournament stays under the most a reel may run", () => {
  const t = tour(8, settings({ legs: 2 }));
  playAll(t);
  const s = scenesOf(t);
  assert.ok(reelMs(s) <= REEL_MAX_MS, `${reelMs(s)}`);
  assert.ok(s.filter((x) => x.kind === "result").length >= 3);
});

test("the pieces: scores, colours, the moment a time falls in, the file's name and the sheet's words", () => {
  assert.equal(scoreWords({ runs: 142, wickets: 6, balls: 120 }), "142/6 (20)");
  assert.equal(scoreWords({ runs: 61, wickets: 3, balls: 35 }), "61/3 (5.5)");
  assert.equal(scoreWords(null), null);
  const t = tour();
  playAll(t);
  const s = scenesOf(t);
  const intro = s[0];
  assert.ok(intro.kind === "intro" && intro.champion?.color === REEL_COLORS[0]);
  assert.equal(reelSceneAt(s, 0)?.index, 0);
  assert.equal(reelSceneAt(s, REEL_MS.intro)?.index, 1);
  assert.equal(reelSceneAt(s, reelMs(s) + 1000)?.index, s.length - 1);
  assert.equal(
    reelFileName("Sunday Box Cricket League"),
    "sunday-box-cricket-league-highlights.mp4",
  );
  assert.equal(reelFileName("टूर्नामेंट"), "tournament-highlights.mp4");
  assert.equal(
    reelBlurb(s),
    "the results, the points table, the top performers, the final, the champions and the awards",
  );
  for (const x of s)
    for (const word of JSON.stringify(x).match(
      /"(?:head|title|text|label)":"[^"]*"/g,
    ) ?? [])
      assert.ok(!/book/i.test(word), word);
});
