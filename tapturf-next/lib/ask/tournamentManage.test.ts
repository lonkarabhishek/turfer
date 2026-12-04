// Run with: npm run test:ask
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tournamentAnswerKind, tournamentFacts, tournamentReply } from "./tournament";
import { LEAGUE } from "./tournament.fixtures";
import { tournamentAskKind } from "./tournamentKind";
import { asksToManage, doneReply, manageAction, manageReply, manageTopicOf } from "./tournamentManage";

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
  assert.match(manageReply({ overs: 6 }, said[1]), /^If you run this tournament, yes .* Manage has Settings \(name, overs, points, venue, dates\), Awards and each team's name\. .* Tell me what you want to change and I'll say where\.$/);
  // A tournament with no overs set, a league match, no number said.
  assert.match(manageReply({ overs: null }, "how do i change overs for match 3"), /tap the pencil on Match 3 and set "Overs a side for this match"\. Every other match stays at its usual overs, and Score live on it opens with what you set\. To change/);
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
  assert.match(read("app/api/ask/route.ts"), /const act = kind === "manage" && facts\.state === "on" \? manageAction\(facts, q\) : null;/);
  assert.match(read("components/ask/AskProvider.tsx"), /const done = await runTournamentAction\(data\.action\);\n\s+if \(done\) data\.reply = done;/);
  const page = read("components/tournament/TournamentFollow.tsx");
  assert.match(page, /if \(!organiser \|\| t\.status !== "on"\) return;\n\s+setTournamentActor\(async \(a\) => \{\n\s+if \(a\.code !== code \|\| a\.do !== "overs"\) return null;/);
  assert.match(page, /return \(\) => setTournamentActor\(null\);/);
});
