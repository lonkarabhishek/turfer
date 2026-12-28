import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ASLEEP_AFTER_MS, AWAY_AFTER_MS, IDLE_PAUSED_LINE, PACE_CHECK_MS, POLL_MS, QUIET_AFTER_MS, idlePaused, paceOf, pollEvery } from "./quiet";
import { AUCTION_KEPT_S, type Auction, type FeedItem, type Lot } from "./types";
import { BANNED_COPY } from "../seo/defaults";

const NOW = 1_800_000_000_000;
const MIN = 60_000;
const lot = (over: Partial<Lot> = {}): Lot => ({ no: 3, player: 7, bid: null, team: null, endsAt: NOW + 20_000, leftMs: null, openedAt: NOW - 10_000, bids: 0, ...over });
type A = Pick<Auction, "status" | "paused" | "lot" | "nextAt" | "updated">;
const a = (over: Partial<A> = {}): A => ({ status: "live", paused: false, lot: null, nextAt: null, updated: NOW - 5_000, ...over });

test("a running auction is followed exactly as before", () => {
  assert.equal(paceOf(a(), NOW), "live");
  assert.equal(paceOf(a({ lot: lot() }), NOW), "live");
  assert.equal(paceOf(a({ updated: NOW - 9 * MIN }), NOW), "live");
  assert.deepEqual(POLL_MS.live, { joined: 12_000, alone: 3_000 });
  assert.equal(pollEvery("live", true), 12_000);
  assert.equal(pollEvery("live", false), 3_000);
});

test("a clock still counting keeps it live however long ago the last change was", () => {
  // A lot extended far ahead, or the gap before the next player.
  assert.equal(paceOf(a({ updated: NOW - 3 * 60 * MIN, lot: lot({ endsAt: NOW + 1_000 }) }), NOW), "live");
  assert.equal(paceOf(a({ updated: NOW - 20 * MIN, nextAt: NOW + 4_000 }), NOW), "live");
  // A clock that ran out, or one that is stopped, is no clock.
  assert.equal(paceOf(a({ updated: NOW - 20 * MIN, lot: lot({ endsAt: NOW - 1 }) }), NOW), "quiet");
  assert.equal(paceOf(a({ updated: NOW - 20 * MIN, nextAt: NOW - 1 }), NOW), "quiet");
  assert.equal(paceOf(a({ paused: true, updated: NOW - 20 * MIN, lot: lot({ endsAt: null, leftMs: 12_000 }) }), NOW), "quiet");
});

test("nothing against a clock is quiet: set up, paused, finished, or live and left alone", () => {
  assert.equal(paceOf(a({ status: "setup" }), NOW), "quiet");
  assert.equal(paceOf(a({ paused: true }), NOW), "quiet");
  assert.equal(paceOf(a({ status: "done" }), NOW), "quiet");
  assert.equal(paceOf(a({ updated: NOW - QUIET_AFTER_MS }), NOW), "quiet");
  assert.equal(paceOf(a({ updated: NOW - QUIET_AFTER_MS + 1 }), NOW), "live");
  assert.equal(paceOf(a({ updated: NOW - 59 * MIN }), NOW), "quiet");
});

test("no change for an hour is asleep, whatever the state", () => {
  for (const over of [{}, { status: "setup" as const }, { paused: true }, { status: "done" as const }, { lot: lot({ endsAt: NOW - 50 * MIN }) }]) {
    assert.equal(paceOf(a({ ...over, updated: NOW - ASLEEP_AFTER_MS }), NOW), "asleep");
    assert.equal(paceOf(a({ ...over, updated: NOW - 3 * 24 * 60 * MIN }), NOW), "asleep");
  }
  assert.equal(paceOf(a({ status: "setup", updated: NOW - ASLEEP_AFTER_MS + 1 }), NOW), "quiet");
});

test("a change wakes it: the same auction with a new last change is live again", () => {
  const asleep = a({ updated: NOW - 5 * 60 * MIN });
  assert.equal(paceOf(asleep, NOW), "asleep");
  assert.equal(paceOf({ ...asleep, updated: NOW - 1_000 }, NOW), "live");
  // A device whose clock runs behind the server's (updated ahead of now) is never asleep for it.
  assert.equal(paceOf(a({ updated: NOW + 30_000 }), NOW), "live");
});

test("each pace asks less often than the one before, and never faster than live", () => {
  for (const k of ["joined", "alone"] as const) {
    assert.ok(POLL_MS.live[k] < POLL_MS.quiet[k] && POLL_MS.quiet[k] < POLL_MS.asleep[k], k);
  }
  for (const p of ["live", "quiet", "asleep"] as const) assert.ok(POLL_MS[p].alone <= POLL_MS[p].joined, `${p}: without the channel a page asks at least as often`);
  // Without the channel a page learns only by asking: never more than a minute behind, 10 s when something may start any moment.
  assert.ok(POLL_MS.quiet.alone <= 10_000 && POLL_MS.asleep.alone <= 60_000);
  // A forgotten tab on a finished auction: 288 asks a day in place of 7,200.
  assert.equal(Math.round((24 * 60 * MIN) / POLL_MS.asleep.joined), 288);
  assert.equal(Math.round((24 * 60 * MIN) / POLL_MS.live.joined), 7200);
  assert.ok(PACE_CHECK_MS <= MIN && AWAY_AFTER_MS >= MIN);
});

