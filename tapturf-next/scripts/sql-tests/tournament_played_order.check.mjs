// Applies 20270107_tournament_played_order.sql (twice) to an in-memory Postgres (PGlite) on top of the real
// live scorecards, live tournaments, fixture choices and the activity log (20261021_live_matches.sql,
// 20261102_live_tournaments.sql, 20261215_tournament_fixture_choices.sql, 20261128_tournament_activity.sql),
// read from the repo's migrations, and checks the site owner's ask of 10 Dec 2026 ("based on the time when
// the match was played it should be 1,2,3 etc accordingly"): the file's own rules (none of the destructive
// keywords, no backslash, the guard first, one new function and one new trigger, nothing from before made
// again); the one-time ordering (tournaments that are on, by when each match's scorecard was first written,
// only where every league match that has begun has one; never a second time); and the rule from then on,
// through the tournament's own changes: a league match that begins (a scorecard put on it, a result typed)
// moves behind the ones that had begun, so Match 1, 2, 3 is the order of play; one that begins again goes
// behind the others; playoffs and matches taken out keep their places; every match keeps a seq of its own;
// the organiser's own reordering still stands; the activity log and the rev are as they were; another
// tournament is never touched. Never touches a real database. Made-up teams.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/tournament_played_order.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: tournament_played_order.check.mjs <supabase/migrations>");
const NAME = "20270107_tournament_played_order.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };
const noComments = (s) => s.replace(/^\s*--.*$/gm, "");

