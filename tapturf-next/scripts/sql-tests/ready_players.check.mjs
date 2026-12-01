// Applies 20261210_ready_players.sql (twice) to an in-memory Postgres (PGlite) built
// by ready.db.mjs and checks: the file (additive, no destructive words, no backslash,
// replaces no function, grants); the key gate; every refusal of ready_set, field by
// field; what is kept and answered; one row an account, a new handle each time, 10
// changes an India day; turning off; ending by itself after the last day; the counts
// (numbers only, per city and sport, never an account that is gone, off or past its
// days); a city's localities; and lib/ready/cases.json against the two functions the
// app has a twin of. Never touches a real database. Made-up people only.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/ready_players.check.mjs supabase/migrations
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { KEY, HOST, RAVI, PRIYA, KIRAN, OMAR, MEERA, U, fileChecks, helpers, ist, setUp } from "./ready.db.mjs";

const [M] = process.argv.slice(2);
const NAME = "20261210_ready_players.sql";
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };
const sql = fs.readFileSync(`${M}/${NAME}`, "utf8");
const CASES = JSON.parse(fs.readFileSync(path.join(M, "../../lib/ready/cases.json"), "utf8"));

/* ---------------- the file itself ---------------- */
fileChecks(sql, ok);
const EARLIER = fs.readdirSync(M).filter((f) => f.endsWith(".sql") && f < NAME).map((f) => fs.readFileSync(`${M}/${f}`, "utf8"));
const made = [...sql.matchAll(/^create or replace function ([\w.]+)\(/gm)].map((m) => m[1]);
eq(made, ["private.ready_sports", "private.ready_bands", "private.ready_sport_of", "private.ready_band_of", "private.ready_today", "private.ready_texts", "private.ready_on",
  "private.ready_json", "private.ready_area_ok", "public.ready_set", "public.ready_off", "public.ready_mine", "public.ready_counts", "public.ready_areas"], "the functions");
ok(made.every((f) => EARLIER.every((t) => !t.includes(`create or replace function ${f}(`))), "all new: no function of an earlier file is replaced");
eq([...sql.matchAll(/^create table if not exists ([\w.]+)/gm)].map((m) => m[1]), ["private.ready_players"], "one table, in private");
ok(!/alter\s+table\s+public\./i.test(sql) && !/create\s+trigger|cron\.schedule/i.test(sql), "no public table altered, no trigger, no job");
ok(!/(insert\s+into|update)\s+public\./i.test(sql), "writes nothing in public");
eq([...sql.matchAll(/^grant ([^;]+);$/gm)].map((m) => m[1]).sort(), ["ready_areas(text, text)", "ready_counts(text)", "ready_mine(text, uuid)", "ready_off(text, uuid)", "ready_set(text, uuid, jsonb)"]
  .map((f) => `execute on function public.${f} to anon`).sort(), "EXECUTE on the five public functions goes to anon only (the key is the gate)");
eq((sql.match(/^revoke all on function public\.\w+\([^)]*\) from public, anon, authenticated;$/gm) ?? []).length, 5, "each revoked from public, anon and authenticated before its grant");

/* ---------------- the database ---------------- */
const db = await setUp(M, [sql]);
const { q, one, rpc, asRole } = helpers(db);
const set = (who, o) => rpc("ready_set", [KEY, who, JSON.stringify(o)]);
const mine = (who) => rpc("ready_mine", [KEY, who]);
const counts = async () => (await rpc("ready_counts", [KEY])).cities;
const GOOD = { city: "pune", sports: ["football"], areas: ["Baner"], from: ist(0), to: ist(2), bands: ["evening"] };

// The key gate.
for (const [fn, args] of [["ready_set", [HOST, JSON.stringify(GOOD)]], ["ready_off", [HOST]], ["ready_mine", [HOST]], ["ready_counts", []], ["ready_areas", ["pune"]]]) {
  eq((await rpc(fn, ["wrong", ...args])).r, "unavailable", `${fn}: a wrong key is refused`);
  eq((await rpc(fn, [null, ...args])).r, "unavailable", `${fn}: no key is refused`);
}
eq(await q(`select 1 from private.ready_players`), [], "nothing was written by a refused call");