test("asleep is the hour after which the database pauses a live auction", () => {
  const sql = readFileSync(join(process.cwd(), "supabase/migrations/20270102_auction_idle.sql"), "utf8");
  const m = /create or replace function private\.auction_idle_minutes\(\)[\s\S]*?select (\d+);/.exec(sql);
  assert.ok(m, "the migration says how many minutes");
  assert.equal(Number(m![1]) * MIN, ASLEEP_AFTER_MS);
});

const feed = (at: number): FeedItem => ({ id: 1, at, k: "bid", lot: 1, player: 1, team: 1, amount: 2000, who: "owner" });

test("the desk says why only when the view shows it: paused an hour or more after the last thing on the feed", () => {
  const base = { status: "live" as const, paused: true, updated: NOW };
  assert.equal(idlePaused({ ...base, feed: [feed(NOW - 61 * MIN)] }), true);
  assert.equal(idlePaused({ ...base, feed: [feed(NOW - 61 * MIN), feed(NOW - 3 * 60 * MIN)] }), true);
  assert.equal(idlePaused({ ...base, feed: [feed(NOW - ASLEEP_AFTER_MS)] }), true);
  // The organiser's own pause in the middle of bidding.
  assert.equal(idlePaused({ ...base, feed: [feed(NOW - 20_000), feed(NOW - 3 * 60 * MIN)] }), false);
  assert.equal(idlePaused({ ...base, feed: [feed(NOW - 59 * MIN)] }), false);
  // Nothing on the feed yet: not said.
  assert.equal(idlePaused({ ...base, feed: [] }), false);
  // Resumed, set up, finished: never.
  assert.equal(idlePaused({ ...base, paused: false, feed: [feed(NOW - 61 * MIN)] }), false);
  assert.equal(idlePaused({ ...base, status: "setup", feed: [feed(NOW - 61 * MIN)] }), false);
  assert.equal(idlePaused({ ...base, status: "done", feed: [feed(NOW - 61 * MIN)] }), false);
});

test("its line is one plain line", () => {
  assert.equal(IDLE_PAUSED_LINE, "Paused after an hour with no activity. Resume when ready.");
  assert.ok(IDLE_PAUSED_LINE.length <= 60);
  assert.ok(!/book|!/i.test(IDLE_PAUSED_LINE));
  for (const re of BANNED_COPY) assert.ok(!re.test(IDLE_PAUSED_LINE), String(re));
});

/* The shared copy on the server (lib/auction/server.ts getAuction): how long it is kept, and what clears it. */
const serverSrc = readFileSync(join(process.cwd(), "lib/auction/server.ts"), "utf8");
/** One function's text, from its name to the next function in the file. */
const fnBody = (name: string): string => {
  const at = serverSrc.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `${name} is in lib/auction/server.ts`);
  const rest = serverSrc.slice(at + 1);
  const end = rest.search(/\n(?:export )?(?:async )?function /);
  return end < 0 ? rest : rest.slice(0, end);
};

test("the server keeps an auction's shared copy 15 to 30 seconds", () => {
  assert.ok(AUCTION_KEPT_S >= 15 && AUCTION_KEPT_S <= 30, String(AUCTION_KEPT_S));
  assert.match(fnBody("getAuction"), /revalidate: AUCTION_KEPT_S,/);
});

test("every change followers can see clears that copy at once, so a longer-kept copy never hides a bid", () => {
  // The database functions that move an auction's rev, and the server function each is called from.
  const clears: Record<string, string> = { auction_act: "actAuction", auction_team_tag: "actAuction", auction_team_owner_plays: "actAuction", auction_bid: "bidAuction", auction_settle: "settleAuction", auction_pause_keep: "keepPaused" };
  for (const [rpc, fn] of Object.entries(clears)) {
    const body = fnBody(fn);
    assert.ok(body.includes(`"${rpc}"`), `${fn} calls ${rpc}`);
    assert.match(body, /\b(?:answer|moved)\(code, /, `${fn} clears the copy`);
  }
  assert.match(fnBody("answer"), /told: moved\(code, rev\)/);
  assert.match(fnBody("moved"), /purgeAuction\(code\)/);
  // Public or Private is not part of the rev: it clears the copy itself.
  assert.match(fnBody("setAuctionListed"), /revalidateTag\(`auction:\$\{code\}`/);
  // Followers see nothing new from these (a new auction, a registration still waiting, another desk, an alert): the rev stays.
  const unseen = ["auction_create", "auction_register_as", "auction_register", "auction_claim", "auction_follow"];
  // Reads that go through the write client.
  const reads = ["auction_manage_get", "auction_listed_get", "auction_owner_tags_manage", "auction_owner_plays", "auction_pause_state"];
  const known = new Set([...Object.keys(clears), "auction_listed_set", ...unseen, ...reads]);
  const called = [...serverSrc.matchAll(/liveWriteClient\(\)\s*\.rpc\(\s*"([a-z_]+)"/g)].map((m) => m[1]);
  assert.ok(called.length >= known.size);
  // A new write has to be put in one of the lists above: does it clear the copy, or change nothing followers see?
  for (const rpc of called) assert.ok(known.has(rpc), `${rpc} is not accounted for`);
});
