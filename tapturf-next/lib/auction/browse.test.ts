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
  AUCTIONS_SHOWN_STEP,
  BROWSE_FILTERS,
  BROWSE_SORTS,
  LISTED_COPY,
  auctionsEmpty,
  cardAction,
  cardDates,
  cardFacts,
  cardWhen,
  dayOf,
  dayYearOf,
  filterCounts,
  listedLine,
  matchesSearch,
  readAuctionBrowse,
  readAuctionListed,
  searchAuctions,
  searchKey,
  soldShare,
  sortAuctions,
  timeOf,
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
const card = (over: Partial<BrowseAuction> = {}): BrowseAuction => ({
  code: CODE(1),
  name: "Sunday Premier League",
  status: "live",
  paused: false,
  teams: 6,
  players: 42,
  sold: 12,
  at: null,
  created: NOW - 5 * 86_400_000,
  updated: NOW - 60_000,
  logo: 0,
  host: null,
  ...over,
});
const ASHA: AuctionHost = {
  username: "asha_rao",
  name: "Asha Rao",
  photo: "https://example.com/a.jpg",
  verified: true,
  medal: null,
  medals: 0,
};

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
  assert.deepEqual(
    [toCard({ ...card(), teams: 99, players: 9999, sold: 9999 })!].map((c) => [
      c.teams,
      c.players,
      c.sold,
    ]),
    [[16, 500, 500]],
  );
  assert.equal(toCard({ ...card(), players: 10, sold: 40 })!.sold, 10);
  assert.equal(toCard({ ...card(), teams: -1, logo: "x" })!.teams, 0);
  // Paused is only said of one being run; a day that is no day is none.
  assert.equal(
    toCard({ ...card(), status: "done", paused: true })!.paused,
    false,
  );
  assert.equal(toCard({ ...card(), at: "2026-02-31" })!.at, null);
  assert.equal(
    toCard({ ...card(), at: "2026-12-13T18:30" })!.at,
    "2026-12-13T18:30",
  );
  // Nothing else comes through, whatever the row carries.
  assert.deepEqual(
    Object.keys(
      toCard({ ...card(), secret: "s", user_id: "u", owner: "Ravi" })!,
    ).sort(),
    [
      "at",
      "code",
      "created",
      "host",
      "logo",
      "name",
      "paused",
      "players",
      "sold",
      "status",
      "teams",
      "updated",
    ],
  );
  // When it was set up: a whole number of ms, or not said.
  assert.equal(toCard(card({ created: NOW }))!.created, NOW);
  for (const bad of [undefined, null, "2026-12-09", -1, 1.5])
    assert.equal(
      toCard({ ...card(), created: bad })!.created,
      null,
      String(bad),
    );
});

test("who organises it: the database's shape and the route's own, through the same checks", () => {
  // As public.auction_browse answers it.
  assert.deepEqual(
    toCard({
      ...card(),
      host: {
        u: "asha_rao",
        name: " Asha\nRao ",
        photo: "https://example.com/a.jpg",
        verified: true,
        m: null,
        n: 0,
      },
    })!.host,
    ASHA,
  );
  // As GET /api/auction/browse hands it on, read again in the browser.
  assert.deepEqual(toCard(card({ host: ASHA }))!.host, ASHA);
  assert.deepEqual(
    readAuctionBrowse({ at: NOW, list: [card({ host: ASHA })] })!.list[0].host,
    ASHA,
  );
  // Nobody is named on a guess: no username that can be a profile, no name, a refusal, anything else.
  for (const bad of [
    null,
    undefined,
    "Asha",
    [],
    { r: "unavailable" },
    { u: "Not A Username", name: "Asha" },
    { u: "asha_rao", name: "  " },
    { username: "asha_rao" },
    { name: "Asha Rao" },
  ]) {
    assert.equal(hostOf(bad), null, JSON.stringify(bad));
  }
  // A photo from nowhere we know is no photo; the person is still named. Nothing else of the row comes through.
  const h = hostOf({
    u: "asha_rao",
    name: "Asha Rao",
    photo: "javascript:alert(1)",
    verified: "yes",
    id: "u1",
    email: "a@example.com",
    phone: "+91",
  })!;
  assert.deepEqual(h, {
    username: "asha_rao",
    name: "Asha Rao",
    photo: null,
    verified: false,
    medal: null,
    medals: 0,
  });
  assert.equal(hostWords(ASHA), "Organised by Asha Rao");
  // The organiser is named only where the database names one: the file says for whom.
  const sql = readFileSync(
    join(process.cwd(), "supabase/migrations/20270103_auctions_page.sql"),
    "utf8",
  );
  const fn = sql.slice(
    sql.indexOf("create or replace function private.auction_host_of"),
    sql.indexOf("create or replace function public.auction_host("),
  );
  assert.match(
    fn,
    /join public\.usernames n on n\.user_id = a\.user_id and n\.taggable/,
  );
  assert.match(fn, /and private\.auction_is_listed\(a\.code\)/);
  assert.doesNotMatch(fn, /email|phone|'id'/);
});

