// Applies 20270105_tournament_times.sql (twice) to an in-memory Postgres (PGlite) on top of the real live
// scorecards, live tournaments, the turf page's read, the Live page's file and its take-down file
// (20261021_live_matches.sql, 20261029_live_link_starts.sql, 20261102_live_tournaments.sql,
// 20261128_turf_events.sql, 20261203_live_page.sql, 20261206_live_takedown.sql), all read from the repo's
// migrations, with stand-ins only for what those read, and checks the site owner's ask of 10 Dec 2026
// ("Can we add datetime to tournaments as well please?", "Created and updated times"): the file's own
// rules (none of the destructive keywords, no backslash, the guard first, one new function and nothing
// else, no earlier function made again), the guard, and the read itself: the live write key only; when a
// tournament was set up and last changed, in milliseconds, exactly its row's two times; only for a
// tournament the Live page lists (never one taken down, private, without an account or taken off the
// lists by TapTurf, and never a code that is no tournament); the first 40 codes only; nothing about who
// organises it; nothing written; public.live_browse answers what it did. Never touches a real database.
// Made-up people and turfs.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/tournament_times.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: tournament_times.check.mjs <supabase/migrations>");
const NAME = "20270105_tournament_times.sql";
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
eq([...code.matchAll(/create or replace function (\w+\.\w+)\(/gi)].map((m) => m[1]), ["public.tournament_times"], "one function, a new one");
ok(!/create\s+table|alter\s+table|create\s+(unique\s+)?index|create\s+(or\s+replace\s+)?trigger|create\s+policy|cron\.|insert\s+into|\bupdate\s+(public|private)\./i.test(code), "no table, column, index, trigger, policy, job or write");
eq([(code.match(/security definer/g) ?? []).length, (code.match(/set search_path = ''/g) ?? []).length, (code.match(/\n stable\n|\nstable\n/g) ?? []).length], [1, 1, 1], "security definer, an empty search_path, stable");
ok(code.includes("revoke all on function public.tournament_times(text, text[]) from public, anon, authenticated;"), "revoked before its grant");
ok(code.includes("grant execute on function public.tournament_times(text, text[]) to anon, authenticated;"), "granted (the key inside is the gate)");
eq((code.match(/\bgrant\b/g) ?? []).length, 1, "its one grant is on its own function");
const from = NEW.indexOf("as $$", NEW.indexOf("create or replace function public.tournament_times(")) + 5;
const BODY = NEW.slice(from, NEW.indexOf("$$;", from));
ok(/begin\n  if not private\.live_key_ok\(p_key\) then\n    return jsonb_build_object\('r', 'unavailable'\);\n  end if;/.test(BODY), "the key check comes first");
eq([...new Set([...noComments(BODY).matchAll(/\b(?:from|join)\s+((?:public|private)\.\w+)/g)].map((m) => m[1]))].sort(), ["private.live_hidden", "private.tournaments"], "it reads the tournaments and what was taken off the lists, nothing else");
ok(!/usernames|public\.users|secret|ip_hash|\bemail\b|\bphone\b/i.test(BODY), "nothing about who anyone is");
eq((BODY.match(/user_id/g) ?? []), ["user_id"], "the account is one condition, never answered");
const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql")).sort();
for (const f of FILES.filter((x) => x !== NAME)) ok(!/function\s+public\.tournament_times\s*\(/i.test(fs.readFileSync(`${M}/${f}`, "utf8")), `no other file makes it (${f})`);

// ── 1. The database before it: the real files, with stand-ins for what they read. ──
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
      last = { sql: rest.slice(0, end + d[1].length) + ";", file };
    }
  }
  return last;
};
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
insert into public.owner_switch values (true);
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
await db.exec(`begin; ${fs.readFileSync(`${M}/20261203_live_page.sql`, "utf8")}; commit;`);

// Refuses to run before the take-down file is there, changing nothing.
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /tournament_times needs 20261206_live_takedown\.sql first/, "before the take-down file it refuses");
await db.exec("rollback");
eq((await one(`select to_regprocedure('public.tournament_times(text, text[])') as f`)).f, null, "and leaves nothing behind");
await db.exec(`begin; ${fs.readFileSync(`${M}/20261206_live_takedown.sql`, "utf8")}; commit;`);
passed++;

