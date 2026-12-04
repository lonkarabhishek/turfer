// Run with: npm run test:ask
import { test } from "node:test";
import assert from "node:assert/strict";
import { tournamentAnswerKind, tournamentFacts, tournamentReply } from "./tournament";
import { LEAGUE } from "./tournament.fixtures";
import { tournamentAskKind } from "./tournamentKind";
import { asksToManage, manageReply, manageTopicOf } from "./tournamentManage";

test("the chat the site owner showed: an organiser who wants a 7 over final is told where to set it, all three times", () => {
  // 4 Dec 2026: each of these was answered with when the final is.
  const said = ["I want to make final 7 over remaining matches are 6 over", "Yes but can i modified it", "Yes but final will be 7 over match"];
  for (const q of said) {
    assert.equal(tournamentAskKind(q), "manage", q);
    assert.ok(asksToManage(q));
  }
  assert.equal(
    manageReply({ overs: 6 }, said[0]),
    "If you run this tournament, yes (the Manage tab shows on the phone that made it). One match can have its own overs: tap Score live on the final, and on the scorer's first screen change Overs to 7 before you start. Every other match still opens with 6 overs. A playoff is not in the points table, so the table is not touched. To change the overs for every match, open Manage, then Settings.",
  );
  assert.match(manageReply({ overs: 6 }, said[2]), /tap Score live on the final, and on the scorer's first screen change Overs to 7 before you start/);
  // With nothing named, what can be changed and where, and an offer to say more.
  assert.match(manageReply({ overs: 6 }, said[1]), /^If you run this tournament, yes .* Manage has Settings \(name, overs, points, venue, dates\), Awards and each team's name\. .* Tell me what you want to change and I'll say where\.$/);
  // A tournament with no overs set, a league match, no number said.
  assert.match(manageReply({ overs: null }, "how do i change overs for match 3"), /tap Score live on Match 3, and on the scorer's first screen change Overs before you start\. Every other match still opens with its usual overs\. To change/);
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
    ["mujhe overs badalna hai", "overs", /Score live/],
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
  assert.match(reply, /tap Score live on the final/);
  assert.ok(f.overs === null || reply.includes(`${f.overs} overs`));
});
