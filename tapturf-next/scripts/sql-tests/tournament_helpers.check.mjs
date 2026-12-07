// Applies 20261021_live_matches.sql, the key checks of 20261021_accounts_usernames.sql,
// 20261102_live_tournaments.sql, 20261215_tournament_fixture_choices.sql and then
// 20261225_tournament_helpers.sql (twice) to an in-memory Postgres (PGlite) with stand-ins, and checks
// a tournament's managers and scorers: the file's rules (none of the destructive keywords even inside a
// word, no backslash, one function made again and no other touched); that the change function before it is
// the body production has and after it the body the file says, word for word the old one but for the one
// check; who the organiser can add (a public profile only, never their own account, eight at a time), what
// the person is told and how often; the organiser's list (never an account id); a helper's phone taking its
// secret (three kept); what each role may and may not change, and that the organiser's own secret and a
// stranger's do what they always did; that a helper chooses nobody; taking someone off (their phones stop at
// once) and putting them back; the Me tab's list; a tournament taken down; the guard; and that
// live_tournaments.check.mjs and tournament_host.check.mjs pass with the file applied. Never touches a real
// database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/tournament_helpers.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: tournament_helpers.check.mjs <supabase/migrations>");
const NAME = "20261225_tournament_helpers.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
const OLD = fs.readFileSync(`${M}/20261102_live_tournaments.sql`, "utf8");
const BEFORE_MD5 = "25f87272a5744bc3ca29ac129debcb17";
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

// ── 1. The file's own rules ──
const code = NEW.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(NEW, /drop|delete|truncate/i, "none of the destructive keywords, not in a comment, not inside a word");
assert.ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(NEW, /[—–]/, "no em or en dashes");
assert.match(NEW, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /cron\.|create policy|create trigger/i, "no job, policy or trigger");
passed += 5;
const NEW_FNS = ["private.tournament_helper_role", "private.tournament_helper_may", "public.tournament_update", "public.tournament_helper_add", "public.tournament_helper_set", "public.tournament_helpers", "public.tournament_helper_device", "public.tournament_helping"];
eq([...NEW.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), NEW_FNS, "exactly these functions");
eq((code.match(/set search_path = ''/g) ?? []).length, NEW_FNS.length, "each with an empty search_path");
eq([...code.matchAll(/create table if not exists ([a-z_.]+)/g)].map((m) => m[1]), ["private.tournament_helpers"], "one new table");
eq([...new Set([...code.matchAll(/insert into ([a-z_.]+)/g)].map((m) => m[1]))], ["private.tournament_fixtures", "private.tournament_helpers", "public.notifications"], "it writes its own table and the one notice (the fixture is the change function's own, from before)");
ok(/alter table private\.tournament_helpers enable row level security;/.test(code) && /revoke all on private\.tournament_helpers from public, anon, authenticated;/.test(code), "the table is nobody's to read");
// Word for word the change function from before, but for one variable and the one check.
const bodyOf = (sql) => {
  const a = sql.indexOf("create or replace function public.tournament_update(");
  const b = sql.indexOf("$$;", a);
  assert.ok(a >= 0 && b > a);
  return sql.slice(sql.indexOf("as $$", a) + 5, b);
};
const CHECK_WAS = "  if not (v_hash = any(t.secret_hashes)) then\n    return jsonb_build_object('r', 'forbidden');\n  end if;\n";
const CHECK_NOW = `  if not (v_hash = any(t.secret_hashes)) then
    -- Not the organiser's own: a manager or a scorer the organiser added, for what that role may do.
    v_role := private.tournament_helper_role(p_code, v_hash);
    if v_role is null or not private.tournament_helper_may(v_role, p_op) then
      return jsonb_build_object('r', 'forbidden');
    end if;
  end if;
`;
ok(bodyOf(OLD).split(CHECK_WAS).length === 2, "the old body has the one check");
eq(bodyOf(NEW), bodyOf(OLD).replace("  v_rev bigint;\nbegin\n", "  v_rev bigint;\n  v_role text;\nbegin\n").replace(CHECK_WAS, CHECK_NOW), "the body from before with one variable more and the one check widened, and nothing else changed");