// Grants and row level security.
eq(await one(`select relrowsecurity rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) policies from pg_class c where c.oid = 'private.ready_players'::regclass`), { rls: true, policies: 0 }, "the table has row level security and no policy");
for (const role of ["anon", "authenticated"]) {
  eq((await one(`select has_table_privilege($1, 'private.ready_players', 'select') s`, [role])).s, false, `${role} cannot read the table`);
}
for (const f of ["ready_set(text, uuid, jsonb)", "ready_off(text, uuid)", "ready_mine(text, uuid)", "ready_counts(text)", "ready_areas(text, text)"]) {
  eq(await one(`select has_function_privilege('anon', 'public.${f}', 'execute') a, has_function_privilege('authenticated', 'public.${f}', 'execute') b`), { a: true, b: false }, `${f}: anon may call it (with the key), authenticated may not`);
}
for (const f of made.filter((n) => n.startsWith("private."))) {
  const sig = (await one(`select p.oid::regprocedure::text s from pg_proc p where p.oid = (select min(oid) from pg_proc where pronamespace = 'private'::regnamespace and proname = $1)`, [f.split(".")[1]])).s;
  eq(await one(`select has_function_privilege('anon', $1, 'execute') a, has_function_privilege('authenticated', $1, 'execute') b`, [sig]), { a: false, b: false }, `${f}: no API role may call it`);
}
eq((await asRole("anon", () => rpc("ready_counts", ["wrong"]))).r, "unavailable", "anon with a wrong key learns nothing");

// Every refusal, field by field.
const bad = async (o, field, why) => eq(await set(RAVI, { ...GOOD, ...o }), field ? { r: "bad", field } : { r: "bad" }, why);
await bad({ city: undefined }, "city", "no city");
await bad({ city: "Pune" }, "city", "a city that is not an id");
await bad({ city: "atlantis" }, "city", "a city with no turf");
await bad({ city: 7 }, "city", "a city that is not a string");
await bad({ sports: [] }, "sports", "no sport");
await bad({ sports: ["football", "cricket", "tennis", "badminton"] }, "sports", "four sports");
await bad({ sports: ["kabaddi"] }, "sports", "a sport that is not on the list");
await bad({ sports: ["football", "football"] }, "sports", "a sport twice");
await bad({ sports: "football" }, "sports", "sports not a list");
await bad({ sports: [3] }, "sports", "a sport that is not a string");
await bad({ areas: ["Baner", "Aundh", "Kothrud", "Baner"] }, "areas", "four localities");
await bad({ areas: ["Baner", "Baner"] }, "areas", "a locality twice");
await bad({ areas: ["Hinjewadi"] }, "areas", "a locality no listed turf of the city has");
await bad({ areas: ["Wakad"] }, "areas", "a locality only a switched-off turf has");
await bad({ areas: ["Panchavati"] }, "areas", "another city's locality");
await bad({ areas: ["98765 43210"] }, "areas", "typed words are never kept: only a locality of the list");
await bad({ bands: ["dawn"] }, "bands", "a part of the day that is not one");
await bad({ bands: ["evening", "evening"] }, "bands", "a part of the day twice");
await bad({ from: ist(-1), to: ist(1) }, "when", "starting yesterday");
await bad({ from: ist(2), to: ist(1) }, "when", "ending before it starts");
await bad({ from: ist(0), to: ist(7) }, "when", "more than six days on");
await bad({ from: "soon", to: ist(1) }, "when", "a day that is not a date");
await bad({ from: ist(0), to: null }, "when", "no last day");
eq(await rpc("ready_set", [KEY, U(999), JSON.stringify(GOOD)]), { r: "bad" }, "an account that does not exist");
eq(await rpc("ready_set", [KEY, null, JSON.stringify(GOOD)]), { r: "bad" }, "no account");
eq(await rpc("ready_set", [KEY, RAVI, JSON.stringify([1])]), { r: "bad" }, "not an object");
eq(await q(`select 1 from private.ready_players`), [], "nothing was kept by a refused request");
eq(await mine(RAVI), { r: "ok", ready: null, last: null }, "nothing set yet");
eq(await counts(), [], "nobody is ready");

// Set, read back.
const first = await set(RAVI, GOOD);
eq(first.r, "ok", "a good request is kept");
eq({ ...first.ready, at: null }, { ...GOOD, at: null }, "and answered as it was sent");
eq(Object.keys(first.ready).sort(), ["areas", "at", "bands", "city", "from", "sports", "to"], "the answer has those keys only: no account id and no handle");
const m1 = await mine(RAVI);
eq([m1.ready, m1.last].map((r) => ({ ...r, at: null })), [{ ...GOOD, at: null }, { ...GOOD, at: null }], "mine: ready, and last the same");
const row1 = await one(`select rid, sets, sets_day::text d, off_at from private.ready_players where user_id = $1`, [RAVI]);
eq([row1.sets, row1.d, row1.off_at], [1, ist(0), null], "one row, set once today");
eq((await set(RAVI, { ...GOOD, areas: ["Aundh"], bands: [] })).ready.areas, ["Aundh"], "a locality is matched without the spaces around a turf's own");
const row2 = await one(`select rid, sets from private.ready_players where user_id = $1`, [RAVI]);
ok(row2.rid !== row1.rid && row2.sets === 2, "set again: still one row, counted twice, with a new handle");
eq((await one(`select count(*)::int n from private.ready_players`)).n, 1, "one row an account");
eq((await set(RAVI, { city: "pune", sports: ["cricket", "football"], from: ist(1), to: ist(1) })).ready, { ...(await mine(RAVI)).ready, areas: [], bands: [], sports: ["cricket", "football"], from: ist(1), to: ist(1) }, "localities and parts of the day may be left out: anywhere, any time");

