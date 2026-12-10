// Applies 20270106_live_stop_mine.sql (twice) to an in-memory Postgres (PGlite) on top of the real live
// scorecards and who started a link (20261021_live_matches.sql, 20261029_live_link_starts.sql), read from
// the repo's migrations, with stand-ins only for what those read, and checks the site owner's ask of
// 10 Dec 2026 (a scorecard's organiser can take it off TapTurf from the scorecard itself): the file's own
// rules (none of the destructive keywords, no backslash, the guard first, one new function and nothing
// else); the guard; the account key only; only the account that started a link is told it is theirs and
// can stop it, and anyone else changes nothing; asking changes nothing; stopping does to the row exactly
// what public.live_match_stop does with the link's secret; the scorer's next send is answered gone; a
// second stop finds nothing to stop; nothing about who anyone is comes back. Never touches a real
// database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/live_stop_mine.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: live_stop_mine.check.mjs <supabase/migrations>");
const NAME = "20270106_live_stop_mine.sql";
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
eq([...code.matchAll(/create or replace function (\w+\.\w+)\(/gi)].map((m) => m[1]), ["public.live_match_stop_mine"], "one function, a new one");
ok(!/create\s+table|alter\s+table|create\s+(unique\s+)?index|create\s+(or\s+replace\s+)?trigger|create\s+policy|cron\.|insert\s+into/i.test(code), "no table, column, index, trigger, policy, job or new row");
eq([(code.match(/security definer/g) ?? []).length, (code.match(/set search_path = ''/g) ?? []).length], [1, 1], "security definer, an empty search_path");
const SIG = "public.live_match_stop_mine(text, text, uuid, boolean)";
ok(code.includes(`revoke all on function ${SIG} from public, anon, authenticated;`), "revoked before its grant");
ok(code.includes(`grant execute on function ${SIG} to anon, authenticated;`), "granted (the key inside is the gate)");
eq((code.match(/\bgrant\b/g) ?? []).length, 1, "its one grant is on its own function");
const from = NEW.indexOf("as $$", NEW.indexOf("create or replace function public.live_match_stop_mine(")) + 5;
const BODY = NEW.slice(from, NEW.indexOf("$$;", from));
ok(/begin\n  if not private\.account_key_ok\(p_key\) then\n    return jsonb_build_object\('r', 'unavailable'\);\n  end if;/.test(BODY), "the key check comes first");
eq((noComments(BODY).match(/\bupdate\s+\S+/gi) ?? []), ["update public.live_matches"], "its one write is the scorecard's own row");
ok(BODY.indexOf("private.live_link_starts s where s.code = p_code and s.user_id = p_user_id") < BODY.indexOf("update public.live_matches"), "whose link it is is settled before anything is written");
ok(!/usernames|public\.users|secret|ip_hash|\bemail\b|\bphone\b/i.test(BODY), "nothing about who anyone is, and no secret is read");
const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql")).sort();
for (const f of FILES.filter((x) => x !== NAME)) ok(!/function\s+public\.live_match_stop_mine\s*\(/i.test(fs.readFileSync(`${M}/${f}`, "utf8")), `no other file makes it (${f})`);
// The stop itself is the one public.live_match_stop makes.
const STOP_SET = "set match = null, status = 'stopped', rev = m.rev + 1, updated_at = now()";
ok(fs.readFileSync(`${M}/20261021_live_matches.sql`, "utf8").includes(STOP_SET) && BODY.includes(STOP_SET), "the same change as public.live_match_stop");

// ── 1. The database before it. ──
const repoDef = (fn) => {
  const [s, f] = fn.split(".");
  let last = null;
  for (const file of FILES) {
    if (file >= NAME) continue;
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

// Refuses to run before who started a link is kept, changing nothing.
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /live_stop_mine needs 20261029_live_link_starts\.sql first/, "before the starts table it refuses");
await db.exec("rollback");
eq((await one(`select to_regprocedure('${SIG}') as f`)).f, null, "and leaves nothing behind");
await db.exec(`create or replace function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as $f$ select false $f$;`);
await db.exec(fs.readFileSync(`${M}/20261029_live_link_starts.sql`, "utf8"));
passed++;

// ── Fixture: made-up people and scorecards. ──
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const L = (n) => `l${String(n).padStart(11, "0")}`;
const SECRET = (n) => String(n).padStart(2, "0").repeat(32);
for (const [n, name] of [[1, "Asha Rao"], [2, "Ravi Kumar"]]) await q(`insert into public.users (id, name, phone, email) values ($1, $2, $3, $4)`, [U(n), name, `+91980000000${n}`, `p${n}@example.test`]);
const MATCH = { v: 1, id: "m1", createdAt: 1, setup: { teamA: "Titans", teamB: "Kings", title: "", venue: "", players: { a: [{ id: "p1", name: "Never Shown" }], b: [] } }, events: [] };
const scorecard = (n, status = "live") => q(`insert into public.live_matches (code, secret_hash, match, rev, status, ip_hash) values ($1, sha256(convert_to($2, 'UTF8')), $3::jsonb, 7, $4, 'aaaabbbbccccddddaaaabbbbccccdddd')`, [L(n), SECRET(n), JSON.stringify(MATCH), status]);
const startedBy = (n, user) => q(`insert into private.live_link_starts (code, user_id, tool, method) values ($1, $2, 'cricket', 'google')`, [L(n), user]);
// 1: Asha's, live. 2: Asha's, finished. 3: Ravi's, live. 4: nobody recorded. 5: Asha's, the twin of 6, which is stopped with its secret. 7: Asha's link with no row yet.
for (const [n, status, user] of [[1, "live", 1], [2, "done", 1], [3, "live", 2], [4, "live", null], [5, "done", 1], [6, "done", 1]]) {
  await scorecard(n, status);
  if (user) await startedBy(n, U(user));
}
await startedBy(7, U(1));
const rows = async () => JSON.stringify(await q(`select code, status, rev, match is null as cleared from public.live_matches order by code`));
const before = await rows();

// ── 2. The file, twice. ──
await db.exec(`begin; ${NEW}; commit;`);
await db.exec(`begin; ${NEW}; commit;`);
passed++;
const mine = async (key, n, user, apply) => (await one(`select public.live_match_stop_mine($1, $2, $3, $4) as r`, [key, typeof n === "number" ? L(n) : n, user, apply])).r;
const row = async (n) => one(`select status, rev, match is null as cleared from public.live_matches where code = $1`, [L(n)]);

// The key, and what is asked.
for (const apply of [false, true]) {
  eq(await mine("wrong-key", 1, U(1), apply), { r: "unavailable" }, `the wrong key learns nothing (apply ${apply})`);
  eq(await mine(LIVE, 1, U(1), apply), { r: "unavailable" }, `nor the live write key: this is an account's own action (apply ${apply})`);
  eq(await mine(null, 1, U(1), apply), { r: "unavailable" }, `nor no key (apply ${apply})`);
  eq(await mine(ACCOUNT, 1, null, apply), { r: "bad" }, `no account: bad (apply ${apply})`);
  eq(await mine(ACCOUNT, "NOT-A-CODE", U(1), apply), { r: "bad" }, `not a code: bad (apply ${apply})`);
  eq(await mine(ACCOUNT, null, U(1), apply), { r: "bad" }, `no code: bad (apply ${apply})`);
}
eq(await rows(), before, "none of that changed a row");

// Someone else's, and nobody's.
for (const apply of [false, true, null]) {
  eq(await mine(ACCOUNT, 3, U(1), apply), { r: "ok", mine: false }, `Ravi's link is not Asha's (apply ${apply})`);
  eq(await mine(ACCOUNT, 1, U(2), apply), { r: "ok", mine: false }, `nor Asha's Ravi's (apply ${apply})`);
  eq(await mine(ACCOUNT, 4, U(1), apply), { r: "ok", mine: false }, `a link nobody is recorded as starting is nobody's (apply ${apply})`);
  eq(await mine(ACCOUNT, 99, U(1), apply), { r: "ok", mine: false }, `nor a code that is no link (apply ${apply})`);
}
eq(await rows(), before, "and nothing was stopped");

// Asking.
eq(await mine(ACCOUNT, 1, U(1), false), { r: "ok", mine: true, can: true }, "her live link: hers, and there is a score to take away");
eq(await mine(ACCOUNT, 2, U(1), null), { r: "ok", mine: true, can: true }, "her finished one too (no apply given is only asking)");
eq(await mine(ACCOUNT, 7, U(1), false), { r: "ok", mine: true, can: false }, "a link of hers with no score yet: hers, nothing to take away");
eq(await rows(), before, "asking changes nothing");

// Stopping: exactly what the secret's own stop does.
eq(await one(`select public.live_match_stop($1, $2, $3) as r`, [LIVE, L(6), SECRET(6)]), { r: "ok" }, "6 stopped with its secret");
eq(await mine(ACCOUNT, 5, U(1), true), { r: "ok", mine: true, stopped: true }, "5 stopped by its account");
eq(await row(5), await row(6), "the two rows end up the same: cleared, stopped, rev moved on by one");
eq(await row(5), { status: "stopped", rev: 8, cleared: true }, "and that is: no match, stopped, rev 8");
eq(await mine(ACCOUNT, 1, U(1), true), { r: "ok", mine: true, stopped: true }, "her live link stopped");
eq(await row(1), { status: "stopped", rev: 8, cleared: true }, "its match is gone from the server");
eq(await mine(ACCOUNT, 1, U(1), true), { r: "ok", mine: true, stopped: false }, "a second stop finds nothing left to stop");
eq((await row(1)).rev, 8, "and moves nothing");
eq(await mine(ACCOUNT, 1, U(1), false), { r: "ok", mine: true, can: false }, "asked again: still hers, nothing to take away");
eq(await mine(ACCOUNT, 7, U(1), true), { r: "ok", mine: true, stopped: false }, "a link with no row: nothing to stop, and no row is made");
eq((await q(`select 1 from public.live_matches where code = $1`, [L(7)])).length, 0, "no row was made for it");
// The scorer's phone, still sending, is told the link is gone; followers read a stopped link with no match.
const put = (await one(`select public.live_match_put($1, $2, $3, $4::jsonb, 'live', 99, 'aaaabbbbccccddddaaaabbbbccccdddd') as r`, [LIVE, L(1), SECRET(1), JSON.stringify(MATCH)])).r;
eq(typeof put === "string" ? put : put.r, "gone", "the scorer's next send is answered gone");
eq(await row(1), { status: "stopped", rev: 8, cleared: true }, "and puts nothing back");
// Everything else is as it was.
eq([await row(2), await row(3), await row(4)], [{ status: "done", rev: 7, cleared: false }, { status: "live", rev: 7, cleared: false }, { status: "live", rev: 7, cleared: false }], "the other scorecards are untouched");
eq((await q(`select code from private.live_link_starts order by code`)).map((r) => r.code), [1, 2, 3, 5, 6, 7].map(L), "who started what is still recorded");
ok(!/Asha|Ravi|example\.test|9800000|00000000-0000-4000/.test(JSON.stringify([await mine(ACCOUNT, 2, U(1), false), await mine(ACCOUNT, 3, U(1), true)])), "no answer says who anyone is");
eq((await one(`select p.prosecdef as d, p.proconfig as c from pg_proc p where p.oid = '${SIG}'::regprocedure`)), { d: true, c: ['search_path=""'] }, "security definer, an empty search_path");
const grants = (await q(`select grantee from information_schema.routine_privileges where routine_schema = 'public' and routine_name = 'live_match_stop_mine' order by grantee`)).map((r) => r.grantee).filter((g) => g === "anon" || g === "authenticated" || g === "PUBLIC");
eq(grants, ["anon", "authenticated"], "anon and authenticated may call it, the public role may not");

console.log(`live_stop_mine.check: ${passed} checks passed`);