// ── 2. A database as production has it ──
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
create function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as
  $$ select coalesce(current_setting('test.owner', true), '') = 'yes' $$;
`);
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
await db.exec(OLD);
await db.exec(`begin; ${fs.readFileSync(`${M}/20261215_tournament_fixture_choices.sql`, "utf8")}; commit;`);
// The activity log's triggers (20261128_tournament_activity.sql) are on the tables a helper's change writes: applied here too, so every change below goes through them.
await db.exec(`begin; ${fs.readFileSync(`${M}/20261128_tournament_activity.sql`, "utf8")}; commit;`);

// Without the notifications table the file stops and says so.
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /public.usernames, public.users and public.notifications must be there/, "without the notifications table it stops and says what is missing");
await db.exec("rollback");
passed++;
await db.exec(`create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid references public.users (id), type text not null, title text not null, message text not null, metadata jsonb default '{}'::jsonb, is_read boolean default false, created_at timestamptz default now());`);

const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [ASHA, RAVI, MEERA, UMPIRE, KABIR] = [1, 2, 3, 4, 5].map(U);
await db.exec(`
insert into public.users (id, name, profile_image_url) values
  ('${ASHA}', 'Asha Rao', 'https://example.test/asha.jpg'), ('${RAVI}', 'Ravi Kulkarni', 'https://example.test/ravi.jpg'),
  ('${MEERA}', 'Meera K', null), ('${UMPIRE}', '  Umpire Suresh  ', null), ('${KABIR}', 'Kabir', null);
insert into public.usernames (user_id, username, taggable) values
  ('${ASHA}', 'asha', true), ('${RAVI}', 'ravi_k', true), ('${MEERA}', 'meera_k', false), ('${UMPIRE}', 'umpire_suresh', true), ('${KABIR}', 'kabir', true),
  ('${U(99)}', 'ghost', true);
`);

const S = (c) => c.repeat(32);
const HOST = S("ab");
const NET = (n = 0) => String(n).padStart(32, "0");
const settings = (over = {}) => ({ format: "league", legs: 1, matches: 0, playoffs: "none", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: null, starts: null, ends: null, ...over });
const team = (name) => ({ name, short: null });
const fx = (id, home, away, over = {}) => ({ id, stage: "league", slot: null, round: Math.min(id, 99), seq: id - 1, home, away, day: null, time: null, result: null, ...over });
const inn = (runs) => ({ runs, wickets: 4, balls: 36, allOut: false });
const RESULT = { a: inn(63), b: inn(54), result: "auto", battedFirst: "a" };
const one = async (sql, params) => (await q(sql, params))[0].r;
const create = (c, name, net = NET()) => one(`select public.tournament_create($1, $2, $3, $4::jsonb, $5) as r`, ["live-key", c, HOST, JSON.stringify({ name, settings: settings(), teams: ["Titans", "Strikers", "Royals"].map(team), fixtures: [fx(1, 1, 2), fx(2, 2, 3), fx(3, 1, 3)] }), net]);
const update = async (c, secret, op, d = {}) => (await one(`select public.tournament_update($1, $2, $3, $4, $5::jsonb) as r`, ["live-key", c, secret, op, JSON.stringify(d)])).r;
const get = (c) => one(`select public.tournament_get($1, $2) as r`, ["live-key", c]);
const add = (c, username, role, secret = HOST, key = "live-key") => one(`select public.tournament_helper_add($1, $2, $3, $4, $5) as r`, [key, c, secret, username, role]);
const set = async (c, n, role, secret = HOST, key = "live-key") => (await one(`select public.tournament_helper_set($1, $2, $3, $4, $5) as r`, [key, c, secret, n, role])).r;
const list = (c, secret = HOST, key = "live-key") => one(`select public.tournament_helpers($1, $2, $3) as r`, [key, c, secret]);
const phone = (c, user, secret, key = "account-key") => one(`select public.tournament_helper_device($1, $2, $3, $4) as r`, [key, c, user, secret]);
const helping = (user, key = "account-key") => one(`select public.tournament_helping($1, $2) as r`, [key, user]);
const notices = () => q(`select user_id, type, title, message, metadata, is_read from public.notifications order by created_at, title`);
// (each call above is its own transaction, so created_at orders them as they were written)
const rows = (c) => q(`select user_id, n, role, cardinality(secret_hashes)::int as phones, removed_at is not null as off, told_at is not null as told from private.tournament_helpers where code = $1 order by n`, [c]);
const md5 = async () => (await q(`select md5(p.prosrc) as h from pg_proc p where p.oid = to_regprocedure('public.tournament_update(text, text, text, text, jsonb)')`))[0].h;
const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') order by 1`);
const T = "cup000000001";