// Ten changes an India day.
await q(`update private.ready_players set sets = 10 where user_id = $1`, [RAVI]);
eq(await set(RAVI, GOOD), { r: "limit" }, "the 11th change of the day is refused");
await q(`update private.ready_players set sets_day = sets_day - 1 where user_id = $1`, [RAVI]);
eq((await set(RAVI, GOOD)).r, "ok", "and taken again the next India day");
eq((await one(`select sets from private.ready_players where user_id = $1`, [RAVI])).sets, 1, "counted from one again");

// Counts: numbers only.
await set(PRIYA, { city: "pune", sports: ["football", "cricket"], from: ist(0), to: ist(6), areas: [], bands: [] });
await set(KIRAN, { city: "pune", sports: ["cricket"], from: ist(3), to: ist(4), areas: ["Kothrud"], bands: ["morning"] });
await set(OMAR, { city: "nashik", sports: ["football"], from: ist(0), to: ist(0), areas: ["Panchavati"], bands: [] });
eq(await counts(), [{ city: "pune", n: 3, sports: { cricket: 2, football: 2 } }, { city: "nashik", n: 1, sports: { football: 1 } }], "per city and per sport, the most first; someone ready later this week counts");
ok(!/[0-9a-f]{8}-[0-9a-f]{4}/.test(JSON.stringify(await rpc("ready_counts", [KEY]))), "no id of any kind in the counts");
await q(`insert into private.ready_players (user_id, city, sports, from_day, to_day, sets_day) values ($1, 'pune', '{football}', $2, $2, $2)`, [U(998), ist(0)]);
eq((await counts())[0], { city: "pune", n: 3, sports: { cricket: 2, football: 2 } }, "a row whose account is gone is not counted");

// Turning off.
eq(await rpc("ready_off", [KEY, PRIYA]), { r: "ok" }, "turned off");
const m2 = await mine(PRIYA);
ok(m2.ready === null && m2.last.city === "pune", "mine: no longer ready, last still there to fill the form");
eq((await counts())[0], { city: "pune", n: 2, sports: { cricket: 1, football: 1 } }, "and no longer counted");
eq(await rpc("ready_off", [KEY, PRIYA]), { r: "ok" }, "off twice is fine");
eq(await rpc("ready_off", [KEY, MEERA]), { r: "ok" }, "off for someone who never set it is fine");
eq((await set(PRIYA, GOOD)).r, "ok", "ready again");
eq((await one(`select off_at from private.ready_players where user_id = $1`, [PRIYA])).off_at, null, "and the row is on again");

// Ending by itself: a row past its last day counts nowhere, with no job.
await q(`update private.ready_players set from_day = $2, to_day = $2 where user_id = $1`, [OMAR, ist(-1)]);
eq((await mine(OMAR)).ready, null, "the day after its last day it is no longer ready");
ok((await mine(OMAR)).last !== null, "though what was set is still there to fill the form");
eq((await counts()).map((c) => c.city), ["pune"], "and its city is gone from the counts");
await q(`update private.ready_players set from_day = $2, to_day = $2 where user_id = $1`, [OMAR, ist(0)]);
eq((await counts()).map((c) => c.city), ["pune", "nashik"], "on its last day it still counts");
ok(!/cron\.schedule/.test(sql), "no job is needed for that");

// A city's localities.
eq(await rpc("ready_areas", [KEY, "pune"]), { r: "ok", areas: ["Baner", "Aundh", "Kothrud"] }, "pune: the localities of its listed turfs, most turfs first, trimmed, none of a switched-off turf");
eq(await rpc("ready_areas", [KEY, "nashik"]), { r: "ok", areas: ["Panchavati"] }, "nashik");
eq(await rpc("ready_areas", [KEY, "atlantis"]), { r: "ok", areas: [] }, "a city with no turf has none");
eq(await rpc("ready_areas", [KEY, "Pune; select"]), { r: "bad" }, "not a city id");

// The two functions the app has a twin of.
for (const [label, want] of CASES.sports) eq((await one(`select private.ready_sport_of($1) s`, [label])).s, want, `sport of "${label}"`);
for (const [start, want] of CASES.bands) eq((await one(`select private.ready_band_of($1::time) b`, [start])).b, want, `part of the day at ${start}`);
eq((await one(`select private.ready_sport_of(null) s, private.ready_band_of(null) b`)), { s: null, b: null }, "nothing in, nothing out");
eq((await one(`select private.ready_sports() s, private.ready_bands() b`)), { s: ["football", "cricket", "badminton", "pickleball", "tennis", "basketball", "volleyball"], b: ["morning", "afternoon", "evening", "night"] }, "the lists lib/ready/ready.ts has");

console.log(`ready_players.check: ${passed} checks passed`);
