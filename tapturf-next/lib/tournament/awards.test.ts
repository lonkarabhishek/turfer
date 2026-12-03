// Run with: npm run test:tournament
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AWARD_KEYS, AWARDS_COPY, AWARDS_DEFAULT, END_AWARDS, NO_LEADERS, PLAYER_POINTS, awardLeaders, awardRows, awardTitle, awardsList, fielderOf, readAwardName, readAwards, readLeaders, type AwardInput } from "./awards";
import { readCreate, readResult, readSettings } from "./payload";

test("the five awards, by the names a tournament of that kind uses", () => {
  assert.deepEqual([...AWARD_KEYS], ["match", "player", "batter", "bowler", "fielder"]);
  assert.deepEqual([...END_AWARDS], ["player", "batter", "bowler", "fielder"]);
  assert.deepEqual([...AWARDS_DEFAULT], [...AWARD_KEYS], "a new tournament gives all five unless one is taken off");
  assert.deepEqual(AWARD_KEYS.map((k) => awardTitle(k, "league")), ["Player of the match", "Player of the tournament", "Best batter", "Best bowler", "Best fielder"]);
  assert.equal(awardTitle("player", "tri"), "Player of the series");
  assert.equal(awardTitle("player", "bilateral"), "Player of the series");
  assert.equal(awardsList({ has: ["fielder", "match", "player"] }, "tri"), "Player of the match, Player of the series and Best fielder");
  assert.equal(awardsList({ has: ["batter"] }, "league"), "Best batter");
});

test("a typed name: one line, 40 characters, never a phone number, an email address or a link", () => {
  assert.equal(readAwardName("  Asha \n Rao "), "Asha Rao");
  assert.equal(readAwardName("x".repeat(60)).length, 40);
  assert.equal(readAwardName("Ravi K. (c)"), "Ravi K. (c)");
  assert.equal(readAwardName("Player 7"), "Player 7", "a shirt number is fine");
  for (const no of ["98765 43210", "+91-98765-43210", "Ravi 9876543210", "ravi@example.com", "https://x.in/ravi", "www.ravi.in", "", "   ", 7, null, undefined]) assert.equal(readAwardName(no), "", String(no));
});

test("awards as stored: known awards in the screens' order, winners only for awards it gives", () => {
  assert.deepEqual(readAwards({ has: ["fielder", "match", "nope", "match"] }, 4), { has: ["match", "fielder"] });
  assert.deepEqual(
    readAwards({ has: ["player", "batter"], won: { player: { name: " Asha Rao ", team: 2 }, batter: { name: "Ravi", team: 9 }, bowler: { name: "Not given", team: 1 }, fielder: "x" } }, 4),
    { has: ["player", "batter"], won: { player: { name: "Asha Rao", team: 2 }, batter: { name: "Ravi", team: null } } },
    "a team that is not one of the tournament's is no team; an award it does not give has no winner",
  );
  assert.deepEqual(readAwards({ has: ["player"], won: { player: { name: "98765 43210", team: 1 } } }, 4), { has: ["player"] }, "a number is nobody's name");
  for (const none of [undefined, null, "all", 7, [], {}, { has: [] }, { has: "match" }, { won: { player: { name: "Asha" } } }]) assert.equal(readAwards(none, 4), null, JSON.stringify(none));
});

test("settings and results keep them, and only them", () => {
  const s = readSettings({ format: "tri", awards: { has: ["match", "player"], won: { player: { name: "Asha Rao", team: 3 } } } }, 3)!;
  assert.deepEqual(s.awards, { has: ["match", "player"], won: { player: { name: "Asha Rao", team: 3 } } });
  assert.equal(Object.hasOwn(readSettings({ format: "tri" }, 3)!, "awards"), false, "a tournament from before awards keeps no key");
  assert.equal(Object.hasOwn(readSettings({ format: "tri", awards: { has: [] } }, 3)!, "awards"), false);
  const inn = { runs: 60, wickets: 4, balls: 36, allOut: false };
  assert.equal(readResult({ a: inn, b: inn, result: "a", battedFirst: "a", potm: " Ravi  Kumar " })!.potm, "Ravi Kumar");
  assert.equal(Object.hasOwn(readResult({ a: inn, b: inn, result: "a", battedFirst: "a", potm: "9876543210" })!, "potm"), false);
  assert.equal(Object.hasOwn(readResult({ a: inn, b: inn, result: "a", battedFirst: "a" })!, "potm"), false);
  // A create carries them to the database inside the settings, which it stores whole.
  const made = readCreate({ secret: "c".repeat(64), name: "Cup", settings: { format: "tri", awards: { has: ["match", "fielder"] } }, teams: ["A", "B", "C"].map((name) => ({ name, short: null })) });
  assert.ok("ok" in made);
  if ("ok" in made) assert.deepEqual(made.ok.settings.awards, { has: ["match", "fielder"] });
  // Small enough for the database's own limit on settings (2000 bytes) with every winner named at full length and a venue.
  const full = { has: [...AWARD_KEYS], won: Object.fromEntries(END_AWARDS.map((k) => [k, { name: "x".repeat(40), team: 16 }])) };
  assert.ok(JSON.stringify(readAwards(full, 16)).length < 500);
});

