// Run with: npm run test:tournament
import { test } from "node:test";
import assert from "node:assert/strict";
import { HANDOFF_FOR_MS, SCORE_LINKS_MAX, STORE_MAX, bindingLinked, bindingOfHandoff, dueBinding, keep, readBindings, readHandoff, readScoreAsk, readStore, takeHandoff, withBinding, type ScoreBinding, type ScoreHandoff } from "./store";

const S = "cd".repeat(32);

test("the organiser's record: malformed entries left out, never thrown", () => {
  assert.deepEqual(readStore(null), { v: 1, list: {} });
  assert.deepEqual(readStore("{"), { v: 1, list: {} });
  const raw = JSON.stringify({ v: 1, list: { abcdefghijkl: { secret: S, name: "League", at: 5, acct: "u1" }, BAD: { secret: S }, abcdefghijkm: { secret: "short" } } });
  assert.deepEqual(readStore(raw), { v: 1, list: { abcdefghijkl: { secret: S, name: "League", at: 5, acct: "u1" } } });
});

test("kept newest first, at most STORE_MAX", () => {
  let s = readStore(null);
  for (let i = 0; i < STORE_MAX + 5; i++) s = keep(s, `code${String(i).padStart(8, "0")}`, { secret: S, name: `T${i}`, at: i });
  const codes = Object.keys(s.list);
  assert.equal(codes.length, STORE_MAX);
  assert.ok(!codes.includes("code00000000"), "the oldest went");
  assert.ok(codes.includes(`code${String(STORE_MAX + 4).padStart(8, "0")}`));
});

const h: ScoreHandoff = { code: "abcdefghijkl", fixture: 3, title: "League · Match 3", teamA: "Titans", teamB: "Strikers", overs: 6, venue: "", home: null, away: null, at: 1_000 };

test("the score hand-off: taken once, for its fixture, while fresh", () => {
  const back = readHandoff(JSON.stringify(h))!;
  assert.deepEqual(back, h);
  assert.equal(takeHandoff(back, "abcdefghijkl", 3, 2_000), back);
  assert.equal(takeHandoff(back, "abcdefghijkl", 4, 2_000), null, "another fixture");
  assert.equal(takeHandoff(back, "zzzzzzzzzzzz", 3, 2_000), null, "another tournament");
  assert.equal(takeHandoff(back, "abcdefghijkl", 3, 1_000 + HANDOFF_FOR_MS), null, "too old");
  assert.equal(takeHandoff({ ...back, matchId: "m1" }, "abcdefghijkl", 3, 2_000), null, "already has its match");
  assert.equal(readHandoff(JSON.stringify({ ...h, teamA: "" })), null);
  assert.equal(readHandoff(JSON.stringify({ ...h, overs: 500 }))!.overs, 6);
  assert.equal(readHandoff(JSON.stringify({ ...h, linked: "abcdefghijkl", matchId: "m1" }))!.linked, "abcdefghijkl");
  // The two sides' players, from the tournament's auction squads: names only, a few of them, never a list in one string.
  const squads = readHandoff(JSON.stringify({ ...h, playersA: ["Rohan Patil", "Imran", "", "a,b", 7, "x".repeat(41)], playersB: Array.from({ length: 40 }, (_, i) => `P${i}`) }))!;
  assert.deepEqual(squads.playersA, ["Rohan Patil", "Imran"]);
  assert.equal(squads.playersB?.length, 30);
  // Of those, the ones the auction links to a profile: a name and a real username each, anything else left out.
  const linked = readHandoff(JSON.stringify({ ...h, profilesA: [{ name: "Rohan Patil", u: "rohan_p" }, { name: "Imran", u: "NOT ONE" }, { name: "", u: "ghost_one" }], profilesB: "junk" }))!;
  assert.deepEqual(linked.profilesA, [{ name: "Rohan Patil", u: "rohan_p" }]);
  assert.equal("profilesB" in linked, false);
  assert.equal("profilesA" in readHandoff(JSON.stringify(h))!, false, "a hand-off with none carries none");
  assert.equal(readHandoff(JSON.stringify({ ...h, playersA: "Rohan" }))!.playersA, undefined);
  assert.equal(back.playersA, undefined, "a hand-off without squads has none");
});

test("the scorer's query: read once and taken out", () => {
  assert.deepEqual(readScoreAsk("?tournament=abcdefghijkl&fixture=3&live=1"), { code: "abcdefghijkl", fixture: 3, rest: "?live=1" });
  assert.deepEqual(readScoreAsk("?tournament=BAD&fixture=x"), { code: null, fixture: null, rest: "" });
  assert.deepEqual(readScoreAsk(""), { code: null, fixture: null, rest: "" });
});

