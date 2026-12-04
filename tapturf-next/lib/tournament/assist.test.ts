// Run with: npm run test:tournament
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { applyAssist, ASSIST_CANNOT, ASSIST_COPY, ASSIST_EXPLAIN, assistContext, assistOffers, assistPreview, didOf, eachNow, NOTHING_READ, playoffsOf, withOffer, type AssistRead } from "./assist";
import { draftSettings, readForm, type Draft } from "./draft";
import { makeFixtures } from "./fixtures";
import { readCreate } from "./payload";
import { DEFAULT_TOURNAMENT_POINTS } from "./types";

const ROOT = process.cwd();
const src = (p: string) => readFileSync(join(ROOT, p), "utf8");
const TODAY = "2026-12-04";

/** The create form as it opens: League + playoffs, five unnamed teams, semi-finals, 6 overs. */
const OPEN: Draft = {
  name: "",
  kind: "playoffs",
  legs: 1,
  playoffs: "semis",
  triFinal: true,
  series: 3,
  teams: Array.from({ length: 5 }, () => ({ name: "", short: "" })),
  overs: 6,
  points: DEFAULT_TOURNAMENT_POINTS,
  venue: null,
  starts: "",
  ends: "",
  listed: true,
  awards: ["match", "player", "batter", "bowler", "fielder"],
};
const read = (over: Partial<AssistRead>): AssistRead => ({ ...NOTHING_READ, ...over });
const names = (d: Draft) => d.teams.map((t) => t.name);

/** Whatever the helper makes of a message, the form it leaves can be created: the same check the create screen and the route run. */
function creatable(d: Draft) {
  const teams = d.teams.map((t, i) => ({ name: t.name.trim() || `Team ${i + 1}`, short: null }));
  const settings = draftSettings(d);
  const body = { secret: "a".repeat(64), name: d.name.trim() || "A tournament", settings, teams, fixtures: makeFixtures(settings, teams.map((_, i) => i + 1)) };
  const checked = readCreate(body);
  assert.ok("ok" in checked, `the form can be created (${"error" in checked ? checked.field : ""})`);
  assert.ok(readForm(JSON.parse(JSON.stringify(d))), "the form reads whole when it is sent back for the next message");
  return checked.ok;
}

test("the site owner's own words: 4 matches per team before playoffs", () => {
  // "Say i want 4 matches per team before playoffs" on the form as it opens (five teams): 5 x 4 is even, so it is 4 each.
  const five = applyAssist(OPEN, read({ matches_each: 4 }), TODAY);
  assert.equal(eachNow(five.form), 4);
  // Four each with five teams is everyone once, which is kept as "follow the teams".
  assert.equal(five.form.each, undefined);
  // The number was 4 already (everyone once with five teams); it is still named, because it was asked.
  assert.deepEqual(five.did, ["4 league matches each"]);
  assert.deepEqual(five.said, ["each"]);
  // Eight teams, four each, IPL style, eight overs.
  const out = applyAssist(OPEN, read({ team_count: 8, matches_each: 4, playoffs: "ipl", overs: 8 }), TODAY);
  assert.deepEqual(out.did, ["8 teams", "4 league matches each", "IPL-style playoffs", "8 overs a side"]);
  assert.deepEqual(out.notes, []);
  assert.deepEqual(out.said, ["playoffs", "each", "overs"]);
  const made = creatable(out.form);
  assert.equal(made.settings.each, 4);
  assert.equal(made.settings.playoffs, "ipl");
  assert.equal(made.fixtures.filter((f) => f.stage === "league").length, 16);
  assert.equal(made.fixtures.length, 20);
  const p = assistPreview(out.form);
  assert.equal(p.summary, "20 matches in all: 16 in the league, then Qualifier 1, the Eliminator, Qualifier 2 and the final.");
  assert.deepEqual(p.opens, ["Team 1 v Team 8", "Team 7 v Team 2", "Team 3 v Team 6", "Team 5 v Team 4"]);
  assert.equal(p.more, 12);
  assert.match(p.after ?? "", /^Top 4: Qualifier 1/);
});