// ── 0. The file. ──
const code = noComments(NEW);
ok(!/drop|delete|truncate/i.test(NEW), "none of the destructive keywords, not in a comment, not inside a word");
ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
ok(!new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`).test(NEW), "no em or en dashes");
ok(/^set local lock_timeout = '5s';\n/.test(code.trimStart()), "starts with the lock timeout");
ok(code.indexOf("do $$") >= 0 && code.indexOf("do $$") < code.search(/\ncreate\b/), "the guard block comes before anything is made");
eq([...code.matchAll(/create or replace function (\w+\.\w+)\(/gi)].map((m) => m[1]), ["private.tournament_fixture_played_order"], "one function, a new one");
eq([...code.matchAll(/create or replace trigger (\w+)\s+after (\w+) on (\S+)/gi)].map((m) => m.slice(1)), [["tournament_fixtures_played_order", "update", "private.tournament_fixtures"]], "one trigger, after an update of the fixtures");
ok(!/create\s+table|alter\s+table|create\s+(unique\s+)?index|create\s+policy|cron\.|insert\s+into|\bgrant\b/i.test(code), "no table, column, index, policy, job, new row or grant");
eq([...new Set((code.match(/\bupdate\s+(?:private|public)\.\w+/gi) ?? []).map((x) => x.toLowerCase()))], ["update private.tournament_fixtures"], "the only table written is the fixtures");
eq([...code.matchAll(/\bset\s+(\w+)\s*=\s*\(x\.pos/g)].map((m) => m[1]), ["seq", "seq"], "and of a fixture only its place in the order");
ok(code.includes("revoke all on function private.tournament_fixture_played_order() from public, anon, authenticated;"), "nobody can call the trigger function");
ok(/security definer\nset search_path = ''/.test(code), "security definer with an empty search_path");
ok(/exception when others then\n    raise warning 'tournament played order: match not moved: %', sqlerrm;/.test(code), "an error is a warning: the change it follows goes through");
ok(code.indexOf("and g.tgname = 'tournament_fixtures_played_order'") < code.indexOf("create or replace trigger"), "the one-time ordering looks for the trigger before the trigger is made");
const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql")).sort();
for (const f of FILES.filter((x) => x !== NAME)) ok(!/tournament_fixture_played_order|tournament_fixtures_played_order/.test(fs.readFileSync(`${M}/${f}`, "utf8")), `no other file makes them (${f})`);

// ── 1. A database as production has it. ──
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(`
create role anon; create role authenticated;
create schema private;
create schema cron;
create table cron.jobs (name text primary key, schedule text, command text);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as
  $$ insert into cron.jobs values (job_name, schedule, command) on conflict (name) do update set schedule = excluded.schedule, command = excluded.command returning 1::bigint $$;
create table private.app_secrets (name text primary key, value text not null);
create table public.users (id uuid primary key, name character varying, email text, phone text, profile_image_url text);
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean default true);
create function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as $$ select false $$;
`);
// Refuses to run before the tournaments are there, changing nothing.
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /tournament_played_order needs 20261102_live_tournaments\.sql first/, "before the tournaments it refuses");
await db.exec("rollback");
passed++;
await db.exec(fs.readFileSync(`${M}/20261021_live_matches.sql`, "utf8"));
const accounts = fs.readFileSync(`${M}/20261021_accounts_usernames.sql`, "utf8");
const block = (from) => {
  const a = accounts.indexOf(from);
  const b = accounts.indexOf("$$;", a);
  assert.ok(a >= 0 && b > a, `no ${from}`);
  return accounts.slice(a, b + 3);
};
await db.exec(block("create or replace function private.account_key_ok"));
await db.exec(block("create or replace function private.live_key_ok"));
await db.exec(`
insert into private.app_secrets (name, value) values ('account', 'account-key') on conflict (name) do update set value = excluded.value;
update private.app_secrets set value = 'live-key' where name = 'live_write';
`);
await db.exec(fs.readFileSync(`${M}/20261102_live_tournaments.sql`, "utf8"));
await db.exec(`begin; ${fs.readFileSync(`${M}/20261215_tournament_fixture_choices.sql`, "utf8")}; commit;`);
await db.exec(`begin; ${fs.readFileSync(`${M}/20261128_tournament_activity.sql`, "utf8")}; commit;`);

const HOST = "ab".repeat(32);
const C = (n) => `t${String(n).padStart(11, "0")}`;
const L = (n) => `l${String(n).padStart(11, "0")}`;
let net = 0;
const settings = (over = {}) => ({ format: "league", legs: 1, matches: 0, playoffs: "final", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: null, starts: null, ends: null, ...over });
const PAIRS = [[1, 2], [3, 4], [1, 3], [2, 4], [1, 4], [2, 3]];
// Four teams once round, made in three rounds of two, then a final: ids 1..6 in the organiser's order, 7 the final.
const fixtures = () => [
  ...PAIRS.map(([home, away], i) => ({ id: i + 1, stage: "league", slot: null, round: Math.floor(i / 2) + 1, seq: i, home, away, day: null, time: null, result: null })),
  { id: 7, stage: "final", slot: "f", round: 4, seq: 6, home: null, away: null, day: null, time: null, result: null },
];
const one = async (sql, params) => (await q(sql, params))[0].r;
const create = async (n, name) => (await one(`select public.tournament_create($1, $2, $3, $4::jsonb, $5) as r`, ["live-key", C(n), HOST, JSON.stringify({ name, settings: settings(), teams: ["Titans", "Strikers", "Royals", "Kings"].map((x) => ({ name: x, short: null })), fixtures: fixtures() }), String(++net).padStart(32, "0")])).r;
const change = async (n, op, d = {}) => (await one(`select public.tournament_update($1, $2, $3, $4, $5::jsonb) as r`, ["live-key", C(n), HOST, op, JSON.stringify(d)])).r;
const order = async (n) => (await q(`select id from private.tournament_fixtures where code = $1 order by seq, id`, [C(n)])).map((r) => r.id);
const seqs = async (n) => (await q(`select seq from private.tournament_fixtures where code = $1 order by seq, id`, [C(n)])).map((r) => r.seq);
// "Match N" as every reader counts it: a league match's place among the league matches not taken out, by seq then id.
const names = async (n) => Object.fromEntries((await q(`select id, row_number() over (order by seq, id)::int as n from private.tournament_fixtures where code = $1 and stage = 'league' and status <> 'removed'`, [C(n)])).map((r) => [r.id, `Match ${r.n}`]));
const rev = async (n) => (await q(`select rev from private.tournaments where code = $1`, [C(n)]))[0].rev;
const kinds = async (n) => ((await q(`select activity from private.tournaments where code = $1`, [C(n)]))[0].activity ?? []).map((e) => e.k);
const RESULT = { a: { runs: 63, wickets: 4, balls: 36, allOut: false }, b: { runs: 54, wickets: 4, balls: 36, allOut: false }, result: "auto", battedFirst: "a" };
const HOME = { 1: [1, 2], 2: [3, 4], 3: [1, 3], 4: [2, 4], 5: [1, 4], 6: [2, 3] };
const link = (n, id, live) => change(n, "live_link", { id, live_code: L(live), home: HOME[id]?.[0] ?? 1, away: HOME[id]?.[1] ?? 2 });
const typed = (n, id, result = RESULT) => change(n, "result", { id, result, home: HOME[id][0], away: HOME[id][1] });
const scorecard = (live, at) => q(`insert into public.live_matches (code, secret_hash, match, rev, status, ip_hash, created_at, updated_at) values ($1, sha256(convert_to($2, 'UTF8')), '{"v":1}'::jsonb, 3, 'done', 'aaaabbbbccccddddaaaabbbbccccdddd', $3, $3)`, [L(live), "cd".repeat(32), at]);

// ── 2. Before the file: tournaments played out of the organiser's order. ──
// 1: every match that began has a scorecard: played 5, then 2, then 4 (by when each scorecard was first written).
eq(await create(1, "Played Out Of Order Cup"), "ok", "1 made");
for (const [id, live, at] of [[2, 12, "2026-12-09T13:44:00Z"], [5, 15, "2026-12-09T13:09:00Z"], [4, 14, "2026-12-09T14:16:00Z"]]) {
  eq(await link(1, id, live), "ok", `1: a scorecard put on match id ${id}`);
  await scorecard(live, at);
}
// 2: one of its begun matches has only a typed result, so nothing says when: left alone.
eq(await create(2, "Typed Results Cup"), "ok", "2 made");
eq(await link(2, 4, 24), "ok", "2: a scorecard on id 4");
await scorecard(24, "2026-12-09T13:00:00Z");
eq(await typed(2, 6), "ok", "2: a result typed on id 6");
// 3: nothing begun. 4: as 1, but taken down. 5: a scorecard put on a match that has no row yet (never written to).
eq(await create(3, "Not Started Cup"), "ok", "3 made");
eq(await create(4, "Taken Down Cup"), "ok", "4 made");
eq(await link(4, 6, 46), "ok", "4: a scorecard on id 6");
await scorecard(46, "2026-12-09T10:00:00Z");
await db.exec(`update private.tournaments set status = 'removed' where code = '${C(4)}'`);
eq(await create(5, "Waiting Scorecard Cup"), "ok", "5 made");
eq(await link(5, 3, 53), "ok", "5: a scorecard code on id 3, with no scorecard written yet");
eq([await order(1), await order(2), await order(4), await order(5)], [[1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7]], "before the file every tournament is in the organiser's order, whatever was played");
eq((await names(1))[5], "Match 5", "so the first match played is called Match 5");
const revs = [await rev(1), await rev(2), await rev(3)];
const logs = [await kinds(1), await kinds(2)];

// ── 3. The file, twice. ──
await db.exec(`begin; ${NEW}; commit;`);
passed++;
eq(await order(1), [5, 2, 4, 1, 3, 6, 7], "1: the three played come first in the order of play, the rest follow as the organiser had them, the final stays last");
eq(await names(1), { 5: "Match 1", 2: "Match 2", 4: "Match 3", 1: "Match 4", 3: "Match 5", 6: "Match 6" }, "1: numbered 1, 2, 3 by when each was played");
eq(await seqs(1), [0, 1, 2, 3, 4, 5, 6], "1: every match a place of its own");
eq([await order(2), await order(3), await order(4), await order(5)], [[1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7]], "2 (a typed result: nothing says when), 3 (nothing begun), 4 (taken down) and 5 (no scorecard written) are exactly as they were");
eq([await rev(1), await rev(2), await rev(3)], revs, "no rev moved");
eq([await kinds(1), await kinds(2)], logs, "and nothing was noted in an activity log");
// A second run changes nothing, even where the scorecards would now say another order.
await db.exec(`update public.live_matches set created_at = '2026-12-01T00:00:00Z' where code = '${L(14)}'`);
await db.exec(`begin; ${NEW}; commit;`);
passed++;
eq(await order(1), [5, 2, 4, 1, 3, 6, 7], "run again: the one-time ordering is not done a second time");
eq((await q(`select count(*)::int as n from pg_trigger where tgrelid = 'private.tournament_fixtures'::regclass and tgname = 'tournament_fixtures_played_order' and not tgisinternal`))[0].n, 1, "one trigger, not two");

// ── 4. From then on: a match that begins moves behind the ones that had begun. ──
eq(await create(6, "Sunday Box League"), "ok", "6 made after the file");
const other = await order(1);
let r6 = await rev(6);
const step = async (what, did, want, why) => {
  eq(await did, "ok", what);
  eq(await order(6), want, why);
  eq(await seqs(6), [0, 1, 2, 3, 4, 5, 6].slice(0, want.length), `${what}: every match a place of its own`);
  const now = await rev(6);
  eq(now, r6 + 1, `${what}: the rev moved on by one, as for any change`);
  r6 = now;
};
eq(await order(6), [1, 2, 3, 4, 5, 6, 7], "a new tournament starts in the organiser's order");
await step("a scorecard put on id 4", link(6, 4, 64), [4, 1, 2, 3, 5, 6, 7], "the first match played is first");
eq((await names(6))[4], "Match 1", "and is Match 1");
await step("a result typed on id 6", typed(6, 6), [4, 6, 1, 2, 3, 5, 7], "the second match played is second, typed result or scorecard");
await step("a scorecard put on id 1", link(6, 1, 61), [4, 6, 1, 2, 3, 5, 7], "one already next in line stays where it is");
eq(await names(6), { 4: "Match 1", 6: "Match 2", 1: "Match 3", 2: "Match 4", 3: "Match 5", 5: "Match 6" }, "1, 2, 3 in the order of play, then the ones still to play");
// A result coming in from its scorecard, a result corrected, another scorecard put in the first one's place: none is a beginning.
const LIVE_RESULT = { a: { name: "Strikers", runs: 63, wickets: 4, balls: 36, allOut: false }, b: { name: "Kings", runs: 54, wickets: 4, balls: 36, allOut: false }, outcome: "a", battedFirst: "a", text: "Strikers won by 9 runs" };
await db.exec(`update private.tournament_fixtures set live_result = '${JSON.stringify(LIVE_RESULT)}'::jsonb, live_rev = 9 where code = '${C(6)}' and id = 4`);
eq(await order(6), [4, 6, 1, 2, 3, 5, 7], "a scorecard's result arriving moves nothing");
await step("id 6's result corrected", typed(6, 6, { ...RESULT, a: { ...RESULT.a, runs: 70 } }), [4, 6, 1, 2, 3, 5, 7], "a corrected result moves nothing");
await step("another scorecard put on id 1", link(6, 1, 62), [4, 6, 1, 2, 3, 5, 7], "a new scorecard in the old one's place moves nothing");
// Begun again: its scorecard taken off and one put on later, after another match was played.
await step("id 4's scorecard taken off", change(6, "live_unlink", { id: 4 }), [4, 6, 1, 2, 3, 5, 7], "taking a scorecard off moves nothing by itself");
await step("a scorecard put on id 3", link(6, 3, 63), [6, 1, 3, 4, 2, 5, 7], "the next match to begin goes behind the two that had: the one not begun any more gives way");
await step("a scorecard put on id 4 again", link(6, 4, 65), [6, 1, 3, 4, 2, 5, 7], "and beginning again it is the latest of them");
// A result cleared: it has not begun any more, and stays where it is until something begins.
await step("id 6's result cleared", change(6, "result", { id: 6, result: null, home: 2, away: 3 }), [6, 1, 3, 4, 2, 5, 7], "clearing a result moves nothing by itself");
await step("a scorecard put on id 2", link(6, 2, 66), [1, 3, 4, 2, 6, 5, 7], "the next to begin goes behind the three that have, ahead of the cleared one");
// The final, and a match taken out, keep their places.
await step("a scorecard put on the final", link(6, 7, 67), [1, 3, 4, 2, 6, 5, 7], "the final is not a league match: it stays last");
await step("id 6 taken out", change(6, "fixture_remove", { id: 6 }), [1, 3, 4, 2, 6, 5, 7], "a match taken out keeps its place in the order");
await step("a result typed on id 5", typed(6, 5), [1, 3, 4, 2, 6, 5, 7], "the last league match begins: already in its place, with the one taken out left where it was");
eq(await names(6), { 1: "Match 1", 3: "Match 2", 4: "Match 3", 2: "Match 4", 5: "Match 5" }, "the numbers skip the one taken out, as they always did");
// The organiser's own order still stands afterwards.
await step("the organiser reorders by hand", change(6, "fixture_order", { ids: [5, 2, 4, 3, 1, 6, 7] }), [5, 2, 4, 3, 1, 6, 7], "a hand-made order is kept: nothing begins, so nothing moves");
// What was noted in the activity log is what a follower saw, and never a move.
const noted = await kinds(6);
ok(noted.every((k) => ["live", "res", "fix", "clear", "fx_out", "draw", "done", "fx_teams"].includes(k)), `only changes a follower sees are noted (${[...new Set(noted)].join(", ")})`);
ok(!noted.includes("fx_move"), "a match moving in the order is never noted as a change of its day or time");
eq(await order(1), other, "another tournament is never touched");
// A match added with the organiser's order that follows, then begun.
eq(await create(7, "Added Match Cup"), "ok", "7 made");
eq(await change(7, "fixture_add", { stage: "league", slot: null, round: 4, home: 1, away: 2, day: null, time: null }), "ok", "7: a match added at the end");
const added = (await order(7)).at(-1);
ok(added > 7, "the added match has an id of its own");
eq(await change(7, "live_link", { id: added, live_code: L(71), home: 1, away: 2 }), "ok", "7: the added match is the first to be played");
eq((await order(7))[0], added, "it is first in the order");
eq((await names(7))[added], "Match 1", "and is Match 1");
ok((await order(7)).indexOf(7) > 0, "the final still follows league matches");
// A warning, never a failure: with the function broken on purpose, the change it follows still goes through.
await db.exec(`create or replace function private.tournament_fixture_played_order() returns trigger language plpgsql security definer set search_path = '' as $f$ begin begin perform 1 / 0; exception when others then raise warning 'tournament played order: match not moved: %', sqlerrm; end; return null; end; $f$;`);
eq(await link(7, 2, 72), "ok", "a trigger that cannot do its work does not stop the scorecard going on");
eq((await q(`select live_code from private.tournament_fixtures where code = $1 and id = 2`, [C(7)]))[0].live_code, L(72), "the scorecard is on the match");

console.log(`tournament_played_order.check: ${passed} checks passed`);
