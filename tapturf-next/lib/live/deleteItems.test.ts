// Run with: npm run test:live
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DELETE_FN, DELETE_TYPE_PROMPT, deleteError, deleteLines, deleteTitle, parseDeleteBody, toDeleteAnswer, typedDelete } from "./deleteItems";
import { SCORER_SWITCH, scoredByLine, toScorer } from "./scorer";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const SECRET = "a".repeat(64);

// The site owner, 16 Dec 2026: "Give option to delete matches, tournaments etc for the scorer, organiser",
// "confirm twice and thrice with way like type Delete to confirm delete", "Delete stats too".

test("a body: asking needs nothing, deleting needs the typed word", () => {
  assert.deepEqual(parseDeleteBody(null), { secret: null, apply: false });
  assert.deepEqual(parseDeleteBody({}), { secret: null, apply: false });
  assert.deepEqual(parseDeleteBody({ secret: SECRET }), { secret: SECRET, apply: false });
  assert.equal(parseDeleteBody({ secret: SECRET, apply: true }), null, "apply without the typed word");
  assert.equal(parseDeleteBody({ secret: SECRET, apply: true, confirm: "yes" }), null);
  assert.deepEqual(parseDeleteBody({ secret: SECRET, apply: true, confirm: " delete " }), { secret: SECRET, apply: true });
  assert.deepEqual(parseDeleteBody({ apply: true, confirm: "Delete" }), { secret: null, apply: true }, "a signed-in owner sends no secret");
  for (const bad of [{ secret: "x" }, { secret: "A".repeat(64) }, { apply: "true" }, [], "s", 3]) assert.equal(parseDeleteBody(bad), null, JSON.stringify(bad));
  assert.equal(typedDelete("DELETE"), true);
  assert.equal(typedDelete("Delet"), false);
  assert.equal(typedDelete(null), false);
});

test("the database's answers", () => {
  assert.deepEqual(toDeleteAnswer("match", { r: "gone" }), { error: "gone" });
  assert.deepEqual(toDeleteAnswer("match", { r: "bad" }), { error: "bad" });
  assert.deepEqual(toDeleteAnswer("match", { r: "unavailable" }), { error: "unavailable" });
  assert.deepEqual(toDeleteAnswer("match", null), { error: "unavailable" });
  assert.deepEqual(toDeleteAnswer("tournament", { r: "ok", mine: false }), { error: "forbidden" });
  assert.deepEqual(toDeleteAnswer("match", { r: "ok", mine: true, players: 3, shows: true, tournaments: ["abcdefghijk1"] }), {
    ask: { kind: "match", name: null, players: 3, matches: 0, teams: 0, inTournament: true },
  });
  assert.deepEqual(toDeleteAnswer("tournament", { r: "ok", mine: true, name: " Sunday League ", matches: 2, players: 9 }), {
    ask: { kind: "tournament", name: "Sunday League", players: 9, matches: 2, teams: 0, inTournament: false },
  });
  assert.deepEqual(toDeleteAnswer("tournament", { r: "ok", mine: true, done: true, players: 9, lives: ["abcdefghijk1", "BAD"], auctions: ["abcdefghijk2"] }), {
    done: { players: 9, lives: ["abcdefghijk1"], tournaments: [], auctions: ["abcdefghijk2"] },
  });
  assert.deepEqual(toDeleteAnswer("auction", { r: "ok", mine: true, done: true, players: 40, teams: 4, tournament: "abcdefghijk3" }), {
    done: { players: 40, lives: [], tournaments: ["abcdefghijk3"], auctions: [] },
  });
  assert.deepEqual(DELETE_FN, { match: "live_match_delete", tournament: "tournament_delete", auction: "auction_delete" });
});

test("the confirm says what goes, plainly, and that it cannot be undone", () => {
  const m = deleteLines({ kind: "match", name: null, players: 3, matches: 0, teams: 0, inTournament: true });
  assert.deepEqual(m, [
    "The scorecard comes off TapTurf right away, for everyone who has the link.",
    "The stats of 3 players from this match are deleted too, so they leave their profiles.",
    "Its tournament loses this match's scorecard and result.",
    "This cannot be undone.",
  ]);
  assert.deepEqual(deleteLines({ kind: "match", name: null, players: 1, matches: 0, teams: 0, inTournament: false })[1], "The stats of 1 player from this match are deleted too, so it leaves their profile.");
  assert.equal(deleteLines({ kind: "match", name: null, players: 0, matches: 0, teams: 0, inTournament: false }).length, 2, "no stats line with no stats");
  const t = deleteLines({ kind: "tournament", name: "Sunday League", players: 9, matches: 2, teams: 0, inTournament: false });
  assert.equal(t[0], "Sunday League comes off TapTurf right away: its fixtures, table, awards and 2 scored matches.");
  assert.equal(t[1], "The stats of 9 players from these matches are deleted too, so they leave their profiles.");
  const a = deleteLines({ kind: "auction", name: "IDPL", players: 40, matches: 0, teams: 4, inTournament: false });
  assert.deepEqual(a, ["IDPL comes off TapTurf right away: its 4 teams, players, bids and results.", "A tournament made from it stays.", "This cannot be undone."]);
  assert.equal(deleteTitle("auction"), "Delete this auction?");
  assert.equal(DELETE_TYPE_PROMPT, "Type Delete to confirm.");
  for (const e of ["forbidden", "gone", "login", "delete_off", "slow", "x"]) assert.ok(deleteError(e).length > 10);
  const words = [...m, ...t, ...a, DELETE_TYPE_PROMPT, SCORER_SWITCH.label, SCORER_SWITCH.note].join(" ");
  assert.ok(!/\bbook/i.test(words), "never book");
  assert.ok(!/[–—]/.test(words), "no dashes");
});

test("Scored by: only a well formed public profile, never more than it shows", () => {
  assert.deepEqual(toScorer({ r: "ok", scorer: { u: "asha_rao", name: "Asha Rao", photo: "https://x/a.jpg" } }), { u: "asha_rao", name: "Asha Rao", photo: "https://x/a.jpg" });
  assert.deepEqual(toScorer({ r: "ok", scorer: { u: "asha_rao", name: "", photo: "http://x" } }), { u: "asha_rao", name: "asha_rao", photo: null });
  assert.equal(toScorer({ r: "ok", scorer: null }), null);
  assert.equal(toScorer({ r: "ok", scorer: { u: "Bad Name" } }), null);
  assert.equal(toScorer(null), null);
  assert.equal(scoredByLine({ u: "asha_rao", name: "Asha Rao", photo: null }), "Scored by Asha Rao");
});

test("the routes are the shared handlers, and the migration is the one they call", () => {
  for (const [dir, kind] of [["live", "match"], ["tournament", "tournament"], ["auction", "auction"]]) {
    assert.match(read(`app/api/${dir}/[code]/delete/route.ts`), new RegExp(`deleteItem\\(req, "${kind}", code\\)`));
  }
  const sql = read("supabase/migrations/20270125_delete_and_scorer.sql");
  for (const fn of [...Object.values(DELETE_FN), "live_scorer", "scorer_name_get", "scorer_name_set"]) assert.ok(sql.includes(`function public.${fn}(`), fn);
});
