import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { fileBase, historyLine, playerRows, reportSheets, squadRows, squadText, summaryRows, topRows, unsoldRows } from "./report";
import { money } from "./rules";
import { parseCsv, readAmount, readHeadings, readRoleText, SAMPLE_ROWS, sheetPlayers, toCsv, notASheet, notSheetText } from "./sheet";
import { defaultSettings, type Auction, type Player } from "./types";
import { crc32, readXlsx, writeXlsx, zipStored, type Inflate } from "./xlsx";

const inflate: Inflate = async (d) => new Uint8Array(inflateRawSync(d));

test("CSV: quotes, separators and line endings", () => {
  assert.deepEqual(parseCsv('Name,Role\r\n"Patil, Rohan",bat\n"He said ""hi""",\n\n'), [["Name", "Role"], ["Patil, Rohan", "bat"], ['He said "hi"', ""]]);
  assert.deepEqual(parseCsv("﻿Name;Base\nA;2,000\n"), [["Name", "Base"], ["A", "2,000"]], "semicolons, and the byte order mark goes");
  assert.deepEqual(parseCsv("Name\tBase\nA\t5"), [["Name", "Base"], ["A", "5"]]);
  assert.deepEqual(parseCsv('"multi\nline",x'), [["multi\nline", "x"]]);
});

test("amounts and roles in everyday words", () => {
  assert.equal(readAmount("2,000"), 2000);
  assert.equal(readAmount("₹ 2000"), 2000);
  assert.equal(readAmount("Rs. 5000"), 5000);
  assert.equal(readAmount("2k"), 2000);
  assert.equal(readAmount("1.5 L"), 150_000);
  assert.equal(readAmount("2 lakh"), 200_000);
  assert.equal(readAmount("1.25 crore"), 12_500_000);
  assert.equal(readAmount("500 pts"), 500);
  assert.equal(readAmount(2500.4), 2500);
  assert.equal(readAmount("lots"), null);
  assert.equal(readAmount("-5"), null);
  assert.equal(readRoleText("Batsman"), "bat");
  assert.equal(readRoleText("All Rounder"), "all");
  assert.equal(readRoleText("WK-Batter"), "wk");
  assert.equal(readRoleText("Fast bowler"), "bowl");
  assert.equal(readRoleText("captain"), null);
});

test("a sheet with headings in any order", () => {
  const rows = parseCsv("Base Price,Player Name,Category,Playing Role,Runs,Notes\n3000,Rohan Patil,Marquee,Batsman,610,Opens\n,Imran Shaikh,,All rounder,,\nabc,Bad Price,,,,\n,,,,,\n1000,rohan patil,,,,\n");
  assert.deepEqual(readHeadings(rows[0]), { base: 0, name: 1, set: 2, role: 3, runs: 4, note: 5 });
  const r = sheetPlayers(rows);
  assert.equal(r.headed, true);
  assert.deepEqual(r.players, [
    { name: "Rohan Patil", role: "bat", set: "Marquee", base: 3000, stats: { runs: 610, note: "Opens" }, username: null },
    { name: "Imran Shaikh", role: "all", set: null, base: null, stats: {}, username: null },
  ]);
  assert.deepEqual(r.skipped, [{ row: 4, why: 'Bad Price: "abc" is not a price.' }, { row: 6, why: "rohan patil is already on the list." }]);
});

test("a sheet with no headings, names already on the list, and the limit", () => {
  const r = sheetPlayers([["Asha", "bowler", "1500", "Set B"], ["Ravi"]], new Set(["ravi"]));
  assert.equal(r.headed, false);
  assert.deepEqual(r.players, [{ name: "Asha", role: "bowl", set: "Set B", base: 1500, stats: {}, username: null }]);
  assert.deepEqual(r.skipped, [{ row: 2, why: "Ravi is already on the list." }]);
  const big = sheetPlayers([["Name"], ...Array.from({ length: 505 }, (_, i) => [`P${i}`])]);
  assert.equal(big.players.length, 500, "a sheet reads 500 rows (the site owner, 19 Dec 2026: \"Atleast 500 players should be able to add\")");
  assert.equal(big.over, 5);
  assert.equal(sheetPlayers(SAMPLE_ROWS).players.length, 2, "the sample sheet reads back");
});

