import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COINS,
  FUNNEL_STEPS,
  HANDOFF_MAX_MS,
  HISTORY_MAX,
  ORDER_MAX,
  TOSS_COPY,
  agoWords,
  battingFirst,
  callLine,
  coinStyleOf,
  decisionLine,
  handoffNote,
  handoffOf,
  historyLines,
  orderNames,
  orderText,
  parseHistory,
  readHandoff,
  shuffled,
  teamName,
  toRecord,
  tossCardOf,
  tossShareText,
  winnerOf,
  withToss,
  type TossRecord,
} from "./tossMatch";
import { AFTER_TOSS_MS, funnelNext, readNote } from "./tossFunnel";

// The Cricket Toss beyond the flip: Match Mode's words, the kept tosses, the hand-off, the batting order, the funnel.

const T0 = 1_800_000_000_000;
const rec = (o: Partial<TossRecord> = {}): TossRecord => ({ at: T0, face: "heads", call: "heads", pick: null, teams: { a: "Titans", b: "Strikers", caller: "a" }, ...o });

test("Match Mode: who won, who bats first, and the line that records it", () => {
  assert.equal(winnerOf(rec()), "a", "the caller called it right");
  assert.equal(winnerOf(rec({ face: "tails" })), "b", "called wrong: the other team wins");
  assert.equal(winnerOf(rec({ teams: { a: "Titans", b: "Strikers", caller: "b" }, face: "tails" })), "a");
  assert.equal(decisionLine(rec()), "Titans won the toss.");
  assert.equal(decisionLine(rec({ pick: "bat" })), "Titans won the toss and chose to bat.");
  assert.equal(decisionLine(rec({ face: "tails", pick: "bowl" })), "Strikers won the toss and chose to bowl.");
  assert.equal(battingFirst(rec({ pick: "bat" })), "a");
  assert.equal(battingFirst(rec({ pick: "bowl" })), "b");
  assert.equal(battingFirst(rec({ face: "tails", pick: "bowl" })), "a", "Strikers won and bowl, so Titans bat");
  assert.equal(battingFirst(rec()), null, "not chosen yet");
  assert.equal(callLine(rec({ face: "tails" })), "Titans called heads. It's tails.");
  // Names not typed: Team A and Team B.
  assert.equal(teamName({ a: " ", b: "", caller: "a" }, "a"), "Team A");
  assert.equal(decisionLine(rec({ teams: { a: "", b: "", caller: "b" } })), "Team B won the toss.");
});

test("a quick toss says what it always said", () => {
  const q = rec({ teams: null });
  assert.equal(winnerOf(q), null);
  assert.equal(decisionLine(q), "You won the toss.");
  assert.equal(decisionLine({ ...q, pick: "bat" }), "You won the toss and chose to bat.");
  assert.equal(decisionLine({ ...q, face: "tails" }), "You lost the toss.");
  assert.equal(battingFirst({ ...q, pick: "bat" }), null, "no teams, so nobody to name");
  assert.equal(callLine(q), "Called heads. It's heads.");
});

test("what is shared: the WhatsApp text and the picture's words", () => {
  assert.equal(tossShareText(rec({ pick: "bat" })), "Toss: Titans vs Strikers\nTitans called heads. It's heads.\n*Titans won the toss and chose to bat.*\nFlipped on TapTurf: https://www.tapturf.in/tools/cricket-toss");
  assert.equal(tossShareText(rec({ teams: null, face: "tails" }), "http://x/t"), "Coin toss\nCalled heads. It's tails.\n*You lost the toss.*\nFlipped on TapTurf: http://x/t");
  assert.deepEqual(tossCardOf(rec({ pick: "bowl" })), { eyebrow: "THE TOSS", face: "HEADS", headline: "Titans won the toss", line: "Strikers bat first", match: "Titans vs Strikers", footer: "Flipped on TapTurf · tapturf.in/tools/cricket-toss", fileName: "tapturf-toss.png" });
  assert.equal(tossCardOf(rec()).line, "Titans called heads. It's heads.", "before bat or bowl is chosen");
  const quick = tossCardOf(rec({ teams: null, pick: "bat" }));
  assert.deepEqual([quick.headline, quick.line, quick.match], ["Called it right", "Chose to bat", null]);
  assert.equal(tossCardOf(rec({ teams: null, face: "tails" })).headline, "Called it wrong");
});

test("the last tosses: newest first, twenty at most, a chosen bat or bowl replaces its toss, junk is left out", () => {
  let list: TossRecord[] = [];
  for (let i = 0; i < 25; i++) list = withToss(list, rec({ at: T0 + i }));
  assert.equal(list.length, HISTORY_MAX);
  assert.equal(list[0].at, T0 + 24);
  list = withToss(list, rec({ at: T0 + 24, pick: "bat" }));
  assert.equal(list.length, HISTORY_MAX);
  assert.equal(list[0].pick, "bat");
  assert.deepEqual(parseHistory(JSON.stringify(list)), list);
  assert.deepEqual(parseHistory(JSON.stringify([rec(), { at: "x" }, 5, rec({ at: T0 + 1, teams: null }), { ...rec(), teams: { a: 1 } }])).map((r) => r.at), [T0, T0 + 1]);
  for (const bad of [null, "", "{", "{}", "x".repeat(30_000)]) assert.deepEqual(parseHistory(bad), []);
  assert.equal(toRecord({ ...rec(), pick: "field" })?.pick, null);
  assert.equal(toRecord({ ...rec(), teams: { a: "x".repeat(60), b: "<b>", caller: "a" } })?.teams?.a.length, 24);
  assert.deepEqual(historyLines(rec({ pick: "bat" }), T0 + 2 * 3_600_000), { main: "Titans won the toss and chose to bat.", sub: "Titans vs Strikers · heads · 2 h ago" });
  assert.deepEqual(historyLines(rec({ teams: null, face: "tails" }), T0 + 30_000), { main: "You lost the toss.", sub: "tails · just now" });
  assert.equal(agoWords(T0, T0 + 5 * 60_000), "5 min ago");
  assert.equal(agoWords(T0, T0 + 26 * 3_600_000), "yesterday");
  assert.equal(agoWords(T0, T0 + 3 * 86_400_000), "3 days ago");
  assert.match(agoWords(T0, T0 + 30 * 86_400_000), /^\d{1,2} [A-Z][a-z]{2}$/);
});

