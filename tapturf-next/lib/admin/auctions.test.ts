import { test } from "node:test";
import assert from "node:assert/strict";
import * as auctionsModule from "./auctions";
import {
  AUCTIONS_ID,
  AUCTIONS_TITLE,
  DEFAULT_WINDOW,
  NOT_SET_UP_TEXT,
  STATUSES,
  VIEW_KEYS,
  WINDOW_KEYS,
  auctionHref,
  auctionsFoldLine,
  changedLine,
  dayLine,
  dayRows,
  errorText,
  headline,
  holdsLine,
  itemChips,
  itemViewsLine,
  listLine,
  moneyText,
  ownLine,
  playerRows,
  playersHeadline,
  setupRows,
  startedLine,
  statusRows,
  statusText,
  toAuctions,
  tournamentHref,
  viewRows,
  viewsHeadline,
  windowLine,
} from "./auctions";
import { createAuctionReads } from "./auctions.server";
import type { AdminRpc } from "./outreach.server";

// The admin's Auctions fold: the parse of admin_auctions' answer (20261221_admin_auctions.sql; its PGlite check,
// scripts/sql-tests/admin_auctions.check.mjs, pins the answer's own numbers), every word, and the server read.

const ZERO = {
  auctions: 0, setup: 0, live: 0, done: 0, removed: 0, organisers: 0, own: 0, online: 0, registration: 0, for_tournament: 0, teams: 0,
  players: 0, by_organiser: 0, imported: 0, registered: 0, reg_waiting: 0, reg_turned_away: 0, tagged: 0, retained: 0,
  lots: 0, bids: 0, bids_owner: 0, sold: 0, unsold: 0,
  views: 0, visits: 0, views_home: 0, views_new: 0, views_watch: 0, views_register: 0, views_bid: 0, views_screen: 0, views_manage: 0, views_other: 0,
};
// The answer as the function gives it for three auctions (the shape the PGlite check pins).
const ALL = {
  ...ZERO, days: null, since: "2026-12-04",
  auctions: 3, setup: 2, done: 1, organisers: 3, own: 1, online: 1, registration: 2, for_tournament: 1, teams: 10,
  players: 25, by_organiser: 8, registered: 17, reg_waiting: 2, reg_turned_away: 5, tagged: 12, retained: 3,
  lots: 3, bids: 48, bids_owner: 11, sold: 3, unsold: 1,
  views: 179, visits: 85, views_home: 20, views_new: 13, views_watch: 61, views_register: 58, views_bid: 11, views_screen: 4, views_manage: 11, views_other: 1,
};
const ITEM = {
  code: "uo0bwr629fis", name: "Sunday Cup", status: "done", paused: false, created_at: "2026-12-05T03:44:00+00:00", updated_at: "2026-12-05T14:32:00+00:00",
  own: false, organiser: "Asha Rao", mode: "online", unit: "points", registration: true, tournament: "abcdefghijkl",
  teams: 5, players: 16, waiting: 2, sold: 3, unsold: 1, registered: 17, tagged: 12, spent: 4500, bids: 48, bids_owner: 11, views: 131, visits: 69,
};
const RAW = {
  today: "2026-12-06",
  windows: { d7: { ...ALL, days: 7, since: "2026-11-30" }, d30: { ...ALL, days: 30, since: "2026-11-07" }, all: ALL },
  list: [
    { ...ITEM, code: "zn2oxfnvrcu5", name: "Mine", status: "setup", created_at: "2026-12-04T10:00:00+00:00", updated_at: "2026-12-04T10:00:20+00:00", own: true, organiser: "Site Owner", mode: "room", unit: "rupees", registration: false, tournament: null, teams: 2, players: 0, waiting: 0, sold: 0, unsold: 0, registered: 0, tagged: 0, spent: 0, bids: 0, bids_owner: 0, views: 0, visits: 0 },
    ITEM,
  ],
  total: 3,
  list_max: 50,
};
const NOW = Date.parse("2026-12-06T06:00:00Z");

test("the fold's title and anchor, and the switch", () => {
  assert.equal(AUCTIONS_TITLE, "Auctions");
  assert.equal(AUCTIONS_ID, "auctions");
  assert.deepEqual([...WINDOW_KEYS], ["d7", "d30", "all"]);
  assert.equal(DEFAULT_WINDOW, "all", "auctions are new: all time first");
});

