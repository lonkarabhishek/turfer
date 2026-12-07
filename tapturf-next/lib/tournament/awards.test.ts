// Run with: npm run test:tournament
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AWARD_KEYS, AWARD_TITLE_MAX, AWARDS_COPY, AWARDS_DEFAULT, END_AWARDS, NO_LEADERS, OWN_AWARDS_MAX, PLAYER_POINTS, RANKS_MAX, awardLeaders, awardName, awardPicks, awardRows, awardTitle, awardsHeading, awardsList, awardsProblem, fielderOf, mvpPoints, readAwardName, readAwardTitle, readAwards, readLeaders, repeatedIn, samePlayer, tidyAwards, type AwardInput, type Awards } from "./awards";
import { readCreate, readResult, readSettings } from "./payload";

test("the six awards, by the names a tournament of that kind uses", () => {
  assert.deepEqual([...AWARD_KEYS], ["match", "mvp", "player", "batter", "bowler", "fielder"]);
  assert.deepEqual([...END_AWARDS], ["mvp", "player", "batter", "bowler", "fielder"]);
  assert.deepEqual([...AWARDS_DEFAULT], [...AWARD_KEYS], "a new tournament gives all six unless one is taken off");
  assert.deepEqual(AWARD_KEYS.map((k) => awardTitle(k, "league")), ["Player of the match", "MVP", "Player of the tournament", "Best batter", "Best bowler", "Best fielder"]);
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
  // Small enough for the database's limit on settings before 20261227 (2000 bytes) with every winner named at full length and a venue.
  const full = { has: [...AWARD_KEYS], won: Object.fromEntries(END_AWARDS.map((k) => [k, { name: "x".repeat(40), team: 16 }])) };
  assert.ok(JSON.stringify(readAwards(full, 16)).length < 500);
  // And with everything an organiser can add at full length (20261227_tournament_settings_room.sql makes room: 4000 bytes for the settings).
  const most = { ...full, title: "t".repeat(30), names: Object.fromEntries(AWARD_KEYS.map((k) => [k, "n".repeat(30)])), more: Array.from({ length: OWN_AWARDS_MAX }, () => ({ name: "m".repeat(30), won: { name: "w".repeat(40), team: 16 } })), once: true };
  const kept = readAwards(most, 16)!;
  assert.deepEqual(Object.keys(kept), ["has", "won", "title", "names", "more", "once"]);
  assert.ok(JSON.stringify(kept).length < 1300, String(JSON.stringify(kept).length));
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
  // The MVP is the same sum, said in points.
  assert.deepEqual(l.mvp, { name: "Dev", team: "Kings", text: "188 points: 40 runs, 7 wickets and 1 catch" });
  assert.deepEqual(mvpPoints({ runs: 40, wickets: 7, c: 1, st: 0, ro: 0 }), { bat: 40, bowl: 140, field: 8, total: 188 });
  // Each list from its top, for a tournament that gives one award a player.
  assert.deepEqual(l.ranks.mvp!.map((x) => x.name), ["Dev", "Asha", "Ravi", "Mira"]);
  assert.deepEqual(l.ranks.player!.map((x) => x.name), ["Dev", "Asha", "Ravi", "Mira"]);
  assert.deepEqual(l.ranks.batter!.map((x) => x.name), ["Asha", "Ravi", "Dev"]);
  assert.deepEqual(l.ranks.bowler!.map((x) => x.name), ["Dev", "Asha"]);
  assert.deepEqual(l.ranks.fielder!.map((x) => x.name), ["Mira", "Dev"]);
  for (const k of END_AWARDS) assert.deepEqual(l.ranks[k]![0], l[k], `${k}: the leader is the top of its list`);
  assert.equal(RANKS_MAX, 10);
  assert.deepEqual(PLAYER_POINTS, { run: 1, wicket: 20, field: 8 });
  assert.match(AWARDS_COPY.how, /1 for a run, 20 for a wicket, 8 for a catch, stumping or run out/, "the page says the same sums");
  assert.deepEqual(l.match, { "1": "Asha, 62* (40) and 1/12" }, "a placeholder is nobody's player of the match");
  // The scorer's placeholders are nobody, anywhere.
  assert.ok(!JSON.stringify(l).includes("Batter 3") && !JSON.stringify(l).includes("Bowler 1") && !JSON.stringify(l).includes("Fielder 2"));
});

