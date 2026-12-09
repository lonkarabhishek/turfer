import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  AUCTIONS_PAGE,
  AUCTIONS_PATH,
  AUCTION_BROWSE_FRESH_S,
  AUCTION_BROWSE_MAX,
  AUCTION_BROWSE_POLL_MS,
  AUCTION_BROWSE_STALE_S,
  AUCTION_LISTED_BY_DEFAULT,
  LISTED_COPY,
  auctionsEmpty,
  cardAction,
  cardFacts,
  cardWhen,
  dayOf,
  listedLine,
  readAuctionBrowse,
  readAuctionListed,
  toAuctionBrowse,
  toCard,
  type BrowseAuction,
} from "./browse";
import { BANNED_COPY } from "../seo/defaults";

// Wed 9 Dec 2026, 6:00 pm in India.
const NOW = Date.UTC(2026, 11, 9, 12, 30);
const CODE = (n: number) => `a${String(n).padStart(11, "0")}`;
const card = (over: Partial<BrowseAuction> = {}): BrowseAuction => ({ code: CODE(1), name: "Sunday Premier League", status: "live", paused: false, teams: 6, players: 42, sold: 12, at: null, updated: NOW - 60_000, logo: 0, ...over });

test("a card is read back without trusting it", () => {
  assert.deepEqual(toCard(card()), card());
  assert.equal(toCard(null), null);
  assert.equal(toCard({ ...card(), code: "BAD" }), null);
  assert.equal(toCard({ ...card(), name: "   " }), null);
  assert.equal(toCard({ ...card(), status: "removed" }), null);
  assert.equal(toCard({ ...card(), updated: "now" }), null);
  // Control characters go, a long name is cut, counts are held to the auction's own limits.
  assert.equal(toCard({ ...card(), name: "A\nB" })!.name, "A B");
  assert.equal(toCard({ ...card(), name: "x".repeat(200) })!.name.length, 60);
  assert.deepEqual([toCard({ ...card(), teams: 99, players: 9999, sold: 9999 })!].map((c) => [c.teams, c.players, c.sold]), [[16, 500, 500]]);
  assert.equal(toCard({ ...card(), players: 10, sold: 40 })!.sold, 10);
  assert.equal(toCard({ ...card(), teams: -1, logo: "x" })!.teams, 0);
  // Paused is only said of one being run; a day that is no day is none.
  assert.equal(toCard({ ...card(), status: "done", paused: true })!.paused, false);
  assert.equal(toCard({ ...card(), at: "2026-02-31" })!.at, null);
  assert.equal(toCard({ ...card(), at: "2026-12-13T18:30" })!.at, "2026-12-13T18:30");
  // Nothing else comes through, whatever the row carries.
  assert.deepEqual(Object.keys(toCard({ ...card(), secret: "s", user_id: "u", owner: "Ravi" })!).sort(), ["at", "code", "logo", "name", "paused", "players", "sold", "status", "teams", "updated"]);
});

test("the database's answer: three lists, each auction on the list its status says, once", () => {
  assert.equal(toAuctionBrowse(null), null);
  assert.equal(toAuctionBrowse({ r: "unavailable" }), null);
  const b = toAuctionBrowse({
    r: "ok",
    live: [card(), card(), card({ code: CODE(2), status: "done" }), "junk"],
    soon: [card({ code: CODE(3), status: "setup", at: "2026-12-13" }), card({ code: CODE(4) })],
    done: [card({ code: CODE(5), status: "done" })],
  })!;
  assert.deepEqual(b.live.map((c) => c.code), [CODE(1)]);
  assert.deepEqual(b.soon.map((c) => c.code), [CODE(3)]);
  assert.deepEqual(b.done.map((c) => c.code), [CODE(5)]);
  assert.deepEqual(toAuctionBrowse({ r: "ok" }), { live: [], soon: [], done: [] });
  const many = Array.from({ length: 40 }, (_, i) => card({ code: CODE(100 + i) }));
  assert.equal(toAuctionBrowse({ r: "ok", live: many })!.live.length, AUCTION_BROWSE_MAX);
});

test("the route's body as the browser reads it", () => {
  assert.equal(readAuctionBrowse(null), null);
  assert.equal(readAuctionBrowse({ live: [], soon: [], done: [] }), null);
  assert.equal(readAuctionBrowse({ at: NOW, live: [], soon: [] }), null);
  const r = readAuctionBrowse({ at: NOW, live: [card()], soon: [], done: [card({ code: CODE(2), status: "done" }), { code: "x" }] })!;
  assert.equal(r.at, NOW);
  assert.deepEqual([r.live.length, r.soon.length, r.done.length], [1, 0, 1]);
  assert.equal(auctionsEmpty(r), false);
  assert.equal(auctionsEmpty({ live: [], soon: [], done: [] }), true);
});