test("the answer is read into the fold's numbers", () => {
  const a = toAuctions(RAW);
  assert.ok(a);
  assert.equal(a.today, "2026-12-06");
  assert.equal(a.total, 3);
  assert.equal(a.listMax, 50);
  const w = a.windows.all;
  assert.deepEqual(
    [w.since, w.auctions, w.setup, w.live, w.done, w.removed, w.organisers, w.own, w.online, w.registration, w.forTournament, w.teams],
    ["2026-12-04", 3, 2, 0, 1, 0, 3, 1, 1, 2, 1, 10],
  );
  assert.deepEqual([w.players, w.byOrganiser, w.imported, w.registered, w.regWaiting, w.regTurnedAway, w.tagged, w.retained], [25, 8, 0, 17, 2, 5, 12, 3]);
  assert.deepEqual([w.lots, w.bids, w.bidsOwner, w.sold, w.unsold], [3, 48, 11, 3, 1]);
  assert.deepEqual([w.views, w.visits], [179, 85]);
  assert.deepEqual(w.viewsBy, { watch: 61, register: 58, home: 20, new: 13, bid: 11, screen: 4, manage: 11, other: 1 });
  assert.equal(VIEW_KEYS.reduce((n, k) => n + w.viewsBy[k], 0), w.views, "the views by page add up to the views");
  assert.deepEqual(a.list.map((i) => i.code), ["uo0bwr629fis", "zn2oxfnvrcu5"], "newest first, whatever order was sent");
  const [one, mine] = a.list;
  assert.deepEqual(
    { ...one, createdAt: null, updatedAt: null },
    {
      code: "uo0bwr629fis", name: "Sunday Cup", status: "done", paused: false, createdAt: null, updatedAt: null, own: false, organiser: "Asha Rao", online: true, unit: "points",
      registration: true, tournament: "abcdefghijkl", teams: 5, players: 16, waiting: 2, sold: 3, unsold: 1, registered: 17, tagged: 12, spent: 4500, bids: 48, bidsOwner: 11, views: 131, visits: 69,
    },
  );
  assert.equal(one.createdAt, Date.parse("2026-12-05T03:44:00Z"));
  assert.deepEqual([mine.own, mine.online, mine.unit, mine.registration, mine.tournament], [true, false, "rupees", false, null]);
});

test("anything that is not an answer is nothing, and a part is never more than its whole", () => {
  for (const bad of [null, undefined, "x", 3, [], {}, { windows: null }, { error: "forbidden" }, { error: "forbidden", windows: {} }]) assert.equal(toAuctions(bad), null);
  const odd = toAuctions({
    today: "not a day",
    windows: { all: { auctions: 2, setup: 5, organisers: 9, own: 9, players: 3, registered: 10, reg_waiting: 99, tagged: 99, bids: 4, bids_owner: 9, views: 5, visits: 50, views_watch: 8, since: "2026-13-45", lots: -4, sold: "7", unsold: 1.9 } },
    list: [ITEM, ITEM, { ...ITEM, code: "BAD" }, { ...ITEM, code: "aaaaaaaaaaaa", status: "sideways" }, { ...ITEM, code: "bbbbbbbbbbbb", name: "  A\nname\twith   gaps ", organiser: 42, tournament: "nope", unit: "gold", bids: 2, bids_owner: 9, views: 3, visits: 8, created_at: "never" }, null, "x"],
    total: 1,
  });
  assert.ok(odd);
  assert.equal(odd.today, null);
  const w = odd.windows.all;
  assert.deepEqual([w.auctions, w.setup, w.organisers, w.own], [5, 5, 5, 5], "the states are the floor of the whole; no part passes it");
  assert.deepEqual([w.players, w.registered, w.regWaiting, w.tagged], [10, 10, 10, 10]);
  assert.deepEqual([w.bids, w.bidsOwner, w.views, w.visits, w.since, w.lots, w.sold, w.unsold], [4, 4, 8, 8, null, 0, 0, 1]);
  assert.deepEqual(odd.windows.d7.auctions, 0, "a window that was not sent is all zero");
  assert.deepEqual(odd.list.map((i) => i.code), ["uo0bwr629fis", "bbbbbbbbbbbb"], "a row twice is once; a bad code or state is no row");
  const b = odd.list[1];
  assert.deepEqual([b.name, b.organiser, b.tournament, b.unit, b.bidsOwner, b.visits, b.createdAt], ["A name with gaps", null, null, "points", 2, 3, null]);
  assert.equal(odd.total, 2, "the total is never under the rows shown");
  assert.equal(odd.listMax, 50);
});

