import { test } from "node:test";
import assert from "node:assert/strict";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { newUsage } from "../ai/ask";
import { NOTHING_MATCHES, TOURNAMENT_SYSTEM, TournamentReply, answerTournament, specOf, tournamentSay, type ModelView, type Phrase } from "../ai/tournamentAnswer";
import { SECOND_THOUGHTS } from "./liveKind";
import { tournamentAsksMore, tournamentFacts, tournamentFallback, tournamentRead, type TournamentFacts } from "./tournament";
import { CUP, LEAGUE, TYPED } from "./tournament.fixtures";
import { HOW_VALUES, LIST_SPECS, ROWS_MAX, TABLES, TABLE_NAMES, VIEWS_MAX, dismissalOf, outsSpecs, playerSpecs, runView, runViews, tablesGuide, tournamentData, viewHasRows, viewNote, viewSummary, type ViewSpec } from "./tournamentData";
import { tournamentCodeAnswer } from "./tournamentViews";

// Analysis of a tournament's scorecards for Ask (lib/ask/tournamentData.ts, tournamentViews.ts, lib/ai/tournamentAnswer.ts):
// the rows, a view worked out, the views the usual questions carry, and the model's part (which view, never a number).
// Run with: npm run test:ask

const factsOf = (fx: typeof CUP) => tournamentFacts({ status: "ok", view: fx.view, cards: fx.cards });
const cup = factsOf(CUP);
const league = factsOf(LEAGUE);
const typed = factsOf(TYPED);
const data = tournamentData(cup);
const read = (q: string, f: TournamentFacts) => tournamentRead(q, f, { quickIntent: () => null });
const kindOf = (q: string, f = cup) => {
  const r = read(q, f);
  return r.goesOn ? "search" : r.kind;
};
const far = Date.now() + 60_000;
const SCOPE = "From 4 matches scored ball by ball. 5 matches with a typed result have no scorecard and are not counted.";

test("a dismissal is read from the scorecard's own words, and never guessed", () => {
  const d = (s: string | null) => dismissalOf(s);
  assert.deepEqual(d("b Vikas"), { how: "bowled", bowler: "Vikas", fielder: null });
  assert.deepEqual(d("c Sameer b Rahul"), { how: "caught", bowler: "Rahul", fielder: "Sameer" });
  assert.deepEqual(d("c Tushar Shinde b SACHIN THAKRE"), { how: "caught", bowler: "SACHIN THAKRE", fielder: "Tushar Shinde" });
  assert.deepEqual(d("c Ravi B b Amit"), { how: "caught", bowler: "Amit", fielder: "Ravi B" }, "the last b splits them: a fielder called Ravi B is read whole");
  assert.deepEqual(d("c & b Aditya"), { how: "caught", bowler: "Aditya", fielder: "Aditya" });
  assert.deepEqual(d("caught b Rahul"), { how: "caught", bowler: "Rahul", fielder: null });
  assert.deepEqual(d("lbw b Rahul"), { how: "lbw", bowler: "Rahul", fielder: null });
  assert.deepEqual(d("st Sameer b Rahul"), { how: "stumped", bowler: "Rahul", fielder: "Sameer" });
  assert.deepEqual(d("stumped b Rahul"), { how: "stumped", bowler: "Rahul", fielder: null });
  assert.deepEqual(d("hit wicket b Rahul"), { how: "hit wicket", bowler: "Rahul", fielder: null });
  assert.deepEqual(d("run out (Sameer)"), { how: "run out", bowler: null, fielder: "Sameer" });
  assert.deepEqual(d("run out"), { how: "run out", bowler: null, fielder: null });
  assert.deepEqual(d("retired hurt"), { how: "retired hurt", bowler: null, fielder: null });
  assert.deepEqual(d("retired out"), { how: "retired out", bowler: null, fielder: null });
  assert.deepEqual(d("obstructing the field"), { how: "obstructing the field", bowler: null, fielder: null });
  for (const none of [null, "", "not out", "  Not Out "]) assert.deepEqual(d(none), { how: "not out", bowler: null, fielder: null });
  assert.deepEqual(d("timed out by the umpire"), { how: "out", bowler: null, fielder: null }, "words it does not know: out, with nobody credited");
  for (const s of ["b Vikas", "c A b B", "lbw b R", "st A b B", "hit wicket b R", "run out (S)", "retired hurt", "retired out", "obstructing the field", null]) assert.ok((HOW_VALUES as readonly string[]).includes(d(s).how), String(s));
});

