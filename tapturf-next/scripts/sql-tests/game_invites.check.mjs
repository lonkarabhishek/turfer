// Applies 20261210_ready_players.sql and 20261211_game_invites.sql (each twice) to an
// in-memory Postgres (PGlite) built by ready.db.mjs and checks: the file; the key
// gate and grants; that only the host of a game reads either list; what a list says
// of a player (a first name and last initial, a photo, localities and timings, a
// handle; never an id of an account, a username, a number or an address); who is on
// the ready list (city, sport, still ready) and in which order; who never is (the
// host, someone in the game, waiting, tagged, invited, cooling off, busy); a game
// that takes no invitations (closed, full, a sport or city Ready to Play has none
// for); sending (the notification's words, once a game, the four limits); the
// answers (a player at once, the count, full, closed, the host told); the earlier
// players' list and its handles; and that the count of a game is still game_in's.
// Never touches a real database. Made-up people only.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/game_invites.check.mjs supabase/migrations
import fs from "node:fs";
import assert from "node:assert/strict";
import { KEY, HOST, RAVI, PRIYA, KIRAN, OMAR, MEERA, NEHA, HOST2, ZOYA, DEV, FARAH, GOPI, T, U, fileChecks, helpers, ist, setUp } from "./ready.db.mjs";

const [M] = process.argv.slice(2);
const NAME = "20261211_game_invites.sql";
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };
const read = (f) => fs.readFileSync(`${M}/${f}`, "utf8");
const sql = read(NAME);