test("nothing scored live, or nothing done yet: nobody leads", () => {
  assert.deepEqual(awardLeaders({ matches: 0, batters: [], bowlers: [], outs: [], potm: [] }), NO_LEADERS);
  const quiet = awardLeaders({ matches: 1, batters: [{ name: "Asha", team: "Titans", runs: 0, balls: 3, innings: 1 }], bowlers: [{ name: "Dev", team: "Kings", wickets: 0, runs: 4, innings: 1 }], outs: [], potm: [] });
  assert.deepEqual([quiet.mvp, quiet.player, quiet.batter, quiet.bowler, quiet.fielder], [null, null, null, null, null], "no runs, no wickets, no catches: no leader is made up");
  assert.deepEqual(quiet.ranks, { mvp: [], player: [], batter: [], bowler: [], fielder: [] });
  assert.equal(awardLeaders({ ...INPUT, matches: 1, batters: [], bowlers: [] }).player!.name, "Mira", "the field alone can lead");
});

test("the route's answer read again in the browser", () => {
  const l = awardLeaders(INPUT);
  assert.deepEqual(readLeaders(JSON.parse(JSON.stringify(l))), l);
  // An answer kept from before the MVP and the lists reads as it did: no MVP, no lists.
  const { mvp: _m, ranks: _r, ...old } = l;
  void _m;
  void _r;
  assert.deepEqual(readLeaders(JSON.parse(JSON.stringify(old))), { ...l, mvp: null, ranks: {} });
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
    ["MVP", "Leading", "Dev", "Kings", "188 points: 40 runs, 7 wickets and 1 catch", null],
    ["Player of the series", "Leading", "Dev", "Kings", "40 runs, 7 wickets and 1 catch", null],
    ["Best batter", null, "Ravi", "Kings", null, null],
    ["Best bowler", "Leading", "Dev", "Kings", "7 wickets for 60 runs", null],
    ["Best fielder", "Leading", "Mira", "Titans", "2 catches, 1 stumping and 1 run out", null],
  ]);
  // Once every match is played a scorecards' leader is still not called the winner: only the organiser names one.
  assert.equal(awardRows(a, "tri", leaders, { over: true, teamName })[2].label, "Top of the scorecards");
  // Typed results only: every award is to be named.
  assert.deepEqual(awardRows({ has: ["player", "fielder"] }, "league", NO_LEADERS, { over: true, teamName }).map((r) => [r.title, r.name, r.empty]), [["Player of the tournament", null, "To be named"], ["Best fielder", null, "To be named"]]);
  assert.deepEqual(awardRows(undefined, "league", leaders, { over: false, teamName }), [], "a tournament with no awards has no list");
  assert.deepEqual(awardRows(null, "league", leaders, { over: false, teamName }), []);
});

