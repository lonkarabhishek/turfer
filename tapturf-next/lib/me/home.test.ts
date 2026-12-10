import { test } from "node:test";
import assert from "node:assert/strict";
import * as homeModule from "./home";
import {
  FRESH_MS,
  NEXT_FIRST,
  NEXT_GAMES_MAX,
  NEXT_MAX,
  NEXT_NONE,
  REQUESTS_HREF,
  auctionAction,
  auctionDay,
  auctionHolds,
  auctionHref,
  contactedLine,
  countdown,
  homeCounts,
  moneyText,
  nextItems,
  nextMore,
  orderAuctions,
  playerAs,
  playerLine,
  roleChips,
  statusWord,
  toMeHome,
  tournamentOver,
  waitingLine,
  type MeHome,
  type MyAuction,
  type NextGame,
} from "./home";

// What is on for one person (lib/me/home.ts): the parse of public.me_home's answer (its PGlite check,
// scripts/sql-tests/me_home.check.mjs, pins the answer itself), the order of "Next for you", and every word.

// Sun 6 Dec 2026, 3:00 pm in India.
const NOW = Date.parse("2026-12-06T09:30:00Z");
const MIN = 60_000;
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();
const photoOf = (t: { cover_image: string | null; images: string[] }) => t.cover_image ?? t.images[0] ?? null;
const cityLabel = (id: string) => id[0].toUpperCase() + id.slice(1);
const T1 = "10000000-0000-4000-8000-000000000001";
const T2 = "10000000-0000-4000-8000-000000000002";

const auctionRow = (o: Record<string, unknown> = {}) => ({
  code: "uo0bwr629fis", name: "Sunday Cup", status: "setup", paused: false, at: "2026-12-13T18:30", unit: "points", tournament: null,
  created_at: iso(3 * 86_400_000), updated_at: iso(60 * MIN), organiser: true, teams: 3, players: 17, sold: 0, waiting: 2, player: null, ...o,
});
const PLAYER = { name: "Asha R", role: "all", status: "sold", price: 3000, retained: false, team: "Royals", team_short: "ROY", team_color: "#e11d48" };
const RAW = {
  r: "ok",
  auctions: [
    auctionRow({ code: "aaaaaaaaaaa2", name: "Night League", status: "live", at: null, unit: "rupees", organiser: false, waiting: 5, player: PLAYER, updated_at: iso(2 * MIN) }),
    auctionRow(),
    auctionRow({ code: "aaaaaaaaaaa3", name: "Old Cup", status: "done", organiser: false, player: { ...PLAYER, status: "unsold", team: "Royals", price: 9 }, updated_at: iso(86_400_000) }),
    auctionRow({ code: "aaaaaaaaaaa4", name: "Ancient Cup", status: "done", updated_at: iso(10 * 86_400_000) }),
  ],
  contacted: [
    { id: T1, name: "Kings Turf Arena", slug: "kings-turf-arena", area: "Gangapur Road", city: "nashik", cover_image: "https://example.test/c.jpg", images: ["https://example.test/a.jpg"], last_at: iso(26 * 60 * MIN), last_kind: "whatsapp", taps: 2, call: 1, whatsapp: 1 },
    { id: T2, name: "Greenfield", slug: null, area: null, city: "pune", cover_image: null, images: [], last_at: iso(5 * MIN), last_kind: "call", taps: 1, call: 1, whatsapp: 0 },
  ],
  live: [{ code: "l00000000001", tool: "cricket", status: "live", updated_at: iso(MIN), sport: null, team_a: "Titans", team_b: "Royals", title: "" }],
  tagged: [
    { code: "l00000000001", tool: null, status: "live", updated_at: iso(MIN), sport: null, team_a: "Titans", team_b: "Royals", title: "" },
    { code: "l00000000004", tool: null, status: "live", updated_at: iso(3 * MIN), sport: "badminton", team_a: "Asha", team_b: "Ishaan", title: "" },
    { code: "l00000000005", tool: null, status: "done", updated_at: iso(20 * 60 * MIN), sport: null, team_a: "Kings", team_b: "Strikers", title: "Sunday Smash" },
  ],
  tournaments: [{ code: "t00000000002", name: "Sunday Smash League", format: "league", updated_at: iso(30 * MIN), fixtures: 6, played: 1, live_now: 0 }],
};
const read = (raw: unknown) => toMeHome(raw, photoOf, cityLabel);
const HOME = read(RAW) as MeHome;
const A = (code: string) => HOME.auctions.find((a) => a.code === code) as MyAuction;

