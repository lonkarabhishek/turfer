import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { mintAuctionCode, verifyAuctionCode } from "./codes";
import { cleanText, junkName, opData, readBid, readCreate, readImage, readOp, readPlayer, readRegister } from "./payload";
import { toAuction, toHistory, toManage, toMine } from "./read";
import { OWNER_ROW, PLAYS_COPY, PLAYS_WORD, namesWithOwner, ownerWords, playingOwner, readOwnerTags, readTags, toOwnerTags, toPlays, toTags } from "./tags";
import { toOwners } from "./read";
import { PRESELECTED, soldWords, bidCheck, bidChoices, clockLeft, keepRoom, money, nextBid, preselectedOf, settingsWhy, setsOf, shortAmount, squadOf, stepAt, stepsFor, teamMoney, topBuys, totals } from "./rules";
import { auctionSquads, squadNames, squadProfiles, teamsForTournament } from "./squads";
import { keepDesk, keepOwner, readStore, STORE_MAX, tokenFromHash } from "./store";
import { defaultSettings, type Auction, type Player, type Settings, type Team } from "./types";
import { mintTournamentCode, verifyTournamentCode } from "../tournament/codes";

const ROOT = join(__dirname, "../../../..");
const CASES = JSON.parse(readFileSync(join(ROOT, "lib/auction/rules.cases.json"), "utf8")) as {
  settings: Settings;
  cases: { name: string; held: Record<string, number[]>; base: number; bids: [number, number][]; team: number; amount: number; want: string }[];
};

const team = (id: number, purse = 10_000): Team => ({ id, name: `Team ${id}`, short: null, color: "#e11d48", owner: null, purse, logo: 0 });
const player = (id: number, over: Partial<Player> = {}): Player => ({ id, name: `Player ${id}`, role: null, set: null, base: 1000, status: "upcoming", team: null, price: null, retained: false, stats: {}, photo: 0, at: null, ...over });
const auction = (over: Partial<Auction> = {}): Auction => ({
  code: "a00000000001",
  name: "League",
  status: "live",
  paused: false,
  rev: 5,
  now: 1_000_000,
  settings: CASES.settings,
  lot: null,
  nextAt: null,
  last: null,
  teams: [team(1), team(2)],
  players: [],
  feed: [],
  created: 1,
  updated: 2,
  ...over,
});

test("the bid rules: every case the database is checked against", () => {
  for (const c of CASES.cases) {
    const players: Player[] = [];
    let id = 0;
    for (const [t, prices] of Object.entries(c.held)) for (const price of prices) players.push(player(++id, { status: "sold", team: Number(t), price, retained: true }));
    const lotPlayer = player(++id, { base: c.base });
    players.push(lotPlayer);
    const last = c.bids[c.bids.length - 1];
    const a = auction({ players, lot: { no: 1, player: lotPlayer.id, bid: last ? last[1] : null, team: last ? last[0] : null, endsAt: null, leftMs: null, openedAt: 1, bids: c.bids.length } });
    assert.equal(bidCheck(a, team(c.team), c.amount, a.now), c.want, c.name);
  }
});

test("steps and the next bid", () => {
  const steps = CASES.settings.steps;
  assert.equal(stepAt(steps, 0), 500);
  assert.equal(stepAt(steps, 4999), 500);
  assert.equal(stepAt(steps, 5000), 1000);
  assert.equal(stepAt(steps, 9_000_000), 1000);
  assert.equal(nextBid(steps, 1500, null), 1500);
  assert.equal(nextBid(steps, 1500, 1500), 2000);
  assert.equal(nextBid(steps, 1500, 5000), 6000);
  const a = auction({ players: [player(1, { base: 1500 })] });
  const lot = { no: 1, player: 1, bid: 4000, team: 2, endsAt: null, leftMs: null, openedAt: 1, bids: 1 };
  assert.deepEqual(bidChoices(a, lot), [4500, 5000, 6000], "each choice is a full step over the one before");
});

test("bids are refused for a closed, paused or timed-out lot", () => {
  const players = [player(1)];
  const lot = { no: 1, player: 1, bid: null, team: null, endsAt: 1_000_500, leftMs: null, openedAt: 1, bids: 0 };
  assert.equal(bidCheck(auction({ players, lot: null }), team(1), 1000, 1), "closed");
  assert.equal(bidCheck(auction({ players, lot, status: "done" }), team(1), 1000, 1), "closed");
  assert.equal(bidCheck(auction({ players, lot, paused: true }), team(1), 1000, 1), "paused");
  assert.equal(bidCheck(auction({ players, lot }), team(1), 1000, 1_000_400), "ok", "the desk's clock is only a guide");
  assert.equal(bidCheck(auction({ players, lot }), team(1), 1000, 1_000_600), "ok", "past the clock, with the desk closing lots");
  const auto = { ...CASES.settings, autoSell: true };
  assert.equal(bidCheck(auction({ players, lot, settings: auto }), team(1), 1000, 1_000_400), "ok");
  assert.equal(bidCheck(auction({ players, lot, settings: auto }), team(1), 1000, 1_000_500), "closed", "when the clock closes lots, time up is closed");
  assert.equal(bidCheck(auction({ players, lot }), team(1), 1000.5, 1), "bad");
});