test("a number the teams cannot all be given moves to the nearest they can, and the card says why", () => {
  const out = applyAssist(OPEN, read({ matches_each: 3 }), TODAY);
  assert.equal(eachNow(out.form), 4);
  assert.deepEqual(out.notes, ["5 teams cannot all play 3 (one team would be a match short), so it is 4 each."]);
  const big = applyAssist(OPEN, read({ team_count: 4, matches_each: 40 }), TODAY);
  assert.equal(eachNow(big.form), 12);
  assert.deepEqual(big.notes, ["The most is 12 league matches each with 4 teams."]);
  creatable(big.form);
  // A number picked earlier that stops working when the teams change.
  const six = applyAssist(OPEN, read({ team_count: 6, matches_each: 3 }), TODAY);
  assert.equal(six.form.each, 3);
  const seven = applyAssist(six.form, read({ team_count: 7 }), TODAY);
  assert.equal(eachNow(seven.form), 4);
  assert.deepEqual(seven.notes, ["With 7 teams, 3 league matches each does not work out, so it is 4."]);
  creatable(seven.form);
});

test("teams: a full list of names, kept codes, no blanks or doubles; a number resizes the rows", () => {
  const start: Draft = { ...OPEN, teams: [{ name: "Titans", short: "TIT" }, { name: "Kings", short: "KNG" }, { name: "", short: "" }, { name: "", short: "" }, { name: "", short: "" }] };
  const out = applyAssist(start, read({ teams: ["Titans", " kings ", "Royals", "Royals", "", "Sameer   Warriors"] }), TODAY);
  assert.deepEqual(out.form.teams, [
    { name: "Titans", short: "TIT" },
    { name: "kings", short: "KNG" },
    { name: "Royals", short: "" },
    { name: "Sameer Warriors", short: "" },
  ]);
  assert.equal(out.form.kind, "playoffs");
  assert.ok(out.did.includes("Teams: Titans, kings, Royals, Sameer Warriors"));
  assert.deepEqual(out.said, ["teams"]);
  creatable(out.form);
  // One name is no list.
  assert.deepEqual(names(applyAssist(start, read({ teams: ["Only"] }), TODAY).form), names(start));
  // More than sixteen: the first sixteen, said.
  const many = applyAssist(OPEN, read({ teams: Array.from({ length: 20 }, (_, i) => `Side ${i + 1}`) }), TODAY);
  assert.equal(many.form.teams.length, 16);
  assert.deepEqual(many.notes, ["A tournament takes up to 16 teams, so the first 16 are in."]);
  creatable(many.form);
  // A number said with the names: that many rows, the names first.
  const some = applyAssist(OPEN, read({ teams: ["Titans", "Kings", "Royals"], team_count: 8, playoffs: "ipl" }), TODAY);
  assert.deepEqual(names(some.form), ["Titans", "Kings", "Royals", "", "", "", "", ""]);
  assert.equal(playoffsOf(some.form), "ipl");
  creatable(some.form);
  const count = applyAssist(start, read({ team_count: 7 }), TODAY);
  assert.deepEqual(names(count.form), ["Titans", "Kings", "", "", "", "", ""]);
  assert.ok(count.did.includes("7 teams, 2 named"));
  assert.deepEqual(applyAssist(OPEN, read({ team_count: 40 }), TODAY).notes, ["A tournament takes up to 16 teams."]);
});