test("who took the wicket in the field, from the scorecard's own words", () => {
  assert.deepEqual(fielderOf("c Ravi b Amit"), { name: "Ravi", kind: "c" });
  assert.deepEqual(fielderOf("c Ravi Kumar b Amit Shah"), { name: "Ravi Kumar", kind: "c" });
  assert.deepEqual(fielderOf("c & b Amit"), { name: "Amit", kind: "c" }, "the bowler's own catch");
  assert.deepEqual(fielderOf("st Dev b Amit"), { name: "Dev", kind: "st" });
  assert.deepEqual(fielderOf("run out (Ravi)"), { name: "Ravi", kind: "ro" });
  assert.deepEqual(fielderOf("c Ravi"), { name: "Ravi", kind: "c" }, "no bowler named");
  for (const none of ["b Amit", "lbw b Amit", "caught b Amit", "stumped b Amit", "run out", "hit wicket b Amit", "retired hurt", "not out", ""]) assert.equal(fielderOf(none), null, none);
});

const INPUT: AwardInput = {
  matches: 3,
  batters: [
    { name: "Asha", team: "Titans", runs: 120, balls: 80, innings: 3 },
    { name: "Ravi", team: "Kings", runs: 120, balls: 90, innings: 3 },
    { name: "Dev", team: "Kings", runs: 40, balls: 30, innings: 2 },
    { name: "Batter 3", team: "Kings", runs: 500, balls: 10, innings: 1 },
  ],
  bowlers: [
    { name: "Dev", team: "Kings", wickets: 7, runs: 60, innings: 3 },
    { name: "Asha", team: "Titans", wickets: 2, runs: 30, innings: 2 },
    { name: "Bowler 1", team: "Titans", wickets: 30, runs: 1, innings: 3 },
  ],
  outs: [
    { how: "c Mira b Asha", team: "Titans" },
    { how: "c Mira b Asha", team: "Titans" },
    { how: "run out (Mira)", team: "Titans" },
    { how: "st Mira b Asha", team: "Titans" },
    { how: "c & b Dev", team: "Kings" },
    { how: "c Fielder 2 b Dev", team: "Kings" },
    { how: "b Dev", team: "Kings" },
  ],
  potm: [
    { fixture: 1, text: "Asha, 62* (40) and 1/12" },
    { fixture: 2, text: "Batter 1, 30 (20)" },
  ],
};

test("who leads each award: most runs, most wickets, most in the field, and the best of all three", () => {
  const l = awardLeaders(INPUT);
  assert.equal(l.matches, 3);
  assert.deepEqual(l.batter, { name: "Asha", team: "Titans", text: "120 runs in 3 innings" }, "level on runs: fewer balls");
  assert.deepEqual(l.bowler, { name: "Dev", team: "Kings", text: "7 wickets for 60 runs" });
  assert.deepEqual(l.fielder, { name: "Mira", team: "Titans", text: "2 catches, 1 stumping and 1 run out" });
  // Dev: 40 runs + 7 wickets x 20 + 1 catch x 8 = 188. Asha: 120 + 40 = 160.
  assert.deepEqual(l.player, { name: "Dev", team: "Kings", text: "40 runs, 7 wickets and 1 catch" });
  assert.deepEqual(PLAYER_POINTS, { run: 1, wicket: 20, field: 8 });
  assert.match(AWARDS_COPY.how, /1 for a run, 20 for a wicket, 8 for a catch, stumping or run out/, "the page says the same sums");
  assert.deepEqual(l.match, { "1": "Asha, 62* (40) and 1/12" }, "a placeholder is nobody's player of the match");
  // The scorer's placeholders are nobody, anywhere.
  assert.ok(!JSON.stringify(l).includes("Batter 3") && !JSON.stringify(l).includes("Bowler 1") && !JSON.stringify(l).includes("Fielder 2"));
});

