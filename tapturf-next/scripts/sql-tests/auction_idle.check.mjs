// Applies 20261216_auctions.sql and then 20270102_auction_idle.sql (twice) to an in-memory Postgres (PGlite)
// with stand-ins for what they read (Supabase's roles, the key check, pg_cron as it is shaped), and checks the
// rule the site owner asked for on 9 Dec 2026: a live auction with no change for an hour is paused by itself,
// exactly as its organiser's own Pause would leave it, and Resume carries on; one the organiser paused, one
// being set up, a finished one and a taken down one are never looked at; nothing is ended or taken away; and
// the file's own rules (additive, one job made once, nothing from before changed). Never touches a real
// database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auction_idle.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: auction_idle.check.mjs <supabase/migrations>");
const BASE = fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8");
const NAME = "20270102_auction_idle.sql";
const FILE = fs.readFileSync(`${M}/${NAME}`, "utf8");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CASES = JSON.parse(fs.readFileSync(path.join(HERE, "../../lib/auction/rules.cases.json"), "utf8"));
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

// ── The file's own rules ──
const code = FILE.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive keywords, not in a comment, not inside a word");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(FILE, new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`), "no em or en dashes");
assert.match(code.trimStart(), /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /create table|alter table|create policy|create (?:or replace )?trigger|create index|grant /i, "no table, policy, trigger, index or grant");
assert.doesNotMatch(code, /cron\.(alter_job|unschedule)\(|update cron|insert into cron/i, "no job from before is touched");
passed += 6;
const FNS = ["private.auction_idle_minutes", "private.auction_idle_pause"];
eq([...FILE.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), FNS, "exactly these functions");
eq((code.match(/set search_path = ''/g) ?? []).length, FNS.length, "each with an empty search_path");
eq([...code.matchAll(/cron\.schedule\('([a-z-]+)'/g)].map((m) => m[1]), ["auction-idle-pause"], "one job is made, and no other is named");
// Both functions are new: neither is in an earlier file.
for (const f of fs.readdirSync(M).filter((x) => x.endsWith(".sql") && x < NAME)) {
  const sql = fs.readFileSync(`${M}/${f}`, "utf8");
  for (const fn of FNS) assert.ok(!sql.includes(`function ${fn}(`), `${fn} is new (found in ${f})`);
}
passed++;
// The pause it makes is the organiser's own, line for line.
{
  const act = BASE.slice(BASE.indexOf("    when 'pause' then"), BASE.indexOf("    when 'resume' then"));
  const set = (sql) => {
    const a = sql.indexOf("set paused = true, next_at = null,");
    return sql.slice(a, sql.indexOf("where code =", a)).replace(/\s+/g, " ").trim();
  };
  ok(set(act).length > 100 && set(act) === set(code), "the same columns set to the same values as auction_act's pause");
}

const PRELUDE = `
create role anon; create role authenticated;
create schema private;
create table private.app_secrets (name text primary key, value text not null);
insert into private.app_secrets values ('live_write', 'live-key');
create function private.live_key_ok(p_key text) returns boolean language sql stable security definer set search_path = '' as
  $$ select p_key is not null and p_key = (select s.value from private.app_secrets s where s.name = 'live_write') $$;
create schema cron;
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text not null, command text not null, active boolean not null default true);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as
  $$ insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
     on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command, active = true returning jobid $$;
insert into cron.job (jobname, schedule, command) values ('someone-elses-job', '* * * * *', 'select 1');
`;

// ── The guard ──
{
  const db = new PGlite();
  await db.exec(PRELUDE);
  await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /auction_idle needs 20261216_auctions\.sql first/, "without the auctions it stops");
  await db.exec("rollback");
  eq((await db.query(`select count(*)::int as n from cron.job where jobname = 'auction-idle-pause'`)).rows[0].n, 0, "and makes no job");
  passed++;
  await db.close();
}

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(PRELUDE);
await db.exec(BASE);
const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname !~ '^auction_idle_' order by 1`);
const before = await fns();
const jobsBefore = await q(`select jobname, schedule, command, active from cron.job order by jobid`);
await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`);
ok(true, "the file runs, and runs again");
eq(await fns(), before, "every function from before is as it was");
eq(await q(`select jobname, schedule, command, active from cron.job order by jobid`), [...jobsBefore, { jobname: "auction-idle-pause", schedule: "*/10 * * * *", command: "select private.auction_idle_pause()", active: true }], "one job every 10 minutes, made once, the others as they were");
await db.exec(`update cron.job set active = false where jobname = 'auction-idle-pause'`);
await db.exec(`begin; ${FILE}; commit;`);
eq((await q(`select active from cron.job where jobname = 'auction-idle-pause'`))[0].active, false, "a job stopped by hand stays stopped when the file runs again");
eq((await q(`select has_function_privilege('anon', 'private.auction_idle_pause()', 'execute') as a, has_function_privilege('authenticated', 'private.auction_idle_pause()', 'execute') as b`))[0], { a: false, b: false }, "nobody outside can run it");
eq((await q(`select private.auction_idle_minutes() as m`))[0].m, 60, "an hour");