test("the format follows the teams when the two do not fit", () => {
  const tri = applyAssist(OPEN, read({ format: "tri", teams: ["Sameer Warriors", "Shital Coolers", "Parate Peshwas"], matches_each: 4, playoffs: "none", starts: "2026-12-06" }), TODAY);
  assert.equal(tri.form.kind, "tri");
  assert.equal(tri.form.legs, 2);
  assert.equal(tri.form.triFinal, false);
  assert.equal(tri.form.ends, "");
  assert.deepEqual(tri.did, ["Tri-series", "Teams: Sameer Warriors, Shital Coolers, Parate Peshwas", "4 league matches each", "No final", "6 Dec"]);
  assert.equal(creatable(tri.form).fixtures.length, 6);
  // The league's own playoffs are kept for when the form goes back to a league.
  assert.equal(tri.form.playoffs, "semis");

  const four = applyAssist(OPEN, read({ format: "tri", team_count: 4 }), TODAY);
  assert.equal(four.form.kind, "playoffs");
  assert.deepEqual(four.notes, ["A tri-series is three teams, so with 4 it is a league."]);
  const two = applyAssist(OPEN, read({ teams: ["Warriors", "Coolers"], series_matches: 5, overs: 10 }), TODAY);
  assert.equal(two.form.kind, "bilateral");
  assert.equal(two.form.series, 5);
  assert.deepEqual(two.did, ["Two-team series", "Teams: Warriors, Coolers", "5 matches in the series", "10 overs a side"]);
  assert.equal(creatable(two.form).fixtures.length, 5);
  // A format said with no teams: the rows fit it.
  assert.equal(applyAssist(OPEN, read({ format: "series" }), TODAY).form.teams.length, 2);
  assert.equal(applyAssist(OPEN, read({ format: "tri" }), TODAY).form.teams.length, 3);
  assert.equal(applyAssist(two.form, read({ format: "league" }), TODAY).form.teams.length, 4);
  // Three teams asked for as a league stay a league; three with nothing said, from a series, are a tri-series.
  assert.equal(applyAssist(OPEN, read({ format: "league", team_count: 3 }), TODAY).form.kind, "playoffs");
  assert.equal(applyAssist(two.form, read({ team_count: 3 }), TODAY).form.kind, "tri");
  assert.deepEqual(applyAssist(OPEN, read({ format: "series", team_count: 3 }), TODAY).notes, ["A series is two teams, so with 3 it is a tri-series."]);
  for (const d of [four.form, applyAssist(OPEN, read({ format: "league", team_count: 3 }), TODAY).form, applyAssist(two.form, read({ team_count: 3 }), TODAY).form]) creatable(d);
});

test("playoffs: what was asked when the teams allow it, else a final, said", () => {
  assert.equal(applyAssist(OPEN, read({ playoffs: "ipl" }), TODAY).form.playoffs, "ipl");
  const none = applyAssist(OPEN, read({ playoffs: "none" }), TODAY);
  assert.equal(none.form.kind, "league");
  assert.deepEqual(none.did, ["No playoffs"]);
  // The league's last choice is kept under "No playoffs", so turning them on again offers it.
  assert.equal(none.form.playoffs, "semis");
  const back = applyAssist(none.form, read({ playoffs: "final" }), TODAY);
  assert.equal(back.form.kind, "playoffs");
  assert.deepEqual(back.did, ["A final for the top two"]);
  const three = applyAssist(OPEN, read({ team_count: 3, format: "league", playoffs: "ipl" }), TODAY);
  assert.equal(playoffsOf(three.form), "final");
  assert.deepEqual(three.notes, ["IPL-style playoffs need four teams, so with 3 it is a final for the top two."]);
  const tri = applyAssist(OPEN, read({ format: "tri", playoffs: "semis" }), TODAY);
  assert.equal(tri.form.triFinal, true);
  assert.deepEqual(tri.notes, ["A tri-series can have a final for the top two, not semi-finals."]);
  const series = applyAssist(OPEN, read({ format: "series", playoffs: "final" }), TODAY);
  assert.deepEqual(series.notes, ["A two-team series has no playoffs: the side with more wins takes it."]);
  for (const d of [none.form, back.form, three.form, tri.form, series.form]) creatable(d);
});