test("CSV out: quoted where needed, and no formula runs", () => {
  assert.equal(toCsv([["Name", "Price"], ["Patil, Rohan", 3000], ['Say "hi"', null], ["=SUM(A1)", 1]]), 'Name,Price\r\n"Patil, Rohan",3000\r\n"Say ""hi""",\r\n\'=SUM(A1),1\r\n');
});

test("Excel: what we write reads back, and a compressed workbook reads too", async () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const rows = [["Name", "Base price", "Note"], ["Rohan & <Patil>", 3000, 'He said "hi"'], ["Imran", null, "नमस्ते"]];
  const book = writeXlsx([{ name: "Players", rows }, { name: "Other", rows: [["x"]] }]);
  assert.deepEqual(await readXlsx(book, inflate), [["Name", "Base price", "Note"], ["Rohan & <Patil>", "3000", 'He said "hi"'], ["Imran", "", "नमस्ते"]]);

  // A workbook as Excel saves one: deflated parts, shared strings, cells with gaps.
  const enc = new TextEncoder();
  const shared = `<sst><si><t>Name</t></si><si><t>Role</t></si><si><r><t>Ro</t></r><r><t>han</t></r></si><si><t>Batter</t></si></sst>`;
  const sheet = `<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>Base</t></is></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><v>2500</v></c></row><row r="3"><c r="A3" t="str"><v>A &amp; B</v></c><c r="B3" t="s"><v>3</v></c></row></sheetData></worksheet>`;
  const deflated = (name: string, text: string) => ({ name, raw: enc.encode(text), data: new Uint8Array(deflateRawSync(enc.encode(text))) });
  const parts = [deflated("xl/sharedStrings.xml", shared), deflated("xl/worksheets/sheet1.xml", sheet)];
  // zipStored writes method 0; patch each entry to method 8 with its deflated bytes and true sizes.
  const zip = zipDeflated(parts);
  assert.deepEqual(await readXlsx(zip, inflate), [["Name", "Role", "Base"], ["Rohan", "", "2500"], ["A & B", "Batter"]]);
  const rows2 = sheetPlayers(await readXlsx(zip, inflate));
  assert.deepEqual(rows2.players.map((p) => [p.name, p.role, p.base]), [["Rohan", null, 2500], ["A & B", "bat", null]]);
  await assert.rejects(() => readXlsx(enc.encode("not a zip at all, just text that is long enough"), inflate));
});

/** A zip whose entries are deflated (method 8), built by hand for the test. */
function zipDeflated(files: { name: string; raw: Uint8Array; data: Uint8Array }[]): Uint8Array {
  const stored = zipStored(files.map((f) => ({ name: f.name, data: f.data })));
  const out = new Uint8Array(stored);
  const view = new DataView(out.buffer);
  let at = 0;
  for (const f of files) {
    view.setUint16(at + 8, 8, true);
    view.setUint32(at + 14, crc32(f.raw), true);
    view.setUint32(at + 22, f.raw.length, true);
    at += 30 + new TextEncoder().encode(f.name).length + f.data.length;
  }
  for (const f of files) {
    view.setUint16(at + 10, 8, true);
    view.setUint32(at + 16, crc32(f.raw), true);
    view.setUint32(at + 24, f.raw.length, true);
    at += 46 + new TextEncoder().encode(f.name).length;
  }
  return out;
}

