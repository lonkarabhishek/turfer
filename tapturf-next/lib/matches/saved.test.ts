// Run with: npm run test:matches
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { applyBoard, newBoard } from "../board/index";
import { derive, newMatch } from "../cricket/scoring";
import { playMatch } from "../turfSession/testkit";
import {
  SAVED_CARD_MAX_CHARS,
  SAVED_COPY,
  SAVED_LIST_MAX,
  SAVED_MAX,
  STATS_MAX,
  battingAverage,
  bestBowling,
  bestScore,
  economy,
  oversOf,
  playerStats,
  readSaved,
  savedTitle,
  strikeRate,
  toSavedCard,
  toSavedMatches,
  type SavedCricket,
  type SavedMatch,
} from "./saved";
import { savedCardOf } from "./savedCard";
import { keptAlready, readNotes, savedSig, settles, withNote, SAVED_NOTE_KEY } from "../../components/tools/scorer/accountSave";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const T0 = Date.UTC(2026, 10, 29, 13, 30, 0);

/** A one-over match, scored to the end: Titans 14, Strikers 8. */
const played = (id = "m77") => playMatch(newMatch({ teamA: "Titans", teamB: "Strikers", overs: 1, playersPerSide: 6 }, { id, now: T0 }), [4, 6, 1, 0, 2, 1], [1, 1, 0, 2, 4, 0]);

test("the card kept for a match is its scorecard's own numbers, and never the match", () => {
  const m = played();
  const v = derive(m);
  const built = savedCardOf(JSON.parse(JSON.stringify(m)))!;
  assert.deepEqual([built.id, built.tool, built.status, built.playedAt], ["m77", "cricket", "done", T0]);
  const c = built.card as SavedCricket;
  assert.deepEqual([c.kind, c.a, c.b, c.line, c.result], ["cricket", "Titans", "Strikers", v.headline, v.result?.text ?? null]);
  assert.equal(c.innings.length, 2);
  assert.deepEqual(c.innings.map((i) => [i.side, i.score]), v.innings.map((i) => [i.batting, i.score]));
  assert.equal(c.innings[0].bat.reduce((n, b) => n + b.r, 0) <= v.innings[0].runs, true, "batters' runs never pass the innings' total");
  assert.equal(c.innings[0].bowl.reduce((n, b) => n + b.b, 0), v.innings[0].legalBalls, "the bowlers' balls are the innings' balls");
  const text = JSON.stringify(c);
  assert.ok(text.length < 2500, `a short match is a small card (${text.length} characters)`);
  assert.ok(text.length <= SAVED_CARD_MAX_CHARS);
  assert.doesNotMatch(text, /"events"|"setup"|"type":"ball"/, "no ball by ball, no setup: only the scorecard");
  assert.deepEqual(toSavedCard(JSON.parse(text)), c, "read back from the database it is the same card");
  // Not a match, a match with no id of its own, or one with no start time: nothing is kept.
  for (const bad of [null, {}, "x", { v: 1 }, { ...m, id: "!!" }, { ...m, createdAt: 0 }]) assert.equal(savedCardOf(bad), null);
  // A match still being played has a card, and says so: the server keeps only a finished one.
  const half = newMatch({ teamA: "Titans", teamB: "Strikers", overs: 1, playersPerSide: 6 }, { id: "m78", now: T0 });
  assert.equal(savedCardOf(half)?.status, "live");
  // A scoreboard.
  const b = applyBoard(applyBoard(newBoard("football", { teamA: "Red FC", teamB: "Blue FC" }, { id: "b1", now: T0 }), { type: "start", at: T0 + 1 } as never), { type: "point", side: "a", at: T0 + 2 } as never);
  const board = savedCardOf(b)!;
  assert.deepEqual([board.id, board.tool, board.card.kind, board.card.a, board.card.b], ["b1", "board", "board", "Red FC", "Blue FC"]);
  assert.deepEqual(board.card.kind === "board" ? board.card.score : null, [1, 0]);
});

