import { test } from "node:test";
import assert from "node:assert/strict";
import { highlights } from "./highlights";
import type { Auction, HistoryItem, Player, Team } from "./types";
import {
  PLAYERS_SHOWN,
  SCENE_MS,
  SQUADS_MIN_MS,
  SQUADS_MS,
  VIDEO_MAX_MS,
  lengthWords,
  sceneAt,
  teamsPerScene,
  videoFileName,
  videoMs,
  videoScenes,
} from "./video";
import CASES from "./rules.cases.json";

const team = (id: number): Team => ({
  id,
  name: `Team ${id}`,
  short: null,
  color: "#e11d48",
  owner: null,
  purse: 100_000,
  logo: 0,
});
const player = (id: number, over: Partial<Player> = {}): Player => ({
  id,
  name: `Player ${id}`,
  role: null,
  set: null,
  base: 1000,
  status: "upcoming",
  team: null,
  price: null,
  retained: false,
  stats: {},
  photo: 0,
  at: null,
  ...over,
});

/** An auction of n teams, each with `each` players bought at falling prices. */
function auctionOf(
  n: number,
  each = 3,
  status: Auction["status"] = "done",
): Auction {
  const teams = Array.from({ length: n }, (_, i) => team(i + 1));
  const players: Player[] = [];
  let id = 1;
  for (const t of teams)
    for (let j = 0; j < each; j++)
      players.push(
        player(id, {
          status: "sold",
          team: t.id,
          price: 1000 + id * 500,
          at: 10_000 + id++ * 1000,
        }),
      );
  players.push(player(id++), player(id++, { status: "unsold" }));
  return {
    code: "a00000000001",
    name: "Yuva Box Cricket League",
    status,
    paused: false,
    rev: 5,
    now: 1_000_000,
    settings: CASES.settings as Auction["settings"],
    lot: null,
    nextAt: null,
    last: null,
    teams,
    players,
    feed: [],
    created: 1,
    updated: 2,
  };
}

/** A bidding war on lot 1 (player 1): six bids by three teams, then the sale. */
const WAR: HistoryItem[] = [
  {
    id: 1,
    at: 1000,
    k: "start",
    lot: null,
    player: null,
    team: null,
    amount: null,
    who: "auctioneer",
    undone: false,
    what: null,
  },
  {
    id: 2,
    at: 2000,
    k: "open",
    lot: 1,
    player: 1,
    team: null,
    amount: null,
    who: "auctioneer",
    undone: false,
    what: null,
  },
  ...[1, 2, 3, 1, 2, 1].map(
    (t, i): HistoryItem => ({
      id: 3 + i,
      at: 3000 + i * 100,
      k: "bid",
      lot: 1,
      player: 1,
      team: t,
      amount: 1000 + i * 100,
      who: "owner",
      undone: false,
      what: null,
    }),
  ),
  {
    id: 9,
    at: 9000,
    k: "sold",
    lot: 1,
    player: 1,
    team: 1,
    amount: 1500,
    who: "auctioneer",
    undone: false,
    what: null,
  },
];

test("the scenes: title, numbers, the top three counted down, the war, every squad, the end card", () => {
  const a = auctionOf(4);
  const scenes = videoScenes(highlights(a, WAR));
  const kinds = scenes.map((s) => s.kind);
  assert.equal(kinds[0], "intro");
  assert.equal(kinds[1], "numbers");
  assert.deepEqual(
    scenes
      .filter((s) => s.kind === "top")
      .map((s) => (s.kind === "top" ? s.rank : 0)),
    [3, 2, 1],
  );
  assert.ok(kinds.includes("war"));
  assert.equal(kinds[kinds.length - 1], "outro");
  // Every team's squad, one a scene with up to 8 teams, before the end card.
  const squads = scenes.filter((s) => s.kind === "squads");
  assert.equal(squads.length, 4);
  for (const s of squads)
    if (s.kind === "squads") assert.equal(s.teams.length, 1);
  assert.equal(kinds.indexOf("squads") > kinds.indexOf("war"), true);
  // The first sale and the busiest bidder are in the phone's story, not the video.
  assert.ok(
    !kinds.includes("first" as never) && !kinds.includes("busy" as never),
  );
  // The top buy is the dearest player.
  const top1 = scenes.find((s) => s.kind === "top" && s.rank === 1);
  assert.ok(
    top1 &&
      top1.kind === "top" &&
      top1.price ===
        Math.max(
          ...a.players.filter((p) => p.price != null).map((p) => p.price!),
        ),
  );
});

test("shorter with fewer teams, and never past the longest it may be", () => {
  const lengths = [2, 4, 8, 12, 16, 27, 30].map((n) =>
    videoMs(videoScenes(highlights(auctionOf(n), WAR))),
  );
  // Longer with more teams overall (squads go two and three to a scene from 9 and 17, so not step by step), never past the most.
  assert.ok(lengths[0] < lengths[2] && lengths[2] < lengths[6], `${lengths}`);
  for (const ms of lengths) assert.ok(ms <= VIDEO_MAX_MS, `${ms}`);
  assert.ok(lengths[0] < 40_000, `2 teams: ${lengths[0]}`);
  // 27 teams: three a scene, nine scenes, each no faster than the least.
  const big = videoScenes(highlights(auctionOf(27, 10), WAR));
  const squads = big.filter((s) => s.kind === "squads");
  assert.equal(squads.length, 9);
  for (const s of squads)
    assert.ok(s.ms >= SQUADS_MIN_MS && s.ms <= SQUADS_MS[3]);
  for (const s of squads)
    if (s.kind === "squads")
      for (const t of s.teams) assert.ok(t.squad.length <= PLAYERS_SHOWN[3]);
});

test("how many teams a squads scene shows", () => {
  assert.deepEqual(
    [1, 8, 9, 16, 17, 30].map(teamsPerScene),
    [1, 1, 2, 2, 3, 3],
  );
});

test("without the history: no bidding war and no bid count, the rest as before", () => {
  const scenes = videoScenes(highlights(auctionOf(4), null));
  assert.ok(!scenes.some((s) => s.kind === "war"));
  const numbers = scenes.find((s) => s.kind === "numbers");
  assert.ok(numbers && numbers.kind === "numbers" && numbers.bids === null);
});

test("nothing to make before the first sale; a live auction is so far", () => {
  const empty = auctionOf(4, 0, "live");
  assert.deepEqual(videoScenes(highlights(empty, [])), []);
  const live = videoScenes(highlights(auctionOf(4, 2, "live"), WAR));
  const intro = live[0];
  assert.ok(intro.kind === "intro" && intro.done === false);
});

test("the moment a time falls in, the length and the file's name", () => {
  const scenes = videoScenes(highlights(auctionOf(3), WAR));
  assert.equal(sceneAt(scenes, 0)?.index, 0);
  assert.equal(sceneAt(scenes, SCENE_MS.intro)?.index, 1);
  assert.equal(sceneAt(scenes, SCENE_MS.intro - 1)?.at, SCENE_MS.intro - 1);
  assert.equal(
    sceneAt(scenes, videoMs(scenes) + 5000)?.index,
    scenes.length - 1,
  );
  assert.equal(sceneAt([], 0), null);
  assert.equal(lengthWords(45_000), "45 seconds");
  assert.equal(lengthWords(70_400), "1 min 10 s");
  assert.equal(lengthWords(60_000), "1 min");
  assert.equal(
    videoFileName("YUVA BOX CRICKET LEAGUE - Season 17"),
    "yuva-box-cricket-league-season-17-highlights.mp4",
  );
  assert.equal(videoFileName("नीलामी"), "auction-highlights.mp4");
});