test("the words", () => {
  const a = toAuctions(RAW)!;
  const w = a.windows.all;
  assert.equal(windowLine(w, a.today), "Since 4 Dec, the first auction");
  assert.equal(windowLine(a.windows.d30, a.today), "7 Nov to 6 Dec, India days");
  assert.equal(windowLine(a.windows.d7, null), "From 30 Nov");
  assert.equal(headline(w), "3 auctions started · 3 organisers");
  assert.equal(ownLine(w), "1 of them is your own.");
  assert.equal(ownLine({ ...w, own: 0 }), null);
  assert.equal(ownLine({ ...w, own: 3 }), "All of them are your own.");
  assert.equal(ownLine({ ...w, auctions: 1, own: 1 }), "It is your own.");
  assert.equal(ownLine({ ...w, own: 2 }), "2 of them are your own.");
  assert.equal(headline({ ...w, auctions: 1, organisers: 1 }), "1 auction started · 1 organiser");
  assert.equal(headline({ ...w, auctions: 0 }), "No auction has been started yet");
  assert.equal(headline({ ...a.windows.d7, auctions: 0 }), "No auction was started in these days");
  assert.deepEqual(statusRows(w).map((r) => [r.label, r.n]), [["Being set up", 2], ["Live", 0], ["Finished", 1], ["Taken down", 0]]);
  assert.equal(statusRows(w).reduce((n, r) => n + r.n, 0), w.auctions);
  assert.deepEqual(setupRows(w).map((r) => r.n), [1, 2, 1, 10]);
  assert.equal(playersHeadline(w), "25 players added");
  assert.equal(playersHeadline({ ...w, players: 0 }), "No player was added");
  const players = playerRows(w);
  assert.deepEqual(players.map((r) => [r.key, r.n]), [["registered", 17], ["organiser", 8], ["imported", 0], ["tagged", 12], ["retained", 3]]);
  assert.equal(players[0].note, "2 still waiting for the organiser, 5 turned away.");
  assert.equal(playerRows({ ...w, regWaiting: 0, regTurnedAway: 0 })[0].note, undefined);
  const day = dayRows(w);
  assert.deepEqual(day.map((r) => [r.label, r.n]), [["Players put up", 3], ["Bids", 48], ["Sold", 3], ["Unsold", 1]]);
  assert.equal(day[1].note, "11 from team owners' phones, 37 recorded at the desk.");
  assert.equal(dayRows({ ...w, bids: 0, bidsOwner: 0 })[1].note, undefined);
  assert.equal(viewsHeadline(w), "179 views · 85 arrivals from outside");
  assert.equal(viewsHeadline({ ...w, views: 0, visits: 0 }), "No auction page was opened");
  assert.deepEqual(viewRows(w).map((r) => r.key), [...VIEW_KEYS]);
  assert.deepEqual(viewRows({ ...w, viewsBy: { ...w.viewsBy, other: 0 } }).map((r) => r.key), VIEW_KEYS.filter((k) => k !== "other"), "no row for anything else when there is none");
  assert.equal(auctionsFoldLine(a), "3 auctions so far: 2 being set up, 1 finished · 25 players · 48 bids · 179 views");
  assert.equal(auctionsFoldLine({ ...a, windows: { ...a.windows, all: { ...w, auctions: 0 } } }), "No auction has been started yet");
});

test("one auction's lines", () => {
  const a = toAuctions(RAW)!;
  const [one, mine] = a.list;
  assert.equal(listLine(a), "The newest 2 of 3, newest first");
  assert.equal(listLine({ ...a, total: 2 }), "2 auctions, newest first");
  assert.equal(statusText(one), "Finished");
  assert.equal(statusText({ ...one, status: "live", paused: true }), "Live, paused");
  assert.equal(statusText({ ...one, status: "live" }), "Live");
  assert.equal(startedLine(one, NOW), "Started 5 Dec, 9:14 am by Asha Rao", "India time");
  assert.equal(startedLine(mine, NOW), "Started 4 Dec, 3:30 pm by you", "the site owner's own");
  assert.equal(startedLine({ ...one, organiser: null }, NOW), "Started 5 Dec, 9:14 am");
  assert.equal(startedLine({ ...one, createdAt: null, organiser: null }, NOW), "Started");
  assert.equal(changedLine(one, NOW), "Last change 5 Dec, 8:02 pm");
  assert.equal(changedLine(mine, NOW), null, "not when it never changed after it was made");
  assert.equal(holdsLine(one), "5 teams · 16 players · 2 waiting for a yes · 17 registered themselves · 12 tagged");
  assert.equal(holdsLine(mine), "2 teams · 0 players");
  assert.equal(dayLine(one), "48 bids (11 from phones) · 3 sold for 4,500 points · 1 unsold");
  assert.equal(dayLine(mine), null);
  assert.equal(dayLine({ ...one, bidsOwner: 0, unsold: 0, unit: "rupees" }), "48 bids · 3 sold for ₹4,500");
  assert.equal(moneyText(1, "points"), "1 point");
  assert.equal(itemViewsLine(one), "131 views · 69 arrivals from outside");
  assert.equal(itemViewsLine(mine), "No views yet");
  assert.deepEqual(itemChips(one), ["Bids from phones", "Registration open", "For a tournament"]);
  assert.deepEqual(itemChips(mine), ["Run from the room"]);
  assert.equal(auctionHref(one), "/auction/uo0bwr629fis");
  assert.equal(tournamentHref(one), "/tournament/abcdefghijkl");
  assert.equal(tournamentHref(mine), null);
  assert.deepEqual([...STATUSES], ["setup", "live", "done", "removed"]);
});

