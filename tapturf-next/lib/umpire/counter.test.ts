// Run with: npm run test:toss
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { bannedCopy } from "../seo/defaults";
import { toolBySlug } from "../tools/registry";
import {
  BUZZ,
  DEFAULT_PREFS,
  DEFAULT_RULES,
  PREFS_KEY,
  SHARE_LINK_TAPS,
  TAPS_MAX,
  TOOL_PATH,
  UMPIRE_KEY,
  WORKER_URL,
  UMPIRE_COPY,
  activityText,
  countOf,
  extrasWords,
  isLegal,
  newState,
  parsePrefs,
  parseState,
  placeWords,
  rulesWords,
  stateJson,
  toRules,
  withRules,
  withTap,
  type TapKind,
  type UmpireState,
} from "./counter";

// The Umpire Counter: the count is always worked out from the taps, and the taps are the activity.

const T0 = 1_800_000_000_000;
let clock = T0;
const tap = (s: UmpireState, ...kinds: (TapKind | "undo" | "innings")[]): UmpireState => kinds.reduce((acc, k) => withTap(acc, k, (clock += 1000)), s);
const balls = (n: number): TapKind[] => Array.from({ length: n }, () => "ball" as const);

test("balls, overs and what is said on the screen", () => {
  let s = newState();
  let c = countOf(s);
  assert.deepEqual([c.innings, c.overs, c.wickets, c.canUndo, c.overDone, c.inningsDone], [1, "0.0", 0, null, false, null]);
  assert.deepEqual(placeWords(c, s.rules), { over: "Over 1", ball: "Ball 0 of 6" });
  s = tap(s, ...balls(4));
  c = countOf(s);
  assert.equal(c.overs, "0.4");
  assert.deepEqual(placeWords(c, s.rules), { over: "Over 1", ball: "Ball 4 of 6" });
  assert.deepEqual(c.thisOver, ["ball", "ball", "ball", "ball"]);
  s = tap(s, ...balls(2));
  c = countOf(s);
  assert.deepEqual([c.overs, c.over, c.ball, c.overDone], ["1.0", 1, 0, true]);
  assert.deepEqual(placeWords(c, s.rules), { over: "Over 1 done", ball: "Next: over 2" });
  assert.equal(c.thisOver.length, 6, "the finished over stays on show until the next ball");
  s = tap(s, "ball");
  c = countOf(s);
  assert.deepEqual([c.overs, c.overDone], ["1.1", false]);
  assert.deepEqual(c.thisOver, ["ball"]);
});

test("extras: a wide and a no-ball are bowled again by default, byes are balls of the over", () => {
  const s = tap(newState(), "ball", "wide", "noBall", "bye", "legBye", "dead");
  const c = countOf(s);
  assert.equal(c.overs, "0.3", "the ball, the bye and the leg bye");
  assert.deepEqual([c.wides, c.noBalls, c.byes, c.legByes, c.dead, c.deliveries], [1, 1, 1, 1, 1, 5]);
  assert.equal(extrasWords(c), "Wides 1 · No balls 1 · Byes 1 · Leg byes 1 · Dead balls 1");
  assert.equal(extrasWords(countOf(tap(newState(), "ball"))), "No extras");
  assert.deepEqual(c.thisOver, ["ball", "wide", "noBall", "bye", "legBye", "dead"]);
  assert.equal(isLegal("wide", DEFAULT_RULES), false);
  assert.equal(isLegal("wide", { ...DEFAULT_RULES, wideRebowled: false }), true);
});

test("house rules: a wide or a no-ball that counts as a ball, other over lengths", () => {
  let s = withRules(newState(), { ...DEFAULT_RULES, ballsPerOver: 4, wideRebowled: false, noBallRebowled: false }, T0);
  assert.equal(s.taps.length, 0, "rules set before the first tap are not an event");
  s = tap(s, "ball", "wide", "noBall", "ball");
  const c = countOf(s);
  assert.deepEqual([c.overs, c.overDone, c.wides, c.noBalls], ["1.0", true, 1, 1]);
  assert.equal(rulesWords(s.rules), "4 balls an over, a wide counts as a ball, a no-ball counts as a ball, free hit after a no-ball");
  assert.equal(rulesWords({ ...DEFAULT_RULES, overs: 8, wickets: 7, freeHit: false }), "6 balls an over, 8 overs, 7 wickets, wides bowled again, no-balls bowled again");
});

test("a free hit follows a no-ball, stays through a wide, and ends on the next ball of the over", () => {
  let s = tap(newState(), "noBall");
  assert.equal(countOf(s).freeHit, true);
  s = tap(s, "wide");
  assert.equal(countOf(s).freeHit, true);
  s = tap(s, "noBall");
  assert.equal(countOf(s).freeHit, true);
  s = tap(s, "ball");
  assert.equal(countOf(s).freeHit, false);
  assert.equal(countOf(tap(withRules(newState(), { ...DEFAULT_RULES, freeHit: false }, T0), "noBall")).freeHit, false);
});