const player = (id: number, over: Partial<Player> = {}): Player => ({ id, name: `Player ${id}`, role: null, set: null, base: 1000, status: "upcoming", team: null, price: null, retained: false, stats: {}, photo: 0, at: null, ...over });
const A: Auction = {
  code: "a00000000001",
  name: "Sunday Premier League!",
  status: "done",
  paused: false,
  rev: 40,
  now: 1,
  settings: { ...defaultSettings(), purse: 10_000, basePrice: 1000, minSquad: 2, maxSquad: 4 },
  lot: null,
  nextAt: null,
  last: null,
  teams: [{ id: 1, name: "Titans", short: "TIT", color: "#e11d48", owner: "Asha", purse: 10_000, logo: 0 }, { id: 2, name: "Kings", short: null, color: "#0ea5e9", owner: null, purse: 12_000, logo: 0 }],
  players: [
    player(1, { name: "Rohan", role: "bat", status: "sold", team: 1, price: 4000, at: 20 }),
    player(2, { name: "Imran", role: "all", status: "sold", team: 1, price: 1500, retained: true, at: 5 }),
    player(3, { name: "Kedar", status: "sold", team: 2, price: 6000, at: 30, set: "Marquee" }),
    player(4, { name: "Ajay", status: "unsold" }),
    player(5, { name: "Vivek" }),
  ],
  feed: [],
  created: 1,
  updated: 2,
};

test("the reports agree with the auction", () => {
  assert.deepEqual(summaryRows(A).slice(0, 3), [
    ["Team", "Owner", "Players", "Purse", "Spent", "Left", "Dearest buy", "Price"],
    ["Titans", "Asha", 2, 10_000, 5500, 4500, "Rohan", 4000],
    ["Kings", "", 1, 12_000, 6000, 6000, "Kedar", 6000],
  ]);
  assert.deepEqual(summaryRows(A).slice(-5), [["Players pre-selected", 1], ["Players sold", 2], ["Players unsold", 1], ["Still to come", 1], ["Spent in all", 11_500]]);
  assert.deepEqual(squadRows(A).slice(1), [["Titans", 1, "Imran", "All-rounder", 1500, "Pre-selected"], ["Titans", 2, "Rohan", "Batter", 4000, "Bought"], ["Kings", 1, "Kedar", "", 6000, "Bought"]]);
  assert.deepEqual(playerRows(A).map((r) => r[4]).slice(1), ["Sold", "Pre-selected", "Sold", "Unsold", "Still to come"]);
  assert.deepEqual(topRows(A).slice(1).map((r) => r[1]), ["Kedar", "Rohan"], "kept players are not buys");
  assert.deepEqual(unsoldRows(A).slice(1), [["Ajay", "", "", 1000]]);
  const history = [
    { id: 1, at: Date.UTC(2026, 11, 4, 14, 12, 10), k: "bid" as const, lot: 1, player: 1, team: 1, amount: 4000, who: "owner" as const, undone: false, what: null },
    { id: 2, at: Date.UTC(2026, 11, 4, 14, 12, 30), k: "sold" as const, lot: 1, player: 1, team: 1, amount: 4000, who: "auctioneer" as const, undone: true, what: null },
    { id: 3, at: Date.UTC(2026, 11, 4, 14, 13, 0), k: "undo" as const, lot: 1, player: 1, team: 1, amount: 4000, who: "auctioneer" as const, undone: false, what: "sold" },
  ];
  assert.equal(historyLine(A, history[0]), "Titans bid for Rohan");
  assert.equal(historyLine(A, history[2]), "Undo: Rohan's sale to Titans reversed");
  const sheets = reportSheets(A, history);
  assert.deepEqual(sheets.map((s) => s.name), ["Summary", "Squads", "Players", "Top buys", "Unsold", "History"]);
  const h = sheets[5].rows;
  assert.match(String(h[1][0]), /04 Dec 2026, 7:42:10 pm/i, "India's clock");
  assert.deepEqual(h[2].slice(1), ["Rohan sold to Titans", "Rohan", "Titans", 4000, "Desk", "Yes"]);
  assert.equal(reportSheets(A, null).length, 5);
  assert.equal(fileBase(A.name), "sunday-premier-league-auction");
  assert.equal(fileBase("!!!"), "tapturf-auction");
  assert.equal(squadText(A, A.teams[0], (n) => money(n, "points")), "Titans - Sunday Premier League!\n1. Imran (All-rounder) - 1,500 pts (pre-selected)\n2. Rohan (Batter) - 4,000 pts\nSpent 5,500 pts, 4,500 pts left");
  // An owner who also plays is on the squad's text too: a line of their own first, or marked on their own row.
  const fmt = (n: number) => money(n, "points");
  const owned = (owner: string | null) => ({ ...A.teams[0], owner });
  assert.equal(squadText(A, owned("Asha Rao"), fmt, true), "Titans - Sunday Premier League!\nOwner, also plays: Asha Rao\n1. Imran (All-rounder) - 1,500 pts (pre-selected)\n2. Rohan (Batter) - 4,000 pts\nSpent 5,500 pts, 4,500 pts left");
  assert.equal(squadText(A, owned(" rohan "), fmt, true), "Titans - Sunday Premier League!\n1. Imran (All-rounder) - 1,500 pts (pre-selected)\n2. Rohan (Batter) (owner) - 4,000 pts\nSpent 5,500 pts, 4,500 pts left");
  assert.equal(squadText(A, owned("Asha Rao"), fmt, false), squadText(A, A.teams[0], fmt), "an owner who does not play is not on it");
  assert.equal(squadText(A, owned(null), fmt, true), squadText(A, A.teams[0], fmt), "nor one with no name");
});