test("overs, dates, awards, points, the name and Public or Private", () => {
  const out = applyAssist(OPEN, read({ name: "  Sunday   Box League ", overs: 12, starts: "2026-12-06", ends: "2026-12-07", awards: ["match", "player", "nobody"], points: { win: 3, tie: null, no_result: null, loss: null }, visibility: "private" }), TODAY);
  assert.equal(out.form.name, "Sunday Box League");
  assert.equal(out.form.overs, 12);
  assert.deepEqual([out.form.starts, out.form.ends], ["2026-12-06", "2026-12-07"]);
  assert.deepEqual(out.form.awards, ["match", "player"]);
  assert.deepEqual(out.form.points, { ...DEFAULT_TOURNAMENT_POINTS, win: 3 });
  assert.equal(out.form.listed, false);
  assert.deepEqual(out.did, ["Named Sunday Box League", "12 overs a side", "6 to 7 Dec", "2 awards", `Points: win 3, tie ${DEFAULT_TOURNAMENT_POINTS.tie}, no result ${DEFAULT_TOURNAMENT_POINTS.nr}`, "Private: by its link only"]);
  creatable(out.form);
  assert.deepEqual(applyAssist(OPEN, read({ awards: [] }), TODAY).did, ["No awards"]);
  assert.equal(applyAssist(OPEN, read({ overs: 90 }), TODAY).form.overs, 50);
  // A day that is not a day, is gone by, or is more than a year off is not used, and the card says where to pick it.
  for (const bad of ["2026-12-03", "2026-02-30", "next sunday", "2028-01-01"]) {
    const r = applyAssist(OPEN, read({ starts: bad }), TODAY);
    assert.equal(r.form.starts, "");
    assert.deepEqual(r.notes, ["That date did not read as a day from today on. Pick it under Venue, dates and points below."]);
  }
  // One day said twice is one day; an end before the start is no end.
  assert.deepEqual(applyAssist(OPEN, read({ starts: "2026-12-06", ends: "2026-12-06" }), TODAY).did, ["From 6 Dec"]);
  assert.equal(applyAssist({ ...OPEN, ends: "2026-12-05" }, read({ starts: "2026-12-06" }), TODAY).form.ends, "");
});

test("what a tournament here cannot be is said in the site's words, and what can be set still is", () => {
  const out = applyAssist(OPEN, read({ team_count: 8, playoffs: "semis", cannot: ["quarter_finals", "quarter_finals", "made_up"], explain: ["ipl", "nonsense"] }), TODAY);
  assert.deepEqual(out.did, ["8 teams", "7 league matches each", "Semi-finals"]);
  assert.equal(out.notes.length, 2);
  assert.match(out.notes[0], /^Quarter-finals are not here yet\./);
  assert.match(out.notes[1], /^IPL style: Top 4: Qualifier 1/);
  // A message about nothing here changes nothing.
  const none = applyAssist(OPEN, NOTHING_READ, TODAY);
  assert.deepEqual(none.form, OPEN);
  assert.deepEqual([none.did, none.notes, none.said], [[], [], []]);
  // Every word the helper can say: never "book", no hurry, no exclamation.
  const words = [...Object.values(ASSIST_COPY).flat(), ...ASSIST_CANNOT.map((c) => applyAssist(OPEN, read({ cannot: [c] }), TODAY).notes[0]), ...ASSIST_EXPLAIN.map((e) => applyAssist(OPEN, read({ explain: [e] }), TODAY).notes[0])];
  for (const w of words) {
    assert.ok(typeof w === "string" && w.length > 0);
    assert.doesNotMatch(w, /\bbook|!|hurry|limited|only \d+ left/i, w);
  }
});