test("the rows: one for each innings, spell, catch, over, team innings, match and table place", () => {
  assert.deepEqual([data.scored, data.unscored], [4, 5]);
  assert.deepEqual([data.batting.length, data.bowling.length, data.fielding.length, data.overs.length, data.team_innings.length, data.matches.length, data.teams.length], [38, 16, 5, 24, 18, 9, 4]);
  assert.deepEqual(data.batting[0], {
    match: "Match 1", stage: "league", innings: "1st", player: "Aarav", team: "Lions", against: "Wolves", position: 1, runs: 11, balls: 6, fours: 2, sixes: 0, dots: 2,
    how: "bowled", bowler: "Hitesh", fielder: null, dismissal: "b Hitesh", result: "won",
  });
  assert.deepEqual(data.fielding[0], { match: "Match 1", stage: "league", player: "Aarav", team: "Lions", against: "Wolves", kind: "catch", batter: "Jatin", bowler: "Kunal" }, "a catch is the fielding side's");
  assert.deepEqual(data.overs[0], { match: "Match 1", stage: "league", innings: "1st", team: "Lions", against: "Wolves", over: 1, bowler: "Gaurav", runs: 16, wickets: 0 });
  // Team innings and matches are every finished match's, typed ones too; player tables are the scored ones' alone.
  assert.equal(data.matches.filter((m) => m.scorecard === "typed").length, 5);
  assert.equal(new Set(data.batting.map((r) => r.match)).size, 4);
  assert.equal(data.team_innings.filter((r) => r.team === "Lions").length, 5);
  // A tournament with typed results only has no player row at all, and says so in its note.
  const none = tournamentData(typed);
  assert.deepEqual([none.scored, none.batting.length, none.bowling.length, none.team_innings.length, none.matches.length], [0, 0, 0, 4, 2]);
  assert.equal(viewNote("batting", none), "From 0 matches scored ball by ball. 2 matches with a typed result have no scorecard and are not counted.");
  // A match on now is in the player tables (its scorecard is read) and in no finished-match table.
  const mid = tournamentData(league);
  assert.deepEqual([mid.scored, mid.unscored, mid.matches.length], [3, 1, 3]);
  assert.ok(mid.batting.some((r) => r.result === "in play"));
});