test("a team's money", () => {
  const players = [player(1, { status: "sold", team: 1, price: 3000 }), player(2, { status: "sold", team: 1, price: 0, retained: true }), player(3, { status: "sold", team: 2, price: 9000 }), player(4)];
  assert.deepEqual(teamMoney(team(1), players, CASES.settings), { squad: 2, spent: 3000, left: 7000, slots: 2, needed: 1, keep: 0, maxBid: 7000 });
  assert.deepEqual(teamMoney(team(2), players, CASES.settings), { squad: 1, spent: 9000, left: 1000, slots: 3, needed: 2, keep: 1000, maxBid: 0 });
  assert.equal(teamMoney(team(3), players, CASES.settings).maxBid, 8000, "an empty squad keeps two base prices back");
  const full = [1, 2, 3, 4].map((i) => player(i, { status: "sold", team: 1, price: 100 }));
  assert.equal(teamMoney(team(1), full, CASES.settings).maxBid, 0, "a full squad can bid nothing");
});

test("the clock", () => {
  const lot = { no: 1, player: 1, bid: null, team: null, endsAt: 10_000, leftMs: null, openedAt: 1, bids: 0 };
  assert.equal(clockLeft(lot, false, 4_000), 6_000);
  assert.equal(clockLeft(lot, false, 12_000), 0);
  assert.equal(clockLeft({ ...lot, endsAt: null, leftMs: 7_500 }, true, 99), 7_500);
  assert.equal(clockLeft(null, false, 1), null);
});

test("money in words", () => {
  assert.equal(shortAmount(45_000), "45,000");
  assert.equal(shortAmount(100_000), "1 L");
  assert.equal(shortAmount(1_250_000), "12.5 L");
  assert.equal(shortAmount(25_000_000), "2.5 Cr");
  assert.equal(shortAmount(12_345_678), "1.23 Cr");
  assert.equal(money(1_250_000, "rupees"), "₹12.5 L");
  assert.equal(money(2_000, "points"), "2,000 pts");
  assert.equal(money(null, "points"), "");
});

test("totals, squads, top buys and sets", () => {
  const players = [
    player(1, { status: "sold", team: 1, price: 3000, at: 30, set: "A" }),
    player(2, { status: "sold", team: 1, price: 9000, retained: true, at: 5, set: "A" }),
    player(3, { status: "sold", team: 2, price: 5000, at: 20, set: "B" }),
    player(4, { status: "unsold", set: null }),
    player(5, { set: "B" }),
  ];
  const a = auction({ players });
  const t = totals(a);
  assert.deepEqual([t.players, t.sold, t.pre, t.unsold, t.upcoming, t.spent, t.top?.id], [5, 2, 1, 1, 1, 17_000, 3], "a pre-selected player is counted apart from the ones sold, and is never the dearest buy");
  assert.equal(soldWords(t), "1 pre-selected · 2 sold");
  assert.equal(soldWords({ sold: 4, pre: 0 }), "4 sold", "with nobody pre-selected the line is as it was");
  assert.deepEqual(squadOf(a, 1).map((p) => p.id), [2, 1], "kept players first");
  assert.deepEqual(topBuys(a, 5).map((p) => p.id), [3, 1]);
  assert.deepEqual(setsOf(players), ["A", "B", ""]);
});

test("settings: the default holds, and each limit is named", () => {
  const d = defaultSettings();
  assert.equal(settingsWhy(d), null);
  assert.equal(settingsWhy({ ...d, purse: 0 }), "purse");
  assert.equal(settingsWhy({ ...d, basePrice: d.purse + 1 }), "basePrice");
  assert.equal(settingsWhy({ ...d, minSquad: 13 }), "squad");
  assert.equal(settingsWhy({ ...d, timer: 4 }), "timer");
  assert.equal(settingsWhy({ ...d, steps: [] }), "steps");
  assert.equal(settingsWhy({ ...d, steps: [{ upTo: 5, by: 1 }] }), "steps", "the last step has no ceiling");
  assert.equal(settingsWhy({ ...d, steps: [{ upTo: 9, by: 1 }, { upTo: 9, by: 1 }, { upTo: null, by: 1 }] }), "steps");
  assert.equal(settingsWhy({ ...d, tournament: "nope" }), "tournament");
  assert.equal(settingsWhy({ ...d, minSquad: 11, maxSquad: 11, basePrice: 10_000 }), "purse_small", "eleven at the base price must fit the purse");
  for (const base of [100, 500, 2_000, 25_000, 1_000_000]) assert.equal(settingsWhy({ ...d, purse: base * 100, basePrice: base, steps: stepsFor(base) }), null, `steps for ${base}`);
  assert.deepEqual(stepsFor(2_000), [{ upTo: 10_000, by: 500 }, { upTo: 30_000, by: 1_000 }, { upTo: null, by: 2_000 }]);
});