// ── Fixture: made-up turfs, people and tournaments. ──
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const KINGS = "11111111-1111-4111-8111-000000000001";
await q(`insert into public.turfs (id, name, city, is_active) values ($1, 'Kings Turf Arena', 'pune', true)`, [KINGS]);
for (const [n, name] of [[1, "Asha Rao"], [2, "Ravi Kumar"]]) await q(`insert into public.users (id, name, phone, email) values ($1, $2, $3, $4)`, [U(n), name, `+91980000000${n}`, `p${n}@example.test`]);
const SECRET = (n) => String(n % 100).padStart(2, "0").repeat(32);
const settings = (o = {}) => ({ format: "league", legs: 1, matches: 0, playoffs: "none", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: { id: KINGS, slug: null, name: "Kings Turf Arena", area: "Baner, Pune" }, starts: null, ends: null, ...o });
const TEAMS = ["Titans", "Strikers", "Royals", "Kings"].map((name) => ({ name, short: null }));
const PAIRS = [[1, 2], [3, 4], [1, 3], [2, 4], [1, 4], [2, 3]];
const league = (name, o = {}) => ({ name, settings: settings(o), teams: TEAMS, fixtures: PAIRS.map(([home, away], i) => ({ id: i + 1, stage: "league", slot: null, round: Math.floor(i / 2) + 1, seq: i, home, away, day: null, time: null, result: null })) });
const C = (n) => `t${String(n).padStart(11, "0")}`;
let net = 0;
const create = async (n, data) => (await one(`select public.tournament_create($1, $2, $3, $4::jsonb, $5) as r`, [LIVE, C(n), SECRET(n), JSON.stringify(data), String(++net).padStart(32, "0")])).r.r;
const attach = async (n, user) => (await one(`select public.tournament_attach($1, $2, $3, $4) as r`, [ACCOUNT, C(n), SECRET(n), user])).r.r;
const browse = async () => (await one(`select public.live_browse($1) as r`, [LIVE])).r;

// 1: Asha's, public. 2: Ravi's, public. 3: Asha's, private. 4: made without signing in. 5: Asha's, taken down. 6: Ravi's, taken off the lists by TapTurf.
eq(await create(1, league("Sunday Box League")), "ok", "1 made");
eq(await create(2, league("Greenfield Cup")), "ok", "2 made");
eq(await create(3, league("Friends Only Cup", { listed: false })), "ok", "3 made, private");
eq(await create(4, league("Nobody's Cup")), "ok", "4 made without an account");
eq(await create(5, league("Called Off Cup")), "ok", "5 made");
eq(await create(6, league("Off The Lists Cup")), "ok", "6 made");
for (const [n, u] of [[1, 1], [2, 2], [3, 1], [5, 1], [6, 2]]) eq(await attach(n, U(u)), "ok", `${n} kept with an account`);
await db.exec(`update private.tournaments set status = 'removed' where code = '${C(5)}'`);
eq((await one(`select public.admin_live_hide('owner', 'tournament', $1, true) as r`, [C(6)])).r?.r ?? "ok", "ok", "6 taken off the lists by the site owner");
// Known times, counted back from today: the Live page lists a tournament changed in the last 14 of India's days, so
// fixed dates age out of its list (the December dates this check first had stopped being listed after 22 Dec 2026).
// 1 set up 22 days ago (.250 s) and changed 2 days ago; 2 set up over a year ago and changed 3 days ago (.999 s).
const DAY = 86400000;
const NOW_S = Math.floor(Date.now() / 1000) * 1000;
const T = {
  c1: new Date(NOW_S - 22 * DAY + 250).toISOString(),
  u1: new Date(NOW_S - 2 * DAY).toISOString(),
  c2: new Date(NOW_S - 391 * DAY).toISOString(),
  u2: new Date(NOW_S - 3 * DAY + 999).toISOString(),
};
await db.exec(`
update private.tournaments set created_at = '${T.c1}', updated_at = '${T.u1}' where code = '${C(1)}';
update private.tournaments set created_at = '${T.c2}', updated_at = '${T.u2}' where code = '${C(2)}';
`);
const before = JSON.stringify(await browse());
const rowsBefore = JSON.stringify(await q(`select code, status, rev, created_at, updated_at from private.tournaments order by code`));
eq((await browse()).tournaments.map((x) => x.code).sort(), [C(1), C(2)], "the Live page lists 1 and 2 only");