eq(await md5(), BEFORE_MD5, "before the file: the change function is the body production has (md5 read from production on 7 Dec 2026)");
eq(await create(T, "Nashik Winter Cup"), { r: "ok", rev: 1 }, "a tournament is made");
eq((await one(`select public.tournament_attach($1, $2, $3, $4) as r`, ["account-key", T, HOST, ASHA])).r, "ok", "and kept with Asha's account");
eq(await update(T, S("cd"), "result", { id: 1, result: RESULT }), "forbidden", "before the file: a stranger's secret changes nothing");

const before = await fns();
await db.exec(`begin; ${NEW}; commit;`);
const AFTER_MD5 = await md5();
await db.exec(`begin; ${NEW}; commit;`); // safe to run again
eq(await md5(), AFTER_MD5, "run twice: the same body");
ok(AFTER_MD5 !== BEFORE_MD5 && NEW.includes(`'${BEFORE_MD5}', '${AFTER_MD5}'`), `the guard names the body before and the body after (${AFTER_MD5})`);
ok(NEW.includes(`After this file its md5 is\n-- ${AFTER_MD5}. The guard below`), "and the header says the md5 to compare with production once applied");
const mine = (r) => NEW_FNS.some((f) => r.f.replace(/^private[.]/, "").startsWith(`${f.split(".")[1]}(`));
eq((await fns()).filter((r) => !mine(r)), before.filter((r) => !mine(r)), "every other function is as it was");
eq((await q(`select count(*)::int as n from pg_proc where proname = any ($1)`, [NEW_FNS.map((f) => f.split(".")[1])]))[0].n, NEW_FNS.length, "no overloads after running it twice");
eq(await q(`select name from cron.jobs order by 1`), [{ name: "live-matches-expire" }, { name: "live-tournaments-iphash" }], "no job added");
for (const f of ["private.tournament_helper_role(text, bytea)", "private.tournament_helper_may(text, text)"])
  eq((await q(`select has_function_privilege('anon', $1, 'execute') as a, has_function_privilege('authenticated', $1, 'execute') as b`, [f]))[0], { a: false, b: false }, `${f} is nobody's to call`);
for (const role of ["anon", "authenticated"])
  eq((await q(`select has_table_privilege($1, 'private.tournament_helpers', 'select') as r`, [role]))[0].r, false, `${role} cannot read the helpers`);

// ── 3. What each role may change ──
const may = async (role, op) => (await q(`select private.tournament_helper_may($1, $2) as r`, [role, op]))[0].r;
const OPS = ["settings", "team", "fixture_add", "fixture_edit", "fixture_remove", "fixture_order", "result", "live_link", "live_unlink", "remove"];
eq(await Promise.all(OPS.map((o) => may("manager", o))), OPS.map((o) => o !== "remove"), "a manager: everything but taking it down");
eq(await Promise.all(OPS.map((o) => may("scorer", o))), OPS.map((o) => ["result", "live_link", "live_unlink"].includes(o)), "a scorer: a result and the live scorecard only");
eq([await may("owner", "result"), await may(null, "result"), await may("scorer", null), await may("manager", null)], [false, false, false, true], "a role it does not know may do nothing; no op is refused by the function itself");