test("search, filter and sort: over the list the page has, by auction or organiser", () => {
  assert.equal(searchKey("  Société  CUP! "), "societe cup");
  const DAY = 86_400_000;
  const all: AuctionBrowse = {
    list: [
      card({
        name: "Sunday Premier League",
        host: ASHA,
        created: NOW - 1 * DAY,
        updated: NOW - 5 * 3_600_000,
      }),
      card({
        code: CODE(2),
        name: "Office Box Cup",
        created: NOW - 2 * DAY,
        updated: NOW - 60_000,
      }),
      card({
        code: CODE(3),
        status: "setup",
        name: "Winter League",
        at: "2026-12-13",
        created: NOW - 3 * DAY,
        updated: NOW - 2 * DAY,
      }),
      card({
        code: CODE(4),
        status: "done",
        name: "Society Cup",
        host: { ...ASHA, username: "ravi_k", name: "Ravi Kulkarni" },
        created: NOW - 40 * DAY,
        updated: NOW - 30 * DAY,
      }),
    ],
  };
  const codes = (l: BrowseAuction[]) => l.map((c) => c.code);
  // Nothing typed and nothing picked: everything, the one set up last first.
  assert.deepEqual(searchAuctions(all, "", "all"), all.list);
  assert.deepEqual(searchAuctions(all, "   ", "all"), all.list);
  // By the auction's name, any case, every word somewhere.
  assert.deepEqual(codes(searchAuctions(all, "LEAGUE", "all")), [
    CODE(1),
    CODE(3),
  ]);
  assert.deepEqual(codes(searchAuctions(all, "cup office", "all")), [CODE(2)]);
  assert.deepEqual(codes(searchAuctions(all, "sun prem", "all")), [CODE(1)]);
  // By who organises it: the name, or the username with or without the @.
  assert.deepEqual(codes(searchAuctions(all, "asha", "all")), [CODE(1)]);
  assert.deepEqual(codes(searchAuctions(all, "@ravi_k", "all")), [CODE(4)]);
  assert.equal(
    matchesSearch(card(), "asha"),
    false,
    "an auction that names nobody is not found by a name",
  );
  assert.deepEqual(codes(searchAuctions(all, "zzz", "all")), []);
  // One status at a time, whatever its age, and the two together.
  assert.deepEqual(codes(searchAuctions(all, "", "live")), [CODE(1), CODE(2)]);
  assert.deepEqual(codes(searchAuctions(all, "", "setup")), [CODE(3)]);
  assert.deepEqual(
    codes(searchAuctions(all, "", "done")),
    [CODE(4)],
    "finished a month ago is still listed",
  );
  assert.deepEqual(codes(searchAuctions(all, "cup", "done")), [CODE(4)]);
  assert.deepEqual(codes(searchAuctions(all, "cup", "setup")), []);
  // The chips count what each would show for what is typed.
  assert.deepEqual(filterCounts(all, ""), {
    all: 4,
    live: 2,
    setup: 1,
    done: 1,
  });
  assert.deepEqual(filterCounts(all, "cup"), {
    all: 2,
    live: 1,
    setup: 0,
    done: 1,
  });
  assert.deepEqual([...BROWSE_FILTERS], ["all", "live", "setup", "done"]);
  assert.deepEqual(Object.keys(AUCTIONS_PAGE.filters), [...BROWSE_FILTERS]);
  // Sorted by when it was set up first; by its last change when asked.
  assert.deepEqual([...BROWSE_SORTS], ["new", "updated"]);
  assert.deepEqual(Object.keys(AUCTIONS_PAGE.sorts), [...BROWSE_SORTS]);
  const mixed = [all.list[3], all.list[1], all.list[0], all.list[2]];
  assert.deepEqual(codes(sortAuctions(mixed, "new")), [
    CODE(1),
    CODE(2),
    CODE(3),
    CODE(4),
  ]);
  assert.deepEqual(codes(sortAuctions(mixed, "updated")), [
    CODE(2),
    CODE(1),
    CODE(3),
    CODE(4),
  ]);
  assert.deepEqual(codes(searchAuctions(all, "", "live", "updated")), [
    CODE(2),
    CODE(1),
  ]);
  assert.deepEqual(
    mixed.map((c) => c.code),
    [CODE(4), CODE(2), CODE(1), CODE(3)],
    "the list handed in is not reordered in place",
  );
  // A card that does not say when it was set up (the database before the file) goes after those that do; equal times go by code.
  assert.deepEqual(
    codes(
      sortAuctions(
        [
          card({ code: CODE(9), created: null, updated: NOW }),
          all.list[3],
          card({ code: CODE(8), created: null, updated: NOW - 1 }),
        ],
        "new",
      ),
    ),
    [CODE(4), CODE(9), CODE(8)],
  );
  assert.deepEqual(
    codes(
      sortAuctions([card({ code: CODE(6) }), card({ code: CODE(5) })], "new"),
    ),
    [CODE(5), CODE(6)],
  );
  // The bar: how far the selling has got, and none where it says nothing.
  assert.equal(soldShare(card({ players: 40, sold: 10 })), 25);
  assert.equal(soldShare(card({ status: "done", players: 3, sold: 3 })), 100);
  assert.equal(soldShare(card({ status: "setup", players: 40 })), null);
  assert.equal(soldShare(card({ players: 0, sold: 0 })), null);
});