test("the answer is read into what the home and the Me tab show", () => {
  assert.ok(HOME);
  assert.deepEqual(HOME.auctions.map((a) => a.code), ["aaaaaaaaaaa2", "uo0bwr629fis", "aaaaaaaaaaa3", "aaaaaaaaaaa4"]);
  const run = A("uo0bwr629fis");
  assert.deepEqual([run.organiser, run.at, run.waiting, run.player, run.unit, run.teams, run.players], [true, "2026-12-13T18:30", 2, null, "points", 3, 17]);
  const play = A("aaaaaaaaaaa2");
  assert.deepEqual([play.organiser, play.waiting, play.unit], [false, 0, "rupees"], "who waits is the organiser's alone, whatever was sent");
  assert.deepEqual(play.player, { name: "Asha R", role: "all", status: "sold", price: 3000, retained: false, team: "Royals", teamShort: "ROY", teamColor: "#e11d48" });
  assert.deepEqual(A("aaaaaaaaaaa3").player, { name: "Asha R", role: "all", status: "unsold", price: null, retained: false, team: null, teamShort: null, teamColor: null }, "a team and a price only for a sold player");
  assert.deepEqual(HOME.contacted, [
    { id: T1, slug: "kings-turf-arena", name: "Kings Turf Arena", place: "Gangapur Road, Nashik", photo: "https://example.test/c.jpg", lastAt: NOW - 26 * 60 * MIN, lastKind: "whatsapp", taps: 2 },
    { id: T2, slug: null, name: "Greenfield", place: "Pune", photo: null, lastAt: NOW - 5 * MIN, lastKind: "call", taps: 1 },
  ]);
  assert.deepEqual(HOME.live.map((l) => [l.code, l.tool, l.status]), [["l00000000001", "cricket", "live"]]);
  assert.deepEqual(HOME.tagged.map((l) => [l.code, l.tool, l.status]), [["l00000000004", "board", "live"], ["l00000000005", "cricket", "done"]], "a match they score and are tagged in is said once, as theirs; a tagged board is known by its sport");
  assert.deepEqual(HOME.tournaments, [{ code: "t00000000002", name: "Sunday Smash League", format: "league", updatedAt: NOW - 30 * MIN, fixtures: 6, played: 1, liveNow: 0 }]);
});

test("anything that is not an answer is nothing, and a bad row is left out", () => {
  for (const bad of [null, undefined, "x", [], {}, { r: "unavailable" }, { r: "bad" }]) assert.equal(read(bad), null);
  assert.deepEqual(read({ r: "ok" }), { auctions: [], contacted: [], live: [], tagged: [], tournaments: [] });
  const odd = read({
    r: "ok",
    auctions: [auctionRow({ code: "BAD" }), auctionRow({ status: "removed" }), auctionRow({ organiser: false, player: null }), auctionRow({ at: "2026-02-31", name: "  A\nname " }), auctionRow(), null],
    contacted: [{ id: "nope", name: "X", last_at: iso(0) }, { id: T1, name: "", last_at: iso(0) }, { id: T1, name: "Ok", last_at: "never" }, { id: T1, name: "Ok", last_at: iso(0), city: "Not A Slug", cover_image: "javascript:alert(1)", images: ["ftp://x", 4], last_kind: "smoke", taps: -3 }],
    live: [{ code: "short", updated_at: iso(0) }, { code: "l00000000001", updated_at: "x" }],
    tagged: "no",
    tournaments: [{ code: "t00000000002", name: "", updated_at: iso(0), fixtures: 2, played: 9, live_now: 9 }],
  }) as MeHome;
  assert.deepEqual(odd.auctions.map((a) => [a.code, a.name, a.at]), [["uo0bwr629fis", "A name", null]], "a bad code, one taken down, one that is neither theirs nor has them in it, and a second row of the same auction are not rows; a day that is no day is no day");
  assert.deepEqual(odd.contacted, [{ id: T1, slug: null, name: "Ok", place: "", photo: null, lastAt: NOW, lastKind: "whatsapp", taps: 1 }]);
  assert.deepEqual([odd.live, odd.tagged], [[], []]);
  assert.deepEqual(odd.tournaments.map((t) => [t.name, t.played, t.liveNow]), [["Tournament", 2, 2]]);
});