const bat = (n: string, r: number, b: number, o: string | null = "b Someone", f = 0, s = 0) => ({ n, r, b, f, s, o });
const bowl = (n: string, b: number, r: number, w: number) => ({ n, b, r, w, m: 0 });
const match = (id: string, innings: SavedCricket["innings"]): SavedMatch => ({ id, tool: "cricket", status: "done", playedAt: new Date(T0).toISOString(), card: { kind: "cricket", a: "Titans", b: "Strikers", line: "Titans won by 5 runs", result: "Titans won by 5 runs", innings, potm: null } });

test("player stats: each name's batting and bowling across the kept matches", () => {
  const stats = playerStats([
    match("m1", [
      { side: "a", score: "60/2", overs: "6.0", bat: [bat("Rohan", 40, 20, null, 4, 2), bat("Amit", 12, 10)], bowl: [bowl("Vikas", 12, 30, 1), bowl("Sameer", 6, 9, 0)] },
      { side: "b", score: "55/4", overs: "6.0", bat: [bat("Vikas", 30, 18), bat("Sameer", 0, 1)], bowl: [bowl("Rohan", 12, 14, 3), bowl("Amit", 0, 0, 0)] },
    ]),
    match("m2", [
      { side: "a", score: "45/3", overs: "5.0", bat: [bat(" rohan ", 25, 15), bat("Batter 2", 9, 9), bat("Amit", 12, 6, null)], bowl: [bowl("Vikas", 6, 4, 2), bowl("Bowler 1", 6, 20, 0)] },
    ]),
    { id: "b1", tool: "board", status: "done", playedAt: new Date(T0).toISOString(), card: { kind: "board", sport: "Football", a: "Red FC", b: "Blue FC", line: "Red FC 2-1 Blue FC", result: null, score: [2, 1], unit: "Goals", sets: [], players: [{ n: "Rohan", side: "a", t: "2 goals" }] } },
  ]);
  const of = (name: string) => stats.find((p) => p.name === name)!;
  assert.deepEqual(stats.map((p) => p.name), ["Rohan", "Vikas", "Amit", "Sameer"], "most runs first; a placeholder name is nobody; a scoreboard adds nothing");
  const rohan = of("Rohan");
  assert.deepEqual(
    { matches: rohan.matches, innings: rohan.innings, runs: rohan.runs, balls: rohan.balls, fours: rohan.fours, sixes: rohan.sixes, outs: rohan.outs, wickets: rohan.wickets, ballsBowled: rohan.ballsBowled, conceded: rohan.conceded },
    { matches: 2, innings: 2, runs: 65, balls: 35, fours: 4, sixes: 2, outs: 1, wickets: 3, ballsBowled: 12, conceded: 14 },
    "the same name in two matches, whatever its case and spaces, is one player",
  );
  assert.deepEqual([bestScore(rohan), strikeRate(rohan), battingAverage(rohan), bestBowling(rohan), economy(rohan)], ["40*", "185.7", "65.0", "3/14", "7.0"]);
  const vikas = of("Vikas");
  assert.deepEqual([vikas.wickets, bestBowling(vikas), economy(vikas), vikas.matches], [3, "2/4", "11.3", 2], "best bowling: the most wickets, then the fewest runs");
  const amit = of("Amit");
  assert.deepEqual([amit.runs, amit.outs, bestScore(amit), battingAverage(amit), bestBowling(amit), economy(amit)], [24, 1, "12*", "24.0", "-", "-"], "someone who bowled no ball has no bowling; a not out 12 beats an out 12");
  assert.deepEqual([strikeRate({ runs: 0, balls: 0 }), battingAverage({ runs: 30, outs: 0 }), bestScore({ best: 0, bestNotOut: false, innings: 0 }), oversOf(14), oversOf(12)], ["-", "-", "-", "2.2", "2.0"]);
  assert.deepEqual(playerStats([]), []);
  const many = playerStats([match("m9", [{ side: "a", score: "", overs: "", bat: Array.from({ length: 31 }, (_, i) => bat(`P${i}`, i, 1)), bowl: [] }, { side: "b", score: "", overs: "", bat: Array.from({ length: 31 }, (_, i) => bat(`Q${i}`, i, 1)), bowl: [] }, { side: "a", score: "", overs: "", bat: Array.from({ length: 31 }, (_, i) => bat(`R${i}`, i, 1)), bowl: [] }])]);
  assert.equal(many.length, STATS_MAX, "the list is capped");
});