test("the database's answer: one list, each auction once, the one set up last first", () => {
  assert.equal(toAuctionBrowse(null), null);
  assert.equal(toAuctionBrowse({ r: "unavailable" }), null);
  assert.equal(
    toAuctionBrowse({ r: "ok" }),
    null,
    "an answer with no list is no answer",
  );
  const b = toAuctionBrowse({
    r: "ok",
    list: [
      card({ created: NOW - 9 }),
      card(),
      card({ code: CODE(2), status: "done", created: NOW }),
      "junk",
      card({ code: CODE(3), status: "setup", created: NOW - 1 }),
    ],
  })!;
  assert.deepEqual(
    b.list.map((c) => [c.code, c.status]),
    [
      [CODE(2), "done"],
      [CODE(3), "setup"],
      [CODE(1), "live"],
    ],
  );
  assert.deepEqual(toAuctionBrowse({ r: "ok", list: [] }), { list: [] });
  const many = Array.from({ length: 140 }, (_, i) =>
    card({ code: CODE(100 + i), created: NOW - i }),
  );
  const kept = toAuctionBrowse({ r: "ok", list: many })!.list;
  assert.deepEqual(
    [kept.length, kept[0].code, AUCTION_BROWSE_MAX],
    [100, CODE(100), 100],
  );
  // The database before 20270104 answers three lists and no day of setting up: read as one, never thrown away.
  const old = toAuctionBrowse({
    r: "ok",
    live: [card({ created: null })],
    soon: [
      card({ code: CODE(3), status: "setup", created: null, updated: NOW }),
    ],
    done: [
      card({
        code: CODE(5),
        status: "done",
        created: null,
        updated: NOW - 9 * 86_400_000,
      }),
    ],
  })!;
  assert.deepEqual(
    old.list.map((c) => c.code),
    [CODE(3), CODE(1), CODE(5)],
    "by their last change, with no day to go by",
  );
});

test("the route's body as the browser reads it", () => {
  assert.equal(readAuctionBrowse(null), null);
  assert.equal(readAuctionBrowse({ list: [] }), null);
  assert.equal(readAuctionBrowse({ at: NOW }), null);
  assert.equal(readAuctionBrowse({ at: NOW, live: [], soon: [] }), null);
  const r = readAuctionBrowse({
    at: NOW,
    list: [card(), card({ code: CODE(2), status: "done" }), { code: "x" }],
  })!;
  assert.equal(r.at, NOW);
  assert.equal(r.list.length, 2);
  assert.equal(auctionsEmpty(r), false);
  assert.equal(auctionsEmpty({ list: [] }), true);
  // A copy the CDN kept from before the deploy (three lists) is still read.
  assert.equal(
    readAuctionBrowse({ at: NOW, live: [card()], soon: [], done: [] })!.list
      .length,
    1,
  );
  assert.ok(
    AUCTIONS_SHOWN_STEP > 0 && AUCTIONS_SHOWN_STEP < AUCTION_BROWSE_MAX,
  );
});