test("a view worked out: every number is the scorecards' own", () => {
  const view = (s: ViewSpec) => runView(s, data);
  assert.deepEqual(view({ title: "By type", table: "batting", filters: [{ field: "how", op: "not", value: "not out" }], group: ["how"], measures: ["innings"] }), {
    title: "By type",
    kind: "bars",
    columns: [{ label: "How out", num: false }, { label: "Innings", num: true }],
    rows: [["bowled", "19"], ["caught", "5"]],
    bars: [1, 5 / 19],
    more: 0,
    note: SCOPE,
  });
  // A ranking by a rate, with a minimum, highest first; "more" says how many groups were left out.
  const sr = view({ title: "Best strike rates", table: "batting", group: ["player", "team"], measures: ["strike_rate", "runs", "balls"], having: [{ measure: "balls", op: "gte", value: 8 }], sort: { by: "strike_rate" }, limit: 4 });
  assert.deepEqual([sr?.kind, sr?.rows, sr?.more], ["table", [["Vihaan", "Lions", "208.3", "25", "12"], ["Rohan", "Panthers", "187.5", "15", "8"], ["Aarav", "Lions", "186.4", "41", "22"], ["Reyansh", "Lions", "152.9", "26", "17"]], 4]);
  // Lowest first.
  assert.deepEqual(view({ title: "Economy", table: "bowling", group: ["player"], measures: ["economy", "overs", "wickets"], sort: { by: "economy", dir: "asc" }, limit: 3 })?.rows, [["Kunal", "6.52", "3.5", "7"], ["Sahil", "8.00", "1", "1"], ["Chirag", "8.00", "1", "1"]]);
  // A plain list of rows, sorted by a field.
  assert.deepEqual(view({ title: "Biggest overs", table: "overs", columns: ["match", "team", "over", "bowler", "runs"], sort: { by: "runs" }, limit: 3 })?.rows, [["Match 1", "Lions", "1", "Gaurav", "16"], ["Final", "Lions", "3", "Aditya", "14"], ["Match 4", "Panthers", "2", "Jatin", "13"]]);
  // Either of two teams; a name is matched however it is cased.
  assert.deepEqual(view({ title: "Two teams", table: "team_innings", filters: [{ field: "team", op: "is", value: "lions|EAGLES" }], group: ["team"], measures: ["innings", "runs", "highest", "run_rate", "wins"] })?.rows, [["Lions", "5", "155", "35", "11.07", "5"], ["Eagles", "5", "128", "31", "8.93", "2"]]);
  // No group: the measures over every row kept, as tiles.
  const tiles = view({ title: "Aarav against Wolves", table: "batting", filters: [{ field: "player", op: "is", value: "aarav" }, { field: "against", op: "is", value: "Wolves" }], measures: ["innings", "runs", "highest", "average", "strike_rate"] });
  assert.deepEqual([tiles?.kind, tiles?.columns.map((c) => c.label), tiles?.rows], ["tiles", ["Innings", "Runs", "Highest", "Average", "Strike rate"], [["2", "19", "11", "9.50", "158.3"]]]);
  // A number filter, and a batter never out has no average to rank by: said "-", sorted last.
  const avg = view({ title: "Averages", table: "batting", filters: [{ field: "team", op: "is", value: "Lions" }, { field: "runs", op: "gte", value: "0" }], group: ["player"], measures: ["average", "not_outs"], sort: { by: "average" } });
  assert.equal(avg?.rows.at(-1)?.[1], "-");
  assert.ok(avg!.rows.slice(0, -1).every((r) => r[1] !== "-" || r === avg!.rows.at(-1)) || avg!.rows.filter((r) => r[1] === "-").every((r, _, all) => avg!.rows.indexOf(r) >= avg!.rows.length - all.length));
  // Who a bowler got out most: grouped by a field that is nobody for a run out.
  assert.deepEqual(view({ title: "Kunal's wickets", table: "batting", filters: [{ field: "bowler", op: "is", value: "Kunal" }], group: ["how"], measures: ["innings"] })?.rows, [["bowled", "6"], ["caught", "1"]]);
  // Fielding.
  assert.deepEqual(view({ title: "Most catches", table: "fielding", filters: [{ field: "kind", op: "is", value: "catch" }], group: ["player", "team"], measures: ["catches"], limit: 2 })?.rows.length, 2);
  // The points table is the page's own, in its order.
  assert.deepEqual(runView(LIST_SPECS.table, data)?.rows[0], ["1", "Lions", "3", "3", "0", "6", "+3.931"]);
});

test("a view that asks for what is not there is not drawn; one that matches nothing says so", () => {
  const base: ViewSpec = { title: "x", table: "batting", group: ["player"], measures: ["runs"] };
  for (const bad of [
    { ...base, table: "wickets" },
    { ...base, table: "constructor" },
    { ...base, group: ["captain"] },
    { ...base, group: ["player", "team", "match"] },
    { ...base, measures: ["sum(runs)"] },
    { ...base, measures: ["toString"] },
    { ...base, filters: [{ field: "nickname", op: "is", value: "x" }] },
    { ...base, filters: [{ field: "player", op: "like", value: "x" }] },
    { ...base, filters: [{ field: "player", op: "gt", value: "5" }] },
    { ...base, filters: [{ field: "runs", op: "gte", value: "lots" }] },
    { ...base, having: [{ measure: "nope", op: "gt", value: 1 }] },
  ] as ViewSpec[]) assert.equal(runView(bad, data), null, JSON.stringify(bad));
  assert.equal(runView(null as unknown as ViewSpec, data), null);
  // Nobody by that name: a view with no rows, which is never sent as a picture.
  const nobody = runView({ ...base, filters: [{ field: "player", op: "is", value: "Sachin" }] }, data);
  assert.deepEqual([nobody?.rows, viewHasRows(nobody!)], [[], false]);
  const zeros = runView({ title: "x", table: "batting", filters: [{ field: "player", op: "is", value: "Sachin" }], measures: ["innings", "runs", "average"] }, data);
  assert.deepEqual([zeros?.rows, viewHasRows(zeros!)], [[["0", "0", "-"]], false], "tiles of nothing are nothing");
  // A title is plain text of a line; a limit is kept in range; at most VIEWS_MAX views.
  assert.equal(runView({ ...base, title: "  A\ttitle\nwith   gaps ".repeat(10) }, data)?.title.length, 80);
  assert.equal(runView({ ...base, title: "" }, data)?.title, "From the scorecards");
  assert.equal(runView({ ...base, limit: 9999 }, data)?.rows.length, Math.min(ROWS_MAX, new Set(data.batting.map((r) => r.player)).size));
  assert.equal(runView({ ...base, limit: -3 }, data)?.rows.length, 1);
  assert.equal(runViews(Array(9).fill(base), data).length, VIEWS_MAX);
  assert.deepEqual(runViews([{ ...base, table: "nope" }, base], data).map((v) => v.title), ["x"], "a view that cannot be worked out is left out, the others stay");
  assert.deepEqual(runViews(null, data), []);
});