test("one auction's words", () => {
  const run = A("uo0bwr629fis");
  const play = A("aaaaaaaaaaa2");
  const old = A("aaaaaaaaaaa3");
  assert.deepEqual(roleChips(run), ["You run this"]);
  assert.deepEqual(roleChips(play), ["You're a player"]);
  assert.deepEqual(roleChips({ ...run, player: play.player }), ["You run this", "You're a player"]);
  assert.deepEqual([statusWord(run), statusWord(play), statusWord({ ...play, paused: true }), statusWord(old)], ["Not started", "Live", "Live, paused", "Finished"]);
  assert.equal(auctionDay(run, NOW), "Sun 13 Dec, 6:30 pm");
  assert.equal(auctionDay({ ...run, at: "2026-12-06" }, NOW), "Today");
  assert.equal(auctionDay({ ...run, at: "2026-12-05T10:00" }, NOW), null, "a day that has passed is not said");
  assert.equal(auctionDay({ ...run, status: "live" }, NOW), null, "nor once it is live");
  assert.equal(auctionDay({ ...run, at: null }, NOW), null);
  assert.equal(playerLine(run), null);
  assert.equal(playerLine(play), "Sold to Royals for ₹3,000");
  assert.equal(playerLine({ ...play, unit: "points" }), "Sold to Royals for 3,000 points");
  assert.equal(playerLine({ ...play, player: { ...play.player!, retained: true } }), "Pre-selected by Royals");
  assert.equal(playerLine({ ...play, player: { ...play.player!, price: null, team: null } }), "Sold to a team");
  assert.equal(playerLine(old), "Unsold");
  assert.equal(playerLine({ ...old, status: "live" }), "Unsold so far");
  const waitingPlayer = { ...play.player!, status: "upcoming" as const, team: null, price: null };
  assert.equal(playerLine({ ...play, player: waitingPlayer }), "Still to come up");
  assert.equal(playerLine({ ...run, organiser: false, player: waitingPlayer }), "You're on the players list");
  assert.equal(playerLine({ ...old, player: waitingPlayer }), "Was not put up");
  assert.equal(playerAs(play), "As Asha R · All-rounder");
  assert.equal(playerAs({ ...play, player: { ...play.player!, role: null } }), "As Asha R");
  assert.equal(auctionHolds(run), "3 teams · 17 players");
  assert.equal(auctionHolds({ ...run, teams: 1, players: 1, sold: 1 }), "1 team · 1 player · 1 sold");
  assert.equal(waitingLine(run), "2 registrations waiting for your yes");
  assert.equal(waitingLine({ ...run, waiting: 1 }), "1 registration waiting for your yes");
  assert.equal(waitingLine({ ...run, status: "done" }), null);
  assert.equal(waitingLine(play), null);
  assert.deepEqual([auctionHref(run), auctionHref(play), auctionHref({ ...run, status: "done" })], ["/auction/uo0bwr629fis/manage", "/auction/aaaaaaaaaaa2", "/auction/uo0bwr629fis"], "the desk for its organiser while it is not finished, its page for anyone else");
  assert.deepEqual([auctionAction(run), auctionAction({ ...run, status: "live" }), auctionAction(play), auctionAction({ ...play, status: "setup" }), auctionAction(old)], ["Set it up", "Open the desk", "Watch it live", "Open the auction", "See the squads"]);
  assert.equal(moneyText(1, "points"), "1 point");
  assert.deepEqual(orderAuctions(HOME.auctions, NOW).map((a) => a.code), ["aaaaaaaaaaa2", "uo0bwr629fis", "aaaaaaaaaaa3", "aaaaaaaaaaa4"], "live, then still to start, then finished, newest first");
  const soon = { ...run, code: "bbbbbbbbbbb1", at: "2026-12-08" };
  const noDay = { ...run, code: "bbbbbbbbbbb2", at: null, updatedAt: NOW };
  assert.deepEqual(orderAuctions([noDay, run, soon], NOW).map((a) => a.code), ["bbbbbbbbbbb1", "uo0bwr629fis", "bbbbbbbbbbb2"], "of those still to start, the nearest day first and one with no day last");
});

test("turfs contacted: the button tapped last and when, never that anyone spoke", () => {
  assert.equal(contactedLine(HOME.contacted[0], NOW), "WhatsApp · yesterday");
  assert.equal(contactedLine(HOME.contacted[1], NOW), "Call · 5 min ago");
});

