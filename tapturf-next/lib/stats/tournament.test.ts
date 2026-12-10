// Run with: npm run test:stats
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { apply, check, derive, newMatch, type BallEvent, type Match, type MatchEvent } from "../cricket/scoring";
import { withSquadTags } from "../cricket/squadTags";
import { BANNED_COPY } from "../seo/defaults";
import { statLines } from "./lines";
import { STATS_COUNT_COPY, countedLine, readStatsCount } from "./tournament";

const ball = (runs = 0): BallEvent => ({ type: "ball", runs, extra: "none", extraRuns: 0 });
const bat = (player: string): MatchEvent => ({ type: "setBatter", player });
const bowl = (player: string): MatchEvent => ({ type: "setBowler", player });
function run(m: Match, ...events: MatchEvent[]): Match {
  for (const e of events) {
    const c = check(m, e);
    assert.equal(c.error, null, `${JSON.stringify(e)} refused: ${c.error}`);
    m = apply(m, e);
  }
  return m;
}

test("a finished match scored with typed names counts once its squad's profiles are put on", () => {
  // As a tournament's match reached the scorer before 10 Dec 2026: names only, nobody tagged.
  let m = newMatch({ teamA: "Titans", teamB: "Strikers", overs: 1, playersPerSide: 3, players: { a: ["Amit", "Rahul", "Karan"], b: ["Sameer", "Vikas", "Nikhil"] } }, { id: "t1", now: 0 });
  m = run(m, bat("a1"), bat("a2"), bowl("b1"), ball(4), ball(6), ball(1), ball(0), ball(2), ball(0), bat("b1"), bat("b2"), bowl("a1"), ball(6), ball(6), ball(2));
  assert.equal(derive(m).status, "done");
  assert.deepEqual(statLines(derive(m)), [], "typed names are nobody's stats");
  // The auction links three of the six to a profile; one squad entry is not in this match.
  const tagged = withSquadTags(m, { a: [{ name: "Amit", u: "amit_k" }, { name: "Not Playing", u: "ghost_one" }], b: [{ name: "sameer", u: "sameer_s" }, { name: "Vikas", u: "vikas" }] }, 9);
  const view = derive(tagged);
  assert.equal(view.status, "done", "tagging after the end leaves the match finished");
  assert.deepEqual([view.innings.map((i) => i.runs), view.result?.winner], [derive(m).innings.map((i) => i.runs), derive(m).result?.winner], "and its score as it was");
  const lines = statLines(view);
  assert.deepEqual(lines.map((l) => l.u).sort(), ["amit_k", "sameer_s", "vikas"]);
  const amit = lines.find((l) => l.u === "amit_k")!;
  assert.deepEqual({ team: amit.team, vs: amit.vs, res: amit.res, r: amit.r, b: amit.b }, { team: "Titans", vs: "Strikers", res: "l", r: 11, b: 3 });
  const sameer = lines.find((l) => l.u === "sameer_s")!;
  assert.deepEqual({ res: sameer.res, r: sameer.r }, { res: "w", r: 14 });
  // Counted twice it is the same lines: the database writes a match's lines over.
  assert.deepEqual(statLines(derive(withSquadTags(tagged, { a: [{ name: "Amit", u: "amit_k" }] }))), lines);
});

test("the answer is read whole, and the words keep the house rules", () => {
  assert.deepEqual(readStatsCount({ matches: 9, counted: 9, players: 13 }), { matches: 9, counted: 9, players: 13 });
  assert.deepEqual(readStatsCount({ matches: 2, counted: 5, players: 1 }), { matches: 2, counted: 2, players: 1 }, "never more counted than read");
  for (const bad of [null, {}, { matches: 1, counted: 1 }, { matches: "9", counted: 9, players: 1 }, { matches: -1, counted: 0, players: 0 }, { error: "none" }]) assert.equal(readStatsCount(bad), null, JSON.stringify(bad));
  assert.equal(countedLine({ matches: 9, counted: 9, players: 13 }), "9 matches now count on the stats of 13 players. Each sees them on their Me tab, under Matches.");
  assert.equal(countedLine({ matches: 1, counted: 1, players: 1 }), "1 match now counts on the stats of 1 player. Each sees them on their Me tab, under Matches.");
  assert.match(countedLine({ matches: 0, counted: 0, players: 0 }), /^No finished match/);
  assert.match(countedLine({ matches: 4, counted: 0, players: 0 }), /^None of the finished matches has a player the auction links/);
  for (const s of [...Object.values(STATS_COUNT_COPY), countedLine({ matches: 9, counted: 9, players: 13 }), countedLine({ matches: 4, counted: 0, players: 0 })]) {
    assert.ok(!/\bbook/i.test(s) && !s.includes("!"), s);
    for (const re of BANNED_COPY) assert.ok(!re.test(s), `${re}: ${s}`);
  }
});

test("who may count, what is read and what is written", () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  const route = read("app/api/tournament/[code]/stats/route.ts");
  // The organiser's own secret, checked by the read the database keeps for the organiser alone, before anything is counted.
  assert.ok(route.indexOf("await tournamentHelpers(code, secret)") > 0 && route.indexOf("await tournamentHelpers(code, secret)") < route.indexOf("await countTournamentStats(code)"));
  assert.match(route, /if \("error" in who\) return fail\(/);
  assert.match(route, /limits\.change\(/);
  const server = read("lib/stats/tournament.server.ts");
  // The profiles come from the tournament's own auction (the database checks it is the same account's), never from the request.
  assert.match(server, /await auctionOfTournament\(code\)/);
  assert.match(server, /squadProfiles\(a, names\.a\.name, tags, owners, plays\)/);
  // Only a finished match, through the one function every match's lines go through; no scorecard is written.
  assert.match(server, /if \(view\.status !== "done"\) continue;/);
  assert.equal((server.match(/\.rpc\(/g) ?? []).length, 1);
  assert.match(server, /\.rpc\("player_stats_put", \{ p_key: key, p_code: live, p_match: m\.id, p_rev: row\.rev, p_lines: lines \}\)/);
  assert.doesNotMatch(server, /live_match_put|\.from\(|\.update\(|\.insert\(/);
  // "Score live" tags the same way as the match starts.
  const scorer = read("components/tools/LiveScorer.tsx");
  assert.match(scorer, /withSquadTags\(made, \{ a: fixtureAsk\.profilesA, b: fixtureAsk\.profilesB \}, Date\.now\(\)\)/);
  const page = read("components/tournament/TournamentFollow.tsx");
  assert.match(page, /squadProfiles\(auction, r\.homeName, auctionTags\.players, auctionTags\.owners, auctionPlays\)/);
  assert.match(page, /\{can\.host && auction && res\.played > 0 && <ManageRow\b[^\n]*STATS_COUNT_COPY\.row/);
});