test("a view's numbers in a few words, and what the model is told it can ask for", () => {
  const bars = runView({ title: "t", table: "batting", filters: [{ field: "how", op: "not", value: "not out" }], group: ["how"], measures: ["innings"] }, data)!;
  assert.equal(viewSummary(bars), "bowled 19, caught 5");
  const many = runView({ title: "t", table: "batting", group: ["player"], measures: ["runs"], limit: 30 }, data)!;
  assert.match(viewSummary(many, 3), /^Aarav 41, Reyansh 26, Vihaan 25 and \d+ more$/);
  const tiles = runView({ title: "t", table: "bowling", filters: [{ field: "player", op: "is", value: "Kunal" }], measures: ["overs", "wickets", "economy"] }, data)!;
  assert.equal(viewSummary(tiles), "3.5 overs, 7 wickets, 6.52 economy");
  assert.equal(viewSummary(runView(LIST_SPECS.table, data)!), "", "a table is not said in a sentence");
  // The guide is built from the tables themselves, so the model is never told of a field the engine lacks.
  const guide = tablesGuide();
  for (const t of TABLE_NAMES) {
    assert.ok(guide.includes(`${t}: `), t);
    for (const f of Object.keys(TABLES[t].fields)) assert.ok(guide.includes(f), `${t}.${f}`);
    for (const m of Object.keys(TABLES[t].measures)) assert.ok(guide.includes(m), `${t}.${m}`);
    for (const c of TABLES[t].columns) assert.ok(Object.hasOwn(TABLES[t].fields, c), `${t} lists ${c}`);
  }
  assert.ok(TOURNAMENT_SYSTEM.includes(guide));
  assert.match(TOURNAMENT_SYSTEM, /do not work it out and do not write its numbers/);
  assert.doesNotMatch(TOURNAMENT_SYSTEM.replace(/Never use the word "book"\. Never name a turf-booking app or booking website\./, ""), /\bbook/i);
  // Every view the code builds, and every example of the prompt's shape, is one the engine can work out.
  for (const s of [...Object.values(LIST_SPECS), ...playerSpecs({ name: "Aarav", team: "Lions" }), ...outsSpecs(null), ...outsSpecs({ name: "Aarav", team: "Lions" })]) assert.ok(runView(s, data), s.title);
});