test("next for you: live first, then who waits on them, then what has a time, then what is open", () => {
  const game: NextGame = { href: "/game/x", title: "Football · Kings Turf", line: "Today · 7:00 PM · Gangapur Road", kickoff: NOW + 4 * 60 * MIN };
  const items = nextItems(HOME, game, NOW);
  assert.deepEqual(
    items.map((i) => [i.rank, i.kind, i.eyebrow, i.title]),
    [
      [0, "live", "Live now · You're scoring", "Titans vs Royals"],
      [0, "auction", "Live now · Auction", "Night League"],
      [0, "live", "Live now · You're in this match", "Asha vs Ishaan"],
      [2, "game", "Next game · in 4 h", "Football · Kings Turf"],
      [2, "auction", "Your auction · Sun 13 Dec, 6:30 pm", "Sunday Cup"],
      [3, "tournament", "Your tournament", "Sunday Smash League"],
    ],
    "nothing that is over: the finished scorecard and both finished auctions are not in it",
  );
  assert.equal(items.length, NEXT_MAX);
  assert.deepEqual(items.map((i) => i.live), [true, true, true, false, false, false]);
  assert.deepEqual(items.map((i) => i.href), ["/live/l00000000001", "/auction/aaaaaaaaaaa2", "/live/l00000000004", "/game/x", "/auction/uo0bwr629fis/manage", "/tournament/t00000000002"]);
  assert.deepEqual(items.map((i) => i.line), ["Cricket · Updated 1 min ago", "Sold to Royals for ₹3,000", "Badminton · Updated 3 min ago", "Today · 7:00 PM · Gangapur Road", "2 registrations waiting for your yes", "1 of 6 matches played"]);
  assert.equal(new Set(items.map((i) => i.key)).size, items.length, "each has its own key");

  // Only finished things: nothing is next, however fresh.
  const quiet: MeHome = { ...HOME, live: [], tournaments: [], auctions: HOME.auctions.filter((a) => a.status === "done"), tagged: HOME.tagged.filter((t) => t.status === "done") };
  assert.deepEqual(nextItems(quiet, null, NOW), [], "a scorecard finished 20 hours ago and an auction that ended yesterday are results, not what is next");
  assert.ok(FRESH_MS === 3 * 86_400_000);

  // A game that has started is on now; a tournament with a match on is live; an auction with no day is open.
  const on = nextItems({ ...HOME, live: [], tagged: [], auctions: [{ ...A("uo0bwr629fis"), at: null, waiting: 0 }], tournaments: [{ ...HOME.tournaments[0], liveNow: 2 }] }, { ...game, kickoff: NOW - MIN }, NOW);
  assert.deepEqual(on.map((i) => [i.rank, i.eyebrow, i.line]), [
    [0, "On now · Your game", "Today · 7:00 PM · Gangapur Road"],
    [0, "Live now · Your tournament", "2 matches on now · 1 of 6 matches played"],
    [3, "Your auction · Not started", "3 teams · 17 players"],
  ]);
  assert.deepEqual(nextItems(null, null, NOW), [], "nothing known, nothing said");
  assert.deepEqual(nextItems(null, game, NOW).map((i) => [i.kind, i.key]), [["game", "game"]], "before the read is in the next game still shows");
  // A player in an auction still to start, with and without a day.
  const asPlayer = { ...A("uo0bwr629fis"), organiser: false, waiting: 0, player: { ...A("aaaaaaaaaaa2").player!, status: "upcoming" as const, team: null, price: null } };
  assert.deepEqual(nextItems({ ...HOME, live: [], tagged: [], tournaments: [], auctions: [asPlayer, { ...asPlayer, code: "ccccccccccc1", at: null }] }, null, NOW).map((i) => [i.eyebrow, i.line, i.href]), [
    ["Auction · Sun 13 Dec, 6:30 pm", "You're on the players list", "/auction/uo0bwr629fis"],
    ["Auction · Not started", "You're on the players list", "/auction/ccccccccccc1"],
  ]);
});