test("codes: minted for auctions only", () => {
  const code = mintAuctionCode("key");
  assert.match(code, /^[a-z0-9]{12}$/);
  assert.ok(verifyAuctionCode(code, "key"));
  assert.ok(!verifyAuctionCode(code, "other-key"));
  assert.ok(!verifyAuctionCode(code, null));
  assert.ok(!verifyAuctionCode(`${code.slice(0, 11)}${code[11] === "a" ? "b" : "a"}`, "key"));
  assert.ok(!verifyTournamentCode(code, "key"), "an auction's code is no tournament's");
  assert.ok(!verifyAuctionCode(mintTournamentCode("key"), "key"), "and a tournament's is no auction's");
});

const SECRET = "ab".repeat(32);
const TEAM = { name: " Titans ", short: "tit", color: "#E11D48", owner: "", purse: null };

test("create: read strictly", () => {
  const good = readCreate({ secret: SECRET, name: "  Sunday   League ", settings: defaultSettings(), teams: [TEAM, { ...TEAM, name: "Kings" }] });
  assert.ok("ok" in good);
  if ("ok" in good) {
    assert.equal(good.ok.name, "Sunday League");
    assert.deepEqual(good.ok.teams[0], { name: "Titans", short: "TIT", color: "#e11d48", owner: null, purse: null });
  }
  const bad = (over: Record<string, unknown>) => {
    const r = readCreate({ secret: SECRET, name: "L", settings: defaultSettings(), teams: [TEAM, { ...TEAM, name: "Kings" }], ...over });
    return "error" in r ? r.field : "ok";
  };
  assert.equal(bad({ secret: "x" }), "secret");
  assert.equal(bad({ name: " " }), "name");
  assert.equal(bad({ name: "x".repeat(61) }), "name");
  assert.equal(bad({ teams: [TEAM] }), "teams");
  assert.equal(bad({ teams: [TEAM, { ...TEAM, name: "titans" }] }), "team_names");
  assert.equal(bad({ teams: [TEAM, { ...TEAM, name: "Kings", color: "red" }] }), "color");
  assert.equal(bad({ teams: [TEAM, { ...TEAM, name: "Kings", short: "TOOLONG" }] }), "short");
  assert.equal(bad({ settings: { ...defaultSettings(), purse: -5 } }), "settings");
  assert.equal(bad({ settings: { ...defaultSettings(), minSquad: 30, maxSquad: 30, basePrice: 5_000 } }), "purse_small");
});

test("ops: each read whole, anything else refused", () => {
  const op = (o: Record<string, unknown>) => {
    const r = readOp({ secret: SECRET, ...o });
    return "ok" in r ? r.ok.op : r.field;
  };
  assert.deepEqual(op({ op: "open", player: 7 }), { op: "open", player: 7 });
  assert.equal(op({ op: "open", player: 0 }), "player");
  assert.equal(op({ op: "open", player: "7" }), "player");
  assert.deepEqual(op({ op: "bid", player: 7, team: 2, amount: 5000 }), { op: "bid", player: 7, team: 2, amount: 5000 });
  assert.equal(op({ op: "bid", player: 7, team: 2, amount: 0.5 }), "bid");
  assert.equal(op({ op: "bid", player: 7, team: 31, amount: 5 }), "bid");
  assert.deepEqual(op({ op: "draw" }), { op: "draw", set: null });
  assert.deepEqual(op({ op: "draw", set: " Marquee " }), { op: "draw", set: "Marquee" });
  assert.deepEqual(op({ op: "extend", seconds: 30 }), { op: "extend", seconds: 30 });
  assert.equal(op({ op: "extend", seconds: 301 }), "seconds");
  assert.deepEqual(op({ op: "undo", extra: "ignored" }), { op: "undo" });
  assert.equal(op({ op: "destroy" }), "op");
  assert.deepEqual(op({ op: "player_add", name: "Rohan‮ Patil", role: "bat", base: 1500, stats: { runs: 10, note: " hits  hard " } }), { op: "player_add", name: "Rohan Patil", role: "bat", set: null, base: 1500, stats: { runs: 10, note: "hits hard" }, username: null });
  assert.equal(op({ op: "player_add", name: "X", role: "umpire" }), "role");
  assert.equal(op({ op: "player_add", name: "X", stats: { runs: 100_000 } }), "stats");
  assert.equal(op({ op: "player_add", name: "X", username: "Not A Username" }), "username");
  assert.equal(op({ op: "players_add", players: [] }), "players");
  assert.equal(op({ op: "players_add", players: Array.from({ length: 501 }, () => ({ name: "P" })) }), "players");
  assert.equal(("ok" in readOp({ secret: SECRET, op: "players_add", players: Array.from({ length: 500 }, (_, i) => ({ name: `P${i}` })) })), true, "500 in one sheet are taken");
  assert.equal(op({ op: "players_add", players: [{ name: "Good" }, { name: "" }] }), "name");
  assert.equal(op({ op: "team_edit", id: 2, ...TEAM }), "purse", "an edit says the purse");
  assert.deepEqual(op({ op: "approve", ids: [3, 4] }), { op: "approve", ids: [3, 4] });
  assert.equal(op({ op: "approve", ids: [3, "4"] }), "ids");
  assert.deepEqual(op({ op: "retain", id: 3, team: 1, price: 0 }), { op: "retain", id: 3, team: 1, price: 0 });
  assert.deepEqual(op({ op: "link", tournament: "t00000000001" }), { op: "link", tournament: "t00000000001" });
  assert.deepEqual(op({ op: "link" }), { op: "link", tournament: null });
  assert.equal(op({ op: "link", tournament: "nope" }), "tournament");
  assert.equal(readOp({ secret: "no", op: "undo" }).hasOwnProperty("error"), true);
  assert.deepEqual(opData({ op: "bid", player: 7, team: 2, amount: 5000 }), { p_op: "bid", p_data: { player: 7, team: 2, amount: 5000 } });
});