test("the hand-off to the scorer: the teams and who bats first, for half an hour, this toss only", () => {
  assert.equal(handoffOf(rec({ teams: null }), T0), null, "a quick toss has nothing to carry");
  const h = handoffOf(rec({ face: "tails", pick: "bowl" }), T0);
  assert.deepEqual(h, { teamA: "Titans", teamB: "Strikers", first: "a", at: T0 });
  assert.deepEqual(readHandoff(JSON.stringify(h), T0 + 60_000), h);
  assert.equal(readHandoff(JSON.stringify(h), T0 + HANDOFF_MAX_MS + 1), null, "too old");
  assert.equal(readHandoff(JSON.stringify(h), T0 - 5 * 60_000), null, "from the future");
  for (const bad of [null, "", "{", "[]", JSON.stringify({ teamA: "", teamB: "B", at: T0 }), JSON.stringify({ teamA: 5, teamB: "B", at: T0 }), "x".repeat(700)]) assert.equal(readHandoff(bad, T0), null);
  assert.equal(readHandoff(JSON.stringify({ ...h, first: "c" }), T0)?.first, null);
  assert.equal(handoffNote(h!), "From your toss: Titans bat first.");
  assert.equal(handoffNote({ ...h!, first: null }), "From your toss: Titans vs Strikers.");
});

test("a random batting order: every name once, fairly", () => {
  assert.deepEqual(orderNames("Asha\n ravi ,Kiran\n\nasha\nMeera"), ["Asha", "ravi", "Kiran", "Meera"]);
  assert.equal(orderNames(Array.from({ length: 30 }, (_, i) => `P${i}`).join("\n")).length, ORDER_MAX);
  const names = ["A", "B", "C", "D", "E"];
  let seed = 11;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const firsts: Record<string, number> = {};
  for (let i = 0; i < 5000; i++) {
    const o = shuffled(names, rand);
    assert.deepEqual([...o].sort(), names);
    firsts[o[0]] = (firsts[o[0]] ?? 0) + 1;
  }
  for (const n of names) assert.ok(firsts[n] > 800 && firsts[n] < 1200, `${n} opens ${firsts[n]} of 5000`);
  assert.deepEqual(shuffled(names, () => 0.999999), names.slice(), "the top of the range never reaches past the list");
  assert.deepEqual(names, ["A", "B", "C", "D", "E"], "the list handed in is left as it was");
  assert.equal(orderText(["Asha", "Ravi"], "Titans"), "Batting order: Titans\n1. Asha\n2. Ravi\nShuffled on TapTurf: https://www.tapturf.in/tools/cricket-toss");
});

test("the coin's looks, and the words", () => {
  assert.deepEqual(COINS.map((c) => c.id), ["gold", "silver", "turf"]);
  assert.equal(coinStyleOf("silver"), "silver");
  for (const v of [null, "", "rainbow", 5]) assert.equal(coinStyleOf(v), "gold");
  for (const w of Object.values(TOSS_COPY)) assert.doesNotMatch(typeof w === "function" ? w("A", "B") : w, /\bbook|[—–]/i);
});

test("the funnel: a step counts once for a toss, only in the hour after it", () => {
  assert.deepEqual([...FUNNEL_STEPS], ["toss", "share", "tool", "scorer", "signup", "match", "game"]);
  assert.deepEqual(funnelNext(null, "share", T0), { note: null, count: false }, "no toss in this tab: nothing is counted");
  const a = funnelNext(null, "toss", T0);
  assert.deepEqual(a, { note: { at: T0, done: [] }, count: true });
  const b = funnelNext(a.note, "share", T0 + 5_000);
  assert.deepEqual(b, { note: { at: T0, done: ["share"] }, count: true });
  assert.equal(funnelNext(b.note, "share", T0 + 9_000).count, false, "the same toss shared twice is one share");
  assert.equal(funnelNext(b.note, "match", T0 + AFTER_TOSS_MS).count, true);
  assert.equal(funnelNext(b.note, "match", T0 + AFTER_TOSS_MS + 1).count, false, "an hour later it is no longer the toss's doing");
  // A new toss starts over: its own share counts again.
  const c = funnelNext(b.note, "toss", T0 + 60_000);
  assert.deepEqual(c.note, { at: T0 + 60_000, done: [] });
  assert.equal(funnelNext(c.note, "share", T0 + 61_000).count, true);
  assert.deepEqual(readNote(JSON.stringify({ at: T0, done: ["share", "nonsense", 5] })), { at: T0, done: ["share"] });
  for (const bad of [null, "", "{", "[]", JSON.stringify({ at: "x", done: [] }), "x".repeat(400)]) assert.equal(readNote(bad), null);
});