test("wickets, and the innings ending on overs or wickets", () => {
  let s = withRules(newState(), { ...DEFAULT_RULES, overs: 1, wickets: 2 }, T0);
  s = tap(s, "wicket", "wide", "wicketOnly");
  let c = countOf(s);
  assert.deepEqual([c.wickets, c.overs, c.inningsDone], [2, "0.1", "wickets"]);
  s = tap(s, "undo", ...balls(5));
  c = countOf(s);
  assert.deepEqual([c.wickets, c.overs, c.inningsDone, c.overDone], [1, "1.0", "overs", true]);
  assert.deepEqual(placeWords(c, s.rules), { over: "Over 1 done", ball: "Innings over" });
  s = tap(s, "innings", "ball");
  c = countOf(s);
  assert.deepEqual([c.innings, c.overs, c.wickets, c.wides, c.inningsDone], [2, "0.1", 0, 0, null]);
});

test("undo takes back the latest standing tap, again and again, and never loses it from the activity", () => {
  let s = tap(newState(), "ball", "wide", "wicket");
  assert.equal(countOf(s).canUndo, "Wicket");
  s = tap(s, "undo");
  let c = countOf(s);
  assert.deepEqual([c.overs, c.wickets, c.wides, c.canUndo], ["0.1", 0, 1, "Wide"]);
  s = tap(s, "undo", "undo");
  c = countOf(s);
  assert.deepEqual([c.overs, c.wides, c.canUndo], ["0.0", 0, null]);
  s = tap(s, "undo");
  c = countOf(s);
  assert.equal(c.activity.length, 7, "every tap is still there");
  assert.deepEqual(c.activity.map((l) => l.label), ["Ball", "Wide", "Wicket", "Undo: Wicket", "Undo: Wide", "Undo: Ball", "Undo (nothing to take back)"]);
  assert.deepEqual(c.activity.map((l) => l.undone), [true, true, true, false, false, false, false]);
  assert.equal(c.activity[0].where, "", "a tap taken back has no place in the count");
  // A new innings can be taken back too: the count returns to where it was.
  let t = tap(newState(), "ball", "ball", "innings");
  assert.equal(countOf(t).overs, "0.0");
  t = tap(t, "undo");
  assert.deepEqual([countOf(t).innings, countOf(t).overs], [1, "0.2"]);
});

test("the activity: where the count stood after each tap, and the text that is shared", () => {
  clock = T0;
  let s = tap(newState(), "ball", "wide");
  s = withRules(s, { ...DEFAULT_RULES, overs: 5 }, (clock += 1000));
  s = tap(s, "wicket", "undo");
  const c = countOf(s);
  assert.deepEqual(c.activity.map((l) => [l.label, l.where, l.undone]), [
    ["Ball", "Innings 1 · 0.1", false],
    ["Wide", "Innings 1 · 0.1", false],
    ["Rules changed: 6 balls an over, 5 overs, wides bowled again, no-balls bowled again, free hit after a no-ball", "", false],
    ["Wicket", "", true],
    ["Undo: Wicket", "", false],
  ]);
  assert.deepEqual(c.activity.map((l) => l.at - T0), [1000, 2000, 3000, 4000, 5000]);
  const text = activityText(s, (at) => `t+${(at - T0) / 1000}s`);
  assert.equal(
    text,
    [
      "Umpire Counter on TapTurf",
      "Rules: 6 balls an over, 5 overs, wides bowled again, no-balls bowled again, free hit after a no-ball",
      "Now: innings 1, 0.1 overs, 0 wickets. Wides 1.",
      "",
      "t+1s  Ball  [Innings 1 · 0.1]",
      "t+2s  Wide  [Innings 1 · 0.1]",
      "t+3s  Rules changed: 6 balls an over, 5 overs, wides bowled again, no-balls bowled again, free hit after a no-ball",
      "t+4s  Wicket (taken back)",
      "t+5s  Undo: Wicket",
      "",
      "https://www.tapturf.in/tools/umpire-counter",
    ].join("\n"),
  );
  assert.equal(withRules(s, s.rules, T0 + 9000), s, "the same rules again are no change");
});