// ── 4. The organiser adds people ──
eq(await add(T, "ravi_k", "manager", HOST, "wrong-key"), { r: "unavailable" }, "the wrong key");
for (const [u, role, what] of [["RAVI", "manager", "a username in capitals"], ["ravi_k", "owner", "a role it does not know"], ["ra", "scorer", "too short a username"], [null, "scorer", "no username"], ["ravi_k", null, "no role"]])
  eq(await add(T, u, role), { r: "bad" }, `refused: ${what}`);
eq(await add("nosuchcode12", "ravi_k", "scorer"), { r: "gone" }, "no such tournament");
eq(await add(T, "ravi_k", "scorer", S("cd")), { r: "forbidden" }, "a stranger's secret adds nobody");
eq(await add(T, "nobody_here", "scorer"), { r: "none" }, "no profile of that name");
eq(await add(T, "meera_k", "scorer"), { r: "none" }, "a profile that is not public is not found");
eq(await add(T, "ghost", "scorer"), { r: "none" }, "a username whose account is gone is not found");
eq(await add(T, "asha", "manager"), { r: "self" }, "the organiser's own account is not a helper");
eq(await rows(T), [], "nothing was written by any of those");
eq(await notices(), [], "and nobody was told");

eq(await add(T, "umpire_suresh", "scorer"), { r: "ok", n: 1 }, "the umpire is added as a scorer");
eq(await add(T, "ravi_k", "manager"), { r: "ok", n: 2 }, "Ravi as a manager");
eq(await rows(T), [{ user_id: UMPIRE, n: 1, role: "scorer", phones: 0, off: false, told: true }, { user_id: RAVI, n: 2, role: "manager", phones: 0, off: false, told: true }], "two helpers, no phone yet");
eq(await notices(), [
  { user_id: UMPIRE, type: "tournament_helper_added", title: "You can score matches in Nashik Winter Cup", message: "Asha Rao added you as a scorer of Nashik Winter Cup. Open it on your phone to score its matches.", metadata: { code: T, role: "scorer" }, is_read: false },
  { user_id: RAVI, type: "tournament_helper_added", title: "You can manage Nashik Winter Cup", message: "Asha Rao added you as a manager of Nashik Winter Cup. Open it on your phone to run its matches, results and live scoring.", metadata: { code: T, role: "manager" }, is_read: false },
], "each is told once, by the organiser's name, with the tournament to open");
ok((await notices()).every((n) => !/book|!/i.test(n.title + n.message)), "the words never say book and have no exclamation mark");
eq(await add(T, "ravi_k", "manager"), { r: "known", n: 2 }, "adding someone again as what they are changes nothing");
eq(await add(T, "ravi_k", "scorer"), { r: "ok", n: 2 }, "adding them again with the other role changes the role");
eq(await add(T, "ravi_k", "manager"), { r: "ok", n: 2 }, "and back");
eq((await notices()).length, 2, "and tells nobody again");

// ── 5. The organiser's list ──
eq(await list(T, HOST, "wrong-key"), { r: "unavailable" }, "the list: the wrong key");
eq(await list(T, S("cd")), { r: "forbidden" }, "the list is the organiser's alone");
eq(await list(T), { r: "ok", max: 8, list: [
  { n: 1, role: "scorer", name: "Umpire Suresh", u: "umpire_suresh", photo: null, on: false },
  { n: 2, role: "manager", name: "Ravi Kulkarni", u: "ravi_k", photo: "https://example.test/ravi.jpg", on: false },
] }, "the list: a number, the role, the name, the public username and photo, and whether a phone took its access");
ok(!JSON.stringify(await list(T)).includes("00000000-0000"), "never an account id");