test("what a card says", () => {
  assert.equal(cardFacts(card()), "6 teams · 42 players · 12 sold");
  assert.equal(cardFacts(card({ sold: 0 })), "6 teams · 42 players");
  assert.equal(
    cardFacts(card({ status: "setup", sold: 0 })),
    "6 teams · 42 players",
  );
  assert.equal(
    cardFacts(card({ status: "done", sold: 0 })),
    "6 teams · 42 players · 0 sold",
  );
  assert.equal(
    cardFacts(card({ teams: 1, players: 1, sold: 1 })),
    "1 team · 1 player · 1 sold",
  );
  // Being run: the pill says it, so no line. Coming up: its day. Over: when.
  assert.equal(cardWhen(card(), NOW), null);
  assert.equal(
    cardWhen(card({ status: "setup", at: "2026-12-13T18:30" }), NOW),
    "Auction day: Sun 13 Dec, 6:30 pm",
  );
  assert.equal(
    cardWhen(card({ status: "setup", at: "2026-12-09" }), NOW),
    "Auction day: Today",
  );
  assert.equal(
    cardWhen(card({ status: "setup", at: "2026-12-10T07:00" }), NOW),
    "Auction day: Tomorrow, 7 am",
  );
  assert.equal(
    cardWhen(card({ status: "setup", at: "2026-12-08" }), NOW),
    null,
  );
  assert.equal(cardWhen(card({ status: "setup", at: null }), NOW), null);
  assert.equal(
    cardWhen(card({ status: "done", updated: NOW - 3_600_000 }), NOW),
    "Finished today",
  );
  assert.equal(
    cardWhen(card({ status: "done", updated: NOW - 24 * 3_600_000 }), NOW),
    "Finished yesterday",
  );
  assert.equal(
    cardWhen(
      card({ status: "done", updated: Date.UTC(2026, 11, 1, 8, 0) }),
      NOW,
    ),
    "Finished Tue 1 Dec",
  );
  // India's day, not UTC's: 11:30 pm on 8 Dec in India is still 8 Dec.
  assert.equal(dayOf(Date.UTC(2026, 11, 8, 18, 0), NOW), "yesterday");
  assert.equal(dayOf(Date.UTC(2026, 11, 8, 18, 31), NOW), "today");
  // When it was set up and when it last changed, in India's day and time.
  assert.equal(timeOf(Date.UTC(2026, 11, 9, 20, 12)), "1:42 am");
  assert.equal(timeOf(Date.UTC(2026, 11, 9, 6, 35)), "12:05 pm");
  assert.equal(timeOf(Date.UTC(2026, 11, 9, 18, 30)), "12:00 am");
  assert.equal(dayYearOf(Date.UTC(2026, 11, 4, 8, 0), NOW), "Fri 4 Dec");
  assert.equal(dayYearOf(Date.UTC(2025, 11, 4, 8, 0), NOW), "Thu 4 Dec 2025");
  assert.deepEqual(
    cardDates(
      card({ created: Date.UTC(2026, 11, 4, 8, 0), updated: NOW - 3_600_000 }),
      NOW,
    ),
    { created: "Created Fri 4 Dec", updated: "Updated today, 5:00 pm" },
  );
  assert.deepEqual(
    cardDates(
      card({ created: NOW - 60_000, updated: Date.UTC(2026, 11, 8, 15, 40) }),
      NOW,
    ),
    { created: "Created today", updated: "Updated yesterday, 9:10 pm" },
  );
  assert.deepEqual(
    cardDates(
      card({ created: null, updated: Date.UTC(2026, 10, 30, 4, 0) }),
      NOW,
    ),
    { created: null, updated: "Updated Mon 30 Nov, 9:30 am" },
  );
  assert.equal(cardAction(card()), AUCTIONS_PAGE.watch);
  assert.equal(cardAction(card({ status: "done" })), AUCTIONS_PAGE.squads);
  assert.equal(cardAction(card({ status: "setup" })), AUCTIONS_PAGE.open);
});

test("public or private: what the desk is told and what it says", () => {
  assert.equal(AUCTION_LISTED_BY_DEFAULT, true);
  assert.deepEqual(readAuctionListed({ listed: true, chosen: false }), {
    listed: true,
    chosen: false,
  });
  assert.deepEqual(
    readAuctionListed({ r: "ok", listed: false, chosen: true }),
    { listed: false, chosen: true },
  );
  assert.equal(readAuctionListed({ listed: "yes" }), null);
  assert.equal(readAuctionListed(null), null);
  assert.equal(
    listedLine({ listed: true, chosen: false }),
    LISTED_COPY.publicLine,
  );
  assert.equal(
    listedLine({ listed: true, chosen: true }),
    LISTED_COPY.publicLine,
  );
  assert.equal(
    listedLine({ listed: false, chosen: true }),
    LISTED_COPY.privateLine,
  );
  // Not listed is private, whatever else: after 20270104 nothing is off the list but by its organiser's choice.
  assert.equal(
    listedLine({ listed: false, chosen: false }),
    LISTED_COPY.privateLine,
  );
  assert.equal(listedLine(null), LISTED_COPY.publicLine);
  assert.match(LISTED_COPY.publicLine, /when it was set up and last changed/);
  assert.match(
    LISTED_COPY.createNote,
    /will be public on TapTurf's Auctions page/,
  );
  assert.match(LISTED_COPY.createNote, /Private on its Share tab/);
  assert.match(
    LISTED_COPY.registerLine,
    /anyone can find it on TapTurf's Auctions page and see its players/,
  );
});