test("every tournament match the phone started is remembered, so each is linked when its live link comes on", () => {
  const b = (matchId: string, fixture: number, at: number, over: Partial<ScoreBinding> = {}): ScoreBinding => ({ matchId, code: "abcdefghijkl", fixture, title: `League · Match ${fixture}`, home: null, away: null, at, ...over });
  // Read back whole; anything malformed is left out, never thrown.
  assert.deepEqual(readBindings(null), []);
  assert.deepEqual(readBindings("{"), []);
  const raw = JSON.stringify({ v: 1, list: [b("m1", 1, 10), { matchId: "", code: "abcdefghijkl", fixture: 2, at: 1 }, { ...b("m2", 2, 20), code: "BAD" }, { ...b("m3", 0, 30) }, b("m4", 4, 40, { linked: "aaaaaaaaaaaa", home: 2, away: 99 as never }), b("m1", 5, 50)] });
  assert.deepEqual(readBindings(raw), [{ ...b("m4", 4, 40, { linked: "aaaaaaaaaaaa", home: 2 }), away: null }, b("m1", 1, 10)], "newest first, one note a match");
  // The match before is not forgotten when the next is started (the hand-off had one slot).
  let list = withBinding([], b("m1", 1, 10));
  list = withBinding(list, b("m2", 2, 20));
  assert.deepEqual(list.map((x) => x.matchId), ["m2", "m1"]);
  // A match started again: the fixture has one match at a time, so the old one can never link itself over the new.
  list = withBinding(list, b("m9", 1, 30));
  assert.deepEqual(list.map((x) => [x.matchId, x.fixture]), [["m9", 1], ["m2", 2]]);
  // The same match noted again replaces its note; another tournament's fixture 1 is another fixture.
  list = withBinding(list, b("m9", 1, 31, { linked: "bbbbbbbbbbbb" }));
  list = withBinding(list, { ...b("z1", 1, 5), code: "zzzzzzzzzzzz" });
  assert.deepEqual(list.map((x) => x.matchId), ["m9", "m2", "z1"]);
  let many: ScoreBinding[] = [];
  for (let i = 0; i < SCORE_LINKS_MAX + 5; i++) many = withBinding(many, b(`m${i}`, i + 1, i));
  assert.equal(many.length, SCORE_LINKS_MAX);
  assert.ok(!many.some((x) => x.matchId === "m0"), "the oldest went");
  // The one slot from before the list is still honoured once.
  assert.equal(bindingOfHandoff(h), null, "a hand-off no match took is no note");
  assert.deepEqual(bindingOfHandoff({ ...h, matchId: "m1", linked: "aaaaaaaaaaaa" }), { matchId: "m1", code: h.code, fixture: 3, title: h.title, home: null, away: null, at: h.at, linked: "aaaaaaaaaaaa" });
  // Linked: to the code its live link has now; a new link's code is not linked yet.
  assert.equal(bindingLinked(b("m1", 1, 1), "aaaaaaaaaaaa"), false);
  assert.equal(bindingLinked(b("m1", 1, 1, { linked: "aaaaaaaaaaaa" }), "aaaaaaaaaaaa"), true);
  assert.equal(bindingLinked(b("m1", 1, 1, { linked: "aaaaaaaaaaaa" }), null), true, "the link is off: the fixture keeps what it had");
  assert.equal(bindingLinked(b("m1", 1, 1, { linked: "aaaaaaaaaaaa" }), "cccccccccccc"), false);
  // What to link next: the newest match whose live link has a code its fixture does not know, where this phone holds the secret.
  const codes: Record<string, string> = { m2: "cccccccccccc", m9: "bbbbbbbbbbbb", z1: "dddddddddddd" };
  const due = dueBinding(list, (id) => codes[id] ?? null, (code) => (code === "abcdefghijkl" ? S : null));
  assert.deepEqual([due?.binding.matchId, due?.live, due?.secret], ["m2", "cccccccccccc", S], "m9 is linked already, and z1's tournament is not this phone's to change");
  assert.equal(dueBinding(list, () => null, () => S), null, "no live link is on: nothing to do");
  assert.equal(dueBinding(list.map((x) => ({ ...x, linked: codes[x.matchId] })), (id) => codes[id] ?? null, () => S), null, "all linked");
});