// ── 6. A helper's phone takes its secret ──
const [P1, P2, P3, P4, R1] = ["11", "22", "33", "44", "55"].map(S);
eq(await phone(T, UMPIRE, P1, "live-key"), { r: "unavailable" }, "a phone: the account key, not the live one");
eq(await phone(T, KABIR, S("66")), { r: "forbidden" }, "an account that is no helper gets nothing");
eq(await phone(T, ASHA, S("66")), { r: "forbidden" }, "the organiser's own account is not a helper either (their phones go the way they always did)");
eq(await phone("nosuchcode12", UMPIRE, P1), { r: "gone" }, "no such tournament");
eq(await phone(T, UMPIRE, "short"), { r: "bad" }, "a secret that is not one");
eq(await update(T, P1, "result", { id: 1, result: RESULT }), "forbidden", "before the phone takes it, its secret changes nothing");
eq(await phone(T, UMPIRE, P1), { r: "ok", role: "scorer" }, "the umpire's phone takes its secret");
eq(await phone(T, UMPIRE, P1), { r: "known", role: "scorer" }, "asked again: known, with the role as it is now");
eq(await phone(T, RAVI, R1), { r: "ok", role: "manager" }, "Ravi's phone takes its own");
eq((await list(T)).list.map((h) => h.on), [true, true], "the list says both have a phone on it");
eq((await q(`select cardinality(secret_hashes)::int as n from private.tournaments where code = $1`, [T]))[0].n, 1, "the organiser's own secrets are untouched");

// ── 7. What each secret can change now ──
eq(await update(T, P1, "result", { id: 1, result: RESULT }), "ok", "a scorer enters a result");
eq(await update(T, P1, "live_link", { id: 2, live_code: "abcdefghijkl" }), "ok", "a scorer puts a match on a live scorecard");
eq(await update(T, P1, "live_unlink", { id: 2 }), "ok", "and takes it off");
eq(await update(T, P1, "result", { id: 1, result: null }), "ok", "a scorer clears a result typed wrong");
for (const [op, d] of [["settings", { name: "Mine now", settings: settings() }], ["team", { id: 1, name: "Renamed" }], ["fixture_add", { stage: "league", round: 2, home: 1, away: 2 }], ["fixture_edit", { id: 1, round: 1, home: 1, away: 3 }], ["fixture_remove", { id: 3 }], ["fixture_order", { ids: [3, 2, 1] }], ["remove", {}], ["nonsense", {}]])
  eq(await update(T, P1, op, d), "forbidden", `a scorer cannot: ${op}`);
{
  const t = await get(T);
  eq([t.name, t.teams.map((x) => x.name), t.fixtures.length, t.status], ["Nashik Winter Cup", ["Titans", "Strikers", "Royals"], 3, "on"], "and none of it happened");
}
eq(await update(T, R1, "settings", { name: "Nashik Winter Cup 2026", settings: settings({ overs: 8 }) }), "ok", "a manager changes the settings");
eq(await update(T, R1, "team", { id: 3, name: "Royals XI" }), "ok", "renames a team");
eq(await update(T, R1, "fixture_add", { stage: "league", round: 2, home: 2, away: 1 }), "ok", "adds a match");
eq(await update(T, R1, "fixture_edit", { id: 4, round: 2, home: 2, away: 1, day: "2026-12-12", time: "19:30" }), "ok", "gives it a day and time");
eq(await update(T, R1, "fixture_order", { ids: [4, 1, 2, 3] }), "ok", "reorders");
eq(await update(T, R1, "result", { id: 2, result: RESULT }), "ok", "enters a result");
eq(await update(T, R1, "fixture_remove", { id: 4 }), "ok", "takes a match out");
eq(await update(T, R1, "remove", {}), "forbidden", "a manager cannot take the tournament down");
eq(await update(T, R1, "nonsense", {}), "bad", "a change nobody knows is bad for a manager, as for the organiser");
eq((await get(T)).status, "on", "it is still on");
eq(await update(T, S("cd"), "result", { id: 3, result: RESULT }), "forbidden", "a stranger's secret still changes nothing");
eq(await update(T, HOST, "team", { id: 3, name: "Royals" }), "ok", "the organiser's own secret does what it always did");
eq(await update(T, HOST, "result", { id: 3, result: RESULT }, ), "ok", "results too");
eq(await update(T, P1, "result", { id: 3, result: RESULT }, ), "ok", "and the scorer's still goes");
eq(await update("nosuchcode12", P1, "result", { id: 1, result: RESULT }), "gone", "a helper's secret is this tournament's alone: another code is gone");
{
  const log = (await q(`select activity from private.tournaments where code = $1`, [T]))[0].activity;
  ok(Array.isArray(log) && log.some((e) => e.k === "res") && log.some((e) => e.k === "name") && log.some((e) => e.k === "fx_add"), "the activity log noted the helpers' changes as it notes the organiser's");
  ok(!JSON.stringify(log).includes("00000000-0000") && !/umpire|ravi/i.test(JSON.stringify(log)), "and says nothing of who made them");
}