test("the timers and caps are the migration's and the Live page's", () => {
  assert.equal(AUCTIONS_PATH, "/auctions");
  assert.deepEqual(
    [AUCTION_BROWSE_FRESH_S, AUCTION_BROWSE_STALE_S, AUCTION_BROWSE_POLL_MS],
    [30, 60, 60_000],
  );
  const sql = readFileSync(
    join(process.cwd(), "supabase/migrations/20270104_auctions_all.sql"),
    "utf8",
  );
  const browse = sql.slice(
    sql.indexOf("create or replace function public.auction_browse"),
  );
  assert.match(browse, /order by a\.created_at desc, a\.code\n\s+limit 100\n/);
  assert.equal(AUCTION_BROWSE_MAX, 100);
  // Whatever its status, however old: no window of days, no three lists.
  assert.match(
    browse,
    /where a\.status in \('setup', 'live', 'done'\)\n\s+and a\.user_id is not null\n\s+and private\.auction_is_listed\(a\.code\)/,
  );
  assert.doesNotMatch(browse, /interval '|limit 24/);
  // Listed unless its organiser chose Private.
  assert.match(
    sql,
    /select coalesce\(\(select l\.listed from private\.auction_listed l where l\.code = a\.code\), true\)/,
  );
});

test("the words keep the house rules", () => {
  const flat = (o: object): string[] =>
    Object.values(o).flatMap((v) =>
      typeof v === "string" ? [v] : v && typeof v === "object" ? flat(v) : [],
    );
  const said = [
    ...flat(AUCTIONS_PAGE).filter((s) => !s.startsWith("/")),
    ...flat(LISTED_COPY),
    ...flat(HOST_COPY).filter((s) => !s.startsWith("/")),
    hostWords(ASHA),
    cardFacts(card()),
    cardWhen(card({ status: "done" }), NOW)!,
  ];
  for (const s of said) {
    assert.ok(!/book/i.test(s), s);
    assert.ok(!s.includes("!"), s);
    for (const re of BANNED_COPY) assert.ok(!re.test(s), `${re}: ${s}`);
  }
});

import { pausedToCheck, withFresh, type BrowseAuction as Card, type FreshState } from "./browse";

test("a resumed auction is checked against its own state", () => {
  const card = (
    code: string,
    status: Card["status"],
    paused: boolean,
    updated: number,
  ) =>
    ({
      code,
      name: code,
      status,
      paused,
      teams: 2,
      players: 10,
      sold: 0,
      at: null,
      created: 1,
      updated,
      logo: 0,
      host: null,
    }) as Card;
  const list = [
    card("aaaaaaaaaaaa", "live", true, 100),
    card("bbbbbbbbbbbb", "live", false, 200),
    card("cccccccccccc", "live", true, 300),
    card("dddddddddddd", "done", false, 50),
  ];
  assert.deepEqual(
    pausedToCheck(list),
    ["cccccccccccc", "aaaaaaaaaaaa"],
    "only live and paused, changed last first",
  );
  const many = Array.from({ length: 12 }, (_, i) =>
    card(`e${String(i).padStart(11, "0")}`, "live", true, i),
  );
  assert.equal(pausedToCheck(many).length, 8, "8 at most");
  const fresh = new Map<string, FreshState>([
    ["cccccccccccc", { status: "live" as const, paused: false, updated: 999 }],
    ["aaaaaaaaaaaa", "gone" as const],
  ]);
  const out = withFresh(list, fresh);
  assert.deepEqual(
    out.map((c) => [c.code, c.paused, c.updated]),
    [
      ["bbbbbbbbbbbb", false, 200],
      ["cccccccccccc", false, 999],
      ["dddddddddddd", false, 50],
    ],
    "resumed shows live; a gone one leaves the list",
  );
});