test("the site owner's own questions (10 Dec 2026): how a player got out, by type, and the usual lists with their pictures", () => {
  // "Can you tell me how Abhishek Lonkar got out in all matches (by type of out)": the type counted, then each innings.
  for (const q of ["Can you tell me how Aarav got out in all matches", "Can you tell me how Aarav got out in all matches by type of out", "how did aarav get out", "how was Aarav dismissed", "aarav kaise out hua"]) {
    assert.equal(kindOf(q), "outs", q);
    const a = tournamentCodeAnswer("outs", cup, q);
    assert.equal(a.reply, "How Aarav got out: caught 2, bowled 1.", q);
    assert.equal(a.views.at(-1)?.note, SCOPE, "which matches were counted is under the views, not in the sentence as well");
    assert.deepEqual(a.views.map((v) => [v.title, v.kind]), [["How Aarav got out", "bars"], ["Aarav: each innings", "table"]]);
    assert.deepEqual(a.views[1].rows, [["Match 1", "Wolves", "11", "6", "b Hitesh"], ["Semi-final 1", "Wolves", "8", "6", "c Gaurav b Hitesh"], ["Final", "Eagles", "22", "10", "c & b Aditya"]], "every innings, not the last five");
  }
  // With nobody named: every dismissal by type.
  assert.equal(kindOf("dismissals by type"), "outs");
  assert.deepEqual(tournamentCodeAnswer("outs", cup, "dismissals by type").views.map((v) => [v.title, v.rows]), [["Dismissals by type", [["bowled", "19"], ["caught", "5"]]]]);
  // "Can you group them by type of out" was read as a request to change the tournament. It points back at the answer
  // before, so it is the model's to read with the chat's last turns; it is never "manage".
  for (const q of ["Can you group them by type of out", "can you group them by type", "could you break down the runs by match"]) assert.equal(kindOf(q), "other", q);
  // "rank" is also a word for the points table: asked to rank something, it is the model's, with the table to fall back on.
  assert.equal(kindOf("can you rank the bowlers by economy"), "table");
  assert.equal(tournamentAsksMore("table", "can you rank the bowlers by economy"), true);
  // Two teams named are the score between them, unless the message asks for them to be compared: then the model reads it.
  assert.equal(kindOf("please compare Lions and Eagles"), "score");
  assert.equal(tournamentAsksMore("score", "please compare Lions and Eagles"), true);
  assert.equal(tournamentAsksMore("score", "Lions vs Eagles score"), false);
  // A real change is still a change.
  for (const q of ["Can you change the overs", "play each match twice", "please add a match between Lions and Eagles"]) assert.equal(kindOf(q), "manage", q);
  // Typed results only: no scorecard, said so, no picture.
  assert.deepEqual(tournamentCodeAnswer("outs", typed, "dismissals by type").views, []);

  // A player's numbers: the first sentence, then tiles and tables with every match.
  const p = tournamentCodeAnswer("player", cup, "Aarav stats");
  assert.equal(p.reply, "Aarav (Lions): 41 runs in 3 innings (22 balls, 5 fours, 2 sixes), best 22. Bowling: 6 wickets for 43 runs in 5.0 overs.");
  assert.deepEqual(p.views.map((v) => [v.title, v.kind]), [["Aarav: batting", "tiles"], ["Aarav: each innings", "table"], ["Aarav: bowling", "tiles"], ["Aarav: each spell", "table"]]);
  assert.deepEqual(p.views[0].rows, [["3", "41", "22", "13.67", "186.4", "7"]]);
  assert.deepEqual(p.views[2].rows, [["5", "6", "43", "8.60", "3/23"]]);
  // Someone who only batted has no bowling picture; nobody named has none at all.
  const bat = tournamentCodeAnswer("player", cup, "Vihaan stats");
  assert.deepEqual(bat.views.map((v) => v.title), ["Vihaan: batting", "Vihaan: each innings"]);
  assert.deepEqual(tournamentCodeAnswer("player", cup, "how many runs did Sachin score").views, []);
  // The usual lists carry bars; the table carries the table; other kinds are their sentence alone.
  assert.deepEqual(tournamentCodeAnswer("topScorer", cup, "top scorer").views.map((v) => [v.title, v.kind, v.rows[0]]), [["Most runs", "bars", ["Aarav", "Lions", "41"]]]);
  assert.deepEqual(tournamentCodeAnswer("topBowler", cup, "most wickets").views[0].rows[0], ["Kunal", "Lions", "7"]);
  assert.deepEqual([tournamentCodeAnswer("table", cup, "points table").reply, tournamentCodeAnswer("table", cup, "points table").views[0].kind], ["The points table after 9 of 9 matches.", "table"]);
  assert.match(tournamentCodeAnswer("table", typed, "points table").reply, /^The points table after 2 of 3 matches\.$/);
  assert.deepEqual(tournamentCodeAnswer("next", cup, "next match").views, []);
  assert.deepEqual(tournamentCodeAnswer("topScorer", typed, "top scorer").views, []);
});