test("pictures: only real image bytes of a type we serve", () => {
  const b64 = (bytes: number[]) => Buffer.from([...bytes, ...new Array(30).fill(1)]).toString("base64");
  const jpeg = b64([0xff, 0xd8, 0xff, 0xe0]);
  const png = b64([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const webp = b64([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
  assert.ok(readImage("image/jpeg", jpeg));
  assert.ok(readImage("image/png", png));
  assert.ok(readImage("image/webp", webp));
  assert.equal(readImage("image/png", jpeg), null, "the bytes must be the type they say");
  assert.equal(readImage("image/svg+xml", jpeg), null);
  assert.equal(readImage("image/jpeg", "<svg onload=alert(1)>"), null);
  assert.equal(readImage("image/jpeg", Buffer.alloc(61_000, 0xff).toString("base64")), null, "too big");
});

test("a bid and a registration from a phone", () => {
  assert.deepEqual(readBid({ token: "0".repeat(32), player: 3, amount: 1500 }), { ok: { token: "0".repeat(32), player: 3, amount: 1500 } });
  assert.ok("error" in readBid({ token: "short", player: 3, amount: 1500 }));
  assert.ok("error" in readBid({ token: "0".repeat(32), player: 3, amount: -1 }));
  const reg = readRegister({ name: " Walk  In ", role: "bowl", stats: { wickets: 14 } });
  assert.deepEqual(reg, { ok: { name: "Walk In", role: "bowl", stats: { wickets: 14 } } });
  assert.ok("error" in readRegister({ name: "Call 9876543210" }), "no phone number in a name");
  assert.ok("error" in readRegister({ name: "visit www.spam.com" }), "no link in a name");
  assert.ok("error" in readRegister({ name: "Asha", stats: { note: "whatsapp 98765 43210" } }), "nor in a note");
  assert.ok("ok" in readRegister({ name: "Asha", stats: { note: "Played 2024 season" } }));
  assert.equal(cleanText("a\u0000b\nc", 10), "a b c");
});

const VIEW = {
  code: "a00000000001",
  name: "League",
  status: "live",
  paused: false,
  rev: 9,
  now: 1_700_000_000_000,
  settings: CASES.settings,
  lot: { no: 2, player: 2, bid: 1500, team: 1, endsAt: 1_700_000_010_000, leftMs: null, openedAt: 1_700_000_000_000, bids: 1 },
  nextAt: null,
  last: { id: 4, k: "sold", player: 1, team: 2, amount: 3000, at: 1_699_999_999_000 },
  teams: [{ id: 1, name: "Titans", short: "TIT", color: "#e11d48", owner: "Asha", purse: 10_000, logo: 0 }, { id: 2, name: "Kings", short: null, color: "#0ea5e9", owner: null, purse: 10_000, logo: 2 }],
  players: [
    { id: 1, name: "Rohan", role: "bat", set: "A", base: 1000, status: "sold", team: 2, price: 3000, retained: false, stats: { runs: 10 }, photo: 1, username: "rohan_p", at: 1 },
    { id: 2, name: "Imran", role: null, set: null, base: 1500, status: "upcoming", team: null, price: null, retained: false, stats: {}, photo: 0, at: null },
  ],
  feed: [{ id: 5, at: 5, k: "bid", lot: 2, player: 2, team: 1, amount: 1500, who: "owner" }, { id: 9, at: 9, k: "mystery", lot: 2 }],
  created: 1,
  updated: 2,
};

test("reading the database's answer", () => {
  const a = toAuction(VIEW);
  assert.ok(a);
  assert.equal(a?.lot?.bid, 1500);
  assert.equal(a?.feed.length, 1, "a kind it doesn't know is left out");
  assert.equal("username" in (a?.players[0] ?? {}), false, "a username in a view is not read: only the organiser's read carries the links");
  assert.equal(toAuction({ ...VIEW, players: [{ ...VIEW.players[0], price: null }] }), null, "a sold player with no price is not an auction");
  assert.equal(toAuction({ ...VIEW, lot: { ...VIEW.lot, team: null } }), null, "a bid with no team");
  assert.equal(toAuction({ ...VIEW, settings: { ...VIEW.settings, steps: [] } }), null);
  assert.equal(toAuction(null), null);
  assert.equal(toAuction({ code: "a00000000001", name: "League", status: "removed", rev: 3 })?.status, "removed");
  assert.equal(toAuction({ code: "a00000000001", name: "League", status: "removed", rev: 3 })?.settings.purse, 100_000, "a taken-down auction still reads with settings, so no screen trips on a hole");
  assert.deepEqual(toAuction({ ...VIEW, tournament: { code: "t00000000001", name: "Sunday Cup" } })?.tournament, { code: "t00000000001", name: "Sunday Cup" }, "the tournament the server named is kept");
  assert.equal(toAuction({ ...VIEW, tournament: { code: "nope", name: "x" } })?.tournament, undefined);
  const m = toManage({ r: "ok", view: VIEW, tokens: { "1": "0".repeat(32), "2": "nope" }, pending: [{ id: 3, name: "Walk In", role: "bowl", base: 1000, stats: {}, photo: 1, status: "pending", at: 5 }, { id: 4 }], writes: 12 });
  assert.deepEqual(Object.keys(m?.tokens ?? {}), ["1"]);
  assert.equal(m?.pending.length, 1);
  assert.equal(toManage({ r: "forbidden" }), null);
  // The TapTurf usernames the organiser linked, by player id: only ones that read as a username.
  const linked = toManage({ r: "ok", view: VIEW, tokens: {}, usernames: { "1": "rohan_p", "2": "Not A Username", x: "asha" }, pending: [], writes: 0 });
  assert.deepEqual(linked?.usernames, { "1": "rohan_p" });
  assert.deepEqual(toManage({ r: "ok", view: VIEW, tokens: {}, pending: [], writes: 0 })?.usernames, {}, "an answer from before the links were moved reads as none");
  assert.equal(toHistory([{ id: 1, at: 1, k: "undo", who: "auctioneer", undone: false, what: "sold" }, { id: 2, at: 2, k: "nope" }])?.length, 1);
  assert.deepEqual(toMine([{ code: "a00000000001", name: "L", status: "setup", created: 1, updated: 2, teams: 4, players: 30, sold: 0, waiting: 2 }, { code: "x" }]).map((x) => x.waiting), [2]);
});

test("what this browser keeps: read strictly, the newest only", () => {
  const secret = "ab".repeat(32);
  const token = "0".repeat(32);
  const raw = JSON.stringify({ v: 1, desk: { a00000000001: { secret, name: "League", at: 5 }, bad: { secret, at: 1 }, a00000000002: { secret: "short", at: 1 } }, owner: { a00000000001: { token, at: 9 }, a00000000003: { token: "nope", at: 1 } } });
  assert.deepEqual(readStore(raw), { v: 1, desk: { a00000000001: { secret, name: "League", at: 5 } }, owner: { a00000000001: { token, at: 9 } } });
  assert.deepEqual(readStore("not json"), { v: 1, desk: {}, owner: {} });
  assert.deepEqual(readStore(null), { v: 1, desk: {}, owner: {} });
  let s = readStore(null);
  for (let i = 0; i < STORE_MAX + 5; i++) s = keepDesk(s, `a${String(i).padStart(11, "0")}`, { secret, name: `A${i}`, at: i });
  assert.equal(Object.keys(s.desk).length, STORE_MAX);
  assert.ok(!("a00000000000" in s.desk) && `a${String(STORE_MAX + 4).padStart(11, "0")}` in s.desk, "the oldest go first");
  assert.deepEqual(keepOwner(readStore(null), "a00000000001", { token, at: 1 }).owner, { a00000000001: { token, at: 1 } });
  assert.equal(tokenFromHash(`#t=${token}`), token);
  assert.equal(tokenFromHash(`#x=1&t=${token}`), token);
  assert.equal(tokenFromHash("#t=short"), null);
  assert.equal(tokenFromHash(""), null);
});

test("an auction's squads for a tournament's teams", () => {
  const a = auction({
    teams: [{ ...team(1), name: "Nashik Titans", short: "NT" }, { ...team(2), name: "Royal  Strikers" }, { ...team(3), name: "Empty XI" }],
    players: [player(1, { name: "Rohan", status: "sold", team: 1, price: 3000, at: 20 }), player(2, { name: "Imran", status: "sold", team: 1, price: 0, retained: true, at: 5 }), player(3, { name: "Kedar", status: "sold", team: 2, price: 1000, at: 9 }), player(4, { name: "Ajay", status: "unsold" })],
  });
  assert.deepEqual(auctionSquads(a).map((s) => [s.team.name, s.players.map((p) => p.name)]), [["Nashik Titans", ["Imran", "Rohan"]], ["Royal  Strikers", ["Kedar"]]], "teams with nobody are left out");
  assert.deepEqual(squadNames(a, " nashik titans "), ["Imran", "Rohan"], "matched by name, any case");
  assert.deepEqual(squadNames(a, "Royal Strikers"), ["Kedar"], "spaces tidied");
  assert.deepEqual(squadNames(a, "Kings"), [], "no such team: nobody");
  assert.deepEqual(teamsForTournament(a), [{ name: "Nashik Titans", short: "NT" }, { name: "Royal  Strikers", short: "" }, { name: "Empty XI", short: "" }]);
  // The squad's members linked to a public profile, by the name the squad lists them under: what "Score live" tags.
  const tags = { 1: { u: "rohan_p", medal: null, medals: 0 }, 3: { u: "kedar_j", medal: null, medals: 0 }, 99: { u: "ghost_one", medal: null, medals: 0 } };
  assert.deepEqual(squadProfiles(a, " nashik titans ", tags), [{ name: "Rohan", u: "rohan_p" }], "only the tagged, only of that team");
  assert.deepEqual(squadProfiles(a, "Royal Strikers", tags), [{ name: "Kedar", u: "kedar_j" }]);
  assert.deepEqual(squadProfiles(a, "Kings", tags), [], "no such team: nobody");
  assert.deepEqual(squadProfiles(a, "Nashik Titans", {}), [], "no tags: nobody");
  // An owner who also plays and is tagged leads the list; one who does not play, or is not tagged, is not on it.
  const owned = { ...a, teams: a.teams.map((t) => (t.id === 1 ? { ...t, owner: "Asha" } : t)) };
  const ownerTags = { 1: { u: "asha_rao", medal: null, medals: 0 } };
  assert.deepEqual(squadProfiles(owned, "Nashik Titans", tags, ownerTags, [1]), [{ name: "Asha", u: "asha_rao" }, { name: "Rohan", u: "rohan_p" }]);
  assert.deepEqual(squadProfiles(owned, "Nashik Titans", tags, ownerTags, []), [{ name: "Rohan", u: "rohan_p" }]);
  assert.deepEqual(squadProfiles(owned, "Nashik Titans", tags, {}, [1]), [{ name: "Rohan", u: "rohan_p" }]);
});

test("what a team can still take as a kept player", () => {
  // The database's own sums (retain in auction_act): scripts/sql-tests/auctions.check.mjs runs the same numbers.
  const s = { ...CASES.settings, minSquad: 1, maxSquad: 2 };
  const t = { id: 1, purse: 10_000 };
  const lot = { no: 1, player: 1, bid: 6000, team: 1, endsAt: null, leftMs: null, openedAt: 0, bids: 1 };
  const none = keepRoom(t, { lot: null, players: [], settings: s });
  assert.deepEqual(none, { full: false, held: 0, squad: 0, max: 10_000 }, "nobody held, nothing led: the whole purse");
  const leading = keepRoom(t, { lot, players: [], settings: s });
  assert.deepEqual(leading, { full: false, held: 6000, squad: 1, max: 4000 }, "a leading bid is money as good as spent and a place taken");
  const held = [player(2, { status: "sold", team: 1, price: 4000, retained: true })];
  assert.deepEqual(keepRoom(t, { lot, players: held, settings: s }), { full: true, held: 6000, squad: 2, max: 0 }, "one held and one led fills a squad of two");
  assert.equal(keepRoom({ id: 2, purse: 10_000 }, { lot, players: held, settings: s }).max, 10_000, "another team's lead is not this team's");
  // As a bid: enough stays back to fill the minimum squad at the base price.
  const three = { ...CASES.settings, minSquad: 3, maxSquad: 4, basePrice: 1000 };
  assert.equal(keepRoom(t, { lot: null, players: [], settings: three }).max, 8000);
  assert.ok(keepRoom({ id: 1, purse: 1500 }, { lot: null, players: [], settings: three }).max < 0, "a purse that can't fill its squad keeps nobody, not even for nothing");
});

test("an undo can name the event it reverses", () => {
  const op = (v: Record<string, unknown>) => {
    const r = readOp({ secret: "ab".repeat(32), ...v });
    return "ok" in r ? r.ok.op : r.field;
  };
  assert.deepEqual(op({ op: "undo" }), { op: "undo" });
  assert.deepEqual(op({ op: "undo", expect: 41 }), { op: "undo", expect: 41 });
  assert.equal(op({ op: "undo", expect: "41" }), "expect");
  assert.equal(op({ op: "undo", expect: 0 }), "expect");
});

test("pre-selected players: who a team already has before the bidding", () => {
  const players = [
    player(1, { name: "Icon One", status: "sold", team: 1, price: 0, retained: true }),
    player(2, { name: "Bought", status: "sold", team: 1, price: 3000 }),
    player(3, { name: "Captain", status: "sold", team: 1, price: 2000, retained: true }),
    player(4, { name: "Other Team's", status: "sold", team: 2, price: 0, retained: true }),
    player(5, { name: "Waiting" }),
  ];
  assert.deepEqual(preselectedOf({ players }, 1).map((p) => p.name), ["Icon One", "Captain"], "only this team's, never one it bought in the bidding");
  assert.deepEqual(preselectedOf({ players }, 3), []);
  assert.equal(PRESELECTED, "Pre-selected");
});

test("a player's TapTurf tag: read whole, and only what is a tag", () => {
  const db = [
    { p: 1, u: "asha_rao", m: "turf-veteran", n: 7 },
    { p: 2, u: "ravi_k", m: null, n: 0 },
    { p: 3, u: "Not A Username", m: "first-game", n: 1 },
    { p: 0, u: "nobody", m: "first-game", n: 1 },
    { p: 4, u: "kiran", m: "DROP", n: 3 },
    { p: 5, u: "meera", m: "first-game", n: 0 },
    "junk",
    null,
  ];
  const tags = toTags(db);
  assert.deepEqual(tags, {
    1: { u: "asha_rao", medal: "turf-veteran", medals: 7 },
    2: { u: "ravi_k", medal: null, medals: 0 },
    4: { u: "kiran", medal: null, medals: 0 },
    5: { u: "meera", medal: "first-game", medals: 1 },
  });
  assert.deepEqual(toTags(null), {}, "no answer is nobody tagged");
  assert.deepEqual(toTags({ p: 1 }), {}, "nor is anything but a list");
  assert.deepEqual(readTags(JSON.parse(JSON.stringify(tags))), tags, "the route's JSON reads back the same");
  assert.deepEqual(readTags({ "1": { u: "asha_rao", medal: "turf-veteran", medals: 7 }, x: { u: "asha_rao" }, "2": "no", "99999": { u: "asha_rao" } }), { 1: { u: "asha_rao", medal: "turf-veteran", medals: 7 } }, "a key that is no player id is left out");
  assert.deepEqual(readTags([]), {});
});

test("registration: the profile option is asked for only by a plain true", () => {
  const yes = readRegister({ name: "Asha", profile: true });
  assert.ok("ok" in yes && yes.ok.profile === true);
  for (const v of ["true", 1, "yes", {}, null, false]) {
    const no = readRegister({ name: "Asha", profile: v });
    assert.ok("ok" in no && !("profile" in no.ok), `${JSON.stringify(v)} is not asking`);
  }
  const withPhoto = readRegister({ name: "Asha", profile: true, photo: null });
  assert.ok("ok" in withPhoto && withPhoto.ok.profile === true);
});

test("a team owner's tag: the change, the organiser's read and what followers read", () => {
  const SECRET = "ab".repeat(32);
  const op = (v: Record<string, unknown>) => readOp({ secret: SECRET, ...v });
  assert.deepEqual(op({ op: "team_tag", id: 3, username: "asha_rao" }), { ok: { secret: SECRET, op: { op: "team_tag", id: 3, username: "asha_rao" } } });
  for (const none of [null, undefined, ""]) assert.deepEqual(op({ op: "team_tag", id: 3, username: none }), { ok: { secret: SECRET, op: { op: "team_tag", id: 3, username: null } } }, "no username clears the tag");
  for (const bad of ["Asha Rao", "ab", "x".repeat(21), 7, {}]) assert.deepEqual(op({ op: "team_tag", id: 3, username: bad }), { error: "bad", field: "username" });
  for (const bad of [0, 31, 1.5, "1", null]) assert.deepEqual(op({ op: "team_tag", id: bad, username: "asha_rao" }), { error: "bad", field: "id" });

  assert.deepEqual(toOwners({ "1": "asha_rao", "30": "meera_p", "0": "x_y_z", "31": "x_y_z", "2": "Not A Name", x: "asha_rao", "3": 4 }), { "1": "asha_rao", "30": "meera_p" });
  for (const none of [null, undefined, [], "x"]) assert.deepEqual(toOwners(none), {});

  const db = [{ t: 1, u: "asha_rao", m: "turf-veteran", n: 7 }, { t: 2, u: "meera_p", m: null, n: 0 }, { t: 0, u: "asha_rao" }, { t: 31, u: "asha_rao" }, { t: 3, u: "Bad Name" }, { p: 4, u: "asha_rao" }, null];
  const tags = toOwnerTags(db);
  assert.deepEqual(tags, { 1: { u: "asha_rao", medal: "turf-veteran", medals: 7 }, 2: { u: "meera_p", medal: null, medals: 0 } });
  assert.deepEqual(toOwnerTags(null), {});
  assert.deepEqual(readOwnerTags(JSON.parse(JSON.stringify(tags))), tags, "the route's JSON reads back the same");
  assert.deepEqual(readOwnerTags({ "31": { u: "asha_rao" }, "200": { u: "asha_rao" }, "4": { u: "ravi_k", medal: null, medals: 0 } }), { 4: { u: "ravi_k", medal: null, medals: 0 } }, "only a team's number");
  assert.deepEqual(readOwnerTags(undefined), {}, "a route from before the file answers none");

  assert.deepEqual(ownerWords("Asha", tags[1]), { name: "Asha", handle: "@asha_rao", href: "/u/asha_rao", plays: false });
  assert.deepEqual(ownerWords("  ", tags[1]), { name: null, handle: "@asha_rao", href: "/u/asha_rao", plays: false }, "a tag with no typed name");
  assert.deepEqual(ownerWords("Asha", null), { name: "Asha", handle: null, href: null, plays: false });
  assert.equal(ownerWords(null, undefined), null, "neither: nothing to say");
});

test("the owner also plays: the change, what is read, the words and the team's list of names", () => {
  const SECRET = "ab".repeat(32);
  const op = (v: Record<string, unknown>) => readOp({ secret: SECRET, ...v });
  assert.deepEqual(op({ op: "team_owner_plays", id: 3, plays: true }), { ok: { secret: SECRET, op: { op: "team_owner_plays", id: 3, plays: true } } });
  assert.deepEqual(op({ op: "team_owner_plays", id: 3, plays: false }), { ok: { secret: SECRET, op: { op: "team_owner_plays", id: 3, plays: false } } });
  for (const bad of [null, undefined, "yes", 1]) assert.deepEqual(op({ op: "team_owner_plays", id: 3, plays: bad }), { error: "bad", field: "plays" });
  for (const bad of [0, 31, "1"]) assert.deepEqual(op({ op: "team_owner_plays", id: bad, plays: true }), { error: "bad", field: "id" });

  assert.deepEqual(toPlays([3, 1, 3, 0, 31, 30, 2.5, "2", null]), [1, 3, 30]);
  for (const none of [null, undefined, {}, "x"]) assert.deepEqual(toPlays(none), []);
  const m = toManage({ r: "ok", view: VIEW, tokens: {}, pending: [], writes: 0, ownerPlays: [2, 1, 99] });
  assert.deepEqual(m?.ownerPlays, [1, 2]);
  assert.deepEqual(toManage({ r: "ok", view: VIEW, tokens: {}, pending: [], writes: 0 })?.ownerPlays, [], "an answer from before the file reads as none");

  assert.deepEqual(ownerWords("Asha", null, true), { name: "Asha", handle: null, href: null, plays: true });
  assert.equal(PLAYS_WORD, "also plays");
  assert.deepEqual(namesWithOwner(["Ravi", "Kiran"], "Asha", true), ["Asha", "Ravi", "Kiran"]);
  assert.deepEqual(namesWithOwner(["Ravi", "ASHA"], " asha ", true), ["Ravi", "ASHA"], "never twice, whatever the case");
  assert.deepEqual(namesWithOwner(["Ravi"], "Asha", false), ["Ravi"]);
  assert.deepEqual(namesWithOwner(["Ravi"], null, true), ["Ravi"]);
  assert.deepEqual(namesWithOwner([], "Asha", true), ["Asha"]);

  // A team's names for the scorer: the squad, with its playing owner first.
  const a = { teams: [{ id: 1, name: "Titans", short: null, color: "#e11d48", owner: "Asha", purse: 100, logo: 0 }, { id: 2, name: "Kings", short: null, color: "#2563eb", owner: null, purse: 100, logo: 0 }], players: [] };
  assert.deepEqual(squadNames(a, "titans", [1]), ["Asha"]);
  assert.deepEqual(squadNames(a, "Titans", []), []);
  assert.deepEqual(squadNames(a, "Titans"), [], "nobody is said to play unless told");
  assert.deepEqual(squadNames(a, "Kings", [2]), [], "an owner with no name adds nobody");
  for (const s of Object.values(PLAYS_COPY)) assert.doesNotMatch(s, /\bbook|!/i);
});

test("an owner who also plays is one of the squad: a row of their own first, or their own player's row marked", () => {
  const squad = [{ id: 4, name: "Ravi" }, { id: 9, name: "Kiran  Patil" }];
  assert.deepEqual(playingOwner("Asha Rao", true, squad), { name: "Asha Rao", player: null });
  assert.deepEqual(playingOwner("  asha   rao ", true, []), { name: "asha rao", player: null }, "tidied, and a squad with nobody bought still has its owner");
  assert.deepEqual(playingOwner(" kiran patil", true, squad), { name: "kiran patil", player: 9 }, "the owner is one of the players: that row, never twice");
  assert.equal(playingOwner("Asha Rao", false, squad), null, "an owner who does not play is not in the squad");
  for (const none of [null, undefined, "", "   "]) assert.equal(playingOwner(none, true, squad), null);
  assert.deepEqual(OWNER_ROW, { tag: "Owner", plays: "Owner, also plays" });
  assert.match(PLAYS_COPY.toggleSub, /listed first in the team's squad/);
});

test("a player name of broken characters or markup is refused by the server's reading (19 Dec 2026)", () => {
  for (const name of ["\uFFFDPNG", "</svg>", "a<b"]) {
    assert.equal(junkName(name), true, name);
    assert.deepEqual(readPlayer({ name, role: null }), { error: "bad", field: "name" }, name);
  }
  assert.equal(junkName("Asha Rao"), false);
  assert.ok(!("error" in (readPlayer({ name: "Asha Rao", role: null }) as object)));
});