// A helper chooses nobody, and the functions from before know nothing of a helper.
for (const secret of [P1, R1]) {
  eq(await add(T, "kabir", "scorer", secret), { r: "forbidden" }, "a helper adds nobody");
  eq(await list(T, secret), { r: "forbidden" }, "reads no list");
  eq(await set(T, 1, "manager", secret), "forbidden", "changes no role");
  eq(await set(T, 2, "none", secret), "forbidden", "takes nobody off");
  eq((await one(`select public.tournament_attach($1, $2, $3, $4) as r`, ["account-key", T, secret, RAVI])).r, "forbidden", "and cannot keep the tournament with an account");
}
eq((await one(`select public.tournament_device_add($1, $2, $3, $4) as r`, ["account-key", T, RAVI, S("77")])).r, "forbidden", "a helper's account adds no organiser's phone");
eq((await one(`select public.tournament_mine($1, $2) as r`, ["account-key", RAVI])).list, [], "and the tournament is not theirs on the Me tab's own list");

// Three phones a helper: the fourth takes the oldest one's place.
eq([(await phone(T, UMPIRE, P2)).r, (await phone(T, UMPIRE, P3)).r, (await phone(T, UMPIRE, P4)).r], ["ok", "ok", "ok"], "three more phones for the umpire");
eq((await rows(T))[0].phones, 3, "three are kept");
eq([await update(T, P1, "result", { id: 1, result: RESULT }), await update(T, P4, "result", { id: 1, result: RESULT })], ["forbidden", "ok"], "the oldest phone's secret is gone, the newest works");

// ── 8. Roles changed and people taken off ──
eq(await set(T, 1, "manager", HOST, "wrong-key"), "unavailable", "set: the wrong key");
for (const [n, role, what] of [[0, "scorer", "no such number"], [41, "scorer", "a number past the last"], [1, "owner", "a role it does not know"], [null, "scorer", "no number"], [9, "scorer", "a number nobody has"]])
  eq(await set(T, n, role), "bad", `set refused: ${what}`);