const V = (o: Partial<ModelView>): ModelView => ({ title: "", table: "batting", filters: [], group: [], measures: [], columns: [], having: [], sort_by: "", sort_dir: "desc", limit: 10, show: "auto", ...o });

test("the model says which view; the numbers are worked out here", async () => {
  const model = (out: Awaited<ReturnType<Phrase>>): Phrase => async () => out;
  const usage = newUsage();
  // It asked for views and wrote a plain sentence: the sentence, the first view's numbers after it, and the views.
  const outs = await answerTournament("can you group them by type of out", cup, [{ user: "how did Aarav get out", reply: "How Aarav got out: caught 2, bowled 1." }], usage, far, model({
    reply: "Here is how Aarav got out, by type.",
    views: [V({ title: "How Aarav got out", filters: [{ field: "player", op: "is", value: "Aarav" }], group: ["how"], measures: ["innings"], show: "bars" })],
  }));
  assert.deepEqual([outs.reply, outs.via, outs.views?.map((v) => [v.title, v.kind, v.rows])], ["Here is how Aarav got out, by type. Caught 2, bowled 1.", "claude", [["How Aarav got out", "bars", [["caught", "2"], ["bowled", "1"]]]]]);
  // A number in its sentence is never shown, right or wrong: the view's title stands in, and the numbers are the view's.
  const lied = await answerTournament("best strike rate", cup, [], usage, far, model({ reply: "Vihaan leads with a strike rate of 999.", views: [V({ title: "Best strike rates", group: ["player"], measures: ["strike_rate"], having: [{ measure: "balls", op: "gte", value: 8 }], limit: 2 })] }));
  assert.equal(lied.reply, "Best strike rates. Vihaan 208.3, Rohan 187.5 and 6 more.");
  assert.doesNotMatch(lied.reply, /999/);
  // So is a sentence that corrects itself, forecasts or says "book"; and a title with a number or "book" in it is replaced.
  for (const reply of ["Here it is... correction: here it is.", "Lions should win it.", "Book a turf to see this."]) {
    const r = await answerTournament("most catches", cup, [], usage, far, model({ reply, views: [V({ title: "Top 5 catchers, book now", table: "fielding", group: ["player"], measures: ["catches"] })] }));
    assert.match(r.reply, /^Fielding by fielder\. /, reply);
    assert.equal(r.views?.[0].title, "Fielding by fielder");
  }
  // Views the engine cannot work out: not drawn, and the code-built answer is given instead.
  const fallback = { reply: "The plain answer.", views: [] };
  assert.deepEqual(await answerTournament("x", cup, [], usage, far, model({ reply: "Here.", views: [V({ measures: ["sum(runs)"] })] }), fallback), { reply: "The plain answer.", via: "keywords", refused: "views" });
  // Views that match nothing: said so, no picture.
  assert.deepEqual(await answerTournament("how did Sachin get out", cup, [], usage, far, model({ reply: "Here.", views: [V({ filters: [{ field: "player", op: "is", value: "Sachin" }], group: ["how"], measures: ["innings"] })] })), { reply: NOTHING_MATCHES, via: "claude" });
  // No views: the sentence is held to the facts as it always was, and one that corrects itself is refused.
  assert.equal((await answerTournament("who is the best fielder", cup, [], usage, far, model({ reply: "I can't tell that from this tournament's scorecards.", views: [] }))).via, "claude");
  assert.deepEqual(await answerTournament("x", cup, [], usage, far, model("Lions won the final... correction: Eagles did."), fallback), { reply: "The plain answer.", via: "keywords", refused: "words" });
  for (const s of ["out c A b B... correction: he was out c C b D", "Sorry, I meant Lions.", "Actually, it was Kunal.", "it was… Kunal"]) assert.match(s, SECOND_THOUGHTS, s);
  for (const s of ["Lions won by 4 runs.", "Kunal took 3 for 12."]) assert.doesNotMatch(s, SECOND_THOUGHTS, s);
  // What the model is asked to fill is a schema the API takes: every field asked for, nothing optional, no free-form table name.
  const schema = JSON.stringify(zodOutputFormat(TournamentReply));
  for (const key of ["reply", "views", "title", "table", "filters", "group", "measures", "columns", "having", "sort_by", "sort_dir", "limit", "show"]) assert.ok(schema.includes(`"${key}"`), key);
  assert.ok(TournamentReply.safeParse({ reply: "x", views: [V({})] }).success);
  assert.equal(TournamentReply.safeParse({ reply: "x", views: [{ title: "x" }] }).success, false);
  // A fixed word written oddly is read; one that is no word of ours loses that view alone, never the answer.
  const odd = await answerTournament("x", cup, [], usage, far, model({ reply: "Here.", views: [V({ title: "Runs", table: " Batting ", group: ["Player"], measures: ["RUNS"], sort_dir: "DESC", show: "Bars", limit: 1 }), V({ title: "Nope", table: "wickets" })] }));
  assert.deepEqual(odd.views?.map((v) => [v.title, v.kind, v.rows]), [["Runs", "bars", [["Aarav", "41"]]]]);
  // The shape the model writes, as the engine takes it.
  assert.deepEqual(specOf(V({ title: "t", sort_by: "runs", sort_dir: "asc", show: "table" })), { title: "t", table: "batting", filters: [], group: [], measures: [], columns: [], having: [], sort: { by: "runs", dir: "asc" }, limit: 10, show: "table" });
  assert.equal(specOf(V({})).sort, null);
});

