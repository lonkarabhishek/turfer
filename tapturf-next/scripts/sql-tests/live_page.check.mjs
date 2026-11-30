// Applies 20261203_live_page.sql (twice) to an in-memory Postgres (PGlite)
// on top of the real live scorecards, live tournaments, who started a link
// and the turf page's read (20261021_live_matches.sql,
// 20261029_live_link_starts.sql, 20261102_live_tournaments.sql,
// 20261128_turf_events.sql), all read from the repo's migrations, with
// stand-ins only for what those read (Supabase's roles, the key table,
// pg_cron, public.users, public.turfs, the site owner check), and checks:
// the file's rules (none of the destructive keywords even inside a word or a
// comment, no backslash, the guard first, search_path '', one new table and
// no change to a table from before); the guard refuses a turf_events_now it
// was not written against; turf_events_now after the file is its old body
// with one condition more (the md5s the header names) and answers exactly as
// before for every tournament that never chose; a wrong key is refused by
// all three functions; the choice of a scorecard is its secret holder's
// alone; what the Live page lists: only what its host made public and only
// what is kept with an account, a tournament's match by its tournament's
// choice, the 2 hours and 7 days edges, the caps; a private tournament is
// nowhere, its turf's page included; nothing about who anyone is; reading
// writes nothing. Never touches a real database. Made-up people and turfs.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/live_page.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: live_page.check.mjs <supabase/migrations>");
const NAME = "20261203_live_page.sql";
const OLD_NAME = "20261128_turf_events.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
const OLD = fs.readFileSync(`${M}/${OLD_NAME}`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };
const md5 = (s) => createHash("md5").update(s).digest("hex");
const noComments = (s) => s.replace(/^\s*--.*$/gm, "");
const bodyOf = (text, fn) => {
  const from = text.indexOf("as $$", text.indexOf(`create or replace function ${fn}(`)) + 5;
  return text.slice(from, text.indexOf("$$;", from));
};

