// Applies 20270127_abuse_filter.sql (twice) to an in-memory Postgres (PGlite) with stand-in tables that have the
// production columns the triggers read, and checks: the file's word list and pairs are lib/moderation/abuse.ts's,
// in order; every case of lib/moderation/abuse.cases.json reads the same in SQL; each table's trigger refuses a
// text that trips the check on insert and on an update that changes it, lets an old row's other columns change,
// and passes clean text; a name is kept as "TapTurf player" and never refused; a live scorecard is read for its
// setup and for the ball by ball entries added since the last save only. Never touches a real database. Made-up
// text only.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/abuse_filter.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const [M] = process.argv.slice(2);
const FILE = `${M}/20270127_abuse_filter.sql`;
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CASES = JSON.parse(fs.readFileSync(path.join(ROOT, "lib/moderation/abuse.cases.json"), "utf8")).cases;
const TS = fs.readFileSync(path.join(ROOT, "lib/moderation/abuse.ts"), "utf8");
let passed = 0;
const ok = (c, w) => {
  assert.ok(c, w);
  passed++;
};
const eq = (a, b, w) => {
  assert.deepEqual(a, b, w);
  passed++;
};

const sql = fs.readFileSync(FILE, "utf8");
ok(!/\bdrop\b|\bdelete\b|\btruncate\b/i.test(sql), "written without the words drop, delete or truncate");
ok(!sql.includes(String.fromCharCode(92)), "no backslash");
ok(!/[\u2013\u2014]/.test(sql), "no em or en dashes");

