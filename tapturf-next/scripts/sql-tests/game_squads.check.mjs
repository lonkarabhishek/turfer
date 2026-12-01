// Applies 20261210_ready_players.sql, 20261211_game_invites.sql and 20261212_game_squads.sql
// (each twice) to an in-memory Postgres (PGlite) built by ready.db.mjs and checks: the
// file; the key gate and grants; a repeat's regulars (who can be added, told once, the
// handles, taking off, leaving for good, 30 at most); the hourly job: quiet at night,
// asks the regulars about a repeat's game inside 72 hours with a spot free (once, never
// someone in, waiting, tagged or invited), reminds once after 12 hours with the game
// inside 24, and points a host at ready players once a game and twice a day with the
// real numbers; and that the squad's invitations are answered like any other and never
// count against a host's own limits. Never touches a real database. Made-up people only.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/game_squads.check.mjs supabase/migrations
import fs from "node:fs";
import assert from "node:assert/strict";
import { KEY, HOST, RAVI, PRIYA, KIRAN, OMAR, MEERA, NEHA, HOST2, ZOYA, DEV, FARAH, GOPI, GAME, U, fileChecks, helpers, ist, setUp } from "./ready.db.mjs";

const [M] = process.argv.slice(2);
const NAME = "20261212_game_squads.sql";
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };
const read = (f) => fs.readFileSync(`${M}/${f}`, "utf8");
const sql = read(NAME);