test("the whole workbook writes and reads back", async () => {
  const book = writeXlsx(reportSheets(A, []));
  const first = await readXlsx(book, inflate);
  assert.deepEqual(first[1], ["Titans", "Asha", "2", "10000", "5500", "4500", "Rohan", "4000"]);
});

test("a picture, a PDF or picture text is refused before it is read; a real sheet is not (19 Dec 2026)", () => {
  const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)].slice(0, 16));
  const text = (s: string) => new Uint8Array([...Buffer.from(s.padEnd(16, " "))].slice(0, 16));
  assert.match(notASheet(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a), "players.csv", "") ?? "", /picture/);
  assert.match(notASheet(bytes(0xff, 0xd8, 0xff, 0xe0), "x", "") ?? "", /picture/);
  assert.match(notASheet(text("GIF89a"), "x", "") ?? "", /picture/);
  assert.match(notASheet(text("Name,Role"), "logo.svg", "") ?? "", /picture/);
  assert.match(notASheet(text("Name,Role"), "x", "image/png") ?? "", /picture/);
  assert.match(notASheet(text("%PDF-1.7"), "x", "") ?? "", /PDF/);
  assert.equal(notASheet(text("Name,Role,Base"), "players.csv", "text/csv"), null);
  assert.equal(notASheet(bytes(0x50, 0x4b, 0x03, 0x04), "players.xlsx", ""), null);
  assert.equal(notASheet(text("BMW Strikers,Bat"), "players.csv", ""), null);
  assert.match(notSheetText('<svg xmlns="http://www.w3.org/2000/svg"></svg>') ?? "", /picture/);
  assert.match(notSheetText('﻿<?xml version="1.0"?><svg/>') ?? "", /picture/);
  assert.match(notSheetText("\uFFFDPNG\n\uFFFD\uFFFDD\uFFFD\uFFFD\nabc") ?? "", /isn't a players sheet/);
  assert.equal(notSheetText("Name,Role,Base\nAsha,Bat,2000\nRavi,Bowl,1500\n"), null);
});

test("rows of broken characters or markup are skipped as not a name", () => {
  const r = sheetPlayers([["\uFFFDPNG"], ["</svg>"], ["Asha Rao"], ["270324025302Z0G1 0 U US1 0 U"]]);
  assert.deepEqual(r.players.map((p) => p.name), ["Asha Rao", "270324025302Z0G1 0 U US1 0 U"]);
  assert.deepEqual(r.skipped.map((s) => s.why), ["That row isn't a name.", "That row isn't a name."]);
});