// ── 2. The file, twice. ──
await db.exec(`begin; ${NEW}; commit;`);
await db.exec(`begin; ${NEW}; commit;`);
passed++;
const times = async (key, codes) => (await one(`select public.tournament_times($1, $2::text[]) as r`, [key, codes])).r;
const ALL = [1, 2, 3, 4, 5, 6].map(C);

eq(await times("wrong-key", ALL), { r: "unavailable" }, "the wrong key learns nothing");
eq(await times(null, ALL), { r: "unavailable" }, "nor no key");
const got = await times(LIVE, ALL);
eq(got.r, "ok", "the live write key is answered");
eq(Object.keys(got.times).sort(), [C(1), C(2)], "only the two the Live page lists: never the private one, the one without an account, the one taken down or the one taken off the lists");
eq(got.times[C(1)], { created: Date.parse(T.c1), updated: Date.parse(T.u1) }, "1: exactly its row's two times, in milliseconds");
eq(got.times[C(2)], { created: Date.parse(T.c2), updated: Date.parse(T.u2) }, "2: and its own");
eq(Object.keys(got.times[C(1)]).sort(), ["created", "updated"], "two fields and no more");
ok(!/Asha|Ravi|example\.test|9800000|00000000-0000-4000/.test(JSON.stringify(got)), "nothing about who organises one");
eq(Object.keys(got.times).sort(), (await browse()).tournaments.map((x) => x.code).sort(), "exactly the tournaments public.live_browse lists");
eq(await times(LIVE, []), { r: "ok", times: {} }, "no codes: an empty answer");
eq(await times(LIVE, null), { r: "ok", times: {} }, "null codes: an empty answer");
eq(await times(LIVE, ["nope", "", C(99)]), { r: "ok", times: {} }, "codes that are no tournament: an empty answer");
eq(Object.keys((await times(LIVE, [C(1), C(1), C(1)])).times), [C(1)], "a code given three times is answered once");
// The first 40 codes only.
const filler = Array.from({ length: 40 }, (_, i) => `x${String(i).padStart(11, "0")}`);
eq(Object.keys((await times(LIVE, [...filler, C(1)])).times), [], "the 41st code is not read");
eq(Object.keys((await times(LIVE, [...filler.slice(0, 39), C(1)])).times), [C(1)], "the 40th is");
// It follows the tournament as it stands.
await db.exec(`update private.tournaments set settings = settings || '{"listed": false}'::jsonb where code = '${C(2)}'`);
eq(Object.keys((await times(LIVE, ALL)).times), [C(1)], "made private, 2 is gone from the answer");
await db.exec(`update private.tournaments set settings = settings - 'listed' where code = '${C(2)}'`);
eq(Object.keys((await times(LIVE, ALL)).times).sort(), [C(1), C(2)], "public again, it is back");
eq((await one(`select public.admin_live_hide('owner', 'tournament', $1, false) as r`, [C(6)])).r?.r ?? "ok", "ok", "6 put back by the site owner");
eq(Object.keys((await times(LIVE, ALL)).times).sort(), [C(1), C(2), C(6)], "put back on the lists, 6 is answered");
eq((await one(`select public.admin_live_hide('owner', 'tournament', $1, true) as r`, [C(6)])).r?.r ?? "ok", "ok", "and taken off again");

// ── 3. Nothing else moved. ──
eq(JSON.stringify(await browse()), before, "public.live_browse answers exactly what it did");
eq(JSON.stringify(await q(`select code, status, rev, created_at, updated_at from private.tournaments order by code`)), rowsBefore, "no tournament row was changed by the reads");
eq((await one(`select p.provolatile as v, p.prosecdef as d, p.proconfig as c from pg_proc p where p.oid = 'public.tournament_times(text, text[])'::regprocedure`)), { v: "s", d: true, c: ['search_path=""'] }, "stable, security definer, an empty search_path");
const grants = (await q(`select grantee from information_schema.routine_privileges where routine_schema = 'public' and routine_name = 'tournament_times' order by grantee`)).map((r) => r.grantee).filter((g) => g === "anon" || g === "authenticated" || g === "PUBLIC");
eq(grants, ["anon", "authenticated"], "anon and authenticated may call it, the public role may not");

console.log(`tournament_times.check: ${passed} checks passed`);