test("the card's choices: what the message left unsaid, from what this tournament can take", () => {
  const eight = applyAssist(OPEN, read({ team_count: 8 }), TODAY);
  const offers = assistOffers(eight.form, eight.said);
  assert.deepEqual(offers.map((o) => o.field), ["each", "playoffs", "overs", "teams"]);
  const each = offers[0];
  assert.ok(each.field === "each");
  assert.deepEqual(each.choices.map((c) => c.label), ["2", "3", "4", "5", "6", "7 (everyone once)"]);
  assert.equal(each.value, 7);
  const po = offers[1];
  assert.ok(po.field === "playoffs");
  assert.deepEqual(po.choices.map((c) => c.label), ["Semi-finals", "IPL style", "Final only", "No playoffs"]);
  // Said in a message: not asked again.
  assert.deepEqual(assistOffers(eight.form, ["each", "playoffs", "overs", "teams"]), []);
  // Five teams: only the even numbers.
  const five = assistOffers(OPEN, []);
  assert.ok(five[0].field === "each");
  assert.deepEqual(five[0].choices.map((c) => c.value), [2, 4, 6]);
  // A tri-series: 2, 4, 6 or 8 and its final; a series: overs only.
  const tri = applyAssist(OPEN, read({ format: "tri" }), TODAY).form;
  const t = assistOffers(tri, ["teams"]);
  assert.ok(t[0].field === "each" && t[1].field === "playoffs");
  assert.deepEqual(t[0].choices.map((c) => c.value), [2, 4, 6, 8]);
  assert.deepEqual(t[1].choices.map((c) => c.label), ["Yes", "No"]);
  assert.deepEqual(assistOffers(applyAssist(OPEN, read({ format: "series" }), TODAY).form, ["teams"]).map((o) => o.field), ["overs"]);
  // Picking one goes through the same rules as a message.
  const picked = withOffer(eight.form, "each", 4, TODAY);
  assert.equal(picked.each, 4);
  assert.equal(withOffer(eight.form, "playoffs", "none", TODAY).kind, "league");
  assert.equal(withOffer(tri, "playoffs", "none", TODAY).triFinal, false);
  assert.equal(withOffer(tri, "each", 6, TODAY).legs, 3);
  assert.equal(withOffer(eight.form, "overs", 10, TODAY).overs, 10);
  for (const d of [picked, withOffer(eight.form, "playoffs", "none", TODAY), withOffer(tri, "each", 6, TODAY)]) creatable(d);
});

test("what changed is worked out from the two forms, so it can only say what happened", () => {
  assert.deepEqual(didOf(OPEN, OPEN), []);
  assert.deepEqual(didOf(OPEN, { ...OPEN, overs: 1 }), ["1 over a side"]);
  assert.deepEqual(didOf(OPEN, { ...OPEN, each: 2 }), ["2 league matches each"]);
  assert.deepEqual(didOf(OPEN, { ...OPEN, listed: false }), ["Private: by its link only"]);
  assert.deepEqual(didOf({ ...OPEN, listed: false }, OPEN), ["Public"]);
});

test("the model is told the form in plain lines, and nothing else about anyone", () => {
  const d: Draft = { ...OPEN, name: "Sunday Box League", teams: [{ name: "Titans", short: "TIT" }, { name: "", short: "" }, { name: "Kings", short: "" }, { name: "", short: "" }], each: 2, starts: "2026-12-06" };
  assert.equal(
    assistContext(d),
    ['name: "Sunday Box League"', "format: league", 'teams (4): "Titans", (team 2, no name yet), "Kings", (team 4, no name yet)', "matches_each: 2 (everyone once is 3)", "playoffs: semis", "overs: 6", "starts: 2026-12-06", "ends: (not set)", "awards: match, player, batter, bowler, fielder", `points: win ${DEFAULT_TOURNAMENT_POINTS.win}, tie ${DEFAULT_TOURNAMENT_POINTS.tie}, no_result ${DEFAULT_TOURNAMENT_POINTS.nr}, loss ${DEFAULT_TOURNAMENT_POINTS.loss}`, "visibility: public"].join("\n"),
  );
  // The venue, the short codes and the account are not in it.
  assert.doesNotMatch(assistContext({ ...d, venue: { id: "0b6c9a52-6f2b-4d0e-9a53-3a5d8c1e2f11", slug: "x", name: "Kings Turf Arena", area: "Gangapur Road" } }), /Arena|TIT|0b6c/);
});

