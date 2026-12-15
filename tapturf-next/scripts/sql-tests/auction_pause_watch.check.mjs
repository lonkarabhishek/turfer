// Applies 20261216_auctions.sql and then 20270117_auction_pause_watch.sql (twice) to an in-memory Postgres (PGlite)
// with stand-ins for what they read (Supabase's roles, the key check, pg_cron as it is shaped, the notifications table
// and private.auction_alert as 20270106_auction_alerts.sql makes it), and checks the rule the site owner asked for on
// 15 Dec 2026: an auction paused with no change for 24 hours warns its organiser once; 24 hours after the warning, still
// untouched, it is marked finished (a player on the block back to the list, unsold) and the organiser is told; any
// change, or Keep paused, starts the clock again; one without an account, one running, one being set up, finished or
// taken down is never looked at; the desk's state read and Keep paused need the key and the desk's secret. Never
// touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auction_pause_watch.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: auction_pause_watch.check.mjs <supabase/migrations>");
const BASE = fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8");
const FILE = fs.readFileSync(`${M}/20270117_auction_pause_watch.sql`, "utf8");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CASES = JSON.parse(fs.readFileSync(path.join(HERE, "../../lib/auction/rules.cases.json"), "utf8"));
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive keywords");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(FILE, new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`), "no em or en dashes");
assert.match(FILE, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
passed += 4;
const FNS = ["private.auction_pause_hours", "private.auction_pause_watch_run", "public.auction_pause_state", "public.auction_pause_keep"];
eq([...FILE.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), FNS, "exactly these functions");
for (const f of fs.readdirSync(M).filter((x) => x.endsWith(".sql") && x < "20270117_auction_pause_watch.sql")) {
  const sql = fs.readFileSync(`${M}/${f}`, "utf8");
  for (const fn of FNS) assert.ok(!sql.includes(`function ${fn}(`), `${fn} is new (found in ${f})`);
}
passed++;

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(`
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
create table public.notifications (id bigserial primary key, user_id uuid not null, type text, title text, message text, metadata jsonb, is_read boolean, created_at timestamptz default now());
`);
await db.exec(BASE);
await db.exec(`create function private.auction_alert(p_user_id uuid, p_type text, p_code text, p_title text, p_message text) returns void language sql security definer set search_path = '' as
  $$ insert into public.notifications (user_id, type, title, message, metadata, is_read) values (p_user_id, p_type, left(p_title, 120), left(p_message, 300), jsonb_build_object('auction', p_code), false) $$;`);
const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname !~ '^auction_pause_' order by 1`);
const before = await fns();
await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`);
ok(true, "the file runs, and runs again");
eq(await fns(), before, "every function from before is as it was");
eq(await q(`select jobname, schedule, command, active from cron.job where jobname = 'auction-pause-watch'`), [{ jobname: "auction-pause-watch", schedule: "17 * * * *", command: "select private.auction_pause_watch_run()", active: true }], "one job, every hour, made once");
await db.exec(`update cron.job set active = false where jobname = 'auction-pause-watch'`);
await db.exec(`begin; ${FILE}; commit;`);
eq((await q(`select active from cron.job where jobname = 'auction-pause-watch'`))[0].active, false, "stopped by hand, it stays stopped when the file runs again");
eq((await q(`select has_function_privilege('anon', 'private.auction_pause_watch_run()', 'execute') as a`))[0].a, false, "nobody outside can run the job");