test("where awards show, and what they never say", () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  for (const screen of ["components/tournament/TournamentCreate.tsx", "components/tools/TournamentScorer.tsx", "components/tournament/AwardsEditor.tsx"]) assert.match(read(screen), /<AwardChoices\b/, screen);
  // The organiser's sheet and the phone's Tournament Manager share one editor.
  for (const screen of ["components/tournament/OrganiserSheets.tsx", "components/tools/TournamentScorer.tsx"]) assert.match(read(screen), /<AwardsEditor\b/, screen);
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

/* ---------------- 7 Dec 2026: the MVP, own names, own awards, one award a player ---------------- */

test("an award's own name and the section's: one line, 30 characters, never a number, an address or a link", () => {
  assert.equal(AWARD_TITLE_MAX, 30);
  assert.equal(readAwardTitle("  Orange \n Cap "), "Orange Cap");
  assert.equal(readAwardTitle("x".repeat(50)).length, 30);
  for (const no of ["98765 43210", "call ravi@example.com", "https://x.in", "", "  ", 7, null]) assert.equal(readAwardTitle(no), "", String(no));
  const a = readAwards({ has: ["mvp", "batter"], title: " Honours ", names: { mvp: "Man of the tournament", batter: "Orange Cap", bowler: "Purple Cap", match: 7, nope: "x" } }, 4)!;
  assert.deepEqual(a, { has: ["mvp", "batter"], title: "Honours", names: { mvp: "Man of the tournament", batter: "Orange Cap" } }, "a name only for an award it gives");
  assert.equal(awardsHeading(a), "Honours");
  assert.equal(awardsHeading({}), "Awards");
  assert.equal(awardsHeading(undefined), "Awards");
  assert.equal(Object.hasOwn(readAwards({ has: ["mvp"], title: "Awards" }, 4)!, "title"), false, "the usual heading is no heading of its own");
  assert.equal(awardName(a, "mvp", "league"), "Man of the tournament");
  assert.equal(awardName(a, "player", "league"), "Player of the tournament", "not renamed: the usual name");
  assert.equal(awardName(undefined, "mvp", "tri"), "MVP");
  assert.equal(awardsList(a, "league"), "Man of the tournament and Orange Cap");
});

test("awards of the organiser's own: a name, a winner once typed, five at most", () => {
  assert.equal(OWN_AWARDS_MAX, 5);
  const a = readAwards({ has: [], more: [{ name: " Best catch ", won: { name: "Mira", team: 1 } }, { name: "Fair play" }, { name: "" }, { name: "98765 43210" }, "x", { name: "Six hitter", won: { name: "9876543210" } }] }, 4)!;
  assert.deepEqual(a, { has: [], more: [{ name: "Best catch", won: { name: "Mira", team: 1 } }, { name: "Fair play" }, { name: "Six hitter" }] }, "kept with none of the usual awards; a nameless one is none; a number is nobody");
  assert.equal(readAwards({ has: ["mvp"], more: Array.from({ length: 9 }, (_, i) => ({ name: `Award ${i + 1}` })) }, 4)!.more!.length, 5);
  assert.equal(awardsList(a, "league"), "Best catch, Fair play and Six hitter");
  const rows = awardRows({ ...a, has: ["batter"] }, "league", NO_LEADERS, { over: false, teamName: (id) => (id === 1 ? "Titans" : null) });
  assert.deepEqual(rows.map((r) => [r.key, r.title, r.name, r.team, r.empty]), [
    ["batter", "Best batter", null, null, "To be named"],
    ["own1", "Best catch", "Mira", "Titans", null],
    ["own2", "Fair play", null, null, "To be named"],
    ["own3", "Six hitter", null, null, "To be named"],
  ]);
  assert.equal(readAwards({ has: ["mvp"], once: true }, 4)!.once, true);
  for (const off of [false, "yes", 1, null]) assert.equal(Object.hasOwn(readAwards({ has: ["mvp"], once: off }, 4)!, "once"), false, String(off));
});

test("one award a player: nobody is put forward twice, the MVP first", () => {
  const leaders = awardLeaders(INPUT);
  const teamName = (id: number | null) => (id === 1 ? "Titans" : id === 2 ? "Kings" : null);
  const all: Awards = { has: [...AWARD_KEYS] };
  // Without it: each list's own leader, so Dev leads three.
  assert.deepEqual(Object.entries(awardPicks(all, leaders, teamName)).map(([k, p]) => [k, p?.name ?? null]), [["mvp", "Dev"], ["player", "Dev"], ["batter", "Asha"], ["bowler", "Dev"], ["fielder", "Mira"]]);
  // With it: the MVP takes Dev, the best player is the next on the same list, and so on down.
  const once: Awards = { ...all, once: true };
  assert.deepEqual(Object.entries(awardPicks(once, leaders, teamName)).map(([k, p]) => [k, p?.name ?? null]), [["mvp", "Dev"], ["player", "Asha"], ["batter", "Ravi"], ["bowler", null], ["fielder", "Mira"]], "the only other bowler with a wicket is taken: nobody is made up");
  const rows = awardRows(once, "league", leaders, { over: false, teamName });
  assert.deepEqual(rows.map((r) => [r.title, r.name, r.label ?? r.empty]), [
    ["Player of the match", null, "Named after every match"],
    ["MVP", "Dev", "Leading"],
    ["Player of the tournament", "Asha", "Leading"],
    ["Best batter", "Ravi", "Leading"],
    ["Best bowler", null, "To be named"],
    ["Best fielder", "Mira", "Leading"],
  ]);
  assert.equal(new Set(rows.filter((r) => r.name).map((r) => r.name)).size, rows.filter((r) => r.name).length, "no name twice");
  // A winner the organiser named, for any award or one of their own, is passed over by every other award.
  const named: Awards = { has: ["mvp", "batter", "fielder"], once: true, won: { fielder: { name: "dev", team: 2 } }, more: [{ name: "Best catch", won: { name: "Asha", team: null } }] };
  assert.deepEqual(Object.entries(awardPicks(named, leaders, teamName)).map(([k, p]) => [k, p?.name ?? null]), [["mvp", "Ravi"], ["batter", null], ["fielder", "Mira"]], "the award that is named still gets its own pick, for the Use button");
  // The same name on another team is another player.
  assert.ok(samePlayer({ name: "Dev", team: "Kings" }, { name: " dev ", team: "kings" }));
  assert.ok(samePlayer({ name: "Dev", team: null }, { name: "Dev", team: "Kings" }), "no team typed: the name alone");
  assert.ok(!samePlayer({ name: "Dev", team: "Titans" }, { name: "Dev", team: "Kings" }));
  assert.ok(!samePlayer({ name: "", team: null }, { name: "", team: null }));
  // An answer from before the lists: only each leader is known, so a taken leader leaves nobody.
  const noLists = { ...leaders, ranks: {} };
  assert.deepEqual(Object.entries(awardPicks(once, noLists, teamName)).map(([k, p]) => [k, p?.name ?? null]), [["mvp", "Dev"], ["player", null], ["batter", "Asha"], ["bowler", null], ["fielder", "Mira"]]);
  // What the sheet says under a name another award already has.
  assert.equal(repeatedIn(named, "mvp", { name: "Dev", team: "Kings" }, "league", teamName), "Best fielder");
  assert.equal(repeatedIn(named, "fielder", { name: "Dev", team: "Kings" }, "league", teamName), null, "its own name is no repeat");
  assert.equal(repeatedIn(named, "batter", { name: "asha", team: null }, "league", teamName), "Best catch");
  assert.equal(repeatedIn(named, 0, { name: "Asha", team: null }, "league", teamName), null);
  assert.equal(repeatedIn({ ...named, once: undefined }, "mvp", { name: "Dev", team: "Kings" }, "league", teamName), null, "only when it gives one award a player");
  assert.match(AWARDS_COPY.howOnce, /passed over for the next, the MVP first/);
});

test("awards as they are typed: tidied, and checked before a save", () => {
  assert.deepEqual(tidyAwards({ has: ["fielder", "mvp"], won: { mvp: { name: " ", team: null }, batter: { name: "Ravi", team: 1 } }, title: "", names: { mvp: "" }, more: [], once: undefined }), { has: ["mvp", "fielder"] });
  const typed: Awards = { has: ["mvp"], won: { mvp: { name: "Asha R", team: 2 } }, title: "Honours", names: { mvp: "Top gun" }, more: [{ name: "" }], once: true };
  assert.deepEqual(tidyAwards(typed), typed, "what was typed stays as typed, an own award still without a name too");
  assert.equal(awardsProblem(typed, "league"), null);
  assert.match(awardsProblem({ has: ["mvp"], title: "call 98765 43210" }, "league")!, /^Section name: no phone number/);
  assert.match(awardsProblem({ has: ["mvp"], names: { mvp: "www.x.in" } }, "league")!, /^MVP: a name for the award only/);
  assert.match(awardsProblem({ has: ["batter"], names: { batter: "Orange Cap" }, won: { batter: { name: "98765 43210", team: null } } }, "league")!, /^Orange Cap: type the player's name only/);
  assert.equal(awardsProblem({ has: ["mvp"], names: { batter: "www.x.in" } }, "league"), null, "an award it does not give is not checked (and not kept)");
  assert.match(awardsProblem({ has: [], more: [{ name: " ", won: { name: "Mira", team: null } }] }, "league")!, /^Give your own award a name/);
  assert.match(awardsProblem({ has: [], more: [{ name: "Best catch", won: { name: "mira@example.com", team: null } }] }, "league")!, /^Best catch: type the winner's name only/);
  assert.equal(awardsProblem({ has: [], more: [{ name: "" }] }, "league"), null, "an empty one is just left out");
});