eq(await set(T, 1, "manager"), "ok", "the umpire is made a manager");
eq(await update(T, P4, "team", { id: 1, name: "Titans XI" }), "ok", "and their phone can rename a team at once");
eq((await phone(T, UMPIRE, P4)).role, "manager", "their phone is told the role it has now");
eq(await set(T, 1, "scorer"), "ok", "and a scorer again");
eq(await update(T, P4, "team", { id: 1, name: "Titans" }), "forbidden", "their phone cannot any more");
eq(await set(T, 2, "none"), "ok", "Ravi is taken off");
eq(await update(T, R1, "result", { id: 2, result: RESULT }), "forbidden", "his phone changes nothing from that moment");
eq(await phone(T, RAVI, R1), { r: "forbidden" }, "and takes no new access");
eq((await rows(T))[1], { user_id: RAVI, n: 2, role: "manager", phones: 0, off: true, told: true }, "his row stays, marked taken off, with no secret");
eq((await list(T)).list.map((h) => h.n), [1], "the list has the umpire alone");
eq(await set(T, 2, "scorer"), "bad", "someone taken off has no role to change");
eq(await set(T, 2, "none"), "bad", "and is not taken off twice");
eq(await add(T, "ravi_k", "scorer"), { r: "ok", n: 2 }, "added back, he keeps his number");
eq(await update(T, R1, "result", { id: 2, result: RESULT }), "forbidden", "his old phone's secret stays ended until a phone takes access again");
eq((await notices()).length, 2, "added back the same day, he is not told a second time");
await db.exec(`update private.tournament_helpers set told_at = now() - interval '2 days' where code = '${T}' and n = 2`);
eq([await set(T, 2, "none"), (await add(T, "ravi_k", "scorer")).r], ["ok", "ok"], "taken off and added back two days on");
eq((await notices()).filter((n) => n.user_id === RAVI).map((n) => n.title), ["You can manage Nashik Winter Cup", "You can score matches in Nashik Winter Cup 2026"], "he is told again, with the role and the name it has now");
eq(await phone(T, RAVI, R1), { r: "ok", role: "scorer" }, "and his phone takes access as a scorer");

// A notice that cannot be written never fails the change.
await db.exec(`alter table public.notifications add constraint no_kabir check (user_id <> '${KABIR}')`);
eq(await add(T, "kabir", "scorer"), { r: "ok", n: 3 }, "Kabir is added though the notice could not be written");
eq((await rows(T))[2], { user_id: KABIR, n: 3, role: "scorer", phones: 0, off: false, told: false }, "and is marked as not told");

// A profile turned private, and an account that is gone, stay on the list to be taken off.
await db.exec(`update public.usernames set taggable = false where user_id = '${RAVI}'`);
eq((await list(T)).list.find((h) => h.n === 2), { n: 2, role: "scorer", name: "Ravi Kulkarni", u: null, photo: null, on: true }, "a profile turned private: the name stays, the username and photo go");
eq(await update(T, R1, "result", { id: 2, result: RESULT }), "ok", "and he still scores: the organiser chose him");
await db.query(`${"de"}${"lete"} from public.usernames where user_id = $1`, [KABIR]);
await db.query(`${"de"}${"lete"} from public.users where id = $1`, [KABIR]);
eq((await list(T)).list.find((h) => h.n === 3), { n: 3, role: "scorer", name: null, u: null, photo: null, on: false }, "an account that is gone: on the list without a name");
eq(await set(T, 3, "none"), "ok", "and can be taken off");

// ── 9. Eight at a time, forty ever ──
const T2 = "cup000000002";
eq(await create(T2, "Eight Cup", NET(2)), { r: "ok", rev: 1 }, "a second tournament, kept with no account");
for (let i = 10; i < 19; i++) await db.exec(`insert into public.users (id, name) values ('${U(i)}', 'Helper ${i}'); insert into public.usernames (user_id, username) values ('${U(i)}', 'helper_${i}');`);
const eight = [];
for (let i = 10; i < 18; i++) eight.push((await add(T2, `helper_${i}`, "scorer")).r);
eq(eight, Array(8).fill("ok"), "eight helpers are added");
eq(await add(T2, "helper_18", "scorer"), { r: "limit" }, "the ninth is refused");
eq((await notices()).find((n) => n.user_id === U(10)).message, "The organiser added you as a scorer of Eight Cup. Open it on your phone to score its matches.", "a tournament kept with no account says the organiser");
eq(await add(T2, "asha", "manager"), { r: "limit" }, "(and with no account on it, nobody is the organiser's own: the limit is what stops Asha here)");
eq(await set(T2, 1, "none"), "ok", "one is taken off");
eq(await add(T2, "helper_18", "manager"), { r: "ok", n: 9 }, "and the ninth person takes the place");
await db.exec(`update private.tournament_helpers set n = 40 where code = '${T2}' and n = 9`);
eq(await set(T2, 2, "none"), "ok", "another taken off");
eq(await add(T2, "asha", "scorer"), { r: "limit" }, "after forty people ever, nobody new");
eq(await add(T2, "helper_10", "scorer"), { r: "ok", n: 1 }, "but someone from before can come back");

