// Run with: npm run test:tournament
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { makeFixtures } from "./fixtures";
import { groupFixtures } from "./format";
import { mayDo } from "./helpers";
import { LINK_CHOICES_MAX, SCORING_COPY, deskOf, exchangeOps, leagueShown, linkChoices, movePartner, sameTeams, startKind, type OwnCard } from "./scoring";
import { resolve } from "./standings";
import type { Fixture, LiveNow, ManualResult, Op, Settings, Team, Tournament } from "./types";
import { BANNED_COPY } from "../seo/defaults";

const settings = (over: Partial<Settings> = {}): Settings => ({ format: "league", legs: 1, matches: 0, playoffs: "none", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: null, starts: null, ends: null, ...over });
const NAMES = ["Titans", "Strikers", "Royals"];
const teams: Team[] = NAMES.map((name, i) => ({ id: i + 1, name, short: null }));
const inn = (runs: number) => ({ runs, wickets: 5, balls: 36, allOut: false });
const won: ManualResult = { a: inn(100), b: inn(90), result: "auto", battedFirst: "a" };
function tour(): Pick<Tournament, "settings" | "teams" | "fixtures"> {
  const s = settings();
  const fixtures: Fixture[] = makeFixtures(s, teams.map((t) => t.id)).map((f) => ({ ...f, live: null, liveResult: null }));
  return { settings: s, teams, fixtures };
}
const liveNow = (over: Partial<LiveNow> = {}): LiveNow => ({ status: "live", closed: false, headline: "Titans 20/1 (2.0 ov)", a: { score: "20/1", overs: "2.0" }, b: null, batting: "a", updatedAt: null, result: null, ...over });
const CODE = (n: number) => `c${String(n).padStart(11, "0")}`;
/** The matches as the list shows them: the groups' own order. */
const shown = (t: ReturnType<typeof tour>, live: Record<string, LiveNow> = {}) => groupFixtures(resolve(t, live).fixtures, t.teams, false, t.settings.playoffs).flatMap((g) => g.items);
/** What the database does with a change (the three kinds an exchange is made of). */
function apply(t: ReturnType<typeof tour>, ops: Op[]) {
  for (const op of ops) {
    if (op.op === "fixture_edit") {
      const f = t.fixtures.find((x) => x.id === op.id)!;
      Object.assign(f, { round: op.round, home: op.home, away: op.away, day: op.day, time: op.time });
    } else if (op.op === "fixture_order") op.ids.forEach((id, n) => (t.fixtures.find((x) => x.id === id)!.seq = n));
    else assert.fail(`not a change an exchange makes: ${op.op}`);
  }
}
const pairs = (t: ReturnType<typeof tour>) => shown(t).map((r) => `${r.homeName} v ${r.awayName}`);

test("the desk: what is being scored, what stopped, and the match to score next", () => {
  const t = tour();
  const [m1, m2, m3] = shown(t).map((r) => r.fixture.id);
  let d = deskOf(shown(t));
  assert.deepEqual([d.live.length, d.paused.length, d.next?.fixture.id], [0, 0, m1], "nothing started: the first match is up next");
  // Match 1 is being scored: it is on the desk, and the next not started is Match 2.
  t.fixtures.find((f) => f.id === m1)!.live = CODE(1);
  d = deskOf(shown(t, { [m1]: liveNow() }));
  assert.deepEqual([d.live.map((r) => r.fixture.id), d.next?.fixture.id], [[m1], m2]);
  // Its scorecard stopped part of the way: said apart, never as up next.
  d = deskOf(shown(t, { [m1]: liveNow({ closed: true }) }));
  assert.deepEqual([d.live.length, d.paused.map((r) => r.fixture.id), d.next?.fixture.id], [0, [m1], m2]);
  // Results in: the next one without is up next; with every match played there is none.
  t.fixtures.find((f) => f.id === m1)!.live = null;
  t.fixtures.find((f) => f.id === m1)!.result = won;
  assert.equal(deskOf(shown(t)).next?.fixture.id, m2);
  for (const f of t.fixtures) f.result = won;
  assert.deepEqual(deskOf(shown(t)), { live: [], paused: [], next: null });
  void m3;
});