test("what a card says", () => {
  assert.equal(cardFacts(card()), "6 teams · 42 players · 12 sold");
  assert.equal(cardFacts(card({ sold: 0 })), "6 teams · 42 players");
  assert.equal(cardFacts(card({ status: "setup", sold: 0 })), "6 teams · 42 players");
  assert.equal(cardFacts(card({ status: "done", sold: 0 })), "6 teams · 42 players · 0 sold");
  assert.equal(cardFacts(card({ teams: 1, players: 1, sold: 1 })), "1 team · 1 player · 1 sold");
  // Being run: the pill says it, so no line. Coming up: its day. Over: when.
  assert.equal(cardWhen(card(), NOW), null);
  assert.equal(cardWhen(card({ status: "setup", at: "2026-12-13T18:30" }), NOW), "Auction day: Sun 13 Dec, 6:30 pm");
  assert.equal(cardWhen(card({ status: "setup", at: "2026-12-09" }), NOW), "Auction day: Today");
  assert.equal(cardWhen(card({ status: "setup", at: "2026-12-10T07:00" }), NOW), "Auction day: Tomorrow, 7 am");
  assert.equal(cardWhen(card({ status: "setup", at: "2026-12-08" }), NOW), null);
  assert.equal(cardWhen(card({ status: "setup", at: null }), NOW), null);
  assert.equal(cardWhen(card({ status: "done", updated: NOW - 3_600_000 }), NOW), "Finished today");
  assert.equal(cardWhen(card({ status: "done", updated: NOW - 24 * 3_600_000 }), NOW), "Finished yesterday");
  assert.equal(cardWhen(card({ status: "done", updated: Date.UTC(2026, 11, 1, 8, 0) }), NOW), "Finished Tue 1 Dec");
  // India's day, not UTC's: 11:30 pm on 8 Dec in India is still 8 Dec.
  assert.equal(dayOf(Date.UTC(2026, 11, 8, 18, 0), NOW), "yesterday");
  assert.equal(dayOf(Date.UTC(2026, 11, 8, 18, 31), NOW), "today");
  assert.equal(cardAction(card()), AUCTIONS_PAGE.watch);
  assert.equal(cardAction(card({ status: "done" })), AUCTIONS_PAGE.squads);
  assert.equal(cardAction(card({ status: "setup" })), AUCTIONS_PAGE.open);
});

test("public or private: what the desk is told and what it says", () => {
  assert.equal(AUCTION_LISTED_BY_DEFAULT, true);
  assert.deepEqual(readAuctionListed({ listed: true, chosen: false }), { listed: true, chosen: false });
  assert.deepEqual(readAuctionListed({ r: "ok", listed: false, chosen: true }), { listed: false, chosen: true });
  assert.equal(readAuctionListed({ listed: "yes" }), null);
  assert.equal(readAuctionListed(null), null);
  assert.equal(listedLine({ listed: true, chosen: false }), LISTED_COPY.publicLine);
  assert.equal(listedLine({ listed: true, chosen: true }), LISTED_COPY.publicLine);
  assert.equal(listedLine({ listed: false, chosen: true }), LISTED_COPY.privateLine);
  // From before the page, nothing chosen: said plainly, with how to list it.
  assert.equal(listedLine({ listed: false, chosen: false }), LISTED_COPY.oldLine);
  assert.match(LISTED_COPY.oldLine, /Pick Public to list it/);
  assert.match(LISTED_COPY.createNote, /will be public on TapTurf's Auctions page/);
  assert.match(LISTED_COPY.createNote, /Private on its Share tab/);
  assert.match(LISTED_COPY.registerLine, /anyone can find it on TapTurf's Auctions page and see its players/);
});

test("the timers and caps are the migration's and the Live page's", () => {
  assert.equal(AUCTIONS_PATH, "/auctions");
  assert.deepEqual([AUCTION_BROWSE_FRESH_S, AUCTION_BROWSE_STALE_S, AUCTION_BROWSE_POLL_MS], [30, 60, 60_000]);
  const sql = readFileSync(join(process.cwd(), "supabase/migrations/20270103_auctions_page.sql"), "utf8");
  assert.equal((sql.match(/limit 24\)/g) ?? []).length, 3);
  assert.equal(AUCTION_BROWSE_MAX, 24);
  assert.match(sql, /interval '14 days'/);
  assert.match(AUCTIONS_PAGE.doneSub, /14 days/);
});

test("the words keep the house rules", () => {
  const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === "string" ? [v] : v && typeof v === "object" ? flat(v) : []));
  const said = [...flat(AUCTIONS_PAGE).filter((s) => !s.startsWith("/")), ...flat(LISTED_COPY), cardFacts(card()), cardWhen(card({ status: "done" }), NOW)!];
  for (const s of said) {
    assert.ok(!/book/i.test(s), s);
    assert.ok(!s.includes("!"), s);
    for (const re of BANNED_COPY) assert.ok(!re.test(s), `${re}: ${s}`);
  }
});