// The list in the file is the TypeScript list, in order (both read from their source text).
const tsWords = [];
for (const m of TS.matchAll(/\.\.\.w\("(word|start|inside)", ([^)]*)\)/g)) for (const x of m[2].matchAll(/"([^"]+)"/g)) tsWords.push([x[1].normalize("NFC"), m[1]]);
const sqlWords = [...sql.matchAll(/\((\d+), '([^']+)', '(word|start|inside)'\)/g)].map((m) => [m[2].normalize("NFC"), m[3]]);
eq(sqlWords, tsWords, "private.abuse_list() is ABUSE_WORDS, in order");
const tsPairs = [...TS.match(/ABUSE_PAIRS: readonly string\[\] = \[([^\]]*)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1].normalize("NFC"));
const pairBlock = sql.slice(sql.indexOf("private.abuse_pairs()"), sql.indexOf("private.abuse_squeeze"));
eq([...pairBlock.matchAll(/\((\d+), '([^']+)'\)/g)].map((m) => m[2].normalize("NFC")), tsPairs, "private.abuse_pairs() is ABUSE_PAIRS, in order");

const db = new PGlite();
await db.exec(`
  create schema private;
  create role anon; create role authenticated;
  create table public.games (id serial primary key, description text, sport text, venue_name text, venue_address text, venue_area text, venue_city text, confirmed_names text[], updates jsonb, host_name text);
  create table private.game_series (id serial primary key, description text, confirmed_names text[]);
  create table public.game_requests (id serial primary key, note text);
  create table public.usernames (id serial primary key, username text);
  create table public.users (id serial primary key, name varchar, photo text);
  create table private.tournaments (id serial primary key, name text, settings jsonb, activity jsonb);
  create table private.tournament_teams (id serial primary key, name text);
  create table private.tournament_fixtures (id serial primary key, result jsonb, live_result jsonb);
  create table private.auctions (id serial primary key, name text);
  create table private.auction_teams (id serial primary key, name text, owner text);
  create table private.auction_players (id serial primary key, name text, set_name text, stats jsonb);
  create table public.live_matches (id serial primary key, match jsonb);
  create table public.turf_suggestions (id serial primary key, submitter_name text, price_notes text, opening_hours text, notes text);
  create table private.booking_requests (id serial primary key, note text, reason text);
  create table public.reviews (id serial primary key, comment text);
  create table private.review_notes (id serial primary key, body text);
`);
await db.exec(sql);
await db.exec(sql);
passed++; // applied twice

for (const c of CASES) eq((await db.query("select private.abuse_hit($1) h", [c.text])).rows[0].h, c.hit, `case ${JSON.stringify(c.text)}`);

const refused = async (q, params, w) => {
  let err = null;
  try {
    await db.query(q, params);
  } catch (e) {
    err = e;
  }
  ok(err && /abusive_text/.test(err.message), `${w}: refused`);
};
const passes = async (q, params, w) => {
  try {
    await db.query(q, params);
  } catch (e) {
    assert.fail(`${w}: ${e.message}`);
  }
  passed++;
};

// Every guarded text column: clean passes, abusive is refused on insert.
const TEXT = [
  ["public.games", ["description", "sport", "venue_name", "venue_address", "venue_area", "venue_city"]],
  ["private.game_series", ["description"]],
  ["public.game_requests", ["note"]],
  ["public.usernames", ["username"]],
  ["private.tournaments", ["name"]],
  ["private.tournament_teams", ["name"]],
  ["private.auctions", ["name"]],
  ["private.auction_teams", ["name", "owner"]],
  ["private.auction_players", ["name", "set_name"]],
  ["public.turf_suggestions", ["submitter_name", "price_notes", "opening_hours", "notes"]],
  ["private.booking_requests", ["note", "reason"]],
  ["public.reviews", ["comment"]],
  ["private.review_notes", ["body"]],
];
for (const [t, cols] of TEXT)
  for (const c of cols) {
    await passes(`insert into ${t} (${c}) values ($1)`, ["Shital Kings at BKC, 6 a side"], `${t}.${c} clean`);
    await refused(`insert into ${t} (${c}) values ($1)`, ["madar chod"], `${t}.${c} abusive`);
  }

// Arrays and json.
await refused("insert into public.games (confirmed_names) values ($1)", [["Asha", "Gandu"]], "games.confirmed_names");
await passes("insert into public.games (confirmed_names) values ($1)", [["Asha", "Gandhi"]], "games.confirmed_names clean");
await refused("insert into private.game_series (confirmed_names) values ($1)", [["b1tch"]], "game_series.confirmed_names");
await refused("insert into public.games (updates) values ($1)", [JSON.stringify([{ id: "u1", at: "2026-12-17T07:21:04Z", text: "f u c k" }])], "games.updates");
await passes("insert into public.games (updates) values ($1)", [JSON.stringify([{ id: "4b00b5e1-0000-4000-8000-000000000000", at: "2026-12-17T07:21:04Z", text: "Turf booked, bring water" }])], "games.updates clean (an id and a time read as nothing)");
await refused("insert into private.tournaments (name, settings) values ('Cup', $1)", [JSON.stringify({ awards: { names: { mvp: "Chutiya" } } })], "tournaments.settings");
await refused("insert into private.tournament_fixtures (result) values ($1)", [JSON.stringify({ text: "Bhosdike won" })], "tournament_fixtures.result");
await refused("insert into private.auction_players (name, stats) values ('Ravi', $1)", [JSON.stringify({ note: "bsdk" })], "auction_players.stats");

// An update: only what changed is read, so an old row can change its other columns.
await db.exec("alter table public.games disable trigger abuse_text_guard");
const old = (await db.query("insert into public.games (description, sport) values ('gandu', 'Cricket') returning id")).rows[0].id;
await db.exec("alter table public.games enable trigger abuse_text_guard");
await passes("update public.games set sport = 'Football', host_name = 'x' where id = $1", [old], "old row, other column changed");
await refused("update public.games set description = 'chutiya' where id = $1", [old], "old row, the text changed to another that trips");
await passes("update public.games set description = 'Need 2 more' where id = $1", [old], "old row, the text cleaned");
await refused("update public.games set description = 'Need 2 more, bc gandu' where id = $1", [old], "clean row, abusive edit");

// A name is never refused: kept as "TapTurf player".
await passes("insert into public.users (name) values ('Bsdk')", [], "users insert");
eq((await db.query("select name from public.users order by id desc limit 1")).rows[0].name, "TapTurf player", "an abusive name at sign-in is kept as TapTurf player");
await passes("insert into public.users (name) values ('Harshit Lodaya')", [], "users clean");
const uid = (await db.query("select id from public.users where name = 'Harshit Lodaya'")).rows[0].id;
eq((await db.query("select name from public.users where id = $1", [uid])).rows[0].name, "Harshit Lodaya", "a clean name is kept as typed");
await passes("update public.users set name = 'madarchod' where id = $1", [uid], "users update");
eq((await db.query("select name from public.users where id = $1", [uid])).rows[0].name, "TapTurf player", "an abusive name edit is kept as TapTurf player");
await db.exec("alter table public.users disable trigger abuse_text_guard");
await db.query("update public.users set name = 'gandu' where id = $1", [uid]);
await db.exec("alter table public.users enable trigger abuse_text_guard");
await passes("update public.users set photo = 'p.png' where id = $1", [uid], "an old name stays when the photo changes");
eq((await db.query("select name from public.users where id = $1", [uid])).rows[0].name, "gandu", "an old row's name is not changed by an unrelated update");

// A live scorecard.
const match = (setup, events) => JSON.stringify({ setup, events });
const live = (await db.query("insert into public.live_matches (match) values ($1) returning id", [match({ teamA: "Titans", teamB: "Kings", players: { a: [{ name: "Asha" }], b: [] } }, [{ k: "addPlayer", name: "Ravi" }])])).rows[0].id;
passed++;
await refused("update public.live_matches set match = $1 where id = $2", [match({ teamA: "Gandu XI", teamB: "Kings" }, []), live], "live setup renamed");
await refused("update public.live_matches set match = $1 where id = $2", [match({ teamA: "Titans", teamB: "Kings", players: { a: [{ name: "Asha" }], b: [] } }, [{ k: "addPlayer", name: "Ravi" }, { k: "renamePlayer", name: "chutiya" }]), live], "live new event name");
await refused("update public.live_matches set match = $1 where id = $2", [match({ teamA: "Titans", teamB: "Kings", players: { a: [{ name: "Asha" }], b: [] } }, [{ k: "addPlayer", name: "Ravi" }, { k: "wicket", fielder: "bh3nch0d" }]), live], "live new event fielder");
await passes("update public.live_matches set match = $1 where id = $2", [match({ teamA: "Titans", teamB: "Kings", players: { a: [{ name: "Asha" }], b: [] } }, [{ k: "addPlayer", name: "Ravi" }, { k: "run", runs: 4 }]), live], "live clean ball");
await db.exec("alter table public.live_matches disable trigger abuse_text_guard");
await db.query("update public.live_matches set match = $1 where id = $2", [match({ teamA: "Titans", teamB: "Kings" }, [{ k: "addPlayer", name: "gandu" }]), live]);
await db.exec("alter table public.live_matches enable trigger abuse_text_guard");
await passes("update public.live_matches set match = $1 where id = $2", [match({ teamA: "Titans", teamB: "Kings" }, [{ k: "addPlayer", name: "gandu" }, { k: "run", runs: 1 }]), live], "an old event is not read again");
await refused("insert into public.live_matches (match) values ($1)", [match({ teamA: "Titans", teamB: "Kings" }, [{ k: "addPlayer", name: "randi" }])], "live insert with an abusive name");

// Grants: nothing of it is callable from outside.
const g = (await db.query("select has_function_privilege('anon', 'private.abuse_hit(text)', 'execute') a, has_function_privilege('authenticated', 'private.abuse_problem(text)', 'execute') b")).rows[0];
eq([g.a, g.b], [false, false], "anon and authenticated cannot call the check");

console.log(`abuse_filter: ${passed} passed`);