test("starting a match: the first time, again with a new scorecard, or not at all", () => {
  const t = tour();
  const id = t.fixtures[0].id;
  const of = (live: Record<string, LiveNow> = {}) => resolve(t, live).fixtures.find((r) => r.fixture.id === id)!;
  assert.equal(startKind(of()), "start");
  // A scorecard is on it and there is no result yet: being scored, stopped, waiting for its first ball, or turned off.
  t.fixtures[0].live = CODE(1);
  for (const now of [liveNow(), liveNow({ closed: true }), liveNow({ status: "waiting", a: null }), liveNow({ status: "off" })]) assert.equal(startKind(of({ [id]: now })), "again", now.status);
  assert.equal(startKind(of()), "again", "linked, and its scorecard could not be read just now");
  // Finished from its scorecard, or a result typed in: nothing to start.
  t.fixtures[0].liveResult = { a: { name: "Titans", ...inn(100) }, b: { name: "Strikers", ...inn(90) }, outcome: "a", battedFirst: "a", text: "Titans won by 10 runs" } as Fixture["liveResult"];
  assert.equal(startKind(of({ [id]: liveNow({ status: "done" }) })), null);
  t.fixtures[0].liveResult = null;
  t.fixtures[0].live = null;
  t.fixtures[0].result = won;
  assert.equal(startKind(of()), null);
  // A playoff whose teams are not known yet.
  assert.equal(startKind({ ...of(), home: null, state: "scheduled", fixture: { ...t.fixtures[0], result: null } }), null);
  // Nothing new is asked of the database: a scorer may already link and unlink, and a new scorecard is a link.
  assert.ok(mayDo("scorer", "live_link") && mayDo("scorer", "live_unlink") && mayDo("scorer", "result"));
  assert.ok(!mayDo("scorer", "fixture_order") && !mayDo("scorer", "fixture_edit"), "the order and a match's slot stay the organiser's and a manager's");
  assert.ok(mayDo("manager", "fixture_order") && mayDo("manager", "fixture_edit"));
});

test("one of your own scorecards on a match: cricket ones, the same two teams first", () => {
  const t = tour();
  const r = shown(t)[0];
  const card = (n: number, over: Partial<OwnCard> = {}): OwnCard => ({ code: CODE(n), tool: "cricket", status: "live", updatedAt: `2026-12-09T1${n}:00:00.000Z`, teamA: "Kings", teamB: "Blasters", title: "", tournament: null, line: null, ...over });
  assert.ok(sameTeams({ teamA: r.homeName!, teamB: r.awayName! }, r.homeName, r.awayName));
  assert.ok(sameTeams({ teamA: ` ${r.awayName!.toUpperCase()} `, teamB: r.homeName! }, r.homeName, r.awayName), "either order, any case");
  assert.ok(!sameTeams({ teamA: r.homeName!, teamB: "Kings" }, r.homeName, r.awayName));
  assert.ok(!sameTeams({ teamA: "", teamB: "" }, "", ""));
  assert.ok(!sameTeams({ teamA: "Titans", teamB: "Kings" }, null, "Kings"));
  const cards = [card(1), card(2, { status: "done" }), card(3, { tool: "board" }), card(4, { teamA: r.awayName!, teamB: r.homeName!, status: "done", tournament: { code: "abcdefghijkl", name: "Old Cup" } }), card(5)];
  const got = linkChoices(cards, r);
  assert.deepEqual(got.map((c) => c.card.code), [CODE(4), CODE(5), CODE(1), CODE(2)], "the same teams first, then being scored (the latest first), then finished; never a scoreboard");
  assert.deepEqual([got[0].match, got[0].elsewhere, got[1].match, got[1].elsewhere], [true, "Old Cup", false, null]);
  // The scorecard already on the match is not offered again, and the list is short.
  assert.ok(!linkChoices(cards, { ...r, fixture: { ...r.fixture, live: CODE(5) } }).some((c) => c.card.code === CODE(5)));
  assert.equal(linkChoices(Array.from({ length: 40 }, (_, i) => card(i % 9, { code: `d${String(i).padStart(11, "0")}` })), r).length, LINK_CHOICES_MAX);
});