/* ---------------- the file itself ---------------- */
fileChecks(sql, ok);
const EARLIER = fs.readdirSync(M).filter((f) => f.endsWith(".sql") && f < NAME).map(read);
const made = [...sql.matchAll(/^create or replace function ([\w.]+)\(/gm)].map((m) => m[1]);
eq(made, ["private.squad_max", "private.squad_add_day_max", "private.squad_end_invites", "private.squad_day_words", "private.squad_spots_words", "private.squad_past_player",
  "public.game_squad_for", "public.game_squad_add", "public.game_squad_remove", "public.game_squad_leave", "private.game_squads_run"], "the functions");
ok(made.every((f) => EARLIER.every((t) => !t.includes(`create or replace function ${f}(`))), "all new: no function of an earlier file is replaced");
eq([...sql.matchAll(/^create table if not exists ([\w.]+)/gm)].map((m) => m[1]), ["private.game_squads", "private.game_fill_nudges"], "two tables, in private");
ok(!/alter\s+table\s+public\./i.test(sql) && !/create\s+trigger/i.test(sql), "no public table altered, no trigger");
ok(!/(insert\s+into|update)\s+public\./i.test(sql), "writes nothing in public itself (a notification goes through private.game_notify)");
eq([...sql.matchAll(/cron\.schedule\('([^']+)', '([^']+)', '([^']+)'\)/g)].map((m) => m.slice(1)), [["game-squads", "7 * * * *", "select private.game_squads_run()"]], "one job, every hour");
const PUBLIC = ["game_squad_for(text, uuid, uuid)", "game_squad_add(text, uuid, uuid, uuid)", "game_squad_remove(text, uuid, uuid, uuid)", "game_squad_leave(text, uuid, uuid)"];
eq([...sql.matchAll(/^grant ([^;]+);$/gm)].map((m) => m[1]).sort(), PUBLIC.map((f) => `execute on function public.${f} to anon`).sort(), "EXECUTE on the four public functions goes to anon only");
ok(!/email_outbox|net\.http_post/i.test(sql), "no email and no web request: in-app notifications only");

/* ---------------- the database ---------------- */
const db = await setUp(M, [read("20261210_ready_players.sql"), read("20261211_game_invites.sql"), sql]);
const h = helpers(db);
const { q, one, rpc, create, join, move, notices, row } = h;
const squad = (who, s) => rpc("game_squad_for", [KEY, who, s]);
const add = (who, s, ref) => rpc("game_squad_add", [KEY, who, s, ref]);
const lineRow = async (game, who) => (await one(`select id from public.game_participants where game_id = $1 and user_id = $2`, [game, who])).id;
const DAY = "2026-12-01T06:30:00Z";    // noon in India
const NIGHT = "2026-12-01T20:30:00Z";  // 2 am in India
const run = async (at = DAY) => (await one(`select private.game_squads_run($1::timestamptz) r`, [at])).r;
/** A moment `hours` from now, as India's date and clock. */
const inHours = (hours) => {
  const d = new Date(Date.now() + (hours + 5.5) * 3_600_000).toISOString();
  const hh = Number(d.slice(11, 13));
  return { date: d.slice(0, 10), start: d.slice(11, 16), end: hh >= 23 ? "23:59" : `${String(hh + 1).padStart(2, "0")}:${d.slice(14, 16)}` };
};
const moveTo = (id, hours) => { const t = inHours(hours); return q(`update public.games set date = $2, start_time = $3, end_time = $4 where id = $1`, [id, t.date, t.start, t.end]); };
const ready = async (who, o = {}) => assert.equal((await rpc("ready_set", [KEY, who, JSON.stringify({ city: "pune", sports: ["football"], areas: [], from: ist(0), to: ist(6), bands: [], ...o })])).r, "ok");
const dayText = async (d) => (await one(`select to_char($1::date, 'Dy FMDD Mon') t`, [ist(d)])).t;

eq(await q(`select name, schedule, command from cron.jobs where name = 'game-squads'`), [{ name: "game-squads", schedule: "7 * * * *", command: "select private.game_squads_run()" }], "the job is scheduled once, however often the file runs");
for (const t of ["game_squads", "game_fill_nudges"]) {
  eq(await one(`select relrowsecurity rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) policies from pg_class c where c.oid = 'private.${t}'::regclass`), { rls: true, policies: 0 }, `${t}: row level security, no policy`);
  for (const role of ["anon", "authenticated"]) eq((await one(`select has_table_privilege($1, 'private.${t}', 'select') s`, [role])).s, false, `${role} cannot read ${t}`);
}
for (const f of PUBLIC) eq(await one(`select has_function_privilege('anon', 'public.${f}', 'execute') a, has_function_privilege('authenticated', 'public.${f}', 'execute') b`), { a: true, b: false }, `${f}: anon with the key, never authenticated`);
eq(await one(`select has_function_privilege('anon', 'private.game_squads_run(timestamptz)', 'execute') a, has_function_privilege('authenticated', 'private.game_squads_run(timestamptz)', 'execute') b`), { a: false, b: false }, "no API role may run the job");

// Asha's earlier games: Ravi twice, Priya, Kiran and Meera once. Vikram's: Neha.
const old1 = await create(HOST);
for (const p of [RAVI, PRIYA, KIRAN, MEERA]) await join(p, HOST, old1);
const old2 = await create(HOST);
await join(RAVI, HOST, old2);
const theirs = await create(HOST2);
await join(NEHA, HOST2, theirs);
await move(old1, -10);
await move(old2, -3);
await move(theirs, -4);

// A weekly repeat of Asha's, its first game in two days at 7 pm.
await h.fresh(HOST);
const weekday = new Date(`${ist(2)}T00:00:00Z`).getUTCDay();
const made1 = await rpc("game_series_create", [KEY, HOST, JSON.stringify({ ...GAME, date: ist(2) }), JSON.stringify({ rule: { freq: "weekly", interval: 1, days: [weekday] }, ends: { type: "never" } })]);
eq(made1.r, "ok", "(a weekly repeat is started)");
const S = made1.series.id;
const [first, second] = made1.games.map((g) => g.id);
await q(`update public.games set series_id = $2 where id = $1`, [old2, S]);

// The key gate, and who reads what.
for (const [fn, args] of [["game_squad_for", [HOST, S]], ["game_squad_add", [HOST, S, U(1)]], ["game_squad_remove", [HOST, S, U(1)]], ["game_squad_leave", [RAVI, S]]]) {
  eq((await rpc(fn, ["wrong", ...args])).r, "unavailable", `${fn}: a wrong key is refused`);
}
eq((await squad(HOST, U(404))).r, "gone", "no such repeat");
eq(await squad(RAVI, S), { r: "ok", host: false, mine: false }, "a player learns only whether they are a regular");
const s0 = await squad(HOST, S);
eq([s0.host, s0.active, s0.max, s0.squad], [true, true, 30, []], "no regulars yet");
eq([s0.can[0].name, s0.can[0].games, s0.can[0].series], ["Ravi K.", 2, true], "who can be added: the repeat's own players first");
eq(s0.can.slice(1).map((p) => [p.games, p.series]), [[1, false], [1, false], [1, false]], "then the people of the host's other earlier games");
eq(s0.can.map((p) => p.name).sort(), ["Kiran P.", "Meera I.", "Priya S.", "Ravi K."], "all four, and nobody from another host's game");
eq(Object.keys(s0.can[0]).sort(), ["games", "name", "photo", "ref", "series"], "a row has these keys only");
ok(!JSON.stringify(s0).includes(RAVI) && !JSON.stringify(s0).includes("ravi_k") && !JSON.stringify(s0).includes("Kumar"), "no account id, username or surname");

// Adding.
const refOf = (list, name) => list.find((p) => p.name === name).ref;
eq(await add(HOST, S, refOf(s0.can, "Ravi K.")), { r: "ok" }, "Ravi is added");
const toldAdd = await notices(RAVI, "game_squad_added");
eq(toldAdd.map((n) => [n.title, n.message]), [["You're a regular", "Asha added you to the regulars of their repeat Football at Kings Turf. You'll be asked before each game, and you can leave the regulars any time."]], "and told once, in these words");
eq([toldAdd[0].metadata.seriesId, toldAdd[0].metadata.gameId], [S, first], "the alert opens the repeat's next game");
eq(await add(HOST, S, refOf(s0.can, "Ravi K.")), { r: "ok" }, "adding again is fine");
eq((await notices(RAVI, "game_squad_added")).length, 1, "and tells nobody twice");
const s1 = await squad(HOST, S);
eq(s1.squad.map((p) => p.name), ["Ravi K."], "the regulars");
ok(s1.squad[0].ref !== RAVI && s1.squad[0].ref !== refOf(s0.can, "Ravi K."), "a regular's handle is the squad row's own");
ok(!s1.can.some((p) => p.name === "Ravi K."), "a regular is no longer on the list to add");
eq(await squad(RAVI, S), { r: "ok", host: false, mine: true }, "Ravi reads that he is one");
eq((await add(RAVI, S, refOf(s0.can, "Priya S."))).r, "not_host", "only the host adds");
eq((await add(HOST, S, await lineRow(theirs, NEHA))).r, "away", "never someone from another host's game");
eq(await add(HOST, S, await lineRow(old1, HOST)), { r: "no", why: "own" }, "never the host");
eq((await add(HOST, S, U(777))).r, "away", "a handle that is nobody's");

// Taking off, and back.
eq((await rpc("game_squad_remove", [KEY, RAVI, S, s1.squad[0].ref])).r, "not_host", "only the host takes a regular off");
eq(await rpc("game_squad_remove", [KEY, HOST, S, s1.squad[0].ref]), { r: "ok" }, "taken off");
eq((await squad(HOST, S)).squad, [], "gone from the regulars");
eq((await rpc("game_squad_remove", [KEY, HOST, S, s1.squad[0].ref])).r, "gone", "taking off twice finds nobody");
ok((await squad(HOST, S)).can.some((p) => p.name === "Ravi K."), "and can be added again");
eq(await add(HOST, S, refOf(s0.can, "Ravi K.")), { r: "ok" }, "added again");
eq((await notices(RAVI, "game_squad_added")).length, 1, "without a second alert");

// Leaving is for good.
eq(await rpc("game_squad_leave", [KEY, RAVI, S]), { r: "ok" }, "Ravi leaves");
eq((await notices(HOST, "game_squad_left")).map((n) => [n.title, n.message]), [["A regular left", "Ravi left the regulars of your repeat Football."]], "the host is told once");
eq((await rpc("game_squad_leave", [KEY, RAVI, S])).r, "gone", "leaving twice finds nothing");
eq(await add(HOST, S, refOf(s0.can, "Ravi K.")), { r: "no", why: "left" }, "the host cannot add someone who left");
ok(!(await squad(HOST, S)).can.some((p) => p.name === "Ravi K."), "nor are they offered");
eq((await squad(RAVI, S)).mine, false, "Ravi is no regular");
eq((await rpc("game_squad_leave", [KEY, PRIYA, S])).r, "gone", "someone who never was one cannot leave");
// Leaving holds for every repeat of that host.
await h.fresh(HOST);
const madeB = await rpc("game_series_create", [KEY, HOST, JSON.stringify({ ...GAME, date: ist(4), start_time: "07:00", end_time: "08:00" }), JSON.stringify({ rule: { freq: "weekly", interval: 1, days: [new Date(`${ist(4)}T00:00:00Z`).getUTCDay()] }, ends: { type: "never" } })]);
const SB = madeB.series.id;
eq(await add(HOST, SB, refOf(s0.can, "Ravi K.")), { r: "no", why: "left" }, "someone who left one of a host's repeats cannot be added to another of that host's");
ok(!(await squad(HOST, SB)).can.some((p) => p.name === "Ravi K.") && (await squad(HOST, SB)).can.some((p) => p.name === "Priya S."), "nor are they offered there, while the others are");

// Thirty at most.
await q(`insert into private.game_squads (series_id, user_id, host_id) select $1, gen_random_uuid(), $2 from generate_series(1, 30)`, [S, HOST]);
eq(await add(HOST, S, refOf(s0.can, "Priya S.")), { r: "many" }, "the 31st regular is refused");
await q(`update private.game_squads set status = 'removed' where series_id = $1 and user_id not in (select id from public.users)`, [S]);
// Forty added by one host in 24 hours.
await q(`insert into private.game_squads (series_id, user_id, host_id, status) select $1, gen_random_uuid(), $2, 'removed' from generate_series(1, 9)`, [S, HOST]);
eq(await add(HOST, S, refOf(s0.can, "Priya S.")), { r: "limit" }, "the 41st regular a host adds in 24 hours is refused");
await q(`update private.game_squads set added_at = added_at - interval '2 days' where host_id = $1 and user_id not in (select id from public.users)`, [HOST]);

// A stopped repeat takes no new regulars.
const made2 = await rpc("game_series_create", [KEY, HOST2, JSON.stringify({ ...GAME, date: ist(3) }), JSON.stringify({ rule: { freq: "weekly", interval: 1, days: [new Date(`${ist(3)}T00:00:00Z`).getUTCDay()] }, ends: { type: "never" } })]);
await rpc("game_series_stop", [KEY, HOST2, made2.series.id, false]);
eq((await add(HOST2, made2.series.id, await lineRow(theirs, NEHA))).r, "closed", "a repeat that has stopped takes no regulars");

/* ---------------- the job ---------------- */
for (const name of ["Priya S.", "Kiran P.", "Meera I."]) eq((await add(HOST, S, refOf(s0.can, name))).r, "ok", `(${name} is a regular)`);
await join(MEERA, HOST, first);

eq(await run(NIGHT), { invited: 0, reminded: 0, nudged: 0, quiet: true }, "at night in India the job does nothing");
eq(await q(`select 1 from private.game_invites`), [], "and wrote nothing");

const r1 = await run();
eq([r1.invited, r1.reminded], [2, 0], "by day: the two regulars not in the game are asked; Meera is already in");
const asked = await notices(PRIYA, "game_squad_invite");
eq(asked.map((n) => [n.title, n.message]), [["Your regular game", `Football on ${await dayText(2)}, 7 PM at Kings Turf. Are you in? 8 spots are open.`]], "in these words, with the real number of spots");
eq([asked[0].metadata.gameId, asked[0].metadata.source, asked[0].metadata.seriesId], [first, "squad", S], "the alert opens that game");
eq(await q(`select source, status from private.game_invites where game_id = $1 order by user_id`, [first]), [{ source: "squad", status: "pending" }, { source: "squad", status: "pending" }], "two invitations, the squad's");
eq(await q(`select 1 from private.game_invites where game_id = $1`, [second]), [], "the game a week on is not asked about yet");
eq((await row(first)).current_players, 2, "an invitation holds no spot");
eq((await run()).invited, 0, "an hour on nobody is asked twice");
// Only the repeat's next game: another of its games two hours after the first, also inside 72 hours, waits its turn.
const third = made1.games[2].id;
await q(`update public.games set date = $2, start_time = '21:00', end_time = '22:00' where id = $1`, [third, ist(2)]);
eq((await run()).invited, 0, "a second game of the repeat inside 72 hours is not asked about while the first is still to come");
eq(await q(`select 1 from private.game_invites where game_id = $1`, [third]), [], "nobody is asked about it");
await q(`update public.games set date = $2 where id = $1`, [third, ist(16)]);
eq((await notices(PRIYA, "game_squad_invite")).length, 1, "one alert");
eq((await one(`select private.invite_host_sent($1) n`, [HOST])).n, 0, "the squad's invitations are not the host's own: none of their 20 a day is used");

// Answered like any invitation; a "not this week" never cools the host.
eq(await rpc("game_invites_for", [KEY, PRIYA, first]), { r: "ok", host: false, mine: { source: "squad", by: "Asha" } }, "Priya reads her invitation");
eq((await rpc("game_invite_answer", [KEY, PRIYA, first, true])).status, "yes", "I'm in");
eq((await row(first)).current_players, 3, "and she is a player");
eq((await rpc("game_invite_answer", [KEY, KIRAN, first, false])).status, "no", "Kiran: not this week");
const another = await create(HOST);
eq((await one(`select private.invite_blocked($1, $2, $3) w`, [another, HOST, KIRAN])).w, null, "the host can still invite Kiran themself to another game");
eq((await run()).invited, 0, "and Kiran is not asked again about the game he answered");

// Squad invitations waiting never block the host's own ten.
await q(`insert into public.users (id, name, email) select ('dddddddd-dddd-4ddd-8ddd-' || lpad(i::text, 12, '0'))::uuid, 'Squad Member', 'sq' || i || '@example.com' from generate_series(1, 12) i`);
await q(`insert into private.game_squads (series_id, user_id, host_id) select $1, ('dddddddd-dddd-4ddd-8ddd-' || lpad(i::text, 12, '0'))::uuid, $2 from generate_series(1, 12) i`, [S, HOST]);
eq((await run()).invited, 12, "twelve more regulars are asked");
await ready(FARAH);
const farahRid = (await one(`select rid from private.ready_players where user_id = $1`, [FARAH])).rid;
eq((await rpc("game_invite_send", [KEY, HOST, first, "ready", farahRid])).r, "ok", "with twelve of the squad waiting the host can still invite a ready player");

// A full game asks nobody.
await q(`update public.games set max_players = current_players where id = $1`, [second]);
await moveTo(second, 30);
eq((await run()).invited, 0, "a full game asks nobody");
await q(`update public.games set max_players = 20 where id = $1`, [second]);
const r2 = await run();
ok(r2.invited >= 12, "once a spot is free the regulars not in it are asked");
ok((await q(`select 1 from private.game_invites where game_id = $1 and user_id = $2`, [second, KIRAN])).length === 1, "Kiran among them: last game's no was for that game only");

// Leaving, or being taken off, ends the invitations still waiting, and nobody is reminded after.
{
  const D = (i) => `dddddddd-dddd-4ddd-8ddd-${String(i).padStart(12, "0")}`;
  const waitingOf = async (who) => (await q(`select status from private.game_invites where user_id = $1 and source = 'squad' order by created_at`, [who])).map((r) => r.status);
  eq(await waitingOf(D(1)), ["pending", "pending"], "(a regular with two invitations waiting)");
  eq((await rpc("game_squad_leave", [KEY, D(1), S])).r, "ok", "they leave the regulars");
  eq(await waitingOf(D(1)), ["no", "no"], "and both invitations end");
  const ref2 = (await one(`select ref from private.game_squads where series_id = $1 and user_id = $2`, [S, D(2)])).ref;
  eq((await rpc("game_squad_remove", [KEY, HOST, S, ref2])).r, "ok", "the host takes another off");
  eq(await waitingOf(D(2)), ["no", "no"], "and theirs end too");
  eq((await notices(HOST, "game_invite_no")).filter((n) => /Squad/.test(n.message)).length, 0, "the host gets no \"can't make it\" for either");
}

// The reminder: once, 12 hours after asking, with the game inside 24 hours.
eq((await run()).reminded, 0, "nobody is reminded an hour after being asked");
await moveTo(second, 20);
eq((await run()).reminded, 0, "nor with the game inside 24 hours, until 12 hours have passed since they were asked");
await q(`update private.game_invites set created_at = created_at - interval '13 hours' where game_id = $1 and user_id = $2`, [second, KIRAN]);
eq((await run()).reminded, 1, "13 hours on, with the game 20 hours away: one reminder");
const rem = await notices(KIRAN, "game_squad_reminder");
eq(rem.length, 1, "one alert");
ok(/^Football is (today|tomorrow) at \d{1,2}(:\d{2})? [AP]M, Kings Turf, and you haven't answered\. \d+ spots are open\.$/.test(rem[0].message) && rem[0].title === "Still in?", `in these words (${rem[0].message})`);
eq((await run()).reminded, 0, "never a second reminder");
await q(`update private.game_invites set created_at = created_at - interval '13 hours' where game_id = $1 and user_id = $2`, [second, PRIYA]);
await rpc("game_invite_answer", [KEY, PRIYA, second, false]);
eq((await run()).reminded, 0, "someone who answered is not reminded");

// Pointing a host at ready players: once a game, twice a day, real numbers.
await ready(DEV);
await ready(GOPI, { sports: ["cricket"] });
const n1 = await create(HOST2);
await moveTo(n1, 20);
const before = (await notices(HOST2, "game_fill_nudge")).length;
const r3 = await run();
eq(r3.nudged >= 1, true, "a host with spots open tomorrow and players ready is told");
const nudge = (await notices(HOST2, "game_fill_nudge")).slice(before);
eq(nudge.length, 1, "once");
ok(/^9 spots are open for your Football (today|tomorrow) at \d{1,2}(:\d{2})? [AP]M\. 2 players are ready to play in Pune: invite them from the game's page\.$/.test(nudge[0].message) && nudge[0].title === "Players are ready",
  `with the real numbers: 9 spots, and the 2 players this host could invite (${nudge[0].message})`);
eq(nudge[0].metadata.gameId, n1, "the alert opens the game");
eq((await run()).nudged, 0, "never twice for one game");
const n2 = await create(HOST2);
await moveTo(n2, 21);
eq((await run()).nudged, 1, "a second game of the same host: told");
const n3 = await create(HOST2);
await moveTo(n3, 22);
eq((await run()).nudged, 0, "a third in 24 hours: not told");
const far = await create(ZOYA);
await moveTo(far, 40);
const soon = await create(ZOYA);
await moveTo(soon, 1);
const nobody = await create(ZOYA, { turf_id: "bbbbbbbb-bbbb-4bbb-8bbb-000000000005" });
await moveTo(nobody, 20);
const cricket = await create(ZOYA, { sport: "Swimming" });
await moveTo(cricket, 20);
eq((await run()).nudged, 0, "not for a game more than a day away, one inside 2 hours, a city where nobody is ready, or a sport Ready to Play has none for");
eq((await notices(ZOYA, "game_fill_nudge")).length, 0, "that host heard nothing");

// Someone who just said no to the host's own invitation is not made a regular to be asked again.
{
  const refM = (await one(`select ref from private.game_squads where series_id = $1 and user_id = $2`, [S, MEERA])).ref;
  eq((await rpc("game_squad_remove", [KEY, HOST, S, refM])).r, "ok", "(Meera is taken off)");
  const g = await create(HOST);
  await q(`insert into private.game_invites (game_id, user_id, host_id, source, status, answered_at) values ($1, $2, $3, 'past', 'no', now())`, [g, MEERA, HOST]);
  eq(await add(HOST, S, refOf(s0.can, "Meera I.")), { r: "no", why: "cool" }, "not for 14 days after their no");
  ok(!(await squad(HOST, S)).can.some((p) => p.name === "Meera I."), "nor offered");
  await q(`update private.game_invites set answered_at = now() - interval '15 days' where game_id = $1 and user_id = $2`, [g, MEERA]);
  eq(await add(HOST, S, refOf(s0.can, "Meera I.")), { r: "ok" }, "15 days on they can be");
}

console.log(`game_squads.check: ${passed} checks passed`);