const S1 = "ab".repeat(32);
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const team = (name, over = {}) => ({ name, short: null, color: "#e11d48", owner: null, purse: null, ...over });
const data = () => ({ name: "Sunday League", settings: { ...CASES.settings }, teams: [team("Titans"), team("Strikers", { color: "#0ea5e9" })] });
const act = async (code, op, d = {}) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [code, S1, op, JSON.stringify(d)]))[0].r.r;
const row = async (code) => (await q(`select status, paused, lot_player, rev from private.auctions where code = $1`, [code]))[0];
const run = async () => (await q(`select private.auction_pause_watch_run() as r`))[0].r;
const age = (code, hours) => db.query(`update private.auctions set updated_at = updated_at - make_interval(hours => $2) where code = $1`, [code, hours]);
const ageWarn = (code, hours) => db.query(`update private.auction_pause_warnings set warned_at = warned_at - make_interval(hours => $2) where code = $1`, [code, hours]);
const told = async (who, type) => (await q(`select count(*)::int n from public.notifications where user_id = $1 and type = $2`, [who, type]))[0].n;
let made = 0;
const make = async (code, owner = true) => {
  made++;
  const r = (await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5) as r`, [code, S1, U(made), JSON.stringify(data()), String(made).padStart(32, "0")]))[0].r;
  assert.equal(r.r, "ok", `created ${code}`);
  // One from before sign-in was needed has no account.
  if (!owner) await db.query(`update private.auctions set user_id = null where code = $1`, [code]);
  assert.equal(await act(code, "players_add", { players: ["Imran", "Sachin", "Kedar"].map((name) => ({ name, role: null, set: null, base: null, stats: {}, username: null })) }), "ok");
  return U(made);
};
const C = (n) => `p${String(n).padStart(11, "0")}`;

// A paused auction: no change for 24 hours warns once; 24 hours later it is finished.
const A = C(1);
const ORG = await make(A);
eq(await act(A, "start"), "ok", "started");
eq(await act(A, "open", { player: 1 }), "ok", "Imran on the block");
eq(await act(A, "pause"), "ok", "paused with him on the block");
eq(await run(), { warned: 0, finished: 0 }, "just paused: nothing");
await age(A, 23);
eq(await run(), { warned: 0, finished: 0 }, "23 hours: nothing");
await age(A, 2);
eq(await run(), { warned: 1, finished: 0 }, "a day: warned");
eq(await told(ORG, "auction_pause_warning"), 1, "the organiser is told once");
eq(await run(), { warned: 0, finished: 0 }, "the next hour: not warned again");
const st = (await q(`select public.auction_pause_state('live-key', $1, $2) as r`, [A, S1]))[0].r;
eq([st.r, st.paused, st.warned, st.watched], ["ok", true, true, true], "the desk reads: paused, warned");
ok(Date.parse(st.finishAt) > Date.now() + 23 * 3600e3, "and when it would finish: about a day on");
await ageWarn(A, 23);
eq(await run(), { warned: 0, finished: 0 }, "23 hours after the warning: still waits");
await ageWarn(A, 2);
eq(await run(), { warned: 0, finished: 1 }, "a day after the warning: finished");
const r = await row(A);
eq([r.status, r.paused, r.lot_player], ["done", false, null], "done, not paused, nobody on the block");
eq((await q(`select status from private.auction_players where code = $1 and id = 1`, [A]))[0].status, "upcoming", "Imran is back on the list, not sold");
eq((await q(`select k, who from private.auction_events where code = $1 order by id desc limit 1`, [A]))[0], { k: "finish", who: "timer" }, "the finish is noted, by the clock");
eq(await told(ORG, "auction_auto_finished"), 1, "the organiser is told it was marked finished");
eq(await act(A, "again"), "ok", "the desk's Run it again opens it again");

// Keep paused, and any change, start the clock again.
const B = C(2);
const ORG_B = await make(B);
eq(await act(B, "start"), "ok", "B started");
eq(await act(B, "pause"), "ok", "B paused");
await age(B, 25);
eq((await run()).warned, 1, "B warned");
eq((await q(`select public.auction_pause_keep('live-key', $1, $2) as r`, [B, "cd".repeat(32)]))[0].r.r, "forbidden", "Keep paused needs the desk's secret");
eq((await q(`select public.auction_pause_keep('wrong', $1, $2) as r`, [B, S1]))[0].r.r, "unavailable", "and the key");
eq((await q(`select public.auction_pause_keep('live-key', $1, $2) as r`, [B, S1]))[0].r.r, "ok", "Keep paused");
await ageWarn(B, 30);
eq(await run(), { warned: 0, finished: 0 }, "after Keep paused, the old warning no longer stands");
eq((await row(B)).status, "live", "B is still live and paused");
eq((await q(`select public.auction_pause_state('live-key', $1, $2) as r`, [B, S1]))[0].r.warned, false, "the desk reads: not warned");
await age(B, 25);
eq((await run()).warned, 1, "a day after Keep paused: warned again");
eq(await told(ORG_B, "auction_pause_warning"), 2, "twice in all");
eq(await act(B, "resume"), "ok", "resumed");
eq((await q(`select public.auction_pause_keep('live-key', $1, $2) as r`, [B, S1]))[0].r.r, "bad", "Keep paused on a running auction is refused");
eq((await q(`select public.auction_pause_state('live-key', $1, $2) as r`, [B, S1]))[0].r.paused, false, "running: not paused");

// Never looked at: no account, running, being set up.
const N = C(3);
await make(N, false);
eq(await act(N, "start"), "ok", "no account, started");
eq(await act(N, "pause"), "ok", "and paused");
await age(N, 100);
const RUN = C(4);
await make(RUN);
eq(await act(RUN, "start"), "ok", "running");
await age(RUN, 100);
const SET = C(5);
await make(SET);
await age(SET, 100);
eq(await run(), { warned: 0, finished: 0 }, "none of them is warned or finished");
eq([(await row(N)).status, (await row(RUN)).status, (await row(SET)).status], ["live", "live", "setup"], "all as they were");

console.log(`auction_pause_watch.check: ${passed} checks passed`);
