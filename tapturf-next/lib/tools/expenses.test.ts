import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pageLocation } from "../analytics/ga";
import { toolBySlug } from "./registry";
import { bannedCopy } from "../seo/defaults";
import { DRAFT_KEY, EXPENSE_COPY, LIMITS, TOOL_PATH, TOOL_URL, counted, freshSplit, readDraft, withPlayers, decodeSplit, encodeSplit, extraLine, headline, nameOf, paidLines, rupees, settle, splitFromHash, splitLink, summaryText, tidy, transferLines, type Split } from "./expenses";

// The Match Expense Splitter's maths, its share text and the split a link carries. Made-up players.

const split = (o: Partial<Split> = {}): Split => ({
  title: "Sunday football",
  players: ["Asha", "Ravi", "Kiran", "Meera", "", "", "", ""],
  expenses: [
    { what: "Turf", amount: 1800, by: 0 },
    { what: "Balls", amount: 600, by: 1 },
  ],
  ...o,
});

test("an even split: each owes the same, and the fewest payments settle it", () => {
  const s = settle(split());
  assert.ok(s);
  assert.equal(s.total, 2400);
  assert.equal(s.each, 300);
  assert.equal(s.extra, 0);
  assert.equal(s.covers, null);
  assert.deepEqual(s.paid, [1800, 600, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(s.balance, [1500, 300, -300, -300, -300, -300, -300, -300]);
  // Six people owe; one of them pays Ravi, the rest pay Asha. Money in equals money out.
  assert.equal(s.transfers.length, 6);
  assert.equal(s.transfers.reduce((a, t) => a + t.amount, 0), 1800);
  assert.equal(s.transfers.filter((t) => t.to === 0).reduce((a, t) => a + t.amount, 0), 1500);
  assert.equal(s.transfers.filter((t) => t.to === 1).reduce((a, t) => a + t.amount, 0), 300);
  assert.ok(s.transfers.every((t) => t.amount > 0 && t.from !== t.to));
});

test("a total that does not divide: everyone owes a round amount and the biggest payer covers the rest", () => {
  const s = settle(split({ players: ["Asha", "Ravi", "Kiran"], expenses: [{ what: "Turf", amount: 1000, by: 0 }] }));
  assert.ok(s);
  assert.equal(s.each, 333);
  assert.equal(s.extra, 1);
  assert.equal(s.covers, 0);
  assert.deepEqual(s.balance, [666, -333, -333]);
  assert.deepEqual(s.transfers, [{ from: 1, to: 0, amount: 333 }, { from: 2, to: 0, amount: 333 }]);
  assert.equal(extraLine(split({ players: ["Asha", "Ravi", "Kiran"] }), s), "Asha covers the last ₹1.");
});

test("the leftover rupees go to the payer who keeps the payments clean", () => {
  // Asha paid 1,800 and Ravi 601 between 8: with Ravi covering the last rupee nobody pays anybody a single rupee.
  const sp = split({ expenses: [{ what: "Turf", amount: 1800, by: 0 }, { what: "Balls", amount: 601, by: 1 }] });
  const s = settle(sp);
  assert.ok(s);
  assert.equal(s.each, 300);
  assert.equal(s.extra, 1);
  assert.equal(s.covers, 1);
  assert.equal(extraLine(sp, s), "Ravi covers the last ₹1.");
  assert.equal(s.transfers.length, 6);
  assert.ok(s.transfers.every((t) => t.amount === 300));
});

test("every split settles to zero, whatever is typed", () => {
  let seed = 7;
  const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let k = 0; k < 400; k++) {
    const n = 2 + rnd(29);
    const sp: Split = { title: "", players: Array.from({ length: n }, () => ""), expenses: Array.from({ length: 1 + rnd(12) }, () => ({ what: "x", amount: 1 + rnd(20000), by: rnd(n) })) };
    const s = settle(sp);
    assert.ok(s);
    const after = [...s.balance];
    for (const t of s.transfers) {
      assert.ok(t.amount > 0);
      after[t.from] += t.amount;
      after[t.to] -= t.amount;
    }
    assert.ok(after.every((b) => b === 0), `left over: ${after}`);
    assert.equal(s.balance.reduce((a, b) => a + b, 0), 0);
    assert.ok(s.transfers.length <= n - 1, "never more payments than players less one");
    assert.ok(s.extra >= 0 && s.extra < n);
  }
});

test("nothing to split: one player, no amount, a payer who is nobody", () => {
  assert.equal(settle(split({ players: ["Asha"] })), null);
  assert.equal(settle(split({ expenses: [] })), null);
  assert.equal(settle(split({ expenses: [{ what: "Turf", amount: 0, by: 0 }] })), null);
  assert.equal(settle(split({ expenses: [{ what: "Turf", amount: 500, by: 9 }] })), null);
  assert.equal(settle(split({ players: Array.from({ length: 31 }, () => "") })), null);
  // Rows that are not expenses are left out; the rest still split.
  const sp = split({ expenses: [{ what: "Turf", amount: 800, by: 0 }, { what: "", amount: 12.5, by: 0 }, { what: "x", amount: -5, by: 1 }, { what: "x", amount: 300000, by: 1 }] });
  assert.equal(counted(sp).length, 1);
  assert.equal(settle(sp)?.total, 800);
  // Everyone paid their own share.
  const even = settle({ title: "", players: ["A", "B"], expenses: [{ what: "Turf", amount: 400, by: 0 }, { what: "Balls", amount: 400, by: 1 }] });
  assert.deepEqual(even?.transfers, []);
});

test("the words: names, rupees, who paid and who pays whom", () => {
  const sp = split();
  const s = settle(sp);
  assert.ok(s);
  assert.equal(nameOf(sp, 0), "Asha");
  assert.equal(nameOf(sp, 4), "Player 5");
  assert.equal(rupees(180000), "₹1,80,000");
  assert.equal(headline(sp, s), "₹2,400 · 8 players · ₹300 each");
  assert.deepEqual(paidLines(sp, s), ["Asha ₹1,800 (Turf)", "Ravi ₹600 (Balls)"]);
  assert.deepEqual(transferLines(sp, s).slice(0, 2), ["Kiran pays Asha ₹300", "Meera pays Asha ₹300"]);
  assert.equal(extraLine(sp, s), null);
  assert.equal(
    summaryText(sp, s),
    ["Match expenses: Sunday football", "₹2,400 · 8 players · ₹300 each", "", "Paid by", "• Asha ₹1,800 (Turf)", "• Ravi ₹600 (Balls)", "", "To settle", "• Kiran pays Asha ₹300", "• Meera pays Asha ₹300", "• Player 5 pays Asha ₹300", "• Player 6 pays Asha ₹300", "• Player 7 pays Asha ₹300", "• Player 8 pays Ravi ₹300", "", `Split on TapTurf: ${TOOL_URL}`].join("\n"),
  );
  const even = { title: "", players: ["A", "B"], expenses: [{ what: "Turf", amount: 400, by: 0 }, { what: "Turf", amount: 400, by: 1 }] };
  assert.match(summaryText(even, settle(even)!), /^Match expenses\n₹800 · 2 players · ₹400 each\n\nPaid by\n• A ₹400 \(Turf\)\n• B ₹400 \(Turf\)\n\nAll settled: everyone paid their share\./);
  // One payer of two things: each said once.
  const two = split({ expenses: [{ what: "Turf", amount: 1000, by: 0 }, { what: "Water", amount: 200, by: 0 }, { what: "Turf", amount: 400, by: 0 }] });
  assert.deepEqual(paidLines(two, settle(two)!), ["Asha ₹1,600 (Turf, Water)"]);
  for (const w of Object.values(EXPENSE_COPY).flat()) assert.doesNotMatch(w, /\bbook|[—–]/i, w);
});

test("a split in a link: it comes back as it went, and junk is never half read", () => {
  const sp = split({ title: "  Sunday   football ", players: ["Asha", " Ravi ", "किरण", "", "", "", "", ""] });
  const code = encodeSplit(sp);
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  const back = decodeSplit(code);
  assert.deepEqual(back, { title: "Sunday football", players: ["Asha", "Ravi", "किरण", "", "", "", "", ""], expenses: [{ what: "Turf", amount: 1800, by: 0 }, { what: "Balls", amount: 600, by: 1 }] });
  assert.deepEqual(settle(back!), settle(tidy(sp)));
  const link = splitLink(sp);
  assert.ok(link.startsWith(`${TOOL_URL}#s=`));
  assert.deepEqual(splitFromHash(new URL(link).hash), back);
  assert.equal(splitFromHash(""), null);
  assert.equal(splitFromHash("#how-it-works"), null);
  assert.equal(splitFromHash("#s="), null);
  const enc = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
  for (const bad of [
    "",
    "!!!",
    "x".repeat(7000),
    Buffer.from("not json").toString("base64url"),
    enc([]),
    enc({ p: ["A"], e: [["Turf", 100, 0]] }),
    enc({ p: ["A", "B"], e: [] }),
    enc({ p: ["A", "B"], e: [["Turf", 100, 2]] }),
    enc({ p: ["A", "B"], e: [["Turf", 0, 0]] }),
    enc({ p: ["A", "B"], e: [["Turf", 1.5, 0]] }),
    enc({ p: ["A", "B"], e: [["Turf", "100", 0]] }),
    enc({ p: ["A", "B"], e: [["Turf", 100]] }),
    enc({ p: ["A", 5], e: [["Turf", 100, 0]] }),
    enc({ p: Array(31).fill("A"), e: [["Turf", 100, 0]] }),
    enc({ p: ["A", "B"], e: Array(13).fill(["Turf", 100, 0]) }),
    enc({ t: 5, p: ["A", "B"], e: [["Turf", 100, 0]] }),
    enc({ p: ["A", "x".repeat(60)], e: [["Turf", 100, 0]] }),
  ])
    assert.equal(decodeSplit(bad), null, bad.slice(0, 40));
  // The biggest split a link can carry stays a link a chat app will take.
  const big: Split = { title: "x".repeat(40), players: Array.from({ length: LIMITS.players }, () => "x".repeat(LIMITS.name)), expenses: Array.from({ length: LIMITS.expenses }, (_, i) => ({ what: "x".repeat(LIMITS.what), amount: LIMITS.amount, by: i })) };
  assert.ok(splitLink(big).length < 2000, String(splitLink(big).length));
  // Markup in a name is only ever text.
  assert.equal(decodeSplit(enc({ p: ["<b>A</b>", "B"], e: [["Turf", 100, 0]] }))?.players[0], "<b>A</b>");
});

test("what the phone keeps: the form as typed, read back strictly", () => {
  assert.equal(DRAFT_KEY, "tapturf_expenses_v1");
  const fresh = freshSplit();
  assert.equal(fresh.players.length, 6);
  assert.equal(settle(fresh), null, "a fresh form has nothing to split yet");
  assert.deepEqual(readDraft(JSON.stringify(fresh)), fresh, "a row without an amount comes back too");
  const typed = split({ expenses: [{ what: "Turf", amount: 1800, by: 0 }, { what: "", amount: 0, by: 3 }] });
  assert.deepEqual(readDraft(JSON.stringify(typed)), typed);
  for (const bad of [null, "", "{", "[]", JSON.stringify({ title: 5, players: ["a", "b"], expenses: [] }), JSON.stringify({ title: "", players: ["a"], expenses: [{ what: "", amount: 0, by: 0 }] }), JSON.stringify({ title: "", players: ["a", "b"], expenses: [{ what: "", amount: -1, by: 0 }] }), JSON.stringify({ title: "", players: ["a", "b"], expenses: [{ what: "", amount: 1.5, by: 0 }] }), "x".repeat(9000)])
    assert.equal(readDraft(bad), null, String(bad).slice(0, 40));
  // A payer past the last player is pulled back in.
  assert.equal(readDraft(JSON.stringify({ title: "", players: ["a", "b"], expenses: [{ what: "Turf", amount: 10, by: 7 }] }))?.expenses[0].by, 1);
});

test("changing how many played keeps the names, and a payer who left becomes the first player", () => {
  const sp = split({ expenses: [{ what: "Turf", amount: 900, by: 3 }] });
  assert.deepEqual(withPlayers(sp, 3).players, ["Asha", "Ravi", "Kiran"]);
  assert.equal(withPlayers(sp, 3).expenses[0].by, 0);
  assert.equal(withPlayers(sp, 5).expenses[0].by, 3);
  assert.equal(withPlayers(sp, 12).players.length, 12);
  assert.equal(withPlayers(sp, 1).players.length, 2);
  assert.equal(withPlayers(sp, 99).players.length, LIMITS.players);
});

test("the tool's page: its address, a title that fits, and honest words", () => {
  const tool = toolBySlug("match-expense-splitter");
  assert.ok(tool);
  assert.equal(TOOL_PATH, `/tools/${tool.slug}`);
  assert.equal(TOOL_URL, `https://www.tapturf.in/tools/${tool.slug}`);
  assert.ok(tool.title.length <= 60, `${tool.title.length}`);
  assert.ok(tool.description.length >= 120 && tool.description.length <= 165, `${tool.description.length}`);
  for (const w of [tool.title, tool.description, tool.tagline, tool.h1, tool.cta.label, ...Object.values(EXPENSE_COPY).flat()]) assert.equal(bannedCopy(w), null, w);
});

test("a shared split never reaches analytics: events carry the address without what follows the #", () => {
  const at = (pathname: string, search = "") => pageLocation({ origin: "https://www.tapturf.in", pathname, search });
  assert.equal(at("/tools/match-expense-splitter"), "https://www.tapturf.in/tools/match-expense-splitter");
  assert.equal(at("/turfs", "?q=kings"), "https://www.tapturf.in/turfs?q=kings");
  assert.equal(at("/map", "?lat=18.5&lng=73.8"), "https://www.tapturf.in/map", "nor where the map looks");
  // Every event goes out with that address, and the tool takes the split off the address before it counts anything.
  const ga = fs.readFileSync(path.join(process.cwd(), "lib/analytics/ga.ts"), "utf8");
  assert.match(ga, /gtag\?\.\("event", name, \{ page_location: pageLocation\(\), \.\.\.params \}\)/);
  const tool = fs.readFileSync(path.join(process.cwd(), "components/tools/ExpenseSplitter.tsx"), "utf8");
  assert.ok(tool.indexOf("window.history.replaceState(") < tool.indexOf('trackTool("tool_opened"'), "the address is cleaned first");
  assert.doesNotMatch(tool, /fetch\(/);
});