test("no word here says book, customers or a made-up hurry", () => {
  const a = toAuctions(RAW)!;
  const said: string[] = [];
  for (const v of Object.values(auctionsModule)) if (typeof v === "string") said.push(v);
  for (const k of WINDOW_KEYS) {
    const w = a.windows[k];
    said.push(windowLine(w, a.today), headline(w), ownLine(w) ?? "", playersHeadline(w), viewsHeadline(w));
    for (const r of [...statusRows(w), ...setupRows(w), ...playerRows(w), ...dayRows(w), ...viewRows(w)]) said.push(r.label, r.note ?? "");
  }
  for (const i of a.list) said.push(startedLine(i, NOW), changedLine(i, NOW) ?? "", holdsLine(i), dayLine(i) ?? "", itemViewsLine(i), ...itemChips(i), statusText(i));
  said.push(auctionsFoldLine(a), listLine(a), errorText("not_set_up"), errorText("forbidden"), errorText("unavailable"));
  for (const s of said) {
    assert.doesNotMatch(s, /book/i, s);
    assert.doesNotMatch(s, /customer|hurry|only \d+ left|—|–/i, s);
  }
  assert.equal(errorText("not_set_up"), NOT_SET_UP_TEXT);
});

test("the server read: the answer, forbidden, not there yet (asked again after a minute), a failure", async () => {
  let calls = 0;
  const rpcOf = (answer: Awaited<ReturnType<AdminRpc>> | Error): AdminRpc => async (fn, args) => {
    calls++;
    assert.equal(fn, "admin_auctions");
    assert.deepEqual(args, {});
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const reads = createAuctionReads(60_000);
  const good = await reads.numbers(rpcOf({ data: RAW, error: null }), 1000);
  assert.equal(good.status, 200);
  assert.equal(good.headers.get("Cache-Control"), "private, no-store");
  const body = (await good.json()) as { ok: boolean; auctions: { total: number } };
  assert.deepEqual([body.ok, body.auctions.total], [true, 3]);

  const forbidden = await reads.numbers(rpcOf({ data: { error: "forbidden" }, error: null }), 1000);
  assert.deepEqual([forbidden.status, await forbidden.json()], [403, { ok: false, error: "forbidden" }]);

  const failed = await reads.numbers(rpcOf({ data: null, error: { code: "57014" } }), 1000);
  assert.deepEqual([failed.status, await failed.json()], [503, { ok: false, error: "unavailable" }]);
  const threw = await reads.numbers(rpcOf(new Error("network")), 1000);
  assert.equal(threw.status, 503);
  const odd = await reads.numbers(rpcOf({ data: "what", error: null }), 1000);
  assert.deepEqual([odd.status, await odd.json()], [502, { ok: false, error: "unavailable" }]);

  // Before the migration: a plain 200, and the database is left alone for a minute.
  calls = 0;
  const missing = await reads.numbers(rpcOf({ data: null, error: { code: "PGRST202" } }), 2000);
  assert.deepEqual([missing.status, await missing.json(), calls], [200, { ok: false, error: "not_set_up" }, 1]);
  const again = await reads.numbers(rpcOf({ data: RAW, error: null }), 2000 + 59_000);
  assert.deepEqual([(await again.json()) as unknown, calls], [{ ok: false, error: "not_set_up" }, 1], "not asked again inside the minute");
  const later = await reads.numbers(rpcOf({ data: RAW, error: null }), 2000 + 61_000);
  assert.deepEqual([((await later.json()) as { ok: boolean }).ok, calls], [true, 2], "asked again after it");
});