// ── Helpers ──
const S1 = "ab".repeat(32);
const NET = (n = 0) => String(n).padStart(32, "0");
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const team = (name, over = {}) => ({ name, short: null, color: "#e11d48", owner: null, purse: null, ...over });
const data = (over = {}) => ({ name: "Sunday Premier League", settings: { ...CASES.settings }, teams: [team("Titans"), team("Strikers", { color: "#0ea5e9" }), team("Royals")], ...over });
const player = (name) => ({ name, role: null, set: null, base: null, stats: {}, username: null });
const act = async (code, op, d = {}) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [code, S1, op, JSON.stringify(d)]))[0].r.r;
const get = async (code) => (await q(`select public.auction_get('live-key', $1) as r`, [code]))[0].r;
const row = async (code) => (await q(`select status, paused, rev, writes, lot_no, lot_player, lot_bid, lot_team, lot_ends_at, lot_left_ms, next_at, updated_at from private.auctions where code = $1`, [code]))[0];
const events = async (code) => q(`select k, who, lot, player from private.auction_events where code = $1 order by id`, [code]);
const run = async () => (await q(`select private.auction_idle_pause() as n`))[0].n;
/** Moves an auction's last change back in time: what "nobody touched it for N minutes" is. */
const idle = async (code, minutes) => db.query(`update private.auctions set updated_at = now() - make_interval(mins => $2) where code = $1`, [code, minutes]);
let made = 0;
/** A new auction with six players, each from another account and network (the create limits are not what is checked here). */
const make = async (code) => {
  made++;
  const r = (await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5) as r`, [code, S1, U(made), JSON.stringify(data()), NET(made)]))[0].r;
  assert.equal(r.r, "ok", `created ${code}`);
  assert.equal(await act(code, "players_add", { players: ["Imran", "Sachin", "Kedar", "Ajay", "Vivek", "Nikhil"].map(player) }), "ok");
};
const C = (n) => `a${String(n).padStart(11, "0")}`;

// ── Who is paused, and who is never looked at ──
const [LIVE, FRESH, PAUSED, SETUP, DONE, GONE, LOT, EDGE] = [1, 2, 3, 4, 5, 6, 7, 8].map(C);
for (const c of [LIVE, FRESH, PAUSED, SETUP, DONE, GONE, LOT, EDGE]) await make(c);
for (const c of [LIVE, FRESH, PAUSED, DONE, GONE, LOT, EDGE]) assert.equal(await act(c, "start"), "ok", `started ${c}`);
assert.equal(await act(PAUSED, "pause"), "ok");
assert.equal(await act(DONE, "finish"), "ok");
assert.equal(await act(GONE, "remove"), "ok");
assert.equal(await act(LOT, "open", { player: 1 }), "ok");

eq(await run(), 0, "nothing is idle yet: nothing is paused");
await idle(LIVE, 61);
await idle(FRESH, 59);
await idle(PAUSED, 600);
await idle(SETUP, 600);
await idle(DONE, 600);
await idle(GONE, 600);
await idle(LOT, 90);
// Its clock ran out long ago, as it has for any lot nobody touched for an hour.
await db.query(`update private.auctions set lot_ends_at = now() - interval '89 minutes' where code = $1`, [LOT]);
await idle(EDGE, 60 * 24 * 3);
const was = {};
for (const c of [FRESH, PAUSED, SETUP, DONE, GONE]) was[c] = { row: await row(c), events: await events(c) };
const liveBefore = await row(LIVE);
const lotBefore = await row(LOT);

eq(await run(), 3, "the three live auctions idle for over an hour are paused");
for (const c of [FRESH, PAUSED, SETUP, DONE, GONE]) {
  eq(await row(c), was[c].row, `${c}: its row is exactly as it was`);
  eq(await events(c), was[c].events, `${c}: and so is its trail`);
}
eq((await row(FRESH)).paused, false, "59 minutes is not an hour");
eq((await row(PAUSED)).paused, true, "one the organiser paused stays paused, untouched");
eq([(await row(SETUP)).status, (await row(DONE)).status, (await row(GONE)).status], ["setup", "done", "removed"], "setting up, finished and taken down are as they were");

// ── The pause is the organiser's pause ──
{
  const r = await row(LIVE);
  eq([r.status, r.paused, r.next_at, r.lot_ends_at, r.lot_left_ms, r.lot_player], ["live", true, null, null, null, null], "still live, paused, no timer waiting, no lot");
  eq([Number(r.rev), r.writes], [Number(liveBefore.rev) + 1, liveBefore.writes + 1], "one change: every page learns");
  ok(new Date(r.updated_at) > new Date(liveBefore.updated_at), "its last change is now");
  const e = await events(LIVE);
  eq(e[e.length - 1], { k: "pause", who: "timer", lot: null, player: null }, "noted on the trail as a pause by the timer");
  const v = await get(LIVE);
  ok(v.status === "live" && v.paused === true, "followers read it as paused");
}
{
  const r = await row(LOT);
  eq([r.status, r.paused, r.next_at, r.lot_ends_at], ["live", true, null, null], "an auction with a lot on the block is paused the same way");
  eq([r.lot_no, r.lot_player, r.lot_bid, r.lot_team], [lotBefore.lot_no, lotBefore.lot_player, lotBefore.lot_bid, lotBefore.lot_team], "the lot stays on the block as it stood");
  eq(r.lot_left_ms, 0, "its clock had run out: nothing left");
  const e = await events(LOT);
  eq(e[e.length - 1], { k: "pause", who: "timer", lot: lotBefore.lot_no, player: lotBefore.lot_player }, "the pause names the lot");
}
eq(await run(), 0, "a second run pauses nothing: they are paused now");

// ── Nothing is lost: Resume carries on ──
eq(await act(LIVE, "resume"), "ok", "the organiser resumes");
eq((await row(LIVE)).paused, false, "and it runs again");
eq(await act(LIVE, "open", { player: 1 }), "ok", "a player comes up as before");
eq(await act(LOT, "resume"), "ok", "the one with a lot resumes too");
{
  const v = await get(LOT);
  ok(!v.paused && v.lot && v.lot.player === lotBefore.lot_player && v.lot.endsAt - v.now >= 2000 && v.lot.endsAt - v.now <= 3500, "its lot is still there, with the few seconds a resumed clock always gets");
}
eq(await run(), 0, "an auction just resumed is not idle");
eq((await q(`select count(*)::int as n from private.auctions`))[0].n, 8, "every auction is still there");
eq((await q(`select count(*)::int as n from private.auction_players`))[0].n, 48, "and every player");

// ── A lot whose clock is still running keeps what it had left ──
{
  const X = C(9);
  await make(X);
  assert.equal(await act(X, "start"), "ok");
  assert.equal(await act(X, "open", { player: 1 }), "ok");
  // Only the last change is moved back; the lot's end stays ahead, as after a long extension.
  await db.query(`update private.auctions set updated_at = now() - interval '2 hours', lot_ends_at = now() + interval '40 seconds' where code = $1`, [X]);
  eq(await run(), 1, "paused");
  const r = await row(X);
  ok(r.paused && r.lot_ends_at === null && r.lot_left_ms > 38_000 && r.lot_left_ms <= 40_000, "the clock stops with what it had left");
}

// ── Many at once: 200 a run, the longest idle first ──
{
  await db.exec(`
    insert into private.auctions (code, secret_hashes, name, settings, status, updated_at)
    select 'b' || lpad(g::text, 11, '0'), secret_hashes, name, settings, 'live', now() - make_interval(mins => 100 + g)
      from private.auctions, generate_series(1, 230) g where code = '${C(1)}'`);
  eq(await run(), 200, "200 in one run");
  eq((await q(`select count(*)::int as n from private.auctions where code like 'b%' and not paused and updated_at < now() - interval '1 hour'`))[0].n, 30, "the 30 idle for the shortest time wait for the next run");
  eq((await q(`select min(substr(code, 2)::int) as g from private.auctions where code like 'b%' and paused`))[0].g, 31, "the longest idle went first");
  eq(await run(), 30, "and the next run takes them");
  eq(await run(), 0, "then none are left");
}

console.log(`auction_idle.check: ${passed} checks passed`);
await db.close();
