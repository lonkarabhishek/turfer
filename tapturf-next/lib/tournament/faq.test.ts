import { test } from "node:test";
import assert from "node:assert/strict";
import { AWARDS_COPY, PLAYER_POINTS } from "./awards";
import { FAQ_DEFAULT, NRR_MEANS, awardsAnswer, faqAnswer, faqAsked, tournamentFaq, type FaqInput } from "./faq";

const league: FaqInput = { series: false, points: { win: 2, tie: 1, nr: 1, loss: 0 }, qualify: 4, awards: true, once: false };
const ids = (i: FaqInput) => tournamentFaq(i).map((x) => x.id);

test("a league's questions, in order, with its own points and playoffs", () => {
  assert.deepEqual(ids(league), ["points", "nrr", "playoffs", "awards", "who", "follow", "wrong", "share", "see", "own", "organiser", "app"]);
  const by = Object.fromEntries(tournamentFaq(league).map((x) => [x.id, x]));
  assert.equal(by.points.q, "How is the points table worked out?");
  assert.equal(by.points.a, "A win is 2 points, a tie 1 point, no result 1 point and a loss 0 points. Teams level on points are split by net run rate, then by wins.");
  assert.equal(by.nrr.a, NRR_MEANS);
  assert.equal(by.playoffs.a, "The top 4 of the table go through once every league match is played. The Playoffs part of this page shows who meets whom.");
  assert.deepEqual(by.own.link, { href: "/tournament/new", label: "Start a tournament" });
  // Its own points, whatever the organiser set.
  assert.match(faqAnswer("points", { ...league, points: { win: 3, tie: 1, nr: 0, loss: 0 } }), /^A win is 3 points, a tie 1 point, no result 0 points and a loss 0 points\./);
  assert.equal(faqAnswer("playoffs", { ...league, qualify: 0 }), "This tournament has no playoffs: the team on top of the table when every match is played wins it.");
});

test("a series has no table, net run rate or playoffs to explain", () => {
  const series = { ...league, series: true };
  assert.deepEqual(ids(series), ["points", "awards", "who", "follow", "wrong", "share", "see", "own", "organiser", "app"]);
  assert.equal(tournamentFaq(series)[0].q, "How is the series decided?");
  assert.match(tournamentFaq(series)[0].a, /^On matches won\./);
  // Asked what a series does not list: how it is decided, never an empty answer.
  assert.match(faqAnswer("nrr", series), /^On matches won\./);
});

test("the awards answer says what the page really does: both, by the scorecards and by the organiser's word over them", () => {
  const a = awardsAnswer(league);
  assert.ok(a.startsWith("Both. For matches scored ball by ball on TapTurf, this page works out who leads each award from the scorecards:"));
  assert.ok(a.includes(`${PLAYER_POINTS.run} for a run, ${PLAYER_POINTS.wicket} for a wicket, ${PLAYER_POINTS.field} for a catch, stumping or run out`));
  assert.ok(a.includes(`"${AWARDS_COPY.leading}"`) && a.includes(`"${AWARDS_COPY.fromScorecards}"`));
  assert.ok(a.includes("a name the organiser gives is the one shown"));
  assert.ok(a.includes("A result typed in by hand has no scorecard"));
  assert.ok(!a.includes("one award a player"));
  assert.ok(awardsAnswer({ awards: true, once: true }).endsWith("This tournament gives one award a player: someone named or leading for one award is passed over for the next, the MVP first."));
  assert.equal(awardsAnswer({ awards: false, once: false }), "This tournament has no awards set up. Its organiser can add them under Manage, Awards.");
  // The same words the awards' own note uses for how a leader is worked out.
  assert.ok(AWARDS_COPY.how.includes("1 for a run, 20 for a wicket, 8 for a catch, stumping or run out"));
});

test("every answer is a plain sentence: no hurry, no promise, never the word for reserving", () => {
  for (const i of [league, { ...league, series: true }, FAQ_DEFAULT, { ...league, once: true }]) {
    for (const x of tournamentFaq(i)) {
      assert.ok(x.q.length > 8 && x.a.length > 30, x.id);
      assert.match(x.q, /[?.]$/, x.q);
      assert.match(x.a, /\.$/, x.a);
      assert.doesNotMatch(`${x.q} ${x.a}`, /\bbook(?:ing|ed|s)?\b|!|hurry|guarantee/i, x.id);
    }
  }
});

test("which question a message is: only how the page works, never who or what the scorecards answer", () => {
  const asked: [string, ReturnType<typeof faqAsked>][] = [
    ["are the awards decided automatically or is it manual", "awards"],
    ["how is the mvp decided", "awards"],
    ["how are awards given", "awards"],
    ["who decides the best bowler", "awards"],
    ["how is man of the match chosen", "awards"],
    ["is player of the tournament automatic", "awards"],
    ["how many points for a wicket in mvp", "awards"],
    ["how is the points table calculated", "points"],
    ["how does the table work", "points"],
    ["what is the tie breaker", "points"],
    ["what if two teams are level on points", "points"],
    ["who can update the scores", "who"],
    ["who enters the results", "who"],
    ["who is the scorer", "who"],
    ["the score is wrong", "wrong"],
    ["there is a mistake in the table", "wrong"],
    ["how do i follow the matches live", "follow"],
    ["do i need an app", "follow"],
    ["do i need to sign in to watch", "follow"],
    ["how can i share this", "share"],
    ["can i share the link", "share"],
    ["who can see this tournament", "see"],
    ["is this tournament public", "see"],
    ["how do i create my own tournament", "own"],
    ["can i make a tournament like this", "own"],
    ["i want to start a new league", "own"],
    ["i am the organiser where do i change the settings", "organiser"],
    // The app's own question (the site owner, 19 Dec 2026); "do I need an app" keeps its own answer, read first.
    ["is there a tapturf app", "app"],
    ["is there an app", "app"],
    ["is it on the app store", "app"],
    ["when is the android app coming", "app"],
  ];
  for (const [q, id] of asked) assert.equal(faqAsked(q), id, q);
  for (const q of ["who is the mvp", "who won the mvp", "player of the match in match 2", "who's the top scorer", "show me the points table", "who is leading", "who won the last match", "what is the score", "when is the next match", "what is the nrr of titans", "who scored the most runs", "best bowler", "how many matches are left", "who plays for titans", "how many runs did ravi score", "hello", "football turf near me"]) assert.equal(faqAsked(q), null, q);
});