test("who is asked: a usual question is answered in code; the model only for more than that", async () => {
  let calls = 0;
  const model: Phrase = async () => {
    calls++;
    return { reply: "Here is Aarav against Wolves.", views: [V({ title: "Aarav against Wolves", filters: [{ field: "player", op: "is", value: "Aarav" }, { field: "against", op: "is", value: "Wolves" }], measures: ["runs", "innings"] })] };
  };
  const say = (q: string, f = cup) => {
    const r = read(q, f);
    assert.ok(!r.goesOn, q);
    return tournamentSay(q, (r as { kind: Parameters<typeof tournamentSay>[1] }).kind, f, [], newUsage(), far, model);
  };
  // Plain usual questions: no model call, and the pictures come with them.
  for (const q of ["how did Aarav get out", "Aarav stats", "who's the top scorer", "show me the points table", "when is the next match"]) {
    const a = await say(q);
    assert.equal(a.via, "keywords", q);
  }
  assert.equal(calls, 0);
  assert.equal((await say("how did Aarav get out")).views?.length, 2);
  // A usual question with more to it, and one that is none of the usual: the model, with the code answer to fall back on.
  for (const [kind, q] of [["player", "how many runs did Aarav score against Wolves"], ["outs", "how did Aarav get out against Wolves"], ["topScorer", "top scorer in wins"], ["other", "can you group them by type of out"]] as const) assert.equal(tournamentAsksMore(kind, q), true, q);
  for (const [kind, q] of [["player", "Aarav stats"], ["outs", "how did Aarav get out"], ["topScorer", "who's the top scorer"], ["table", "show me the points table"], ["manage", "compare the overs"], ["faq", "how is the average worked out"]] as const) assert.equal(tournamentAsksMore(kind, q), false, q);
  const more = await say("how many runs did Aarav score against Wolves");
  assert.deepEqual([calls, more.via, more.reply, more.views?.[0].rows], [1, "claude", "Here is Aarav against Wolves. 19 runs, 2 innings.", [["19", "2"]]]);
  // The model down: the plain answer with its pictures, never nothing.
  const down = await tournamentSay("how many runs did Aarav score against Wolves", "player", cup, [], newUsage(), far, async () => null);
  assert.deepEqual([down.via, down.reply.startsWith("Aarav (Lions): 41 runs in 3 innings"), down.views?.length], ["keywords", true, 4]);
  // A tournament that could not be read asks nobody.
  const gone = tournamentFacts({ status: "missing" });
  assert.deepEqual(await tournamentSay("how did Aarav get out", "other", gone, [], newUsage(), far, model), { reply: tournamentFallback(gone, "how did Aarav get out"), via: "keywords" });
  assert.equal(calls, 1, "nobody was asked about a tournament that is not there");
});