test("a tournament that is over is not next (the site owner, 10 Dec 2026: \"our tournament is ended but i still see it\")", () => {
  const T = HOME.tournaments[0];
  const only = (t: typeof T) => nextItems({ ...HOME, live: [], tagged: [], auctions: [], tournaments: [t] }, null, NOW);
  assert.deepEqual(only({ ...T, fixtures: 9, played: 9, liveNow: 0 }), [], "every match played and none on: over, so not in the list");
  assert.deepEqual(only({ ...T, fixtures: 9, played: 8, liveNow: 0 }).map((i) => [i.eyebrow, i.line]), [["Your tournament", "8 of 9 matches played"]], "one match left: still on");
  assert.deepEqual(only({ ...T, fixtures: 9, played: 8, liveNow: 1 }).map((i) => [i.rank, i.eyebrow]), [[0, "Live now · Your tournament"]]);
  assert.deepEqual(only({ ...T, fixtures: 0, played: 0, liveNow: 0 }).map((i) => [i.eyebrow, i.line]), [["Your tournament", null]], "one with no matches yet is being set up, not over");
  assert.deepEqual([tournamentOver({ fixtures: 9, played: 9, liveNow: 0 }), tournamentOver({ fixtures: 9, played: 9, liveNow: 1 }), tournamentOver({ fixtures: 0, played: 0, liveNow: 0 }), tournamentOver({ fixtures: 3, played: 2, liveNow: 0 })], [true, false, false, false]);
  assert.deepEqual(homeCounts({ ...HOME, tournaments: [{ ...T, fixtures: 9, played: 9 }] }).tournaments, 0, "nor counted as one of theirs that is on");
});

test("their own games and join requests in the one list", () => {
  const g = (n: number, mins: number): NextGame => ({ href: `/game/g${n}`, title: `Game ${n}`, line: `Line ${n}`, kickoff: NOW + mins * MIN });
  const bare: MeHome = { ...HOME, live: [], tagged: [], auctions: [], tournaments: [] };
  // Given in any order; said soonest first; one that has started is on now and the soonest still to start is "Next game".
  const items = nextItems(bare, [g(3, 3 * 24 * 60), g(1, -10), g(2, 90), g(4, 5 * 24 * 60), g(5, 9 * 24 * 60)], NOW, { incoming: 2, sent: 1 });
  assert.deepEqual(items.map((i) => [i.rank, i.kind, i.eyebrow, i.title, i.line, i.href]), [
    [0, "game", "On now · Your game", "Game 1", "Line 1", "/game/g1"],
    [1, "request", "Waiting on you", "2 players asked to join", "Say yes or no in Requests", REQUESTS_HREF],
    [2, "game", "Next game · in 1 h", "Game 2", "Line 2", "/game/g2"],
    [2, "game", "Your game · in 3 days", "Game 3", "Line 3", "/game/g3"],
    [2, "game", "Your game · in 5 days", "Game 4", "Line 4", "/game/g4"],
    [3, "request", "Your join request", "Asked to join 1 game", "Waiting for the host's yes", REQUESTS_HREF],
  ]);
  assert.equal(items.filter((i) => i.kind === "game").length, NEXT_GAMES_MAX, "four of their games at most: the fifth is on the Me tab");
  assert.equal(new Set(items.map((i) => i.key)).size, items.length);
  assert.deepEqual(nextItems(bare, [], NOW, { incoming: 1, sent: 3 }).map((i) => i.title), ["1 player asked to join", "Asked to join 3 games"]);
  assert.deepEqual(nextItems(bare, null, NOW, { incoming: 0, sent: 0 }), []);
  assert.deepEqual(nextItems(bare, null, NOW, { incoming: -2, sent: Number.NaN }), [], "a count that is no count is none");
  assert.deepEqual(nextItems(null, null, NOW, { incoming: 1, sent: 0 }).map((i) => i.kind), ["request"], "requests show before the other read is in");
  assert.equal(REQUESTS_HREF, "/dashboard?tab=requests");
  assert.ok(NEXT_FIRST < NEXT_MAX);
  assert.deepEqual([nextMore(1), nextMore(3)], ["Show 1 more", "Show 3 more"]);
  assert.deepEqual(NEXT_NONE, { title: "Nothing coming up", line: "Find a game" });
});

test("countdown and the home's counts", () => {
  assert.deepEqual([countdown(NOW + 30_000, NOW), countdown(NOW + 40 * MIN, NOW), countdown(NOW + 3 * 60 * MIN, NOW), countdown(NOW + 30 * 60 * MIN, NOW), countdown(NOW + 4 * 24 * 60 * MIN, NOW)], ["in 1 min", "in 40 min", "in 3 h", "in 1 day", "in 4 days"]);
  assert.deepEqual(homeCounts(HOME), { auctions: 2, live: 2, tournaments: 1 });
  assert.deepEqual(homeCounts(null), { auctions: 0, live: 0, tournaments: 0 });
});