test("nothing scored live, or nothing done yet: nobody leads", () => {
  assert.deepEqual(awardLeaders({ matches: 0, batters: [], bowlers: [], outs: [], potm: [] }), NO_LEADERS);
  const quiet = awardLeaders({ matches: 1, batters: [{ name: "Asha", team: "Titans", runs: 0, balls: 3, innings: 1 }], bowlers: [{ name: "Dev", team: "Kings", wickets: 0, runs: 4, innings: 1 }], outs: [], potm: [] });
  assert.deepEqual([quiet.player, quiet.batter, quiet.bowler, quiet.fielder], [null, null, null, null], "no runs, no wickets, no catches: no leader is made up");
  assert.equal(awardLeaders({ ...INPUT, matches: 1, batters: [], bowlers: [] }).player!.name, "Mira", "the field alone can lead");
});

test("the route's answer read again in the browser", () => {
  const l = awardLeaders(INPUT);
  assert.deepEqual(readLeaders(JSON.parse(JSON.stringify(l))), l);
  for (const none of [null, undefined, "x", 7, [], { error: "unavailable" }]) assert.deepEqual(readLeaders(none), NO_LEADERS, JSON.stringify(none));
  const odd = readLeaders({ matches: -4, player: { name: "", team: "x" }, batter: "Asha", match: { "1": "Asha", zz: "x", "2": 7 } });
  assert.deepEqual(odd, { ...NO_LEADERS, match: { "1": "Asha" } });
});

test("what the page says of each award: the organiser's winner, else who leads, else to be named", () => {
  const leaders = awardLeaders(INPUT);
  const teamName = (id: number | null) => (id === 1 ? "Titans" : id === 2 ? "Kings" : null);
  const a = { has: [...AWARD_KEYS], won: { batter: { name: "Ravi", team: 2 } } };
  const rows = awardRows(a, "tri", leaders, { over: false, teamName });
  assert.deepEqual(rows.map((r) => [r.title, r.label, r.name, r.team, r.text, r.empty]), [
    ["Player of the match", null, null, null, null, "Named after every match"],
    ["Player of the series", "Leading", "Dev", "Kings", "40 runs, 7 wickets and 1 catch", null],
    ["Best batter", null, "Ravi", "Kings", null, null],
    ["Best bowler", "Leading", "Dev", "Kings", "7 wickets for 60 runs", null],
    ["Best fielder", "Leading", "Mira", "Titans", "2 catches, 1 stumping and 1 run out", null],
  ]);
  // Once every match is played a scorecards' leader is still not called the winner: only the organiser names one.
  assert.equal(awardRows(a, "tri", leaders, { over: true, teamName })[1].label, "Top of the scorecards");
  // Typed results only: every award is to be named.
  assert.deepEqual(awardRows({ has: ["player", "fielder"] }, "league", NO_LEADERS, { over: true, teamName }).map((r) => [r.title, r.name, r.empty]), [["Player of the tournament", null, "To be named"], ["Best fielder", null, "To be named"]]);
  assert.deepEqual(awardRows(undefined, "league", leaders, { over: false, teamName }), [], "a tournament with no awards has no list");
  assert.deepEqual(awardRows(null, "league", leaders, { over: false, teamName }), []);
});

test("where awards show, and what they never say", () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  for (const screen of ["components/tournament/TournamentCreate.tsx", "components/tools/TournamentScorer.tsx", "components/tournament/OrganiserSheets.tsx"]) assert.match(read(screen), /<AwardChoices\b/, screen);
  const page = read("components/tournament/TournamentFollow.tsx");
  assert.match(page, /<TournamentAwards\b/);
  assert.match(page, /useAwardLeaders\(code, t\.settings\.awards, t\.fixtures, res\.played\)/);
  // The leaders are asked for only when there are awards and a match scored live, and never on a timer.
  const hook = read("components/tournament/TournamentAwards.tsx");
  assert.match(hook, /const wanted = !!awards\?\.has\.length && fixtures\.some\(\(f\) => f\.live \|\| f\.liveResult\)/);
  assert.doesNotMatch(hook, /setInterval|setTimeout/);
  assert.match(hook, /data-nosnippet/);
  // One shared copy for a minute, never indexed, and no database function of its own.
  const route = read("app/api/tournament/[code]/awards/route.ts");
  assert.match(route, /s-maxage=\$\{AWARDS_FRESH_S\}/);
  assert.match(route, /"X-Robots-Tag": "noindex"/);
  assert.doesNotMatch(route, /\.rpc\(/);
  assert.doesNotMatch(Object.values(AWARDS_COPY).join(" "), /\bbook|\bman of\b/i);
});