test("two matches exchange places: the order, and the round, day and time the list is grouped by", () => {
  const t = tour();
  // A round robin of three: one match a round, so the list is three rounds of one.
  const before = pairs(t);
  assert.equal(new Set(t.fixtures.map((f) => f.round)).size, 3);
  const [a, b, c] = shown(t);
  assert.equal(movePartner(shown(t), a.fixture.id, "up"), null, "the first has nowhere up");
  assert.equal(movePartner(shown(t), c.fixture.id, "down"), null, "nor the last down");
  assert.equal(movePartner(shown(t), b.fixture.id, "up")!.fixture.id, a.fixture.id);
  assert.equal(movePartner(shown(t), 999, "up"), null);
  // Moving the third match up by one: it and the second exchange rounds and places.
  const order = () => resolve(t).fixtures.map((r) => r.fixture.id);
  let ops = exchangeOps(c, b, order());
  assert.deepEqual(ops.map((o) => o.op), ["fixture_edit", "fixture_edit", "fixture_order"]);
  apply(t, ops);
  assert.deepEqual(pairs(t), [before[0], before[2], before[1]], "the list shows them the other way round");
  assert.deepEqual(shown(t).map((r) => r.fixture.round), [1, 2, 3], "every round still has its one match");
  // Teams, results and scorecards go with the match: an edit sends the match's own teams back.
  for (const o of ops) if (o.op === "fixture_edit") assert.deepEqual([o.home, o.away], [t.fixtures.find((f) => f.id === o.id)!.home, t.fixtures.find((f) => f.id === o.id)!.away]);
  // "Play this next": the last match and the one that is up next exchange places.
  const last = shown(t)[2];
  const next = movePartner(shown(t), last.fixture.id, "next")!;
  assert.equal(next.fixture.id, shown(t)[0].fixture.id);
  apply(t, exchangeOps(last, next, order()));
  assert.equal(shown(t)[0].fixture.id, last.fixture.id);
  assert.equal(deskOf(shown(t)).next!.fixture.id, last.fixture.id, "and it is what the desk offers");
  assert.equal(movePartner(shown(t), last.fixture.id, "next"), null, "the match that is up next has nowhere to go");
  // A match that has started is not moved to "next".
  shown(t)[1].fixture.result = won;
  assert.equal(movePartner(shown(t), shown(t)[1].fixture.id, "next"), null);
  // Two matches of one round on one day: only the order changes.
  const u = tour();
  for (const f of u.fixtures) Object.assign(f, { round: 1, day: "2026-12-13", time: null });
  const [x, y] = shown(u);
  ops = exchangeOps(x, y, resolve(u).fixtures.map((r) => r.fixture.id));
  assert.deepEqual(ops.map((o) => o.op), ["fixture_order"]);
  apply(u, ops);
  assert.deepEqual(shown(u).slice(0, 2).map((r) => r.fixture.id), [y.fixture.id, x.fixture.id]);
  // With days: the two exchange their day and time as well, so each takes the other's slot.
  const d = tour();
  d.fixtures.forEach((f, i) => Object.assign(f, { day: `2026-12-1${i + 1}`, time: "19:00" }));
  const [p, q] = shown(d);
  apply(d, exchangeOps(q, p, resolve(d).fixtures.map((r) => r.fixture.id)));
  assert.deepEqual(shown(d).slice(0, 2).map((r) => [r.fixture.id, r.fixture.day]), [[q.fixture.id, "2026-12-11"], [p.fixture.id, "2026-12-12"]]);
  // Never a playoff, never a match with itself, never one the order does not know.
  assert.deepEqual(exchangeOps(p, p, [p.fixture.id]), []);
  assert.deepEqual(exchangeOps(p, { ...q, fixture: { ...q.fixture, stage: "final" } }, [p.fixture.id, q.fixture.id]), []);
  assert.deepEqual(exchangeOps(p, q, [p.fixture.id]), []);
  assert.equal(leagueShown([p, { ...q, fixture: { ...q.fixture, stage: "semi" } }]).length, 1);
});

test("the words keep the house rules, and the page offers them to whoever may score", () => {
  const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === "string" ? [v] : typeof v === "function" ? [String((v as (...a: string[]) => string)("Match 3", "Match 4"))] : v && typeof v === "object" ? flat(v) : []));
  for (const s of flat(SCORING_COPY)) {
    assert.ok(!/\bbook/i.test(s), s);
    assert.ok(!s.includes("!"), s);
    for (const re of BANNED_COPY) assert.ok(!re.test(s), `${re}: ${s}`);
  }
  const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  const page = read("components/tournament/TournamentFollow.tsx");
  // The desk and the sheet are for a phone that may score; moving is for one that may manage.
  assert.match(page, /\{can\.score && <ScorerDesk\b/);
  assert.match(page, /canOrder=\{organiser\}/);
  const sheet = read("components/tournament/MatchActions.tsx");
  assert.match(sheet, /op: "live_link"/);
  assert.match(sheet, /op: "live_unlink"/);
  assert.doesNotMatch(sheet, /fixture_remove|fixture_add/, "nothing here takes a match out or adds one");
  // The scorer remembers every tournament match it started, not the last one alone.
  const hook = read("components/tournament/useScoreLink.ts");
  assert.match(hook, /dueBinding\(list, codeOf, secretFor\)/);
  assert.match(hook, /saveBindings\(withBinding\(loadBindings\(\)/);
});
