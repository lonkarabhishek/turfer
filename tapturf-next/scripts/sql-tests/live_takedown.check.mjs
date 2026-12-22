// Applies 20261206_live_takedown.sql (twice) to an in-memory Postgres
// (PGlite) on top of the real live scorecards, live tournaments, who
// started a link, the turf page's read and the Live page's own file
// (20261021_live_matches.sql, 20261029_live_link_starts.sql,
// 20261102_live_tournaments.sql, 20261128_turf_events.sql,
// 20261203_live_page.sql), all read from the repo's migrations, with
// stand-ins only for what those read (Supabase's roles, the key table,
// pg_cron, public.users, public.turfs, and the site owner check as a
// switch the check flips), and checks: the file's rules (none of the
// destructive keywords even inside a word or a comment, no backslash, the
// guard first, search_path '', one new table and no change to a table from
// before); the guard refuses a database without the Live page's file and a
// turf_events_now it was not written against; live_browse and
// turf_events_now are the Live page file's bodies with exactly the changes
// the header names; what was started before the Live page (no choice
// recorded) is now listed, and Private still is not; only the site owner
// can take a match or a tournament off the lists or read who is off; one
// taken off is on no list (the Live page, its tournament's card, its turf's
// page) and still opens by its link, unchanged; put back, it is listed
// again; the host's own choice is never touched. Never touches a real
// database. Made-up people and turfs.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/live_takedown.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: live_takedown.check.mjs <supabase/migrations>");
const NAME = "20261206_live_takedown.sql";
const PAGE_NAME = "20261203_live_page.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
const PAGE = fs.readFileSync(`${M}/${PAGE_NAME}`, "utf8");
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
eq([...code.matchAll(/create or replace function (\w+\.\w+)\(/gi)].map((m) => m[1]), ["public.admin_live_hide", "public.admin_live_visibility", "public.live_browse", "public.turf_events_now"], "four functions: two new, two made again");
eq([...code.matchAll(/create table if not exists (\S+)/gi)].map((m) => m[1]), ["private.live_hidden"], "one new table");
eq([...code.matchAll(/\balter\s+table\s+(\S+)\s+([a-z ]+);/gi)].map((m) => `${m[1]} ${m[2]}`), ["private.live_hidden enable row level security"], "the only alter is row level security on the new table");
ok(!/create\s+(unique\s+)?index|create\s+trigger|create\s+policy|cron\.schedule/i.test(code), "no index, trigger, policy or job");
eq((code.match(/security definer/g) ?? []).length, 4, "each function is security definer");
eq((code.match(/set search_path = ''/g) ?? []).length, 4, "with an empty search_path");
const FNS = [["admin_live_hide", "text, text, text, boolean"], ["admin_live_visibility", "text"], ["live_browse", "text"], ["turf_events_now", "text"]];
for (const [fn, args] of FNS) {
  ok(code.includes(`revoke all on function public.${fn}(${args}) from public, anon, authenticated;`), `${fn}: revoked before its grant`);
  ok(code.includes(`grant execute on function public.${fn}(${args}) to anon, authenticated;`), `${fn}: granted (the check inside is the gate)`);
}
ok(!/\bgrant\b[^;]*\bon\s+(?!function public\.(admin_live_hide|admin_live_visibility|live_browse|turf_events_now)\()/i.test(code), "its grants are on its own functions, never on a table");
const HIDE = bodyOf(NEW, "public.admin_live_hide");
const VIS = bodyOf(NEW, "public.admin_live_visibility");
const BROWSE = bodyOf(NEW, "public.live_browse");
const TURF = bodyOf(NEW, "public.turf_events_now");
for (const [name, b] of [["admin_live_hide", HIDE], ["admin_live_visibility", VIS]]) {
  ok(/begin\n  if public\._is_site_owner\(p_firebase_token\) is not true then\n    raise exception 'not allowed' using errcode = '42501';\n  end if;/.test(b), `${name}: the site owner check comes first, and anything but a plain yes is refused`);
}
eq((noComments(HIDE).match(/\b(insert into|update)\s+\S+/gi) ?? []).map((x) => x.toLowerCase()), ["insert into private.live_hidden", "update set"], "the one write is the new table's row");
ok(!/public\.live_matches\s+\w*\s*set\b|private\.tournaments\s+\w*\s*set\b|live_listed/.test(HIDE), "it changes nothing of the scorecard, the tournament or the host's choice");
ok(!/\b(insert|update)\b/i.test(noComments(VIS)) && !/\b(insert|update)\b/i.test(noComments(BROWSE)) && !/\b(insert|update)\b/i.test(noComments(TURF)), "the three reads write nothing");
ok(!/usernames|public\.users|user_id|secret|ip_hash|\bemail\b|\bphone\b/i.test(VIS), "the admin's read says nothing about who anyone is");
// The two reads made again: the Live page file's bodies with exactly these changes.
const PAGE_BROWSE = bodyOf(PAGE, "public.live_browse");
const PAGE_TURF = bodyOf(PAGE, "public.turf_events_now");
const HT = (x) => `not exists (select 1 from private.live_hidden h where h.kind = 'tournament' and h.code = ${x} and h.hidden)`;
const HM = (x) => `not exists (select 1 from private.live_hidden h where h.kind = 'match' and h.code = ${x} and h.hidden)`;
const swap = (text, pairs) => pairs.reduce((t, [a, b]) => { assert.equal(t.split(a).length - 1, 1, `once: ${a.slice(0, 60)}`); return t.replace(a, b); }, text);
const INNER = "                         and c.status = 'live' and c.updated_at > now() - interval '2 hours'\n";
eq(BROWSE, swap(PAGE_BROWSE, [
  ["(y.settings ->> 'listed') is not distinct from 'true') as ok", `(y.settings ->> 'listed') is distinct from 'false'\n                  and ${HT("y.code")}) as ok`],
  ["         and case when t.code is null then c.listed is true else t.ok end\n", `         -- Public unless its host chose Private (no choice recorded: public), and never one TapTurf took off its lists.\n         and case when t.code is null then c.listed is distinct from false else t.ok end\n         and ${HM("m.code")}\n`],
  ["      -- and is public (its own choice, or its tournament's when it is a tournament's match).\n", "      -- and is not private (its own choice, or its tournament's when it is a tournament's match).\n"],
  ["         and (t.settings ->> 'listed') is not distinct from 'true'\n", `         and (t.settings ->> 'listed') is distinct from 'false'\n         and ${HT("t.code")}\n`],
  ["      -- Every public tournament that is on and kept with an account, with its matches being scored right now.\n", "      -- Every tournament that is on, kept with an account and not private, with its matches being scored right now.\n"],
  [INNER, `${INNER}                         and ${HM("f.live_code")}\n`],
]), "live_browse: no choice reads as public (three places) and what TapTurf took off is left out (three places); nothing else differs");
eq(TURF, swap(PAGE_TURF, [
  ["         and (t.settings ->> 'listed') is distinct from 'false'\n", `         and (t.settings ->> 'listed') is distinct from 'false'\n         -- Not one TapTurf took off its lists (private.live_hidden, 20261206_live_takedown.sql).\n         and ${HT("t.code")}\n`],
  [INNER, `${INNER}                         -- Nor a match TapTurf took off its lists.\n                         and ${HM("f.live_code")}\n`],
]), "turf_events_now: two conditions added; nothing else differs");
const H = { old: /sql \(md5\n--     ([0-9a-f]{32})\) with two conditions added/.exec(NEW)?.[1], now: /this file its md5 is ([0-9a-f]{32})\./.exec(NEW)?.[1] };
eq(H, { old: md5(PAGE_TURF), now: md5(TURF) }, "the header's two md5s are the Live page file's body and the new one");
ok(code.includes(`if v_md5 not in ('${md5(PAGE_TURF)}', '${md5(TURF)}') then`), "and the guard takes those two bodies and no other");
const reads = (sql) => [...new Set([...noComments(sql).matchAll(/\b(?:from|join)\s+((?:public|private)\.\w+)/g)].map((m) => m[1]))].sort();
eq(reads(BROWSE), ["private.live_hidden", "private.live_link_starts", "private.live_listed", "private.tournament_fixtures", "private.tournament_teams", "private.tournaments", "public.live_matches"], "live_browse reads the six tables it did and the new one, none about people");
for (const w of ["Yes to all\n-- three", "with no choice recorded is public", "still opens by its link", "No table from before is altered", "Safe to run again"]) ok(NEW.includes(w), `the header says: ${w.replace(/\n-- */g, " ")}`);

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
eq([repoDef("public.turf_events_now")?.file, repoDef("public.live_browse")?.file], [PAGE_NAME, PAGE_NAME], "both reads were last made by the Live page's file");
eq([repoDef("public.admin_live_hide"), repoDef("public.admin_live_visibility")], [null, null], "the two admin functions are new");
// 20270130_live_finished.sql makes live_browse and turf_events_now again on purpose (live_finished.check.mjs checks it).
for (const later of FILES.filter((f) => f > NAME && f !== "20270130_live_finished.sql")) ok(!/function\s+public\.(live_browse|turf_events_now|admin_live_hide|admin_live_visibility)\s*\(/i.test(fs.readFileSync(`${M}/${later}`, "utf8")), `no later file makes them again (${later})`);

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
create table public.owner_switch (yes boolean not null);
insert into public.owner_switch values (false);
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
const OWNER_FN = `create or replace function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as $f$ select yes and p_firebase_token = 'owner' from public.owner_switch $f$;`;
await db.exec(OWNER_FN);
await db.exec(fs.readFileSync(`${M}/20261029_live_link_starts.sql`, "utf8"));
await db.exec(fs.readFileSync(`${M}/20261102_live_tournaments.sql`, "utf8"));
await db.exec(OWNER_FN);
await db.exec(`begin; ${fs.readFileSync(`${M}/20261128_turf_events.sql`, "utf8")}; commit;`);

// Refuses to run before the Live page's file is there, changing nothing.
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /live_takedown needs 20261203_live_page\.sql/, "before the Live page's file it refuses");
await db.exec("rollback");
eq(await one(`select to_regclass('private.live_hidden') as t, to_regprocedure('public.admin_live_hide(text, text, text, boolean)') as f`), { t: null, f: null }, "and leaves nothing behind");
await db.exec(`begin; ${PAGE}; commit;`);
passed++;

// ── Fixture: made-up turfs, people, tournaments and scorecards. ──
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const T = (n) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
const KINGS = T(1), GREEN = T(2);
for (const [id, name] of [[KINGS, "Kings Turf Arena"], [GREEN, "Greenfield Sports Hub"]]) await q(`insert into public.turfs (id, name, city, is_active) values ($1, $2, 'pune', true)`, [id, name]);
for (const [n, name] of [[1, "Asha Rao"], [2, "Ravi Kumar"]]) await q(`insert into public.users (id, name, phone, email) values ($1, $2, $3, $4)`, [U(n), name, `+91980000000${n}`, `p${n}@example.test`]);
const SECRET = (n) => String(n).padStart(2, "0").repeat(32);
const venueOf = (id, name) => ({ id, slug: null, name, area: "Baner, Pune" });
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
const turfNow = async () => (await one(`select public.turf_events_now($1) as r`, [LIVE])).r;
const at = async (turf) => (await turfNow()).find((x) => x.turf === turf)?.tournaments ?? [];
const browse = async () => (await one(`select public.live_browse($1) as r`, [LIVE])).r;
const liveCodes = async () => (await browse()).live.map((x) => x.code).sort();
const tourCodes = async () => (await browse()).tournaments.map((x) => x.code).sort();
const setListed = async (n, listed) => (await one(`select public.live_match_listed_set($1, $2, $3, $4) as r`, [LIVE, L(n), SECRET(n), listed])).r;
const cricket = (a, b) => ({ v: 1, id: "m1", createdAt: 1, setup: { teamA: a, teamB: b, title: "", venue: "", players: { a: [{ id: "p1", name: "Never Shown" }], b: [] } }, events: [] });
const scorecard = (n, match, status = "live") => q(`insert into public.live_matches (code, secret_hash, match, rev, status, ip_hash) values ($1, sha256(convert_to($2, 'UTF8')), $3::jsonb, 3, $4, 'aaaabbbbccccddddaaaabbbbccccdddd')`, [L(n), SECRET(n), JSON.stringify(match), status]);
const startedBy = (n, user) => q(`insert into private.live_link_starts (code, user_id, tool, method) values ($1, $2, 'cricket', 'google')`, [L(n), user]);
const link = (tour, fixture, n) => db.exec(`update private.tournament_fixtures set live_code = '${L(n)}' where code = '${C(tour)}' and id = ${fixture}`);

// Tournaments 1 (Asha, Kings) and 2 (Ravi, Greenfield): no choice recorded, each with an account. 3: Asha's, private.
eq(await create(1, league("Sunday Box League", venueOf(KINGS, "Kings Turf Arena"))), "ok", "1: a league at Kings, no choice");
eq(await create(2, league("Greenfield Cup", venueOf(GREEN, "Greenfield Sports Hub"))), "ok", "2: a league at Greenfield, no choice");
eq(await create(3, league("Friends Only Cup", venueOf(KINGS, "Kings Turf Arena"), { listed: false })), "ok", "3: a private league at Kings");
eq(await create(4, league("Nobody's Cup", venueOf(GREEN, "Greenfield Sports Hub"))), "ok", "4: a league made without signing in");
for (const [n, u] of [[1, 1], [2, 2], [3, 1]]) eq(await attach(n, U(u)), "ok", `${n} kept with an account`);
// Scorecards. 1: Asha's own, no choice. 2: a match of tournament 1. 3: Ravi's own, private. 4: no account. 5: Ravi's own, public, finished.
await scorecard(1, cricket("Old Boys", "Young Guns")); await startedBy(1, U(1));
await scorecard(2, cricket("Titans", "Strikers")); await startedBy(2, U(1)); await link(1, 1, 2);
await scorecard(3, cricket("Quiet A", "Quiet B")); await startedBy(3, U(2));
await scorecard(4, cricket("No Account A", "No Account B"));
await scorecard(5, cricket("Done A", "Done B"), "done"); await startedBy(5, U(2));
eq(await setListed(3, false), "ok", "scorecard 3 made private by its host");
eq(await setListed(5, true), "ok", "scorecard 5 made public by its host");

// With the Live page's file alone: only what chose Public is listed.
eq([await liveCodes(), (await browse()).results.map((x) => x.code), await tourCodes()], [[], [L(5)], []], "before this file: nothing without a choice of Public is on the Live page");
const turfBefore = await turfNow();
eq([(await at(KINGS)).map((x) => x.code), (await at(GREEN)).map((x) => x.code)], [[C(1)], [C(2)]], "before this file: the two that never chose are on their turfs' pages, the private one is not");

// The guard: a turf_events_now this file was not written against is refused, and nothing is made.
const REAL = (await one(`select pg_get_functiondef('public.turf_events_now(text)'::regprocedure) as d`)).d;
await db.exec(REAL.replace("limit 200", "limit 201"));
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /is not the body this file was written against/, "another body of turf_events_now: refused");
await db.exec("rollback");
eq((await one(`select to_regclass('private.live_hidden') as t`)).t, null, "and nothing was made");
await db.exec(`begin; ${fs.readFileSync(`${M}/20261128_turf_events.sql`, "utf8")}; commit;`);
await db.exec(`begin; ${PAGE}; commit;`);
eq(md5((await one(`select prosrc from pg_proc where proname = 'turf_events_now'`)).prosrc), H.old, "(the body loaded here is the one the header names, as md5(prosrc) gives it)");

const MINE = "('turf_events_now', 'live_browse', 'admin_live_hide', 'admin_live_visibility')";
const fns = () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h, p.prosecdef, p.proconfig, p.provolatile from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private') and p.proname not in ${MINE} order by 1`);
const columns = () => q(`select table_schema, table_name, column_name, data_type from information_schema.columns where table_schema in ('public', 'private') and table_name <> 'live_hidden' order by 1, 2, ordinal_position`);
const indexes = () => q(`select schemaname, tablename, indexname from pg_indexes where schemaname in ('public', 'private') and tablename <> 'live_hidden' order by 1, 2, 3`);
const rowsOf = () => one(`select (select md5(string_agg(code || rev::text || updated_at::text || status || coalesce(match::text, ''), ',' order by code)) from public.live_matches) as m, (select md5(string_agg(code || status || updated_at::text || settings::text, ',' order by code)) from private.tournaments) as t, (select md5(string_agg(code || listed::text || set_at::text, ',' order by code)) from private.live_listed) as c, (select count(*)::int from private.tournament_fixtures) as f`);
const before = { fns: await fns(), columns: await columns(), indexes: await indexes(), rows: await rowsOf() };
await db.exec(`begin; ${NEW}; commit;`);
await db.exec(`begin; ${NEW}; commit;`);
passed++; // applies, and applies again
eq({ fns: await fns(), columns: await columns(), indexes: await indexes(), rows: await rowsOf() }, before, "no other function, no column and no index of a table from before changed, and no row was touched");
eq(md5((await one(`select prosrc from pg_proc where proname = 'turf_events_now'`)).prosrc), H.now, "turf_events_now is now the body the header names");
eq(await turfNow(), turfBefore, "and with nothing taken off it answers exactly what it did");
eq(await one(`select relrowsecurity as rls, (select count(*)::int from pg_policies where schemaname = 'private' and tablename = 'live_hidden') as policies, has_table_privilege('anon', 'private.live_hidden', 'select') as anon, has_table_privilege('authenticated', 'private.live_hidden', 'select') as auth from pg_class where oid = 'private.live_hidden'::regclass`), { rls: true, policies: 0, anon: false, auth: false }, "the new table: row level security, no policy, nobody's to read");
const priv = async (fn, args) => Object.fromEntries(await Promise.all(["anon", "authenticated", "public"].map(async (role) => [role, (await one(`select has_function_privilege($1, 'public.${fn}(${args})', 'execute') as p`, [role])).p])));
for (const [fn, args] of FNS) eq(await priv(fn, args), { anon: true, authenticated: true, public: false }, `${fn}: anon and authenticated (the check inside is the gate), never public's default`);
const shape = async (fn) => one(`select prosecdef, proconfig, provolatile, prorettype::regtype::text as returns from pg_proc where proname = $1`, [fn]);
eq(await shape("admin_live_hide"), { prosecdef: true, proconfig: ['search_path=""'], provolatile: "v", returns: "text" }, "admin_live_hide: security definer, search_path empty, text");
eq(await shape("admin_live_visibility"), { prosecdef: true, proconfig: ['search_path=""'], provolatile: "s", returns: "record" }, "admin_live_visibility: security definer, search_path empty, stable");
eq(await shape("live_browse"), await shape("turf_events_now"), "live_browse as turf_events_now: security definer, search_path empty, stable, jsonb");
for (const k of [null, "", "wrong", ACCOUNT]) eq([(await one(`select public.live_browse($1) as r`, [k])).r, (await one(`select public.turf_events_now($1) as r`, [k])).r], [{ r: "unavailable" }, { r: "unavailable" }], `both reads still refuse without the live write key (${k})`);

// ── 2. What was started before the Live page is listed now; Private is not. ──
eq(await liveCodes(), [L(1), L(2)], "scorecards with no choice are live on the page: Asha's own, and the tournament's match; the private one and the one with no account are not");
eq((await browse()).results.map((x) => x.code), [L(5)], "the finished public one is a result, as before");
eq(await tourCodes(), [C(1), C(2)], "tournaments with no choice are listed; the private one and the one made without signing in are not");
eq((await browse()).live.find((x) => x.code === L(2)).tournament, C(1), "the match names its tournament");
eq(await setListed(1, false), "ok", "Asha makes her old match private");
eq(await liveCodes(), [L(2)], "and it leaves the page: Private is the host's, whenever it was started");
eq(await setListed(1, true), "ok", "public again");
eq(await change(2, "settings", { name: "Greenfield Cup", settings: settings(venueOf(GREEN, "Greenfield Sports Hub"), { listed: false }) }), "ok", "Ravi makes his old tournament private");
eq([await tourCodes(), (await at(GREEN)).length], [[C(1)], 0], "it leaves the Live page and its turf's page");
eq(await change(2, "settings", { name: "Greenfield Cup", settings: settings(venueOf(GREEN, "Greenfield Sports Hub")) }), "ok", "and with no choice again");
eq(await tourCodes(), [C(1), C(2)], "it is back");
const said = JSON.stringify(await browse());
for (const hidden of ["Never Shown", "aaaabbbb", U(1), U(2), "Asha", "Ravi", "google", SECRET(1)]) ok(!said.includes(hidden), `never in the answer: ${hidden.slice(0, 16)}`);

// ── 3. Only the site owner takes one off, or reads who is off. ──
const hide = async (token, kind, code, hidden) => (await one(`select public.admin_live_hide($1, $2, $3, $4) as r`, [token, kind, code, hidden])).r;
const vis = async (token = "owner") => q(`select kind, code, listed, hidden, hidden_at is not null as at from public.admin_live_visibility($1)`, [token]);
for (const [token, yes] of [[null, true], ["someone", true], ["owner", false]]) {
  await db.query(`update public.owner_switch set yes = $1`, [yes]);
  await assert.rejects(hide(token, "match", L(1), true), (e) => e.code === "42501", `taking off refused: token ${token}, owner ${yes}`);
  await assert.rejects(vis(token), (e) => e.code === "42501", "and so is the read");
  passed += 2;
}
eq((await one(`select count(*)::int as n from private.live_hidden`)).n, 0, "nothing was recorded by a refused call");
await db.exec(`update public.owner_switch set yes = true`);
for (const [kind, code, hidden, why] of [[null, L(1), true, "no kind"], ["game", L(1), true, "a kind that is not one"], ["match", null, true, "no code"], ["match", "NOPE", true, "a malformed code"], ["match", L(1), null, "no choice"]]) eq(await hide("owner", kind, code, hidden), "bad", `bad: ${why}`);
eq([await hide("owner", "match", L(77), true), await hide("owner", "tournament", C(77), true), await hide("owner", "tournament", L(1), true), await hide("owner", "match", C(1), true)], ["gone", "gone", "gone", "gone"], "gone: no such scorecard or tournament (a scorecard's code is not a tournament's)");
eq((await one(`select count(*)::int as n from private.live_hidden`)).n, 0, "none of those recorded anything");
eq(await vis(), [
  { kind: "match", code: L(1), listed: true, hidden: false, at: false },
  { kind: "match", code: L(3), listed: false, hidden: false, at: false },
  { kind: "match", code: L(5), listed: true, hidden: false, at: false },
  { kind: "tournament", code: C(3), listed: false, hidden: false, at: false },
], "the read: each one with a choice recorded, the host's choice, and nothing taken off yet (one that never chose has no row)");

// ── 4. A scorecard taken off: on no list, and still there by its link. ──
const cardRow = (n) => one(`select rev, updated_at::text as u, status, match::text as m from public.live_matches where code = $1`, [L(n)]);
const row1 = await cardRow(1);
eq(await hide("owner", "match", L(1), true), "ok", "the owner takes Asha's match off");
eq(await liveCodes(), [L(2)], "gone from the Live page on the very next read");
eq(await cardRow(1), row1, "the scorecard itself is as it was: it still opens by its link");
eq((await one(`select listed from private.live_listed where code = $1`, [L(1)])).listed, true, "and its host's choice still says public");
eq(await setListed(1, true), "ok", "the host choosing Public again");
eq(await liveCodes(), [L(2)], "does not put it back: taken off is TapTurf's");
ok((await vis()).some((r) => r.kind === "match" && r.code === L(1) && r.listed === true && r.hidden === true && r.at === true), "the read says it is off, and since when");
eq(await hide("owner", "match", L(1), true), "ok", "taking it off again is ok");
eq((await one(`select count(*)::int as n from private.live_hidden`)).n, 1, "and is still one row");
eq(await hide("owner", "match", L(1), false), "ok", "put back");
eq(await liveCodes(), [L(1), L(2)], "it is listed again");
ok((await vis()).some((r) => r.kind === "match" && r.code === L(1) && r.hidden === false && r.at === false), "and the read says so");
// A finished one.
eq(await hide("owner", "match", L(5), true), "ok", "a result taken off");
eq((await browse()).results, [], "is no longer under results");
eq(await hide("owner", "match", L(5), false), "ok", "put back");
// A tournament's match taken off on its own: not listed, and not linked from its tournament's card or its turf's page.
eq([(await browse()).tournaments.find((x) => x.code === C(1)).live.map((x) => x.code), (await at(KINGS))[0].live.map((x) => x.code)], [[L(2)], [L(2)]], "the tournament's card and its turf's page link the match being scored");
eq(await hide("owner", "match", L(2), true), "ok", "that match taken off");
eq([await liveCodes(), (await browse()).tournaments.find((x) => x.code === C(1)).live, (await at(KINGS))[0].live], [[L(1)], [], []], "not under live, and linked from neither; its tournament stays listed");
eq(await hide("owner", "match", L(2), false), "ok", "put back");

// ── 5. A tournament taken off: nowhere, its matches with it, and still there by its link. ──
const tourRow = (n) => one(`select status, updated_at::text as u, settings::text as s from private.tournaments where code = $1`, [C(n)]);
const t1 = await tourRow(1);
eq(await hide("owner", "tournament", C(1), true), "ok", "the owner takes Asha's league off");
eq([await tourCodes(), await liveCodes(), (await at(KINGS)).length], [[C(2)], [L(1)], 0], "gone from the Live page, its match with it, and from its turf's page");
eq(await tourRow(1), t1, "the tournament itself is as it was");
eq((await one(`select public.tournament_get($1, $2) as r`, [LIVE, C(1)])).r.name, "Sunday Box League", "and its own page still opens by its link");
eq(await change(1, "settings", { name: "Sunday Box League", settings: settings(venueOf(KINGS, "Kings Turf Arena"), { listed: true }) }), "ok", "its organiser choosing Public");
eq([await tourCodes(), (await at(KINGS)).length], [[C(2)], 0], "does not put it back");
ok((await vis()).some((r) => r.kind === "tournament" && r.code === C(1) && r.listed === true && r.hidden === true), "the read: public by its organiser, off by TapTurf");
eq(await hide("owner", "tournament", C(1), false), "ok", "put back");
eq([await tourCodes(), await liveCodes(), (await at(KINGS)).map((x) => x.code)], [[C(1), C(2)], [L(1), L(2)], [C(1)]], "listed again everywhere, with its match");
// The private one stays private whatever TapTurf's row says.
eq(await hide("owner", "tournament", C(3), false), "ok", "a row saying 'not off' for a private tournament");
eq([await tourCodes(), (await at(KINGS)).map((x) => x.code)], [[C(1), C(2)], [C(1)]], "lists nothing its organiser made private");

// ── 6. Reading writes nothing. ──
const counts = () => one(`select (select count(*)::int from private.live_hidden) as h, (select md5(string_agg(kind || code || hidden::text || set_at::text, ',' order by kind, code)) from private.live_hidden) as hh, (select count(*)::int from private.live_listed) as c`);
const c0 = await counts();
await browse(); await turfNow(); await vis();
eq(await counts(), c0, "the three reads changed no row");

// ── 7. The notice (20261207_live_public_notice.sql): one row per account whose match or tournament is listed though it never chose. ──
const NOTICE = fs.readFileSync(`${M}/20261207_live_public_notice.sql`, "utf8");
const ncode = noComments(NOTICE);
ok(!/drop|delete|truncate/i.test(NOTICE) && !NOTICE.includes(String.fromCharCode(92)) && !/[—–]/.test(NOTICE), "the notice: none of the destructive keywords, no backslash, no dash");
ok(/^set local lock_timeout = '5s';\n/.test(NOTICE), "starts with the lock timeout");
eq((ncode.match(/\binsert\s+into\s+(\S+)/gi) ?? []).map((x) => x.toLowerCase()), ["insert into public.notifications"], "one insert, into public.notifications");
ok(!/\bupdate\b|create or replace|create table|\bgrant\b|\brevoke\b|\balter\b/i.test(ncode), "it changes no row, function, table or grant");
ok(/where not exists \(select 1 from public\.notifications q\s+where q\.user_id = x\.user_id and q\.type = 'live_now_public'\)/.test(ncode), "and adds nothing where its own notice is already there");
eq((NOTICE.match(/'live_now_public'/g) ?? []).length, 2, "its type is said twice: the row and the check for it");
ok(!/email_|private\.email/.test(ncode), "it queues no email");
ok(/join public\.users u on u\.id = y\.user_id/.test(ncode), "only for an account that exists");
await db.exec(`create table public.notifications (id uuid not null default gen_random_uuid() primary key, user_id uuid references public.users(id), type text not null, title text not null, message text not null, metadata jsonb default '{}'::jsonb, is_read boolean default false, created_at timestamptz default now());`);
for (const [n, name] of [[3, "Kiran Shah"], [4, "Meera Iyer"]]) await q(`insert into public.users (id, name) values ($1, $2)`, [U(n), name]);
const notices = () => q(`select user_id, type, title, message, metadata, is_read from public.notifications order by user_id`);
const SAY_T = (name) => `${name} is now on TapTurf's Live page, where anyone can find it. To keep it to people with the link, pick Private under Manage, Settings on its page.`;
const SAY_M = (name) => `${name} is now on TapTurf's Live page, where anyone can find it. To keep it to people with the link, open it in the scorer on the phone that scored it, tap Share and pick Private.`;
// As it stands. Asha: tournament 1 (public by her choice now), tournament 3 (private), scorecard 1 (a choice recorded), scorecard 2 (her
// tournament's match). Ravi: tournament 2 (no choice), scorecards 3 (private) and 5 (public by choice).
// Kiran: scorecard 6, his own, never chose. Meera: scorecard 7, never chose, but TapTurf took it off.
await scorecard(6, { v: 1, kind: "board", sport: "football", setup: { teamA: "Red FC", teamB: "", title: "" }, events: [] }); await q(`insert into private.live_link_starts (code, user_id, tool, method) values ($1, $2, 'board', 'phone')`, [L(6), U(3)]);
await scorecard(7, cricket("Hidden A", "Hidden B")); await startedBy(7, U(4));
eq(await hide("owner", "match", L(7), true), "ok", "Meera's match taken off before the notice");
await db.exec(`begin; ${NOTICE}; commit;`);
eq(await notices(), [
  { user_id: U(2), type: "live_now_public", title: "Your tournament now shows on TapTurf's Live page", message: SAY_T("Greenfield Cup"), metadata: { kind: "tournament", code: C(2) }, is_read: false },
  { user_id: U(3), type: "live_now_public", title: "Your match now shows on TapTurf's Live page", message: SAY_M("Red FC vs Team B"), metadata: { kind: "match", code: L(6), tool: "board" }, is_read: false },
], "Ravi for his tournament that never chose, Kiran for his match (its tool with it); none for Asha, whose every one has a choice or goes by its tournament, none for Meera, whose match is off");
for (const n of await notices()) ok(n.title.length <= 120 && n.message.length <= 400 && !/[—–]/.test(n.title + n.message), "within the notification's lengths, and no dash");
const listedNow = new Set([...(await browse()).live.map((x) => x.code), ...(await browse()).results.map((x) => x.code), ...(await browse()).tournaments.map((x) => x.code)]);
ok((await notices()).every((n) => listedNow.has(n.metadata.code)), "each one named is on the Live page right now");
await db.exec(`begin; ${NOTICE}; commit;`);
eq((await notices()).length, 2, "run again: still two");
// Later, one of Asha's is listed with no choice: she is told once; a read notice is not sent again.
await db.exec(`update public.notifications set is_read = true where user_id = '${U(2)}'`);
await scorecard(8, cricket("New A", "New B"), "done"); await startedBy(8, U(1));
await db.exec(`begin; ${NOTICE}; commit;`);
eq((await notices()).map((n) => [n.user_id, n.metadata.code, n.is_read]), [[U(1), L(8), false], [U(2), C(2), true], [U(3), L(6), false]], "Asha gets hers (a finished match counts: it is under results); Ravi's read one is not sent again");
// Who is never told: a quiet scorecard, one with no score left, a quiet tournament, an account that is gone; a tournament comes first.
await db.exec(`update public.notifications set user_id = null where true`);
await db.exec(`update public.live_matches set updated_at = now() - interval '7 days 1 minute' where code = '${L(8)}'`);
await db.exec(`update public.live_matches set status = 'stopped', match = null where code = '${L(6)}'`);
await db.exec(`update private.tournaments set updated_at = now() - interval '40 days' where code = '${C(2)}'`);
await db.exec(`begin; ${NOTICE}; commit;`);
eq((await notices()).filter((n) => n.user_id).length, 0, "a match past its 7 days, a link turned off and a tournament gone quiet: nobody is told, as none is listed");
await db.exec(`update private.tournaments set updated_at = now() where code = '${C(2)}'`);
await scorecard(9, cricket("Ravi A", "Ravi B")); await startedBy(9, U(2));
await db.exec(`update private.live_link_starts set user_id = '${U(77)}' where code = '${L(8)}'`);
await db.exec(`update public.live_matches set updated_at = now() where code = '${L(8)}'`);
await db.exec(`begin; ${NOTICE}; commit;`);
eq((await notices()).filter((n) => n.user_id).map((n) => [n.user_id, n.metadata.kind, n.metadata.code]), [[U(2), "tournament", C(2)]], "Ravi has a match and a tournament listed: one notice, for the tournament; an account that does not exist gets none");

console.log(`live_takedown: ${passed} checks passed`);
