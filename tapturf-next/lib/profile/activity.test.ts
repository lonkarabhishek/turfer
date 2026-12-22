import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ACTIVITY_COPY as W, NO_ACTIVITY, activityEmpty, toActivity } from "./activity";

const C = (p: string, n: number) => `${p}${String(n).padStart(11, "0")}`;
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

test("the database's answer is read back field by field, and nothing else is activity", () => {
  assert.deepEqual(toActivity(null), NO_ACTIVITY);
  assert.deepEqual(toActivity({ r: "ok", tournaments: "x", auctions: null }), NO_ACTIVITY);
  const a = toActivity({
    r: "ok",
    tournaments: [
      { code: C("t", 1), name: "  Sunday   League ", played: 9, total: 6, live: 1, finished: false, updated: 1797937478129 },
      { code: "BAD", name: "x", played: 1, total: 1 },
      { code: C("t", 2), name: "", played: 1, total: 1 },
    ],
    auctions: [
      { code: C("a", 1), name: "Mega Auction", status: "live", paused: true, teams: 8, players: 120, sold: 42 },
      { code: C("a", 2), name: "Gone", status: "removed" },
    ],
    scoring: [
      { code: C("l", 1), team_a: "Titans", team_b: "Kings", sport: null, tournament: C("t", 1), tournament_name: "Sunday League", user_id: "x", email: "a@b.c" },
      { code: C("l", 2), team_a: null, team_b: null, title: "Friendly", sport: "football", tournament: "bad", tournament_name: "X" },
    ],
  });
  assert.deepEqual(a.tournaments, [{ code: C("t", 1), name: "Sunday League", played: 6, total: 6, live: 1, finished: false, updated: 1797937478129 }], "played never above total; a bad code or no name is dropped");
  assert.deepEqual(a.auctions, [{ code: C("a", 1), name: "Mega Auction", status: "live", paused: true, teams: 8, players: 120, sold: 42 }], "a removed one is no auction");
  assert.deepEqual(a.scoring, [
    { code: C("l", 1), sides: "Titans v Kings", sport: null, tournament: { code: C("t", 1), name: "Sunday League" } },
    { code: C("l", 2), sides: "Friendly", sport: "football", tournament: null },
  ], "only the sides, sport and tournament: nothing else the answer carried");
  assert.equal(activityEmpty(a), false);
  assert.equal(activityEmpty(NO_ACTIVITY), true);
  const many = toActivity({ tournaments: Array.from({ length: 15 }, (_, i) => ({ code: C("t", i), name: `T${i}`, played: 0, total: 1 })), scoring: Array.from({ length: 9 }, (_, i) => ({ code: C("l", i), team_a: "A", team_b: "B" })) });
  assert.deepEqual([many.tournaments.length, many.scoring.length], [10, 5], "the database's caps, again");
});

test("the words", () => {
  assert.equal(W.heading, "Runs on TapTurf");
  assert.equal(W.tournamentLine({ played: 4, total: 6, live: 1, finished: false }), "4 of 6 matches played · 1 live now");
  assert.equal(W.tournamentLine({ played: 7, total: 7, live: 0, finished: true }), "Finished · 7 of 7 matches played");
  assert.equal(W.tournamentLine({ played: 0, total: 1, live: 0, finished: false }), "0 of 1 match played");
  assert.equal(W.auctionLine({ status: "live", paused: false, teams: 8, players: 120, sold: 42 }), "Live · 8 teams · 42 of 120 players sold");
  assert.equal(W.auctionLine({ status: "live", paused: true, teams: 1, players: 0, sold: 0 }), "Paused · 1 team");
  assert.equal(W.auctionLine({ status: "setup", paused: false, teams: 0, players: 0, sold: 0 }), "Coming up");
  assert.equal(W.auctionLine({ status: "done", paused: false, teams: 2, players: 1, sold: 1 }), "Finished · 2 teams · 1 of 1 player sold");
  assert.equal(W.scoringLine({ sport: null, tournament: { code: C("t", 1), name: "Sunday League" } }), "Part of Sunday League");
  assert.equal(W.scoringLine({ sport: "football", tournament: null }), "Football");
  assert.equal(W.scoringLine({ sport: null, tournament: null }), "Cricket");
  for (const s of [W.heading, W.scoring, W.tournaments, W.auctions]) assert.doesNotMatch(s, /book|hurry|\u2014|\u2013/i);
});

test("the route and the server read: a minute, public profiles only, quiet before the database file", () => {
  const route = read("app/api/profile/[username]/activity/route.ts");
  assert.match(route, /s-maxage=60/);
  assert.match(route, /"X-Robots-Tag": "noindex"/);
  assert.match(route, /status: 503, headers: \{ "Cache-Control": "no-store" \}/, "a failed read is never kept");
  const server = read("lib/profile/activity.server.ts");
  assert.match(server, /profileOwner\(username\)/, "only the account behind a public username");
  assert.match(server, /accountRpcIfThere\("profile_activity"/);
  assert.match(server, /if \("missing" in r\) return NO_ACTIVITY;/, "before the file: no activity, no error");
  assert.match(server, /\{ revalidate: 60 \}/);
});