test("what is kept comes back as it was; junk is a fresh counter; rules out of range fall back", () => {
  const s = tap(withRules(newState(), { ...DEFAULT_RULES, ballsPerOver: 5, overs: 8, wickets: null }, T0), "ball", "wide", "undo", "innings");
  assert.deepEqual(parseState(stateJson(s)), s);
  for (const bad of [null, "", "{", "[]", "{}", JSON.stringify({ taps: 5 }), "x".repeat(500_000)]) assert.deepEqual(parseState(bad), newState());
  const mixed = parseState(JSON.stringify({ rules: { ballsPerOver: 99, overs: "8", wideRebowled: "no" }, taps: [{ k: "ball", at: T0 }, { k: "six", at: T0 }, { k: "ball" }, 7, { k: "rules", at: T0, rules: { ballsPerOver: 4 } }] }));
  assert.deepEqual(mixed.rules, DEFAULT_RULES);
  assert.deepEqual(mixed.taps, [{ k: "ball", at: T0 }, { k: "rules", at: T0, rules: { ...DEFAULT_RULES, ballsPerOver: 4 } }]);
  assert.deepEqual(toRules({ ballsPerOver: 8, overs: null, wickets: 10, wideRebowled: false, noBallRebowled: true, freeHit: false }), { ballsPerOver: 8, overs: null, wickets: 10, wideRebowled: false, noBallRebowled: true, freeHit: false });
  let many = newState();
  for (let i = 0; i < TAPS_MAX + 50; i++) many = withTap(many, "ball", T0 + i);
  assert.equal(many.taps.length, TAPS_MAX);
});

test("a long activity in a WhatsApp link: the newest taps, and it says how many of how many", () => {
  clock = T0;
  const s = tap(newState(), ...balls(SHARE_LINK_TAPS + 5));
  const whole = activityText(s, () => "t").split("\n");
  assert.equal(whole.filter((l) => l.startsWith("t  Ball")).length, SHARE_LINK_TAPS + 5);
  const cut = activityText(s, () => "t", SHARE_LINK_TAPS).split("\n");
  assert.equal(cut.filter((l) => l.startsWith("t  Ball")).length, SHARE_LINK_TAPS);
  assert.equal(cut[4], `(the last ${SHARE_LINK_TAPS} of ${SHARE_LINK_TAPS + 5} taps)`);
  assert.match(cut[cut.length - 3], /Innings 1 · 10[.]5/, "the newest tap is the last line");
  assert.equal(activityText(tap(newState(), "ball"), () => "t", SHARE_LINK_TAPS).includes("the last"), false);
});

test("the phone's two switches are kept apart from the match", () => {
  assert.deepEqual(parsePrefs(null), DEFAULT_PREFS);
  assert.deepEqual(parsePrefs("{"), DEFAULT_PREFS);
  assert.deepEqual(parsePrefs(JSON.stringify({ buzz: false, awake: "yes" })), { buzz: false, awake: DEFAULT_PREFS.awake });
  assert.notEqual(PREFS_KEY, UMPIRE_KEY);
});

test("the buzzes and the words", () => {
  for (const pattern of Object.values(BUZZ)) assert.ok(pattern.length >= 1 && pattern.every((n) => n > 0 && n <= 200));
  assert.ok(BUZZ.over.length > BUZZ.ball.length, "an over's end is felt as more than a ball");
  for (const v of Object.values(UMPIRE_COPY)) if (typeof v === "string") assert.equal(bannedCopy(v), null, v);
});

test("the tool's page: its address, a title that fits, honest words, and a worker for that page alone", () => {
  const tool = toolBySlug("umpire-counter");
  assert.ok(tool);
  assert.equal(TOOL_PATH, `/tools/${tool.slug}`);
  assert.ok(tool.title.length <= 60, `${tool.title.length}`);
  assert.ok(tool.description.length >= 120 && tool.description.length <= 165, `${tool.description.length}`);
  for (const w of [tool.title, tool.description, tool.tagline, tool.h1, tool.cta.label]) assert.equal(bannedCopy(w), null, w);
  const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8");
  // The worker: the same address the page registers, for that page's path alone, and it caches nothing else.
  const worker = read(`public${WORKER_URL}`);
  assert.match(worker, /const PAGE = "[/]tools[/]umpire-counter";/);
  assert.match(worker, /importScripts[(]"[/]sw[.]js"[)];/, "it is the push worker too");
  assert.equal((worker.match(/respondWith/g) ?? []).length, 2, "only the page and its build files are ever answered by it");
  const ui = read("components/tools/UmpireCounter.tsx");
  assert.match(ui, /register[(]WORKER_URL, [{] scope: TOOL_PATH, updateViaCache: "none" [}][)]/);
  assert.match(read("next.config.ts"), /source: "[/]umpire-sw[.]js"/);
  // Nothing tapped is sent anywhere: the screen has no fetch and no beacon of its own.
  assert.doesNotMatch(ui, /fetch[(]|sendBeacon|supabase/);
});