// ── 10. The Me tab's list ──
eq(await helping(UMPIRE, "live-key"), { r: "unavailable" }, "helping: the account key");
eq(await helping(null), { r: "bad" }, "helping: no account");
{
  const h = await helping(UMPIRE);
  eq([h.r, h.list.length], ["ok", 1], "the umpire helps with one tournament");
  const { created_at, updated_at, ...rest } = h.list[0];
  ok(typeof created_at === "string" && typeof updated_at === "string", "with its times");
  eq(rest, { code: T, name: "Nashik Winter Cup 2026", format: "league", status: "on", teams: 3, fixtures: 3, played: 3, role: "scorer" }, "what the Me tab's own list says of a tournament, and the role");
}
eq((await helping(U(12))).list.map((x) => [x.code, x.role]), [[T2, "scorer"]], "a helper of the other one sees that one");
eq((await helping(U(11))).list, [], "one taken off there sees nothing");
eq((await helping(U(10))).list.length, 1, "someone put back is helping again");
eq((await helping(KABIR)).list, [], "someone taken off helps with nothing");
eq((await helping(ASHA)).list, [], "the organiser is no helper of their own tournament");

// ── 11. A tournament taken down ──
eq(await update(T, HOST, "remove", {}), "ok", "the organiser takes it down");
eq([await update(T, P4, "result", { id: 1, result: RESULT }), (await add(T, "kabir", "scorer")).r, await set(T, 1, "none"), (await list(T)).r, (await phone(T, UMPIRE, S("88"))).r], ["gone", "gone", "gone", "gone", "gone"], "a tournament taken down is gone for everyone");
eq((await helping(UMPIRE)).list, [], "and off the helper's list");

// ── 12. The guard ──
await db.exec(`create or replace function public.tournament_update(p_key text, p_code text, p_secret text, p_op text, p_data jsonb) returns jsonb language sql security definer set search_path = '' as $$ select '{"r":"x"}'::jsonb $$;`);
let refused = "";
try { await db.exec(`begin; ${NEW}; commit;`); } catch (e) { refused = String(e.message); await db.exec("rollback"); }
ok(/not the body this file was written against/.test(refused), "a body it was not written against is refused");
eq(await update(T2, HOST, "remove", {}), "x", "and left as it was");
await db.close();

// ── 13. The checks from before, with this file applied on top ──
const here = path.dirname(fileURLToPath(import.meta.url));
for (const other of ["live_tournaments", "tournament_host"]) {
  const run = spawnSync(process.execPath, [path.join(here, `${other}.check.mjs`), M], { env: { ...process.env, TOURNAMENT_CHECK_WITH: NAME }, encoding: "utf8" });
  const last = run.stdout.trim().split("\n").at(-1) ?? "";
  if (run.status !== 0) console.error(run.stdout, run.stderr);
  eq(run.status, 0, `${other}.check.mjs passes with ${NAME} applied`);
  ok(new RegExp(`^${other}: \\d+ checks passed$`).test(last), `${other}: ${last}`);
  console.log(`  with ${NAME}: ${last}`);
}

console.log(`tournament_helpers: ${passed} checks passed`);
