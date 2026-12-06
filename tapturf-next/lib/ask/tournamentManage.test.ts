// Run with: npm run test:ask
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tournamentAnswerKind, tournamentFacts, tournamentReply } from "./tournament";
import { LEAGUE } from "./tournament.fixtures";
import { tournamentAskKind } from "./tournamentKind";
import { tournamentChange, TOURNAMENT_CHANGE_SYSTEM } from "../ai/tournamentChange";
import { actionOp, roundsPlan, ROUNDS_ADD_MAX } from "../tournament/actionOp";
import type { Tournament } from "../tournament/types";
import { asksToManage, changeOf, doneReply, manageAction, manageReply, manageTopicOf, roundsReply, type ChangeRead } from "./tournamentManage";

test("the chat the site owner showed: an organiser who wants a 7 over final is told where to set it, all three times", () => {
  // 4 Dec 2026: each of these was answered with when the final is.
  const said = ["I want to make final 7 over remaining matches are 6 over", "Yes but can i modified it", "Yes but final will be 7 over match"];
  for (const q of said) {
    assert.equal(tournamentAskKind(q), "manage", q);
    assert.ok(asksToManage(q));
  }
  assert.equal(
    manageReply({ overs: 6 }, said[0]),
    'If you run this tournament, yes (the Manage tab shows on the phone that made it). One match can have its own overs: tap the pencil on the final and set "Overs a side for this match" to 7. Every other match stays at 6 overs, and Score live on it opens with what you set. A playoff is not in the points table, so the table is not touched. To change the overs for every match, open Manage, then Settings.',
  );
  assert.match(manageReply({ overs: 6 }, said[2]), /tap the pencil on the final and set "Overs a side for this match" to 7/);
  // With nothing named, what can be changed and where, and an offer to say more.
  assert.match(manageReply({ overs: 6 }, said[1]), /^If you run this tournament, yes .* Manage has Settings \(name, overs, points, venue, dates\), Awards and each team's name\. .* Or tell me the change itself and I'll make it on the phone that runs this tournament: overs, a match's day and time, one more match or a whole round, a team's or the tournament's name, the points, the dates, Public or Private, the awards\.$/);
  // A tournament with no overs set, a league match, no number said.
  assert.match(manageReply({ overs: null }, "how do i change overs for match 3"), /Tell me the number and I'll change it here \("change overs to 8", "final 7 overs"\)\. One match can have its own overs: tap the pencil on Match 3 and set "Overs a side for this match"\. Every other match stays at its usual overs, and Score live on it opens with what you set\. To change/);
});

test("each thing an organiser can change has its own answer, in the page's own button names", () => {
  const topics: [string, ReturnType<typeof manageTopicOf>, RegExp][] = [
    ["can i change the date of the final", "when", /tap the pencil on the match to set its day and time/],
    ["how do i reschedule match 4", "when", /pencil/],
    ["i want to correct the result of match 2", "result", /"Edit result" or "Correct result"/],
    ["how to add a team", "teams", /Teams cannot be added or taken out once the tournament is made/],
    ["can i rename my team", "teams", /tap a team to rename it/],
    ["i want to change it to ipl style playoffs", "format", /The format and the teams stay as they were made/],
    ["how can i add a match", "match", /"Add a match" is under Manage and at the top of Matches/],
    ["how do i delete the tournament", "off", /"Take the tournament down"/],
    ["can i change the man of the match", "awards", /Open Manage, then Awards/],
    ["i want to change the venue", "settings", /Open Manage, then Settings/],
    ["mujhe overs badalna hai", "overs", /Overs a side for this match/],
  ];
  for (const [q, topic, re] of topics) {
    assert.equal(tournamentAskKind(q), "manage", q);
    assert.equal(manageTopicOf(q), topic, q);
    const reply = manageReply({ overs: 8 }, q);
    assert.match(reply, re, q);
    assert.match(reply, /^If you run this tournament, yes/);
    assert.doesNotMatch(reply, /\bbook|!/i);
  }
});

test("a question about what the tournament shows is never read as a wish to change it", () => {
  for (const q of ["who won the final", "when is the final", "what is the score", "points table", "can i see the table", "who will make the final", "how many runs did Ravi make", "how many matches are left", "who is leading", "next match", "how many overs", "hi", "which team is on top", "is the final today", "what are the overs in this tournament"]) {
    assert.notEqual(tournamentAskKind(q), "manage", q);
  }
});

test("on the page: the answer comes from the tournament's own overs, with no model, whatever team or match the message names", () => {
  const f = tournamentFacts({ status: "ok", view: LEAGUE.view, cards: LEAGUE.cards });
  const q = `I want to make ${f.teams[0]} v ${f.teams[1]} final 7 over`;
  const asked = tournamentAskKind(q);
  assert.equal(asked, "manage");
  assert.equal(tournamentAnswerKind("manage", f, q), "manage");
  const reply = tournamentReply("manage", f, q);
  assert.match(reply, /tap the pencil on the final/);
  assert.ok(f.overs === null || reply.includes(`${f.overs} overs`));
});

test("Ask makes the change itself on the organiser's phone: the final 7 overs, by the same road as the pencil", () => {
  // The site owner, 4 Dec 2026, when told Ask now says where to tap: "No instead just make the changes".
  const matches = [
    { id: 1, title: "Match 1", stage: "league", state: "done" },
    { id: 2, title: "Match 2", stage: "league", state: "scheduled" },
    { id: 5, title: "Semi-final 1", stage: "semi", state: "scheduled" },
    { id: 6, title: "Semi-final 2", stage: "semi", state: "scheduled" },
    { id: 7, title: "Final", stage: "final", state: "scheduled" },
  ];
  const about = { overs: 6, matches };
  assert.deepEqual(manageAction(about, "I want to make final 7 over remaining matches are 6 over"), { do: "overs", overs: 7, fixture: 7, match: "Final" });
  assert.deepEqual(manageAction(about, "Yes but final will be 7 over match"), { do: "overs", overs: 7, fixture: 7, match: "Final" });
  // Nothing exact to do: the answer says where to tap instead.
  assert.equal(manageAction(about, "Yes but can i modified it"), null);
  assert.equal(manageAction(about, "can i change the overs of the final"), null);
  assert.equal(manageAction(about, "i want to change the date of the final"), null);
  // A match already played, one the page does not have, and "the semi-final" when there are two: not touched.
  assert.equal(manageAction(about, "i want to make match 1 8 overs"), null);
  assert.equal(manageAction(about, "i want to make match 9 8 overs"), null);
  assert.equal(manageAction(about, "i want to make the semi final 8 overs"), null);
  assert.deepEqual(manageAction(about, "i want to make semi final 2 8 overs"), { do: "overs", overs: 8, fixture: 6, match: "Semi-final 2" });
  assert.deepEqual(manageAction(about, "how do i set match 2 to 10 overs"), { do: "overs", overs: 10, fixture: 2, match: "Match 2" });
  // No match named: every match.
  assert.deepEqual(manageAction(about, "i want to change the overs to 8"), { do: "overs", overs: 8, fixture: null, match: null });
  assert.equal(doneReply({ do: "overs", overs: 7, fixture: 7, match: "Final" }, 6), "Done. The final is now 7 overs a side, and every other match stays at 6. Score live on it opens with 7 overs. To change it back, ask me or tap the pencil on the match.");
  assert.equal(doneReply({ do: "overs", overs: 8, fixture: null, match: null }, 6), "Done. Every match is now 8 overs a side (it was 6). A match that has overs of its own keeps them.");
  // The server only says what to do; the page that holds the tournament's key does it, and only for its own tournament.
  const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  assert.match(read("app/api/ask/route.ts"), /const act = kind === "manage" && facts\.state === "on" \? await tournamentChange\(q, facts, started, usage, started \+ LIVE_DEADLINE_MS\) : null;/);
  assert.match(read("components/ask/AskProvider.tsx"), /const done = await runTournamentAction\(data\.action\);\n\s+if \(done\) data\.reply = done;/);
  const page = read("components/tournament/TournamentFollow.tsx");
  assert.match(page, /if \(!organiser \|\| t\.status !== "on"\) return;\n\s+setTournamentActor\(async \(a\) => \{\n\s+if \(a\.code !== code\) return null;\n/);
  assert.match(page, /if \(a\.do === "rounds"\) \{\n\s+const plan = roundsPlan\(a\.times, t\);\n\s+if \(!plan\) return null;/);
  assert.match(page, /const op = actionOp\(a, t\);\n\s+if \(!op\) return null;\n\s+const e = await send\(op\);/);
  assert.match(page, /return \(\) => setTournamentActor\(null\);/);
});

const ABOUT = {
  name: "Sunday Cup",
  overs: 6,
  points: { win: 2, tie: 1, nr: 1, loss: 0 },
  teams: ["Titans", "Kings", "Royals", "Strikers"],
  matches: [
    { id: 1, title: "Match 1", stage: "league", state: "done", sides: "Titans v Kings", when: null },
    { id: 2, title: "Match 2", stage: "league", state: "scheduled", sides: "Royals v Strikers", when: null },
    { id: 7, title: "Final", stage: "final", state: "scheduled", sides: "1st v 2nd", when: "Sat 12 Dec, 12:30 pm" },
  ],
};
const NONE: ChangeRead = { do: "none", match: null, team: null, team2: null, text: null, number: null, day: null, day2: null, time: null, points: null, awards: null };
const rd = (over: Partial<ChangeRead>): ChangeRead => ({ ...NONE, ...over });
const TODAY = "2026-12-04";
const T: Pick<Tournament, "name" | "settings" | "teams" | "fixtures"> = {
  name: "Sunday Cup",
  settings: { format: "league", legs: 1, matches: 0, playoffs: "final", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: null, starts: null, ends: null, awards: { has: ["match"], won: { batter: { name: "Ravi", team: 1 } } } },
  teams: ABOUT.teams.map((name, i) => ({ id: i + 1, name, short: i === 0 ? "TIT" : null })),
  fixtures: [
    { id: 1, stage: "league", slot: null, round: 1, seq: 0, home: 1, away: 2, day: null, time: null, result: { a: { runs: 40, wickets: 3, balls: 36, allOut: false }, b: { runs: 38, wickets: 5, balls: 36, allOut: false }, result: "auto", battedFirst: "a" }, live: null, liveResult: null },
    { id: 2, stage: "league", slot: null, round: 2, seq: 1, home: 3, away: 4, day: null, time: "18:00", result: null, live: null, liveResult: null },
    { id: 7, stage: "final", slot: "f", round: 3, seq: 2, home: null, away: null, day: "2026-12-12", time: "12:30", result: null, live: null, liveResult: null },
  ],
};

test("almost any change an organiser asks for: read into one change, every value checked against the tournament", () => {
  // The site owner, 4 Dec 2026: "Should handle almost all requests of modifications".
  const ok: [Partial<ChangeRead>, unknown][] = [
    [{ do: "overs", number: 8 }, { do: "overs", overs: 8, fixture: null, match: null }],
    [{ do: "overs", number: 7, match: 7 }, { do: "overs", overs: 7, fixture: 7, match: "Final" }],
    [{ do: "rename_tournament", text: "  Winter   Cup " }, { do: "name", name: "Winter Cup" }],
    [{ do: "rename_team", team: "kings", text: "Kings XI" }, { do: "team", team: "Kings", name: "Kings XI", short: null }],
    [{ do: "team_code", team: "Royals", text: "ry-l" }, { do: "team", team: "Royals", name: null, short: "RYL" }],
    [{ do: "match_when", match: 7, day: "2026-12-13", time: "17:00" }, { do: "when", fixture: 7, match: "Final", day: "2026-12-13", time: "17:00" }],
    [{ do: "match_when", match: 2, time: "19:30" }, { do: "when", fixture: 2, match: "Match 2", day: null, time: "19:30" }],
    [{ do: "add_match", team: "Titans", team2: "Royals", day: "2026-12-06" }, { do: "add", home: "Titans", away: "Royals", day: "2026-12-06", time: null }],
    [{ do: "points", points: { win: 3, tie: 1, no_result: 1, loss: 0 } }, { do: "points", points: { win: 3, tie: 1, nr: 1, loss: 0 } }],
    [{ do: "dates", day: "2026-12-06", day2: "2026-12-12" }, { do: "dates", starts: "2026-12-06", ends: "2026-12-12" }],
    [{ do: "private" }, { do: "listed", listed: false }],
    [{ do: "public" }, { do: "listed", listed: true }],
    [{ do: "awards", awards: ["match", "bowler", "umpire"] }, { do: "awards", has: ["match", "bowler"] }],
  ];
  for (const [r, want] of ok) assert.deepEqual(changeOf(rd(r), ABOUT, TODAY), want, JSON.stringify(r));
  // Not a change the page can make, or not exact enough: nothing is done, and the answer says where to tap.
  const no: Partial<ChangeRead>[] = [
    { do: "none" },
    { do: "delete_tournament" },
    { do: "overs", number: 0 },
    { do: "overs", number: 7, match: 1 },
    { do: "overs", number: 7, match: 99 },
    { do: "rename_team", team: "Chargers", text: "X" },
    { do: "rename_team", team: "Kings", text: "titans" },
    { do: "team_code", team: "Kings", text: "!!" },
    { do: "match_when", match: 1, day: "2026-12-13" },
    { do: "match_when", match: 7 },
    { do: "match_when", match: 7, day: "2026-11-30" },
    { do: "match_when", match: 7, day: "2026-02-30" },
    { do: "add_match", team: "Titans", team2: "Titans" },
    { do: "add_match", team: "Titans", team2: "Nobody" },
    { do: "points", points: { win: 300, tie: 1, no_result: 1, loss: 0 } },
    { do: "dates" },
    { do: "awards" },
  ];
  for (const r of no) assert.equal(changeOf(rd(r), ABOUT, TODAY), null, JSON.stringify(r));
});

test("each change is the page's own change, the same the pencil and Settings send", () => {
  const op = (r: Partial<ChangeRead>) => actionOp(changeOf(rd(r), ABOUT, TODAY)!, T);
  assert.deepEqual(op({ do: "overs", number: 7, match: 7 }), { op: "settings", name: "Sunday Cup", settings: { ...T.settings, fixtureOvers: { "7": 7 } } });
  assert.deepEqual(op({ do: "rename_tournament", text: "Winter Cup" }), { op: "settings", name: "Winter Cup", settings: T.settings });
  assert.deepEqual(op({ do: "rename_team", team: "Titans", text: "Titans XI" }), { op: "team", id: 1, name: "Titans XI", short: "TIT" });
  assert.deepEqual(op({ do: "team_code", team: "Kings", text: "kng" }), { op: "team", id: 2, name: "Kings", short: "KNG" });
  // A time alone keeps the day the match has; a day alone keeps its time.
  assert.deepEqual(op({ do: "match_when", match: 7, time: "17:00" }), { op: "fixture_edit", id: 7, round: 3, home: null, away: null, day: "2026-12-12", time: "17:00" });
  assert.deepEqual(op({ do: "match_when", match: 2, day: "2026-12-06" }), { op: "fixture_edit", id: 2, round: 2, home: 3, away: 4, day: "2026-12-06", time: "18:00" });
  assert.deepEqual(op({ do: "add_match", team: "Titans", team2: "Royals" }), { op: "fixture_add", stage: "league", slot: null, round: 2, home: 1, away: 3, day: null, time: null });
  assert.deepEqual(op({ do: "private" }), { op: "settings", name: "Sunday Cup", settings: { ...T.settings, listed: false } });
  // The awards it gives change; a winner already named stays.
  assert.deepEqual(op({ do: "awards", awards: ["match", "batter"] }), { op: "settings", name: "Sunday Cup", settings: { ...T.settings, awards: { has: ["match", "batter"], won: { batter: { name: "Ravi", team: 1 } } } } });
  // The tournament as this phone has it decides: a team or match it does not have, or a match played since, is not touched.
  assert.equal(actionOp({ do: "team", team: "Chargers", name: "X", short: null }, T), null);
  assert.equal(actionOp({ do: "when", fixture: 1, match: "Match 1", day: "2026-12-06", time: null }, T), null);
  assert.equal(actionOp({ do: "overs", overs: 7, fixture: 42, match: "Match 42" }, T), null);
  // What the page says it did.
  assert.equal(doneReply({ do: "when", fixture: 7, match: "Final", day: "2026-12-13", time: "17:00" }, 6), "Done. The final is now set for Sun 13 Dec, 5 pm.");
  assert.equal(doneReply({ do: "team", team: "Kings", name: "Kings XI", short: null }, 6), "Done. Kings is now called Kings XI.");
  assert.equal(doneReply({ do: "listed", listed: false }, 6), "Done. The tournament is private now: only people with its link can see it.");
  assert.equal(doneReply({ do: "add", home: "Titans", away: "Royals", day: null, time: null }, 6), "Done. Titans v Royals is added to the matches. The pencil on it changes its round or its place in the order.");
  assert.equal(doneReply({ do: "awards", has: [] }, 6), "Done. The tournament gives no awards now.");
});

test("overs are read in code; anything else by the model, which only reads and is told the teams and matches", async () => {
  let asked = 0;
  const read = async (system: string, message: string) => {
    asked += 1;
    assert.equal(system, TOURNAMENT_CHANGE_SYSTEM);
    assert.match(message, /^TODAY\nFriday 2026-12-04\n\nTOURNAMENT\nname: Sunday Cup\novers a side: 6\npoints: win 2, tie 1, no_result 1, loss 0\nteams: "Titans", "Kings", "Royals", "Strikers"\nmatches:\n- id 1: Match 1, Titans v Kings, played\n- id 2: Match 2, Royals v Strikers\n- id 7: Final, 1st v 2nd, Sat 12 Dec, 12:30 pm\n\nMESSAGE\n/);
    return rd({ do: "match_when", match: 7, time: "17:00" });
  };
  const now = Date.UTC(2026, 11, 4, 6, 0);
  assert.deepEqual(await tournamentChange("I want to make final 7 over remaining matches are 6 over", ABOUT, now, undefined, undefined, read), { do: "overs", overs: 7, fixture: 7, match: "Final" });
  assert.equal(asked, 0);
  assert.deepEqual(await tournamentChange("can i move the final to 5 pm", ABOUT, now, undefined, undefined, read), { do: "when", fixture: 7, match: "Final", day: null, time: "17:00" });
  assert.equal(asked, 1);
  // The model failing, or reading nothing, changes nothing.
  assert.equal(await tournamentChange("can i move the final", ABOUT, now, undefined, undefined, async () => null), null);
  assert.equal(await tournamentChange("can i move the final", ABOUT, now, undefined, undefined, async () => { throw new Error("down"); }), null);
  // The instructions ask for no sentence, keep what removes things out of reach, and stay under the API's limit of 16 fields that may be null.
  assert.match(TOURNAMENT_CHANGE_SYSTEM, /nothing you write is shown, only the fields are used/);
  assert.match(TOURNAMENT_CHANGE_SYSTEM, /"none": anything else\. That includes taking a match or the tournament out, entering or correcting a result/);
  const src = readFileSync(join(process.cwd(), "lib/ai/tournamentChange.ts"), "utf8");
  const schema = src.slice(src.indexOf("const Read = z.object({"), src.indexOf("export const TOURNAMENT_CHANGE_SYSTEM"));
  assert.ok((schema.match(/\.nullable\(\)/g) ?? []).length <= 16);
});

test("the site owner's own three asks (7 Dec 2026): 'Can you ...' is a request to change it, not a question about it", () => {
  // Each was answered as a question: twice with what the tournament is, once with "I can't tell that from this tournament's scorecards".
  const said = ["Can you change the overs", "Can you change the format", "Can you do one match three time here?"];
  for (const q of said) {
    assert.equal(tournamentAskKind(q), "manage", q);
    assert.ok(asksToManage(q));
  }
  for (const q of ["can u make match 2 at 5 pm", "could you rename Titans to Titans XI", "please add a match between Kings and Royals", "pls make it private", "overs 8 kar do", "final 7 over ka kardo", "change the overs to 8", "make it public", "add one more round", "play each match twice", "rename the tournament to Winter Cup", "move match 2 to sunday"]) {
    assert.equal(tournamentAskKind(q), "manage", q);
  }
  // Asked to be told or shown something, it is still a question, whoever it is put to.
  for (const q of ["can you tell me who won the final", "can you show the points table", "please tell me the score", "could you explain the net run rate", "can you say who is leading", "pls show all results", "can you tell me who will make the final", "please list the teams", "can you find the top scorer", "who can make the final", "what can you change here"]) {
    assert.notEqual(tournamentAskKind(q), "manage", q);
  }
  // A turf or game search typed here still goes on to the usual Ask.
  assert.equal(tournamentAskKind("can you find a turf near me"), "search");

  // With no number, the answer offers to make the change; with nothing named, it says what Ask can change itself.
  assert.match(manageReply({ overs: 6 }, said[0]), /^If you run this tournament, yes .* Tell me the number and I'll change it here \("change overs to 8", "final 7 overs"\)\./);
  // The two phrases that answer offers, and "every match", are each read in code as what they say.
  assert.deepEqual(manageAction(ABOUT, "change overs to 8"), { do: "overs", overs: 8, fixture: null, match: null });
  assert.deepEqual(manageAction(ABOUT, "final 7 overs"), { do: "overs", overs: 7, fixture: 7, match: "Final" });
  assert.deepEqual(manageAction(ABOUT, "make every match 8 overs"), { do: "overs", overs: 8, fixture: null, match: null });
  assert.deepEqual(manageAction(ABOUT, "can you make all matches 5 overs"), { do: "overs", overs: 5, fixture: null, match: null });
  for (const q of ["change overs to 8", "final 7 overs", "make every match 8 overs"]) assert.equal(tournamentAskKind(q), "manage", q);
  assert.match(manageReply({ overs: 6 }, said[1]), /I can add a whole round myself: say "each pair plays 3 times"\.$/);
  for (const q of said) assert.doesNotMatch(manageReply({ overs: 6 }, q), /\bbook|!/i);
});

test("each pair plays N times: read in code, and made as one added match for every meeting a pair is short of", () => {
  // The owner's sentence, with no model.
  assert.deepEqual(manageAction(ABOUT, "Can you do one match three time here?"), { do: "rounds", times: 3 });
  const reads: [string, number][] = [["play each match twice", 2], ["each team plays the others 3 times", 3], ["har match 2 baar", 2], ["make it a double round robin", 2], ["every pair four times", 4], ["one match thrice", 3]];
  for (const [q, n] of reads) assert.deepEqual(manageAction(ABOUT, q), { do: "rounds", times: n }, q);
  // Never from a message about overs, a number that is not about the matches, or more than four times.
  for (const q of ["make the final 7 overs", "change the overs to 3", "three times", "each match 9 times", "move match 3 to 5 pm"]) assert.notEqual(manageAction(ABOUT, q)?.do, "rounds", q);
  // The model's reading: a number 1 to 4, or none for "one more round".
  assert.deepEqual(changeOf(rd({ do: "rounds", number: 3 }), ABOUT, TODAY), { do: "rounds", times: 3 });
  assert.deepEqual(changeOf(rd({ do: "rounds" }), ABOUT, TODAY), { do: "rounds", times: null });
  for (const bad of [0, 5, 2.5, -1]) assert.equal(changeOf(rd({ do: "rounds", number: bad }), ABOUT, TODAY), null);
  assert.equal(actionOp({ do: "rounds", times: 3 }, T), null, "it is several changes, not one");

  // A tri-series of three teams, each pair twice (6 matches) and a final: three times is one more match for each pair.
  const fx = (id: number, round: number, home: number | null, away: number | null, stage: "league" | "final" = "league") => ({ id, stage, slot: stage === "final" ? ("f" as const) : null, round, seq: id, home, away, day: null, time: null, result: null, live: null, liveResult: null });
  const TRI: Pick<Tournament, "name" | "settings" | "teams" | "fixtures"> = {
    name: "Tri-Series",
    settings: { ...T.settings, format: "tri", legs: 2, awards: undefined },
    teams: [1, 2, 3].map((id) => ({ id, name: `Team ${id}`, short: null })),
    fixtures: [fx(1, 1, 1, 2), fx(2, 1, 2, 3), fx(3, 1, 3, 1), fx(4, 2, 2, 1), fx(5, 2, 3, 2), fx(6, 2, 1, 3), fx(7, 3, null, null, "final")],
  };
  const three = roundsPlan(3, TRI)!;
  assert.equal(three.times, 3);
  assert.equal(three.adds, 3);
  assert.deepEqual(three.ops.slice(0, 3), [
    { op: "fixture_add", stage: "league", slot: null, round: 3, home: 1, away: 2, day: null, time: null },
    { op: "fixture_add", stage: "league", slot: null, round: 3, home: 1, away: 3, day: null, time: null },
    { op: "fixture_add", stage: "league", slot: null, round: 3, home: 2, away: 3, day: null, time: null },
  ]);
  // The format's own count of rounds follows, last, so the page's words stay true.
  assert.deepEqual(three.ops[3], { op: "settings", name: "Tri-Series", settings: { ...TRI.settings, legs: 3 } });
  assert.equal(three.ops.length, 4);
  // "One more round" is once more than every pair plays now; four times adds two rounds, home and away swapped in the second.
  assert.deepEqual(roundsPlan(null, TRI), three);
  const four = roundsPlan(4, TRI)!;
  assert.equal(four.adds, 6);
  assert.deepEqual(four.ops[3], { op: "fixture_add", stage: "league", slot: null, round: 4, home: 2, away: 1, day: null, time: null });
  // Already there: nothing to add, and nothing is ever taken out.
  assert.deepEqual(roundsPlan(2, TRI), { times: 2, ops: [], adds: 0 });
  assert.deepEqual(roundsPlan(1, TRI), { times: 1, ops: [], adds: 0 });
  // A pair that is short gets only what it is short of.
  const short = roundsPlan(2, { ...TRI, fixtures: TRI.fixtures.filter((f) => f.id !== 5) })!;
  assert.deepEqual(short.ops, [{ op: "fixture_add", stage: "league", slot: null, round: 3, home: 3, away: 2, day: null, time: null }]);
  // A league takes "twice" as its own format; three times adds the matches and leaves the format's words alone.
  const twice = roundsPlan(2, T)!;
  assert.equal(twice.adds, 6 * 2 - 2);
  assert.deepEqual(twice.ops.at(-1), { op: "settings", name: "Sunday Cup", settings: { ...T.settings, legs: 2 } });
  assert.ok(roundsPlan(3, T)!.ops.every((o) => o.op === "fixture_add"));
  // Not here: a two-team series, more than four times, more than one ask may add.
  assert.equal(roundsPlan(3, { ...TRI, settings: { ...TRI.settings, format: "bilateral" } }), null);
  assert.equal(roundsPlan(5, TRI), null);
  const big = { ...T, teams: Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `T${i + 1}`, short: null })), fixtures: [] };
  assert.ok(12 * 11 / 2 > ROUNDS_ADD_MAX);
  assert.equal(roundsPlan(1, big), null);

  assert.equal(roundsReply(3, 3, 3), "Done. Each pair of teams now plays 3 times: I added 3 matches at the end of the list, with no day set. The pencil on a match sets its day and time.");
  assert.equal(roundsReply(2, 1, 1), "Done. Each pair of teams now plays twice: I added 1 match at the end of the list, with no day set. The pencil on a match sets its day and time.");
  assert.equal(roundsReply(2, 0, 0), "Each pair of teams already plays twice here, so I added nothing. To take a match out, tap the pencil on it.");
  assert.match(roundsReply(3, 1, 3), /^I added 1 match of the 3 needed and then could not save the rest\./);
  assert.match(TOURNAMENT_CHANGE_SYSTEM, /- "rounds": how many times every pair of teams plays each other in the league stage/);
});