test("no word here says book, customers or a made-up hurry", () => {
  const said: string[] = [];
  for (const v of Object.values(homeModule)) if (typeof v === "string") said.push(v);
  for (const a of HOME.auctions) said.push(...roleChips(a), statusWord(a), playerLine(a) ?? "", playerAs(a) ?? "", auctionHolds(a), waitingLine(a) ?? "", auctionAction(a));
  for (const i of nextItems(HOME, { href: "/g", title: "Game", line: "Line", kickoff: NOW + MIN }, NOW)) said.push(i.eyebrow, i.title, i.line ?? "");
  for (const i of nextItems(null, null, NOW, { incoming: 3, sent: 2 })) said.push(i.eyebrow, i.title, i.line ?? "");
  said.push(nextMore(2), NEXT_NONE.title, NEXT_NONE.line);
  for (const t of HOME.contacted) said.push(contactedLine(t, NOW));
  for (const s of said) {
    assert.doesNotMatch(s, /book/i, s);
    assert.doesNotMatch(s, /customer|hurry|only \d+ left|—|–/i, s);
  }
});

test("a team's tagged owner: the row, the words and what is next", () => {
  const OWNER = { team: "Strikers", team_short: "STR", team_color: "#0ea5e9", purse: 10000, left: 1000, squad: 5 };
  const h = read({
    r: "ok",
    auctions: [
      auctionRow({ code: "bbbbbbbbbbb1", name: "Owners Cup", status: "live", unit: "rupees", at: null, organiser: false, waiting: 4, player: null, owner: OWNER, updated_at: iso(MIN) }),
      auctionRow({ code: "bbbbbbbbbbb2", name: "Next Cup", status: "setup", organiser: false, player: null, owner: { ...OWNER, left: 10000, squad: 0 } }),
      auctionRow({ code: "bbbbbbbbbbb3", name: "No Role", organiser: false, player: null, owner: { team: "" } }),
      auctionRow({ code: "bbbbbbbbbbb4", name: "Both", status: "done", organiser: false, player: PLAYER, owner: { team: "Royals", purse: -5, left: "x", squad: 2.5 }, updated_at: iso(60 * MIN) }),
    ],
  }) as MeHome;
  const B = (code: string) => h.auctions.find((a) => a.code === code) as MyAuction;
  assert.deepEqual(h.auctions.map((a) => a.code), ["bbbbbbbbbbb1", "bbbbbbbbbbb2", "bbbbbbbbbbb4"], "an owner's auction is theirs to see; one with no role at all is left out");
  const live = B("bbbbbbbbbbb1");
  assert.deepEqual(live.owner, { team: "Strikers", teamShort: "STR", teamColor: "#0ea5e9", purse: 10000, left: 1000, squad: 5 });
  assert.equal(live.waiting, 0, "who waits is the organiser's alone");
  assert.deepEqual(B("bbbbbbbbbbb4").owner, { team: "Royals", teamShort: null, teamColor: null, purse: 0, left: 0, squad: 2 }, "odd numbers read as none or are made whole");
  assert.equal(A("uo0bwr629fis").owner, null, "an answer with no owner key is no owner");

  assert.deepEqual(roleChips(live), ["You own a team"]);
  assert.deepEqual(roleChips(B("bbbbbbbbbbb4")), ["You own a team", "You're a player"]);
  assert.equal(homeModule.ownerLine(live), "You own Strikers · ₹1,000 left · 5 players");
  assert.equal(homeModule.ownerLine(B("bbbbbbbbbbb2")), "You own Strikers · Purse 10,000 points", "before it starts: the purse");
  assert.equal(homeModule.ownerLine({ ...live, owner: { ...live.owner!, squad: 1 } }), "You own Strikers · ₹1,000 left · 1 player");
  assert.equal(homeModule.ownerLine(A("uo0bwr629fis")), null);
  assert.doesNotMatch(homeModule.OWNER_BID_NOTE, /book/i);

  const next = nextItems(h, null, NOW);
  assert.deepEqual(next.map((n) => [n.key, n.eyebrow, n.line, n.href]), [
    ["auction:bbbbbbbbbbb1", "Live now · Auction", "You own Strikers · ₹1,000 left · 5 players", "/auction/bbbbbbbbbbb1"],
    ["auction:bbbbbbbbbbb2", "Auction · Sun 13 Dec, 6:30 pm", "You own Strikers · Purse 10,000 points", "/auction/bbbbbbbbbbb2"],
  ], "an owner goes to the auction's page, never the desk; the finished one is not next");
});