// ── 0. The file. ──
const code = noComments(NEW);
ok(!/drop|delete|truncate/i.test(NEW), "none of the destructive keywords, not in a comment, not inside a word");
ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
ok(!/[—–]/.test(NEW), "no em or en dashes");
ok(/^set local lock_timeout = '5s';\n/.test(NEW), "starts with the lock timeout");
ok(code.indexOf("do $$") >= 0 && code.indexOf("do $$") < code.search(/\n(create|insert|alter)\b/), "the guard block comes before anything is made");
const MADE = [...code.matchAll(/create or replace function (\w+\.\w+)\(/gi)].map((m) => m[1]);
eq(MADE, ["public.live_match_listed_set", "public.live_browse", "public.turf_events_now"], "three functions: two new, one made again");
eq([...code.matchAll(/create table if not exists (\S+)/gi)].map((m) => m[1]), ["private.live_listed"], "one new table");
eq([...code.matchAll(/\balter\s+table\s+(\S+)\s+([a-z ]+);/gi)].map((m) => `${m[1]} ${m[2]}`), ["private.live_listed enable row level security"], "the only alter is row level security on the new table");
ok(!/create\s+(unique\s+)?index|create\s+trigger|create\s+policy|cron\.schedule/i.test(code), "no index, trigger, policy or job");
eq((code.match(/security definer/g) ?? []).length, 3, "each function is security definer");
eq((code.match(/set search_path = ''/g) ?? []).length, 3, "with an empty search_path");
for (const [fn, args] of [["live_match_listed_set", "text, text, text, boolean"], ["live_browse", "text"], ["turf_events_now", "text"]]) {
  ok(code.includes(`revoke all on function public.${fn}(${args}) from public, anon, authenticated;`), `${fn}: revoked before its grant`);
  ok(code.includes(`grant execute on function public.${fn}(${args}) to anon, authenticated;`), `${fn}: granted as the other keyed functions are`);
}
ok(!/\bgrant\b[^;]*\bon\s+(?!function public\.(live_match_listed_set|live_browse|turf_events_now)\()/i.test(code), "its grants are on its own functions, never on a table");
// Each function checks the key before it reads anything.
const SET = bodyOf(NEW, "public.live_match_listed_set");
const BROWSE = bodyOf(NEW, "public.live_browse");
const TURF = bodyOf(NEW, "public.turf_events_now");
ok(/begin\n  if not private\.live_key_ok\(p_key\) then\n    return 'unavailable';\n  end if;/.test(SET), "listed_set: the key first");
ok(/begin\n  if not private\.live_key_ok\(p_key\) then\n    return jsonb_build_object\('r', 'unavailable'\);\n  end if;/.test(BROWSE), "live_browse: the key first");
// What the Live page's read may touch, and what it never says.
const reads = (sql) => [...new Set([...noComments(sql).matchAll(/\b(?:from|join)\s+((?:public|private)\.\w+)/g)].map((m) => m[1]))].sort();
eq(reads(BROWSE), ["private.live_link_starts", "private.live_listed", "private.tournament_fixtures", "private.tournament_teams", "private.tournaments", "public.live_matches"], "live_browse reads exactly these six tables, and none about people");
ok(!/usernames|public\.users|secret|ip_hash|\bemail\b|\bphone\b|\bwrites\b|\bmethod\b|started_at/i.test(BROWSE), "nothing about who anyone is: no name, secret, network hash or how they signed in");
eq(noComments(BROWSE).match(/.*user_id.*/g)?.map((l) => l.trim()), ["(y.status = 'on' and y.user_id is not null and (y.settings ->> 'listed') is not distinct from 'true') as ok", "and t.user_id is not null"], "an account is a condition only, never selected or answered");
ok(/join private\.live_link_starts s on s\.code = m\.code\n/.test(BROWSE), "(a scorecard's account: it has a row in live_link_starts, whose user_id is never null)");
ok(!/\b(insert|update)\b/i.test(noComments(BROWSE)) && !/\b(insert|update)\b/i.test(noComments(TURF)), "the two reads write nothing");
eq((noComments(SET).match(/\b(insert into|update)\s+\S+/gi) ?? []).map((x) => x.toLowerCase()), ["insert into private.live_listed", "update set"], "the one write is the new table's row");
ok(!/public\.live_matches\s+(m\s+)?set\b/i.test(SET) && !/\brev\b|updated_at/.test(SET), "and it changes nothing of the scorecard: no rev, no last update");
// turf_events_now: the old body with one condition more.
const OLD_BODY = bodyOf(OLD, "public.turf_events_now");
const ADDED = "         -- Not one its organiser made private (settings.listed false, 20261203_live_page.sql). One that never chose shows as before.\n         and (t.settings ->> 'listed') is distinct from 'false'\n";
ok(TURF.includes(ADDED), "the condition added");
eq(TURF.replace(ADDED, ""), OLD_BODY, "take it out and the body is 20261128_turf_events.sql's, character for character");
const H = { old: /with one\n--   condition added[\s\S]*?/.test(NEW) && /md5 ([0-9a-f]{32})\) with one/.exec(NEW)?.[1], now: /After this file its md5 is ([0-9a-f]{32})\./.exec(NEW)?.[1] };
eq(H, { old: md5(OLD_BODY), now: md5(TURF) }, "the header's two md5s are the old body's and the new one's");
ok(code.includes(`if v_md5 not in ('${md5(OLD_BODY)}', '${md5(TURF)}') then`), "and the guard takes those two bodies and no other");
for (const w of ["by default keep it public", "Nothing made\n--     before this file has a choice recorded", "No table from before is altered", "Never who organises it", "Safe to run again"]) ok(NEW.includes(w), `the header says: ${w.replace(/\n-- */g, " ")}`);

// ── 1. The database before it: the real files, with stand-ins for what they read. ──
const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql")).sort();
const repoDef = (fn, upTo = NAME) => {
  const [s, f] = fn.split(".");
  let last = null;
  for (const file of FILES) {
    if (file >= upTo) continue;
    const txt = fs.readFileSync(`${M}/${file}`, "utf8");
    const re = new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+${s}\\.${f}\\s*\\(`, "gi");
    for (let m; (m = re.exec(txt)); ) {
      const rest = txt.slice(m.index);
      const d = /\bas\s+(\$[A-Za-z_]*\$)/i.exec(rest);
      if (!d) continue;
      const start = d.index + d[0].length;
      const end = rest.indexOf(d[1], start);
      last = { body: rest.slice(start, end), sql: rest.slice(0, end + d[1].length) + ";", file };
    }
  }
  return last;
};
eq(repoDef("public.turf_events_now")?.file, OLD_NAME, "the turf page's read was last made by its own file");
eq(repoDef("public.live_browse"), null, "live_browse is new");
eq(repoDef("public.live_match_listed_set"), null, "live_match_listed_set is new");

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
await db.exec(`
create role anon; create role authenticated;
create schema private;
grant usage on schema public to anon, authenticated;
create schema cron;
create table cron.jobs (name text primary key, schedule text, command text);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as
  $$ insert into cron.jobs values (job_name, schedule, command) on conflict (name) do update set schedule = excluded.schedule, command = excluded.command returning 1::bigint $$;
create table private.app_secrets (name text primary key, value text not null);
create table public.users (id uuid primary key, name character varying, email text, phone text, profile_image_url text);
create function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as $$ select false $$;
create table public.turfs (id uuid primary key default gen_random_uuid(), name text, slug text, city text, area text, is_active boolean default true);
`);
await db.exec(fs.readFileSync(`${M}/20261021_live_matches.sql`, "utf8"));
await db.exec(repoDef("private.account_key_ok").sql);
await db.exec(repoDef("private.live_key_ok").sql);
await db.exec(`
insert into private.app_secrets (name, value) values ('account', 'account-key') on conflict (name) do update set value = excluded.value;
insert into private.app_secrets (name, value) values ('live_write', 'live-key') on conflict (name) do update set value = excluded.value;
`);
const LIVE = "live-key";
const ACCOUNT = "account-key";
await db.exec(fs.readFileSync(`${M}/20261029_live_link_starts.sql`, "utf8"));
await db.exec(fs.readFileSync(`${M}/20261102_live_tournaments.sql`, "utf8"));

// Refuses to run before the turf page's read is there, changing nothing.
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /live_page needs/, "before 20261128_turf_events.sql it refuses");
await db.exec("rollback");
eq((await one(`select to_regclass('private.live_listed') as t, to_regprocedure('public.live_browse(text)') as f`)), { t: null, f: null }, "and leaves nothing behind");
await db.exec(`begin; ${OLD}; commit;`);
passed++;

// ── Fixture: made-up turfs, people, tournaments and scorecards, all before the file. ──
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const T = (n) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
const KINGS = T(1), GREEN = T(2);
for (const [id, name] of [[KINGS, "Kings Turf Arena"], [GREEN, "Greenfield Sports Hub"]]) await q(`insert into public.turfs (id, name, city, is_active) values ($1, $2, 'pune', true)`, [id, name]);
for (const [n, name] of [[1, "Asha Rao"], [2, "Ravi Kumar"]]) await q(`insert into public.users (id, name, phone, email) values ($1, $2, $3, $4)`, [U(n), name, `+91980000000${n}`, `p${n}@example.test`]);
const SECRET = (n) => String(n).padStart(2, "0").repeat(32);
const venueOf = (id, name) => (id ? { id, slug: null, name, area: "Baner, Pune" } : null);
const settings = (venue, o = {}) => ({ format: "league", legs: 1, matches: 0, playoffs: "none", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue, starts: null, ends: null, ...o });
const TEAMS = ["Titans", "Strikers", "Royals", "Kings"].map((name) => ({ name, short: null }));
const PAIRS = [[1, 2], [3, 4], [1, 3], [2, 4], [1, 4], [2, 3]];
const league = (name, venue, o = {}) => ({ name, settings: settings(venue, o), teams: TEAMS, fixtures: PAIRS.map(([home, away], i) => ({ id: i + 1, stage: "league", slot: null, round: Math.floor(i / 2) + 1, seq: i, home, away, day: null, time: null, result: null })) });
const C = (n) => `t${String(n).padStart(11, "0")}`;
const L = (n) => `l${String(n).padStart(11, "0")}`;
let net = 0;
const create = async (n, data) => (await one(`select public.tournament_create($1, $2, $3, $4::jsonb, $5) as r`, [LIVE, C(n), SECRET(n), JSON.stringify(data), String(++net).padStart(32, "0")])).r.r;
const attach = async (n, user) => (await one(`select public.tournament_attach($1, $2, $3, $4) as r`, [ACCOUNT, C(n), SECRET(n), user])).r.r;
const change = async (n, op, d = {}) => (await one(`select public.tournament_update($1, $2, $3, $4, $5::jsonb) as r`, [LIVE, C(n), SECRET(n), op, JSON.stringify(d)])).r.r;
const turfNow = async (key = LIVE) => (await one(`select public.turf_events_now($1) as r`, [key])).r;
const codesAt = async (turf) => ((await turfNow()).find((x) => x.turf === turf)?.tournaments ?? []).map((x) => x.code).sort();
// A scorecard as the scorer's writes leave it: the link's secret is SECRET(n), its match a cricket match or a board.
const cricket = (a, b, title = "") => ({ v: 1, id: "m1", createdAt: 1, setup: { teamA: a, teamB: b, title, venue: "Somewhere typed", players: { a: [{ id: "p1", name: "Never Shown" }], b: [] } }, events: [] });
const board = (a, b) => ({ v: 1, kind: "board", sport: "football", setup: { teamA: a, teamB: b, title: "" }, events: [] });
const scorecard = (n, match, status = "live") => q(`insert into public.live_matches (code, secret_hash, match, rev, status, ip_hash) values ($1, sha256(convert_to($2, 'UTF8')), $3::jsonb, 3, $4, 'aaaabbbbccccddddaaaabbbbccccdddd')`, [L(n), SECRET(n), JSON.stringify(match), status]);
const startedBy = (n, user, tool = "cricket") => q(`insert into private.live_link_starts (code, user_id, tool, method) values ($1, $2, $3, 'google')`, [L(n), user, tool]);
const idle = (n, interval) => db.exec(`update public.live_matches set updated_at = now() - interval '${interval}' where code = '${L(n)}'`);
const link = (tour, fixture, n) => db.exec(`update private.tournament_fixtures set live_code = ${n === null ? "null" : `'${L(n)}'`} where code = '${C(tour)}' and id = ${fixture}`);

// 1 Asha's league at Kings and 2 Ravi's at Greenfield, both from before the file (no choice), each with an account.
eq(await create(1, league("Sunday Box League", venueOf(KINGS, "Kings Turf Arena"))), "ok", "1: a league at Kings");
eq(await create(2, league("Greenfield Cup", venueOf(GREEN, "Greenfield Sports Hub"))), "ok", "2: a league at Greenfield");
eq(await attach(1, U(1)), "ok", "1 kept with Asha's account");
eq(await attach(2, U(2)), "ok", "2 kept with Ravi's account");
// Scorecard 1: Asha's own match, from before the file. Scorecard 2: a match of tournament 1.
await scorecard(1, cricket("Old Boys", "Young Guns"));
await startedBy(1, U(1));
await scorecard(2, cricket("Titans", "Strikers"));
await startedBy(2, U(1));
await link(1, 1, 2);
const turfBefore = await turfNow();
eq(turfBefore.map((x) => x.turf).sort(), [KINGS, GREEN].sort(), "before the file: both tournaments are on their turfs' pages");

// The guard: a turf_events_now this file was not written against is refused, and nothing is made.
const REAL = (await one(`select pg_get_functiondef('public.turf_events_now(text)'::regprocedure) as d`)).d;
await db.exec(REAL.replace("limit 200", "limit 201"));
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /is not the body this file was written against/, "another body of turf_events_now: refused");
await db.exec("rollback");
eq((await one(`select to_regclass('private.live_listed') as t`)).t, null, "and nothing was made");
await db.exec(`begin; ${OLD}; commit;`);
eq(md5((await one(`select prosrc from pg_proc where proname = 'turf_events_now'`)).prosrc), H.old, "(the body loaded here is the one the header names, as md5(prosrc) gives it)");

const fns = () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h, p.prosecdef, p.proconfig, p.provolatile from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private') and p.proname not in ('turf_events_now', 'live_browse', 'live_match_listed_set') order by 1`);
const columns = () => q(`select table_schema, table_name, column_name, data_type from information_schema.columns where table_schema in ('public', 'private') and table_name <> 'live_listed' order by 1, 2, ordinal_position`);
const indexes = () => q(`select schemaname, tablename, indexname from pg_indexes where schemaname in ('public', 'private') and tablename <> 'live_listed' order by 1, 2, 3`);
const rowsOf = () => one(`select (select count(*)::int from public.live_matches) as m, (select count(*)::int from private.tournaments) as t, (select count(*)::int from private.tournament_fixtures) as f, (select md5(string_agg(code || rev::text || updated_at::text, ',' order by code)) from public.live_matches) as mh, (select md5(string_agg(code || rev::text || updated_at::text || settings::text, ',' order by code)) from private.tournaments) as th`);
const before = { fns: await fns(), columns: await columns(), indexes: await indexes(), rows: await rowsOf() };
await db.exec(`begin; ${NEW}; commit;`);
await db.exec(`begin; ${NEW}; commit;`);
passed++; // applies, and applies again
eq({ fns: await fns(), columns: await columns(), indexes: await indexes(), rows: await rowsOf() }, before, "no other function, no column and no index of a table from before changed, and no row was touched");
eq(md5((await one(`select prosrc from pg_proc where proname = 'turf_events_now'`)).prosrc), H.now, "turf_events_now is now the body the header names");
eq(await turfNow(), turfBefore, "and answers exactly what it did for tournaments that never chose");
eq((await one(`select relrowsecurity as rls, (select count(*)::int from pg_policies where schemaname = 'private' and tablename = 'live_listed') as policies, has_table_privilege('anon', 'private.live_listed', 'select') as anon, has_table_privilege('authenticated', 'private.live_listed', 'select') as auth from pg_class where oid = 'private.live_listed'::regclass`)), { rls: true, policies: 0, anon: false, auth: false }, "the new table: row level security on, no policy, no grant");

// ── 2. Grants, settings, and a wrong key. ──
const priv = async (fn, args) => Object.fromEntries(await Promise.all(["anon", "authenticated", "public"].map(async (role) => [role, (await one(`select has_function_privilege($1, 'public.${fn}(${args})', 'execute') as p`, [role])).p])));
for (const [fn, args] of [["live_browse", "text"], ["live_match_listed_set", "text, text, text, boolean"], ["turf_events_now", "text"]]) eq(await priv(fn, args), { anon: true, authenticated: true, public: false }, `${fn}: anon and authenticated (the key is the gate), never public's default`);
const shape = async (fn) => one(`select prosecdef, proconfig, provolatile, prorettype::regtype::text as returns from pg_proc where proname = $1`, [fn]);
eq(await shape("live_browse"), await shape("turf_events_now"), "live_browse: security definer, search_path empty, stable and jsonb, as turf_events_now");
eq(await shape("live_match_listed_set"), { prosecdef: true, proconfig: ['search_path=""'], provolatile: "v", returns: "text" }, "live_match_listed_set: security definer, search_path empty, text");
const browse = async (key = LIVE) => (await one(`select public.live_browse($1) as r`, [key])).r;
const setListed = async (n, listed, secret = SECRET(n), key = LIVE, code = L(n)) => (await one(`select public.live_match_listed_set($1, $2, $3, $4) as r`, [key, code, secret, listed])).r;
for (const k of [null, "", "wrong", ACCOUNT, LIVE + "x"]) {
  eq(await browse(k), { r: "unavailable" }, `live_browse refused without the live write key (${k === null ? "null" : `"${k}"`})`);
  eq(await setListed(1, true, SECRET(1), k), "unavailable", "and so is the choice");
  eq(await turfNow(k), { r: "unavailable" }, "and the turf page's read");
}
eq((await one(`select count(*)::int as n from private.live_listed`)).n, 0, "nothing was recorded by a refused call");

// ── 3. Nothing from before the file is on the Live page. ──
const EMPTY = { r: "ok", live: [], results: [], tournaments: [] };
eq(await browse(), EMPTY, "two tournaments and two scorecards from before, each with an account and a score: none is listed, none ever chose");
eq(Object.keys(await browse()).sort().join(), "live,r,results,tournaments", "four keys and no other");

// ── 4. A scorecard's choice is its secret holder's. ──
eq(await setListed(1, null), "bad", "no choice given");
eq(await setListed(1, true, "nope"), "bad", "a malformed secret");
eq(await setListed(1, true, SECRET(1), LIVE, "NOPE"), "bad", "a malformed code");
eq(await setListed(1, true, SECRET(9)), "forbidden", "another secret is not the link's");
eq(await setListed(77, true), "gone", "a link with no row");
eq((await one(`select count(*)::int as n from private.live_listed`)).n, 0, "none of those recorded anything");
const scorecardRow = () => one(`select rev, updated_at::text as u, status, writes from public.live_matches where code = $1`, [L(1)]);
const row1 = await scorecardRow();
eq(await setListed(1, true), "ok", "its own secret: public");
eq(await scorecardRow(), row1, "the scorecard's own row is as it was: no rev, no last update");
const one1 = (await browse()).live;
eq(one1.map((x) => x.code), [L(1)], "and it is on the Live page");
eq(Object.keys(one1[0]).sort().join(), "code,sport,status,team_a,team_b,title,tool,tournament,tournament_name,updated_at", "ten keys and no other");
eq({ ...one1[0], updated_at: null }, { code: L(1), tool: "cricket", status: "live", updated_at: null, sport: null, team_a: "Old Boys", team_b: "Young Guns", title: "", tournament: null, tournament_name: null }, "the two sides as typed, the tool, the status, and no tournament");
const said = JSON.stringify(await browse());
for (const hidden of ["Never Shown", "Somewhere typed", "aaaabbbb", U(1), "Asha", "google", SECRET(1)]) ok(!said.includes(hidden), `never in the answer: ${hidden.slice(0, 16)}`);
eq(await setListed(1, true), "ok", "the same choice again is ok");
eq((await one(`select count(*)::int as n from private.live_listed`)).n, 1, "and is still one row");
eq(await setListed(1, false), "ok", "made private");
eq((await browse()).live, [], "gone from the Live page on the very next read");
eq(await setListed(1, true), "ok", "public again");
// It closes after 2 hours without an update: no longer live, and not a result either. The choice can still be changed.
await idle(1, "2 hours 1 minute");
eq(await browse(), EMPTY, "2 hours without an update: no longer being scored, so not under live (and it never finished, so not a result)");
eq(await setListed(1, false), "ok", "a closed link can still be made private");
eq(await setListed(1, true), "ok", "and public");
eq((await one(`select (now() - updated_at) > interval '2 hours' as still from public.live_matches where code = $1`, [L(1)])).still, true, "and its 2 hours were not started again");
await idle(1, "1 hour 59 minutes");
eq((await browse()).live.map((x) => x.code), [L(1)], "updated 1 hour 59 minutes ago: still live");
// Finished: a result for 7 days.
await db.exec(`update public.live_matches set status = 'done' where code = '${L(1)}'`);
eq([(await browse()).live.length, (await browse()).results.map((x) => x.code)], [0, [L(1)]], "finished: a result, not live");
await idle(1, "6 days 23 hours");
eq((await browse()).results.length, 1, "6 days 23 hours on: still a result");
await idle(1, "7 days 1 minute");
eq(await browse(), EMPTY, "after 7 days: gone");
await idle(1, "1 minute");
// Turned off (its match cleared) or expired: nothing to list, and the choice can no longer be made.
eq((await one(`select public.live_match_stop($1, $2, $3) as r`, [LIVE, L(1), SECRET(1)])).r, "ok", "the scorer turns the link off");
eq(await browse(), EMPTY, "a link turned off is nowhere, though its choice says public");
eq(await setListed(1, true), "gone", "and its choice can no longer be made");
// A scorecard nobody signed in for (no row in live_link_starts) is never listed, whatever its choice.
await scorecard(3, board("Red FC", "Blue FC"));
eq(await setListed(3, true), "ok", "3: a board with no account, made public by its secret");
eq(await browse(), EMPTY, "not kept with an account: not listed");
await startedBy(3, U(2), "board");
eq((await browse()).live.map((x) => [x.code, x.tool, x.sport, x.team_a, x.team_b]), [[L(3), "board", "football", "Red FC", "Blue FC"]], "with an account it is: a board says its sport");

// ── 5. Tournaments: only public ones with an account. ──
eq(await change(1, "settings", { name: "Sunday Box League", settings: settings(venueOf(KINGS, "Kings Turf Arena"), { listed: true }) }), "ok", "Asha makes her league public (the settings the app sends)");
const t1 = (await browse()).tournaments;
eq(t1.map((x) => x.code), [C(1)], "it is on the Live page; Ravi's, which never chose, is not");
eq(Object.keys(t1[0]).sort().join(), "code,format,legs,live,matches,name,next,played,playoffs,started,starts,total,venue", "thirteen keys and no other");
eq(t1[0].venue, { name: "Kings Turf Arena", area: "Baner, Pune" }, "its venue as its own page shows it: the name and the area");
eq(t1[0].live, [{ code: L(2), home: "Titans", away: "Strikers" }], "its match being scored right now");
const turfOne = (await turfNow()).find((x) => x.turf === KINGS).tournaments[0];
eq({ ...t1[0], venue: undefined }, { ...turfOne, venue: undefined }, "the rest is exactly what the turf page's read answers for it");
// Its match follows it: scorecard 2 never chose for itself, and is listed because its tournament is public.
eq((await browse()).live.map((x) => [x.code, x.tournament, x.tournament_name]).sort(), [[L(2), C(1), "Sunday Box League"], [L(3), null, null]], "its match is under live, naming its tournament");
eq(await setListed(2, false), "ok", "the scorecard's own choice says private");
ok((await browse()).live.some((x) => x.code === L(2)), "a tournament's match follows its tournament, whatever its own choice says");
// Private: nowhere. Not the Live page, not its match, not its turf's page.
eq(await change(1, "settings", { name: "Sunday Box League", settings: settings(venueOf(KINGS, "Kings Turf Arena"), { listed: false }) }), "ok", "Asha makes it private");
eq([(await browse()).tournaments.length, (await browse()).live.map((x) => x.code)], [0, [L(3)]], "gone from the Live page, and its match with it");
eq(await codesAt(KINGS), [], "and from its turf's page");
eq(await codesAt(GREEN), [C(2)], "Ravi's, which never chose, is on its turf's page as before");
eq(await setListed(2, true), "ok", "the match's own choice says public");
ok(!(await browse()).live.some((x) => x.code === L(2)), "a private tournament's match is never listed, whatever its own choice says");
eq((await one(`select public.tournament_get($1, $2) as r`, [LIVE, C(1)])).r.settings.listed, false, "its own page still reads it by its link, and is told the choice");
// Public again, then without an account, then taken off TapTurf.
eq(await change(1, "settings", { name: "Sunday Box League", settings: settings(venueOf(KINGS, "Kings Turf Arena"), { listed: true }) }), "ok", "public again");
eq([(await browse()).tournaments.map((x) => x.code), await codesAt(KINGS)], [[C(1)], [C(1)]], "back on both");
await db.exec(`update private.tournaments set user_id = null where code = '${C(1)}'`);
eq([(await browse()).tournaments.length, (await browse()).live.some((x) => x.code === L(2))], [0, false], "without an account: not listed, nor its match");
await db.exec(`update private.tournaments set user_id = '${U(1)}' where code = '${C(1)}'`);
eq(await change(1, "remove"), "ok", "taken off TapTurf by its organiser");
eq([(await browse()).tournaments.length, (await browse()).live.some((x) => x.code === L(2))], [0, false], "a tournament taken off is nowhere, and its match is not listed by its own choice either");
// A match taken out of its tournament is its own again.
await db.exec(`update private.tournaments set status = 'on' where code = '${C(1)}'`);
await db.exec(`update private.tournament_fixtures set status = 'removed' where code = '${C(1)}' and id = 1`);
ok((await browse()).live.some((x) => x.code === L(2) && x.tournament === null), "a fixture taken out: the scorecard goes by its own choice (public), with no tournament named");
await db.exec(`update private.tournament_fixtures set status = 'scheduled' where code = '${C(1)}' and id = 1`);

// ── 6. Which tournaments are fresh, and the order. ──
const changed = (n, days) => db.exec(`update private.tournaments set updated_at = (((now() at time zone 'Asia/Kolkata')::date - ${days})::timestamp at time zone 'Asia/Kolkata') where code = '${C(n)}'`);
await link(1, 1, null);
eq(await change(2, "settings", { name: "Greenfield Cup", settings: settings(venueOf(GREEN, "Greenfield Sports Hub"), { listed: true }) }), "ok", "Ravi makes his public");
await changed(2, 14);
ok((await browse()).tournaments.some((x) => x.code === C(2)), "changed 14 India days ago: listed");
await changed(2, 15);
ok(!(await browse()).tournaments.some((x) => x.code === C(2)), "15 days: quiet, not listed");
const today = (await one(`select to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as d, to_char((now() at time zone 'Asia/Kolkata') - interval '1 day', 'YYYY-MM-DD') as y`));
await db.exec(`update private.tournaments set settings = jsonb_set(settings, '{starts}', to_jsonb('${today.d}'::text)) where code = '${C(2)}'`);
ok((await browse()).tournaments.some((x) => x.code === C(2)), "quiet, but it starts today: listed");
await db.exec(`update private.tournaments set settings = jsonb_set(settings, '{starts}', to_jsonb('${today.y}'::text)) where code = '${C(2)}'`);
ok(!(await browse()).tournaments.some((x) => x.code === C(2)), "its start was yesterday and it is quiet: not listed");
await link(2, 1, 3);
eq((await browse()).tournaments.map((x) => x.code), [C(2), C(1)], "a match on now lists a quiet one too, and puts it first");
ok((await browse()).live.some((x) => x.code === L(3) && x.tournament === C(2)), "(the board is now that tournament's match, and says so)");
await link(2, 1, null);
await changed(2, 0);

// ── 7. The caps. ──
for (let n = 10; n < 40; n++) {
  await scorecard(n, cricket(`Side ${n}`, "Others"), n % 2 ? "live" : "done");
  await startedBy(n, U(1));
  eq(await setListed(n, true), "ok", `scorecard ${n} public`);
}
for (let n = 40; n < 75; n++) {
  eq(await create(n, league(`Cup ${n}`, null, { listed: true })), "ok", `tournament ${n} made public`);
  await db.exec(`update private.tournaments set user_id = '${U(2)}' where code = '${C(n)}'`);
}
const full = await browse();
eq([full.live.length <= 24, full.results.length <= 24, full.tournaments.length], [true, true, 30], "24 scorecards of each kind and 30 tournaments at most");
ok(full.tournaments.every((x) => x.venue === null || typeof x.venue.name === "string"), "a tournament with no venue says null");
const times = full.live.map((x) => x.updated_at);
eq(times, [...times].sort().reverse(), "the scorecard updated last comes first");

// ── 8. Reading writes nothing. ──
const counts = () => one(`select (select count(*)::int from private.live_listed) as c, (select count(*)::int from public.live_matches) as m, (select count(*)::int from private.tournaments) as t, (select md5(string_agg(code || rev::text || updated_at::text, ',' order by code)) from public.live_matches) as mh`);
const c0 = await counts();
await browse();
await turfNow();
eq(await counts(), c0, "live_browse and turf_events_now write nothing");

console.log(`live_page: ${passed} checks passed`);