/* ---------------- the file itself ---------------- */
fileChecks(sql, ok);
const EARLIER = fs.readdirSync(M).filter((f) => f.endsWith(".sql") && f < NAME).map(read);
const made = [...sql.matchAll(/^create or replace function ([\w.]+)\(/gm)].map((m) => m[1]);
eq(made, ["private.invite_wait_max", "private.invite_host_day_max", "private.invite_player_day_max", "private.invite_cool_days", "private.invite_past_days", "private.invite_short_name", "private.invite_first_name",
  "private.invite_game_city", "private.invite_game_open", "private.invite_waiting", "private.invite_host_sent", "private.invite_blocked",
  "public.ready_players_for", "public.game_past_players_for", "public.game_invite_send", "public.game_invite_answer", "public.game_invites_for"], "the functions");
ok(made.every((f) => EARLIER.every((t) => !t.includes(`create or replace function ${f}(`))), "all new: no function of an earlier file is replaced");
eq([...sql.matchAll(/^create table if not exists ([\w.]+)/gm)].map((m) => m[1]), ["private.game_invites"], "one table, in private");
ok(!/alter\s+table\s+(public|private)\.(?!game_invites)/i.test(sql) && !/create\s+trigger|cron\.schedule/i.test(sql), "no earlier table altered, no trigger, no job");
eq([...new Set([...sql.matchAll(/(insert\s+into|update)\s+(public\.\w+)/gi)].map((m) => `${m[1].toLowerCase().replace(/\s+/, " ")} ${m[2]}`))].sort(),
  ["insert into public.game_participants", "update public.game_requests"], "in public it writes only what an accepted request writes: the lineup row, and the player's own waiting request");
const PUBLIC = ["ready_players_for(text, uuid, uuid)", "game_past_players_for(text, uuid, uuid)", "game_invite_send(text, uuid, uuid, text, uuid)", "game_invite_answer(text, uuid, uuid, boolean)", "game_invites_for(text, uuid, uuid)"];
eq([...sql.matchAll(/^grant ([^;]+);$/gm)].map((m) => m[1]).sort(), PUBLIC.map((f) => `execute on function public.${f} to anon`).sort(), "EXECUTE on the five public functions goes to anon only");
ok(/private\.game_recount\(p_game_id\)/.test(sql) && !/set\s+current_players/i.test(sql), "the count is written by private.game_recount, never here");

/* ---------------- the database ---------------- */
const db = await setUp(M, [read("20261210_ready_players.sql"), sql]);
const h = helpers(db);
const { q, one, rpc, create, join, move, notices, row } = h;
const ready = async (who, o = {}) => {
  const r = await rpc("ready_set", [KEY, who, JSON.stringify({ city: "pune", sports: ["football"], areas: [], from: ist(0), to: ist(6), bands: [], ...o })]);
  assert.equal(r.r, "ok", `ready is set (${JSON.stringify(r)})`);
  // Each a moment after the one before, so "set last" is a real order.
  await q(`update private.ready_players set set_at = clock_timestamp() where user_id = $1`, [who]);
};
const rid = async (who) => (await one(`select rid from private.ready_players where user_id = $1`, [who])).rid;
const list = (host, game) => rpc("ready_players_for", [KEY, host, game]);
const past = (host, game) => rpc("game_past_players_for", [KEY, host, game]);
const send = (host, game, kind, ref) => rpc("game_invite_send", [KEY, host, game, kind, ref]);
const answer = (who, game, yes) => rpc("game_invite_answer", [KEY, who, game, yes]);
const invites = (who, game) => rpc("game_invites_for", [KEY, who, game]);
const names = (r) => r.players.map((p) => p.name);
const dayText = async (d) => (await one(`select to_char($1::date, 'Dy FMDD Mon') t`, [ist(d)])).t;

// Row level security and grants.
eq(await one(`select relrowsecurity rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) policies from pg_class c where c.oid = 'private.game_invites'::regclass`), { rls: true, policies: 0 }, "the table has row level security and no policy");
for (const role of ["anon", "authenticated"]) eq((await one(`select has_table_privilege($1, 'private.game_invites', 'select') s`, [role])).s, false, `${role} cannot read the table`);
for (const f of PUBLIC) eq(await one(`select has_function_privilege('anon', 'public.${f}', 'execute') a, has_function_privilege('authenticated', 'public.${f}', 'execute') b`), { a: true, b: false }, `${f}: anon with the key, never authenticated`);
for (const f of made.filter((n) => n.startsWith("private."))) {
  const sig = (await one(`select min(p.oid)::regprocedure::text s from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = $1`, [f.split(".")[1]])).s;
  eq(await one(`select has_function_privilege('anon', $1, 'execute') a, has_function_privilege('authenticated', $1, 'execute') b`, [sig]), { a: false, b: false }, `${f}: no API role may call it`);
}

// The short name.
for (const [name, want] of [["Asha Rao", "Asha R."], ["  ravi   kumar ", "ravi K."], ["Dev", "Dev"], ["Farah Ali Khan", "Farah K."], ["", "Player"], [null, "Player"], ["9876543210", "Player"], ["98765 Ravi", "Player"], ["Ravi 99", "Ravi"], ["Meera (GK)", "Meera"], ["asha.rao", "Player"], ["ravi_k", "Player"], ["me@example.com", "Player"]]) {
  eq((await one(`select private.invite_short_name($1) n`, [name])).n, want, `short name of ${JSON.stringify(name)}`);
}

// A football game at Kings Turf (pune, Baner), in two days at 7 pm, 10 players.
const g1 = await create(HOST);
await ready(MEERA, { from: ist(3), to: ist(4) });                 // other days
await ready(DEV, { bands: ["morning"] });                          // other time of day
await ready(FARAH, { sports: ["football", "cricket"] });           // fits
await ready(PRIYA);                                                // fits
await ready(RAVI, { areas: ["Baner"], bands: ["evening"] });       // fits, and picked the game's locality
await ready(KIRAN, { sports: ["cricket"] });                       // another sport
await ready(OMAR, { city: "nashik" });                             // another city
await ready(HOST);                                                 // the host themself

// The key gate and who may read.
for (const [fn, args] of [["ready_players_for", [HOST, g1]], ["game_past_players_for", [HOST, g1]], ["game_invite_send", [HOST, g1, "ready", U(1)]], ["game_invite_answer", [RAVI, g1, true]], ["game_invites_for", [HOST, g1]]]) {
  eq((await rpc(fn, ["wrong", ...args])).r, "unavailable", `${fn}: a wrong key is refused`);
}
eq((await list(RAVI, g1)).r, "not_host", "a player cannot read the ready list of someone else's game");
eq((await list(HOST2, g1)).r, "not_host", "nor can another host");
eq((await past(RAVI, g1)).r, "not_host", "nor the earlier players' list");
eq((await list(HOST, U(404))).r, "gone", "no such game");
eq((await list(null, g1)).r, "bad", "no caller");

// The ready list.
const l1 = await list(HOST, g1);
eq([l1.r, l1.open, l1.why, l1.spots, l1.waiting, l1.left], ["ok", true, null, 9, 0, 20], "open, 9 spots, nothing waiting, 20 invitations left today");
eq(names(l1), ["Ravi K.", "Priya S.", "Farah K.", "Dev", "Meera I."], "pune football only, never the host: fits and near first, then fits (set last first), then the rest");
eq(l1.players.map((p) => [p.fits, p.near]), [[true, true], [true, false], [true, false], [false, false], [false, false]], "fits: their days and time of day take in the game; near: they picked its locality");
eq(Object.keys(l1.players[0]).sort(), ["areas", "bands", "fits", "from", "name", "near", "ref", "to"], "a row has these keys only: no photo, whose address would name the account");
ok(!JSON.stringify(l1).includes("img.example"), "no photo address anywhere in the ready list");
for (const [name, want] of [["Asha Rao", "Asha"], ["9876543210", "A player"], ["asha.rao", "A player"], ["", "A player"], [null, "A player"]]) {
  eq((await one(`select private.invite_first_name($1, 'A player') n`, [name])).n, want, `first name of ${JSON.stringify(name)} for a sentence`);
}
eq(l1.players[0].ref, await rid(RAVI), "the handle is the ready row's own, not the account's id");
const flat = JSON.stringify(l1);
for (const [id, name, u] of [[RAVI, "Kumar", "ravi_k"], [PRIYA, "Sharma", "priya23"], [FARAH, "Ali", null]]) {
  ok(!flat.includes(id) && !flat.includes(name) && !(u && flat.includes(u)), `no account id, surname or username of ${name}`);
}
ok(!/standin@example\.com|\+91|[6-9][0-9]{9}/.test(flat), "no email and no number");
eq(l1.players[0], { ref: await rid(RAVI), name: "Ravi K.", areas: ["Baner"], from: ist(0), to: ist(6), bands: ["evening"], fits: true, near: true }, "what a host reads of one player");

// Games that take no invitations.
const swim = await create(HOST, { sport: "Swimming" });
eq([(await list(HOST, swim)).open, (await list(HOST, swim)).why, (await list(HOST, swim)).players], [false, "sport", []], "a sport nobody can be ready for");
const typed = await create(HOST, { turf_id: undefined, venue_name: "School Ground", venue_address: "Station Road, Wai", venue_city: "Wai town" });
eq([(await list(HOST, typed)).open, (await list(HOST, typed)).why], [false, "city"], "a typed venue in a town TapTurf has no city for");
const typedPune = await create(HOST, { turf_id: undefined, venue_name: "College Ground", venue_address: "FC Road, Pune", venue_city: "pune" });
eq([(await list(HOST, typedPune)).open, names(await list(HOST, typedPune)).length], [true, 5], "a typed venue in a city TapTurf knows works, with nobody near");
const small = await create(HOST, { max_players: 2 });
await join(NEHA, HOST, small);
eq([(await list(HOST, small)).open, (await list(HOST, small)).why, (await list(HOST, small)).spots], [false, "full", 0], "a full game");
const started = await create(HOST);
await move(started, 0, "00:00", "00:30");
eq([(await list(HOST, started)).open, (await list(HOST, started)).why], [false, "closed"], "a game that has started");
eq((await send(HOST, started, "ready", await rid(RAVI))).r, "closed", "and nobody can be invited to it");
eq((await send(HOST, small, "ready", await rid(RAVI))).r, "full", "nor to a full game");
eq((await send(HOST, swim, "ready", await rid(RAVI))).r, "away", "nor a football player to a swimming game");

// Who is never on the list.
await ready(NEHA);
const g2 = await create(HOST);
await join(NEHA, HOST, g2);
await ready(GOPI);
eq((await h.ask(GOPI, g2)).r, "ok", "(Gopi asks to join)");
await ready(ZOYA);
await h.fresh(HOST);
eq((await rpc("game_update", [KEY, HOST, g2, JSON.stringify({ confirmed_tags: ["zoya"] }), null])).r, "ok", "(Zoya is tagged)");
const l2 = names(await list(HOST, g2));
ok(!l2.includes("Neha J.") && !l2.includes("Gopi N.") && !l2.includes("Zoya K."), "someone in the game, someone waiting on their own request and someone tagged are not on the list");
eq([(await send(HOST, g2, "ready", await rid(NEHA))), (await send(HOST, g2, "ready", await rid(GOPI))), (await send(HOST, g2, "ready", await rid(ZOYA))), (await send(HOST, g2, "ready", await rid(HOST)))],
  [{ r: "no", why: "joined" }, { r: "no", why: "asked" }, { r: "no", why: "tagged" }, { r: "no", why: "own" }], "and each is refused by name when invited anyway");
eq(await q(`select 1 from private.game_invites`), [], "no invitation was made by a refusal");
// Tagged, and took themselves off the game's list: not invited to that game either.
eq((await rpc("game_tag_answer", [KEY, ZOYA, g2, false])).r, "ok", "(Zoya takes herself off)");
eq(await send(HOST, g2, "ready", await rid(ZOYA)), { r: "no", why: "declined" }, "someone who took themselves off a game's list is not invited to it");
ok(!names(await list(HOST, g2)).includes("Zoya K."), "nor listed for it");

// Sending.
const before = await row(g1);
const s1 = await send(HOST, g1, "ready", await rid(RAVI));
eq(s1, { r: "ok", waiting: 1, left: 19 }, "Ravi is invited");
eq(await row(g1), before, "an invitation holds no spot: the game's count is as it was");
const told = await notices(RAVI, "game_invite");
eq(told.map((n) => [n.title, n.message]), [["You're invited", `Asha invited you to Football, ${await dayText(2)}, 7 PM at Kings Turf. 9 spots are open.`]], "one in-app notification, in these words");
eq([told[0].metadata.gameId, told[0].metadata.source, typeof told[0].metadata.inviteId], [g1, "ready", "string"], "which opens the game");
eq(await q(`select 1 from private.email_outbox o where o.user_id = $1 and o.created_at > now() - interval '1 minute'`, [RAVI]), [], "and no email");
{
  const after = names(await list(HOST, g1));
  ok(!after.includes("Ravi K.") && after.includes("Priya S.") && after.includes("Farah K."), "Ravi is off the list once invited; the others stay");
}
eq(await send(HOST, g1, "ready", await rid(RAVI)), { r: "no", why: "invited" }, "once a game");
eq((await send(RAVI, g1, "ready", await rid(PRIYA))).r, "not_host", "only the host invites");
eq((await send(HOST, g1, "ready", U(777))).r, "away", "a handle that is nobody's");
eq((await send(HOST, g1, "ready", await rid(KIRAN))).r, "away", "a cricket player's handle does nothing for a football game");
eq((await send(HOST, g1, "ready", await rid(OMAR))).r, "away", "nor another city's");
eq((await send(HOST, g1, "squad", await rid(PRIYA))).r, "bad", "the squad's kind is not the host's to send");
eq((await send(HOST, g1, "ready", null)).r, "bad", "no handle");
await rpc("ready_off", [KEY, PRIYA]);
eq((await send(HOST, g1, "ready", await rid(PRIYA))).r, "away", "someone who turned Ready off cannot be invited from an old list");
await ready(PRIYA);

// Reading invitations.
const i1 = await invites(HOST, g1);
eq([i1.host, i1.waiting, i1.left, i1.invites.map((i) => [i.name, i.status, i.source])], [true, 1, 19, [["Ravi K.", "pending", "ready"]]], "the host reads who is invited");
eq(Object.keys(i1.invites[0]).sort(), ["at", "name", "photo", "source", "status"], "with these keys only");
eq(i1.invites[0].photo, null, "a ready player still to answer has no photo here either");
eq(await invites(RAVI, g1), { r: "ok", host: false, mine: { source: "ready", by: "Asha" } }, "Ravi reads his own invitation");
eq(await invites(PRIYA, g1), { r: "ok", host: false, mine: null }, "Priya has none, and learns nothing of Ravi's");

// Answers.
eq((await answer(PRIYA, g1, true)).r, "gone", "nobody answers an invitation they do not have");
const a1 = await answer(RAVI, g1, true);
eq(a1, { r: "ok", status: "yes", current_players: 2 }, "I'm in: a player at once");
eq((await one(`select count(*)::int n from public.game_participants where game_id = $1 and user_id = $2`, [g1, RAVI])).n, 1, "one lineup row");
eq((await row(g1)).current_players, (await one(`select private.game_in($1) n`, [g1])).n, "the game's count is game_in's");
eq((await notices(HOST, "game_invite_yes")).map((n) => [n.title, n.message, n.metadata.gameId]), [["Invite accepted", `Ravi is in for your Football game on ${await dayText(2)}.`, g1]], "the host is told once");
eq((await answer(RAVI, g1, true)).r, "gone", "an answer is given once");
eq((await invites(RAVI, g1)).mine, null, "and the invitation no longer waits");
eq((await invites(HOST, g1)).invites.map((i) => [i.status, i.photo]), [["yes", `https://img.example/${RAVI.slice(-2)}.jpg`]], "the host sees the answer, and the photo the lineup now shows");

await send(HOST, g1, "ready", await rid(FARAH));
const a2 = await answer(FARAH, g1, false);
eq(a2, { r: "ok", status: "no", current_players: 2 }, "Can't make it: nothing changes in the game");
eq((await notices(HOST, "game_invite_no")).map((n) => n.message), [`Farah can't make your Football game on ${await dayText(2)}.`], "the host is told");
eq((await one(`select count(*)::int n from public.game_participants where game_id = $1 and user_id = $2`, [g1, FARAH])).n, 0, "no lineup row");

// Cooling off: 14 days after a no, for that host, on every game of theirs.
ok(!names(await list(HOST, g2)).includes("Farah K."), "Farah is not shown to that host again, on another game either");
eq(await send(HOST, g2, "ready", await rid(FARAH)), { r: "no", why: "cool" }, "nor invited");
const other = await create(HOST2);
ok(names(await list(HOST2, other)).includes("Farah K."), "another host still sees her");
await q(`update private.game_invites set answered_at = now() - interval '15 days' where user_id = $1`, [FARAH]);
ok(names(await list(HOST, g2)).includes("Farah K."), "15 days on she is on that host's list again");
ok(!names(await list(HOST, g1)).includes("Farah K."), "but never again for the game she said no to");

// A full game on the way to "I'm in".
const two = await create(HOST, { max_players: 2 });
await send(HOST, two, "ready", await rid(PRIYA));
await send(HOST, two, "ready", await rid(DEV));
eq((await answer(PRIYA, two, true)).r, "ok", "the first to say yes takes the spot");
eq(await answer(DEV, two, true), { r: "full" }, "the next is told it is full");
eq((await one(`select status from private.game_invites where game_id = $1 and user_id = $2`, [two, DEV])).status, "pending", "and their invitation keeps waiting, in case a spot opens");
eq((await row(two)).current_players, 2, "the game never goes over its size");
eq((await answer(DEV, two, false)).r, "ok", "they can still say no");

// Someone who got in by their own request meanwhile.
await send(HOST, g2, "ready", await rid(MEERA));
await join(MEERA, HOST, g2);
eq((await invites(HOST, g2)).invites.find((i) => i.name === "Meera I.").status, "yes", "the host sees them as in");
eq((await invites(MEERA, g2)).mine, null, "nothing waits for them");
eq((await one(`select private.invite_waiting($1) n`, [g2])).n, 0, "and they no longer count as waiting");
const mBefore = (await row(g2)).current_players;
eq((await answer(MEERA, g2, true)).r, "ok", "a late yes is fine");
eq([(await row(g2)).current_players, (await one(`select count(*)::int n from public.game_participants where game_id = $1 and user_id = $2`, [g2, MEERA])).n], [mBefore, 1], "and adds nobody twice");

// A closed game.
const late = await create(HOST2);
await send(HOST2, late, "ready", await rid(RAVI));
await move(late, 0, "00:00", "00:30");
eq((await answer(RAVI, late, true)).r, "closed", "no answer once the game has started");
eq((await invites(RAVI, late)).mine, null, "and the invitation is no longer read: it ended by itself");

// Limits. Thirty more ready players.
const EXTRA = Array.from({ length: 30 }, (_, i) => U(100 + i));
for (const [i, id] of EXTRA.entries()) {
  await q(`insert into public.users (id, name, email) values ($1, $2, $3)`, [id, `Extra Player${String.fromCharCode(65 + (i % 26))}`, `${id.slice(-6)}.x@example.com`]);
  await q(`insert into private.ready_players (user_id, city, sports, from_day, to_day, sets_day) values ($1, 'pune', '{football}', $2, $3, $2)`, [id, ist(0), ist(6)]);
}
const big = await create(ZOYA, { max_players: 30 });
const refs = [];
for (const id of EXTRA) refs.push(await rid(id));
for (let i = 0; i < 10; i++) eq((await send(ZOYA, big, "ready", refs[i])).r, "ok", `invitation ${i + 1} on one game`);
eq(await send(ZOYA, big, "ready", refs[10]), { r: "many" }, "the 11th waiting on one game is refused");
eq((await list(ZOYA, big)).waiting, 10, "ten wait");
const big2 = await create(ZOYA, { max_players: 30 });
for (let i = 10; i < 20; i++) eq((await send(ZOYA, big2, "ready", refs[i])).r, "ok", `invitation ${i + 1} of the day`);
const big3 = await create(ZOYA, { max_players: 30 });
eq(await send(ZOYA, big3, "ready", refs[20]), { r: "limit" }, "the 21st in 24 hours from one host is refused");
eq((await list(ZOYA, big3)).left, 0, "none left today");
await q(`update private.game_invites set created_at = created_at - interval '25 hours' where host_id = $1`, [ZOYA]);
eq((await send(ZOYA, big3, "ready", refs[20])).r, "ok", "a day on they can invite again");

// Three reaching one player in 24 hours, from everyone together.
const target = refs[25];
const hosts = [HOST, HOST2, ZOYA, GOPI];
const gs = [];
for (const host of hosts) gs.push(await create(host, { max_players: 12 }));
for (let i = 0; i < 3; i++) eq((await send(hosts[i], gs[i], "ready", target)).r, "ok", `host ${i + 1} invites the same player`);
eq(await send(hosts[3], gs[3], "ready", target), { r: "no", why: "busy" }, "the fourth in 24 hours is refused");
ok(!(await list(hosts[3], gs[3])).players.some((p) => p.ref === target), "and that player is off every host's list meanwhile");
await q(`update private.game_invites set created_at = created_at - interval '25 hours' where user_id = $1`, [EXTRA[25]]);
eq((await send(hosts[3], gs[3], "ready", target)).r, "ok", "a day on they can be invited again");

// From one host to one player: one waiting at a time, and two in 7 days.
{
  const one1 = await create(GOPI, { max_players: 12 });
  const two2 = await create(GOPI, { max_players: 12 });
  const three3 = await create(GOPI, { max_players: 12 });
  const who = EXTRA[27], ref = refs[27];
  eq((await send(GOPI, one1, "ready", ref)).r, "ok", "a host invites a player");
  eq(await send(GOPI, two2, "ready", ref), { r: "no", why: "waiting" }, "and not to a second game while the first invitation waits");
  ok(!(await list(GOPI, two2)).players.some((p) => p.ref === ref), "nor sees them on the second game's list");
  eq((await answer(who, one1, true)).r, "ok", "(they say yes)");
  eq((await send(GOPI, two2, "ready", ref)).r, "ok", "then a second invitation in the week is fine");
  eq((await answer(who, two2, true)).r, "ok", "(yes again)");
  eq(await send(GOPI, three3, "ready", ref), { r: "no", why: "often" }, "a third from the same host in 7 days is refused");
  await q(`update private.game_invites set created_at = created_at - interval '8 days' where host_id = $1 and user_id = $2`, [GOPI, who]);
  eq((await send(GOPI, three3, "ready", ref)).r, "ok", "8 days on they can be invited again");
}

// A name that is a number, or the front of an email address, is never said to the host.
{
  await q(`update public.users set name = '9876543210' where id = $1`, [EXTRA[28]]);
  const gname = await create(HOST2, { max_players: 12 });
  const l = await list(HOST2, gname);
  eq(l.players.find((p) => p.ref === refs[28]).name, "Player", "the list says Player");
  await send(HOST2, gname, "ready", refs[28]);
  await answer(EXTRA[28], gname, false);
  eq((await notices(HOST2, "game_invite_no")).at(-1).message, `A player can't make your Football game on ${await dayText(2)}.`, "and so does the alert");
}

// An account that is gone.
await q(`insert into private.game_invites (game_id, user_id, host_id, source) values ($1, $2, $3, 'ready')`, [g1, U(998), HOST]);
ok(!(await invites(HOST, g1)).invites.some((i) => i.name === "Player") && (await one(`select private.invite_waiting($1) n`, [g1])).n === 0, "an invitation whose account is gone is neither listed nor counted");

// Earlier players. Asha hosted two games that are over, and one that was called off.
const HOSTP = OMAR;
const old1 = await create(HOSTP);
await join(RAVI, HOSTP, old1);
await join(PRIYA, HOSTP, old1);
const old2 = await create(HOSTP);
await join(RAVI, HOSTP, old2);
const off = await create(HOSTP);
await join(KIRAN, HOSTP, off);
await rpc("game_cancel", [KEY, HOSTP, off]);
const ancient = await create(HOSTP);
await join(NEHA, HOSTP, ancient);
const theirs = await create(HOST2);
await join(MEERA, HOST2, theirs);
await move(old1, -10);
await move(old2, -3);
await move(off, -5);
await move(ancient, -200);
await move(theirs, -4);
const SERIES = "cccccccc-cccc-4ccc-8ccc-000000000001";
const next = await create(HOSTP);
await q(`update public.games set series_id = $2 where id = any ($1)`, [[old2, next], SERIES]);
const p1 = await past(HOSTP, next);
eq([p1.r, p1.open, p1.spots], ["ok", true, 9], "open");
eq(p1.players.map((p) => [p.name, p.games, p.last, p.series]), [["Ravi K.", 2, ist(-3), true], ["Priya S.", 1, ist(-10), false]],
  "who played in the host's earlier games, the repeat's own first then the most games: never from a called-off game, one older than 180 days, or another host's");
eq(Object.keys(p1.players[0]).sort(), ["games", "last", "name", "photo", "ref", "series"], "a row has these keys only");
const raviRow = (await one(`select id from public.game_participants where game_id = $1 and user_id = $2`, [old2, RAVI])).id;
eq(p1.players[0].ref, raviRow, "the handle is the player's row in that host's own latest lineup");
ok(!JSON.stringify(p1).includes(RAVI) && !JSON.stringify(p1).includes("ravi_k"), "no account id and no username");
const sp = await send(HOSTP, next, "past", raviRow);
eq(sp.r, "ok", "an earlier player is invited");
eq((await notices(RAVI, "game_invite")).at(-1).metadata.source, "past", "and told, as any invitation");
eq((await past(HOSTP, next)).players.map((p) => p.name), ["Priya S."], "then off the list");
const meeraRow = (await one(`select id from public.game_participants where game_id = $1 and user_id = $2`, [theirs, MEERA])).id;
eq((await send(HOSTP, next, "past", meeraRow)).r, "away", "a handle from another host's lineup does nothing");
const nehaRow = (await one(`select id from public.game_participants where game_id = $1 and user_id = $2`, [ancient, NEHA])).id;
eq((await send(HOSTP, next, "past", nehaRow)).r, "away", "nor one older than 180 days");
const kiranRow = (await one(`select id from public.game_participants where game_id = $1 and user_id = $2`, [off, KIRAN])).id;
eq((await send(HOSTP, next, "past", kiranRow)).r, "away", "nor one from a called-off game");
const ownRow = (await one(`select id from public.game_participants where game_id = $1 and user_id = $2`, [old1, HOSTP])).id;
eq(await send(HOSTP, next, "past", ownRow), { r: "no", why: "own" }, "nor the host's own");
eq((await send(HOSTP, next, "ready", raviRow)).r, "away", "a lineup handle is not a ready handle");
eq((await answer(RAVI, next, true)).r, "ok", "the earlier player says yes");
eq((await row(next)).current_players, 2, "and is in");

console.log(`game_invites.check: ${passed} checks passed`);