test("the history is read back row by row, and only as a kept match", () => {
  const card = { kind: "cricket", a: "Titans", b: "Strikers", line: "Titans won", result: "Titans won", innings: [], potm: null };
  const rows = toSavedMatches([
    { id: "m1", tool: "cricket", status: "done", played_at: "2026-11-29T13:30:00+00:00", updated_at: "2026-11-29T14:00:00+00:00", card },
    { id: "m1", tool: "cricket", status: "done", played_at: "2026-11-29T13:30:00+00:00", card },
    { id: "bad id", played_at: "2026-11-29T13:30:00+00:00", card },
    { id: "m2", played_at: "never", card },
    { id: "m3", played_at: "2026-11-29T13:30:00+00:00", card: [1, 2] },
    { id: "b4", tool: "board", status: "done", played_at: "2026-11-30T05:00:00Z", card: { kind: "board", sport: "Football", a: "Red FC", b: "", line: "", result: null, score: [2, "x"], unit: "Goals", sets: ["21-15", 7], players: [{ n: "", t: "x" }] } },
    "junk",
  ]);
  assert.deepEqual(rows.map((r) => [r.id, r.tool, r.playedAt]), [["m1", "cricket", "2026-11-29T13:30:00.000Z"], ["b4", "board", "2026-11-30T05:00:00.000Z"]]);
  assert.deepEqual(rows[1].card, { kind: "board", sport: "Football", a: "Red FC", b: "", line: "", result: null, score: [2, 0], unit: "Goals", sets: ["21-15"], players: [] }, "a field that is not what it should be is emptied, never trusted");
  assert.equal(savedTitle(rows[0].card), "Titans vs Strikers");
  assert.equal(savedTitle(rows[1].card), "Red FC");
  assert.equal(savedTitle({ a: "", b: "" }), "A match");
  // The route's answer, as the Me tab reads it.
  const body = { list: rows, total: 73, stats: playerStats(rows) };
  assert.deepEqual(readSaved(JSON.parse(JSON.stringify(body))), body);
  assert.deepEqual(readSaved({ list: null, total: 0, stats: [] }), { list: null, total: 0, stats: [] }, "it can't be read right now: no list, and the tab draws nothing");
  for (const bad of [null, "x", {}, { list: "many" }]) assert.equal(readSaved(bad), null);
  assert.deepEqual([SAVED_MAX, SAVED_LIST_MAX, STATS_MAX], [300, 60, 80]);
  const sql = read("supabase/migrations/20261205_saved_matches.sql");
  assert.match(sql, /where s\.user_id = p_user_id and s\.hidden_at is null\) >= 300 then\n\s+return jsonb_build_object\('r', 'full'\);/, "300 kept an account in the migration too");
});

test("what was kept is noted on this phone, so a match is sent once as it stands", () => {
  assert.equal(SAVED_NOTE_KEY, "tapturf_saved_matches_v1");
  const sig = savedSig("user-1", "Titans won by 5 runs", 24);
  assert.notEqual(sig, savedSig("user-2", "Titans won by 5 runs", 24), "another account on the same phone has not kept it");
  assert.notEqual(sig, savedSig("user-1", "Titans won by 5 runs", 23), "an undo after the end changes the match: kept again");
  assert.notEqual(sig, savedSig("user-1", "Match tied", 24));
  let notes = withNote({}, "m1", sig);
  notes = withNote(notes, "m2", "x");
  notes = withNote(notes, "m1", "y");
  assert.deepEqual(notes, { m1: "y", m2: "x" }, "one note a match, the newest first");
  let many: Record<string, string> = {};
  for (let i = 0; i < 100; i++) many = withNote(many, `m${i}`, "s");
  assert.equal(Object.keys(many).length, 80);
  assert.ok("m99" in many && "m20" in many && !("m19" in many), "the newest 80");
  assert.deepEqual(readNotes(JSON.stringify({ m1: "a", "bad id": "b", m2: 7, m3: "x".repeat(201) })), { m1: "a" }, "only a match id against a short string");
  for (const bad of [null, "", "{", "[]", "7"]) assert.deepEqual(readNotes(bad), {});
  assert.equal(keptAlready("m1", sig), false, "with no storage (a test, a blocked browser) nothing is taken as kept");
  // Which answers settle a match as it stands, and which are tried again.
  assert.deepEqual((["ok", "removed", "bad", "full", "off", "slow", "login", "unavailable", "not_finished"] as const).filter(settles), ["ok", "removed", "bad"]);
});