test("the route and the box: Ask's own budget, nothing made, the model's words never shown", () => {
  const route = src("app/api/tournament/draft/route.ts");
  assert.match(route, /if \(!isAskConfigured\(\)\) return reply\(\{ error: "off" \}, 503\);/);
  assert.match(route, /if \(!userId && !anonId\) return reply\(\{ error: "sign_in" \}, 401\);/);
  assert.match(route, /rpc\("ask_begin_v2", \{ p_ip_hash: ipHash\(req\), p_query: `\[tournament\] \$\{text\}`, p_user_id: userId, p_anon_id: anonId \}\)/);
  assert.match(route, /if \(row\?\.free_left === -1\) return reply\(\{ error: "sign_in" \}, 401\);/);
  assert.match(route, /if \(row && row\.id === null\) return reply\(\{ error: "limit" \}, 429\);/);
  assert.match(route, /const out = applyAssist\(form, read, indiaToday\(started\)\.date\);/);
  assert.match(route, /"Cache-Control": "private, no-store", "X-Robots-Tag": "noindex"/);
  // It reads and answers; it never creates a tournament or writes one.
  assert.doesNotMatch(route, /createTournament|claimTournament|tournament_create|\.from\(|\.insert\(|\.upsert\(/);
  // The model's schema has no free text for the organiser: no reply field.
  const model = src("lib/ai/tournamentDraft.ts");
  assert.doesNotMatch(model, /\breply: z\./);
  assert.match(model, /model: ROUTER_MODEL,/);
  const box = src("components/tournament/TournamentAssist.tsx");
  assert.match(box, /body: JSON\.stringify\(\{ text: v, form, \.\.\.\(userId \? \{ uid: userId \} : \{ aid: anonId\(\) \}\) \}\)/);
  // Inside the create form: a plain button, never a submit, so it cannot create by accident.
  assert.doesNotMatch(box, /type="submit"|<form/);
  const create = src("components/tournament/TournamentCreate.tsx");
  assert.match(create, /<TournamentAssist form=\{form\(\)\} userId=\{user\?\.id \?\? null\} onApply=\{applyAssisted\} onSignIn=\{signInFirst\} onBusy=\{setReading\} disabled=\{busy\} \/>/);
  // While a message is being read the form is held still, and Undo is offered only while the form is as the answer left it.
  assert.match(create, /<fieldset disabled=\{reading\} aria-busy=\{reading\}/);
  assert.match(box, /const untouched = !!last && JSON\.stringify\(form\) === last\.after;/);
  assert.match(box, /!e\.nativeEvent\.isComposing/);
});

test("everyone once and home and away follow the teams; a tri-series with no final becomes a league with no playoffs", () => {
  // Home and away, said or picked, is kept as legs 2 with no number, so a team added later keeps it home and away.
  const twice = applyAssist(OPEN, read({ matches_each: 8 }), TODAY);
  assert.deepEqual([twice.form.each, twice.form.legs, eachNow(twice.form)], [undefined, 2, 8]);
  const six = applyAssist(twice.form, read({ team_count: 6 }), TODAY);
  assert.deepEqual([six.form.each, six.form.legs, eachNow(six.form)], [undefined, 2, 10]);
  assert.equal(creatable(six.form).settings.legs, 2);
  // Back to a number, then to everyone once.
  assert.deepEqual([withOffer(six.form, "each", 4, TODAY).each, withOffer(six.form, "each", 4, TODAY).legs], [4, 1]);
  assert.deepEqual([withOffer(six.form, "each", 5, TODAY).each, withOffer(six.form, "each", 5, TODAY).legs], [undefined, 1]);
  // A draft kept from before matches per team: a league with legs 2 is still home and away.
  assert.equal(eachNow({ ...OPEN, legs: 2 }), 8);
  // A tri-series' times round is not a league's: leaving it starts at once round.
  const tri = applyAssist(OPEN, read({ format: "tri", matches_each: 4, playoffs: "none" }), TODAY);
  const league = applyAssist(tri.form, read({ team_count: 6 }), TODAY);
  assert.deepEqual([league.form.kind, league.form.legs, eachNow(league.form), playoffsOf(league.form)], ["league", 1, 5, "none"]);
  // One with a final goes to the league's own playoffs.
  assert.equal(applyAssist(applyAssist(OPEN, read({ format: "tri" }), TODAY).form, read({ team_count: 6 }), TODAY).form.kind, "playoffs");
  // A last day before the first is not kept, and the card says so.
  assert.deepEqual(applyAssist(OPEN, read({ starts: "2026-12-10", ends: "2026-12-08" }), TODAY).notes, ["The last day came out before the first, so only the first is set. Pick the other under Venue, dates and points below."]);
});
