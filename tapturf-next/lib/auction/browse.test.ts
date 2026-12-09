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
  BROWSE_FILTERS,
  LISTED_COPY,
  auctionsEmpty,
  cardAction,
  cardFacts,
  cardWhen,
  dayOf,
  filterCounts,
  listedLine,
  matchesSearch,
  readAuctionBrowse,
  readAuctionListed,
  searchAuctions,
  searchKey,
  soldShare,
  toAuctionBrowse,
  toCard,
  type AuctionBrowse,
  type BrowseAuction,
} from "./browse";
import { HOST_COPY, hostOf, hostWords, type AuctionHost } from "./host";
import { BANNED_COPY } from "../seo/defaults";

// Wed 9 Dec 2026, 6:00 pm in India.
const NOW = Date.UTC(2026, 11, 9, 12, 30);
const CODE = (n: number) => `a${String(n).padStart(11, "0")}`;
const card = (over: Partial<BrowseAuction> = {}): BrowseAuction => ({ code: CODE(1), name: "Sunday Premier League", status: "live", paused: false, teams: 6, players: 42, sold: 12, at: null, updated: NOW - 60_000, logo: 0, host: null, ...over });
const ASHA: AuctionHost = { username: "asha_rao", name: "Asha Rao", photo: "https://example.com/a.jpg", verified: true, medal: null, medals: 0 };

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
  assert.deepEqual(Object.keys(toCard({ ...card(), secret: "s", user_id: "u", owner: "Ravi" })!).sort(), ["at", "code", "host", "logo", "name", "paused", "players", "sold", "status", "teams", "updated"]);
});

test("who organises it: the database's shape and the route's own, through the same checks", () => {
  // As public.auction_browse answers it.
  assert.deepEqual(toCard({ ...card(), host: { u: "asha_rao", name: " Asha\nRao ", photo: "https://example.com/a.jpg", verified: true, m: null, n: 0 } })!.host, ASHA);
  // As GET /api/auction/browse hands it on, read again in the browser.
  assert.deepEqual(toCard(card({ host: ASHA }))!.host, ASHA);
  assert.deepEqual(readAuctionBrowse({ at: NOW, live: [card({ host: ASHA })], soon: [], done: [] })!.live[0].host, ASHA);
  // Nobody is named on a guess: no username that can be a profile, no name, a refusal, anything else.
  for (const bad of [null, undefined, "Asha", [], { r: "unavailable" }, { u: "Not A Username", name: "Asha" }, { u: "asha_rao", name: "  " }, { username: "asha_rao" }, { name: "Asha Rao" }]) {
    assert.equal(hostOf(bad), null, JSON.stringify(bad));
  }
  // A photo from nowhere we know is no photo; the person is still named. Nothing else of the row comes through.
  const h = hostOf({ u: "asha_rao", name: "Asha Rao", photo: "javascript:alert(1)", verified: "yes", id: "u1", email: "a@example.com", phone: "+91" })!;
  assert.deepEqual(h, { username: "asha_rao", name: "Asha Rao", photo: null, verified: false, medal: null, medals: 0 });
  assert.equal(hostWords(ASHA), "Organised by Asha Rao");
  // The organiser is named only where the database names one: the file says for whom.
  const sql = readFileSync(join(process.cwd(), "supabase/migrations/20270103_auctions_page.sql"), "utf8");
  const fn = sql.slice(sql.indexOf("create or replace function private.auction_host_of"), sql.indexOf("create or replace function public.auction_host("));
  assert.match(fn, /join public\.usernames n on n\.user_id = a\.user_id and n\.taggable/);
  assert.match(fn, /and private\.auction_is_listed\(a\.code\)/);
  assert.doesNotMatch(fn, /email|phone|'id'/);
});

test("search and filter: over the lists the page has, by auction or organiser", () => {
  assert.equal(searchKey("  Société  CUP! "), "societe cup");
  const lists: AuctionBrowse = {
    live: [card({ name: "Sunday Premier League", host: ASHA }), card({ code: CODE(2), name: "Office Box Cup" })],
    soon: [card({ code: CODE(3), status: "setup", name: "Winter League", at: "2026-12-13" })],
    done: [card({ code: CODE(4), status: "done", name: "Society Cup", host: { ...ASHA, username: "ravi_k", name: "Ravi Kulkarni" } })],
  };
  const codes = (b: AuctionBrowse) => [...b.live, ...b.soon, ...b.done].map((c) => c.code);
  // Nothing typed and nothing picked: everything, in its order.
  assert.deepEqual(searchAuctions(lists, "", "all"), lists);
  assert.deepEqual(searchAuctions(lists, "   ", "all"), lists);
  // By the auction's name, any case, every word somewhere.
  assert.deepEqual(codes(searchAuctions(lists, "LEAGUE", "all")), [CODE(1), CODE(3)]);
  assert.deepEqual(codes(searchAuctions(lists, "cup office", "all")), [CODE(2)]);
  assert.deepEqual(codes(searchAuctions(lists, "sun prem", "all")), [CODE(1)]);
  // By who organises it: the name, or the username with or without the @.
  assert.deepEqual(codes(searchAuctions(lists, "asha", "all")), [CODE(1)]);
  assert.deepEqual(codes(searchAuctions(lists, "@ravi_k", "all")), [CODE(4)]);
  assert.equal(matchesSearch(card(), "asha"), false, "an auction that names nobody is not found by a name");
  assert.deepEqual(codes(searchAuctions(lists, "zzz", "all")), []);
  // One list at a time, and the two together.
  assert.deepEqual(codes(searchAuctions(lists, "", "live")), [CODE(1), CODE(2)]);
  assert.deepEqual(codes(searchAuctions(lists, "", "soon")), [CODE(3)]);
  assert.deepEqual(codes(searchAuctions(lists, "cup", "done")), [CODE(4)]);
  assert.deepEqual(codes(searchAuctions(lists, "cup", "soon")), []);
  // The chips count what each would show for what is typed.
  assert.deepEqual(filterCounts(lists, ""), { all: 4, live: 2, soon: 1, done: 1 });
  assert.deepEqual(filterCounts(lists, "cup"), { all: 2, live: 1, soon: 0, done: 1 });
  assert.deepEqual([...BROWSE_FILTERS], ["all", "live", "soon", "done"]);
  assert.deepEqual(Object.keys(AUCTIONS_PAGE.filters), [...BROWSE_FILTERS]);
  // The bar: how far the selling has got, and none where it says nothing.
  assert.equal(soldShare(card({ players: 40, sold: 10 })), 25);
  assert.equal(soldShare(card({ status: "done", players: 3, sold: 3 })), 100);
  assert.equal(soldShare(card({ status: "setup", players: 40 })), null);
  assert.equal(soldShare(card({ players: 0, sold: 0 })), null);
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
  const said = [...flat(AUCTIONS_PAGE).filter((s) => !s.startsWith("/")), ...flat(LISTED_COPY), ...flat(HOST_COPY).filter((s) => !s.startsWith("/")), hostWords(ASHA), cardFacts(card()), cardWhen(card({ status: "done" }), NOW)!];
  for (const s of said) {
    assert.ok(!/book/i.test(s), s);
    assert.ok(!s.includes("!"), s);
    for (const re of BANNED_COPY) assert.ok(!re.test(s), `${re}: ${s}`);
  }
});