test("signing in stays optional: the scorers ask nothing, and only a finished match of someone signed in is kept", () => {
  for (const tool of ["components/tools/LiveScorer.tsx", "components/tools/LiveScoreboard.tsx"]) {
    const src = read(tool);
    assert.match(src, /keepFinished\(\{ userId: auth\.user\?\.id, id: [mb]\.id, status: view\.status, headline: view\.headline, events: [mb]\.events\.length, match: [mb], token: liveToken \}\);/, `${tool}: from its own save`);
    assert.match(src, /\{index\.list\.length > 0 && <SaveOffer className="mt-6" \/>\}/, `${tool}: the offer, only once there is a match on this phone`);
    assert.doesNotMatch(src, /await keepFinished/, "never awaited");
  }
  const save = read("components/tools/scorer/accountSave.ts");
  assert.match(save, /if \(!o\.userId \|\| o\.status !== "done" \|\| now < quietUntil\) return;/, "a guest and a match still being played do nothing at all");
  // The Me tab offers this phone's finished matches once: not one already in the list, and not one settled from here as it stands.
  const tab = read("components/dashboard/SavedMatches.tsx");
  assert.match(tab, /local\.filter\(\(m\) => !kept\.has\(m\.id\) && !keptAlready\(m\.id, savedSig\(userId, m\.headline, m\.events\)\)\)/);
  assert.match(tab, /if \(busy \|\| !window\.confirm\(W\.removeSure\)\) return;/, "removing asks first");
  assert.match(tab, /if \(!userId \|\| !data \|\| data\.list === null\) return null;/, "signed out, or a history that can't be read: nothing drawn");
  const offer = read("components/matches/SaveOffer.tsx");
  assert.match(offer, /if \(!settled\) return null;/, "nothing is drawn until the sign-in is read");
  assert.doesNotMatch(offer, /aria-modal|role="dialog"|fixed inset/, "a card in the page, never a pop-up");
  assert.match(SAVED_COPY.offerSub, /^Optional\./);
  assert.match(SAVED_COPY.offerSub, /The scorer works the same without it\.$/);
  assert.doesNotMatch(JSON.stringify({ ...SAVED_COPY, latest: null, backfill: null, backfilled: null }), /\bbook|hurry|only \d|[—–]/i, "never book, no hurry, no dashes");
  // The server: the verified caller only, a finished match only, and only the compact card is kept.
  const route = read("app/api/matches/route.ts");
  assert.equal(route.split("await who(req)").length - 1, 3, "every method works out the caller from their own sign-in");
  assert.doesNotMatch(route, /userId: (body|read)|searchParams\.get\("user/, "the browser never names an account");
  const server = read("lib/matches/saved.server.ts");
  assert.match(server, /if \(built\.status !== "done"\) return "not_finished";/);
  assert.match(server, /p_card: built\.card,/);
  assert.doesNotMatch(server, /p_match: |events/, "the ball by ball match never reaches the database");
});

test("the privacy page says what is kept with the account, and that it is optional", () => {
  const page = read("app/privacy/page.tsx").replace(/\s+/g, " ");
  assert.match(page, /If you are signed in when you finish a match in the Live Cricket Scorer or the Live Scoreboard, its scorecard is also kept with your account/);
  assert.match(page, /Signing in is optional: the tools work the same without it, and then nothing of a match is kept with an account\./);
  assert.match(page, /Remove from history/);
});
