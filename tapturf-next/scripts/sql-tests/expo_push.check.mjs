// Applies 20270111_expo_push.sql (twice) to an in-memory Postgres (PGlite) built by
// games_lockdown.db.mjs with 20261102_web_push.sql under it, and a pg_net stand-in that records
// each post. Checks: the file's text rules; no grant on its tables to the API roles; register
// (bad tokens and platforms refused, the same token moving to another account, 10 at most),
// unregister (only the caller's own); the trigger posts {id} to /api/push/expo/dispatch only for an
// account with an active token and never fails the insert; expo_push_targets hands a
// notification out once, holds one the making transaction claimed in private.push_sends with no
// targets, refuses old ones and a wrong key; expo_push_report marks DeviceNotRegistered gone and
// the 8th failure in a row failing, once per send, and only that account's tokens.
// Never touches a real database. Made-up people only.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/expo_push.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";
import { KEY, makeDb } from "./games_lockdown.db.mjs";

const [M] = process.argv.slice(2);
const sql = fs.readFileSync(`${M}/20270111_expo_push.sql`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

ok(!/drop|delete|truncate/i.test(sql), "written without the three destructive words");
ok(!/[—–]/.test(sql), "no em or en dashes");
ok(!sql.includes(String.fromCharCode(92)), "no backslash anywhere in the file (the apply tool loses them)");
ok(/private\.account_erase/.test(sql) && !/by hand/.test(sql), "says the account erase function takes an erased account's rows");
ok(/^set local lock_timeout = '5s';$/m.test(sql), "waits 5 s at most for a lock");
ok(!/alter\s+(table|policy)/i.test(sql), "alters no table or policy");
ok(!/create or replace function (public|private)\.push_/i.test(sql), "replaces no web push function");

const db = await makeDb(PGlite);
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const asRole = async (role, fn) => { await q(`set role ${role}`); try { return await fn(); } finally { await q("reset role"); } };
await db.exec(`
create schema if not exists net;
create table net.posts (id bigserial primary key, url text, headers jsonb, body jsonb);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000)
  returns bigint language plpgsql as $$
declare v bigint;
begin
  if current_setting('test.net', true) = 'broken' then raise exception 'pg_net is down'; end if;
  insert into net.posts (url, headers, body) values (url, headers, body) returning id into v;
  return v;
end;
$$;
insert into private.app_secrets values ('revalidate', 'reval-secret');
`);
await db.exec(fs.readFileSync(`${M}/20261030_games_lockdown.sql`, "utf8"));
await db.exec(fs.readFileSync(`${M}/20261030_games_lockdown_step2.sql`, "utf8"));
await db.exec(fs.readFileSync(`${M}/20261102_web_push.sql`, "utf8"));

const U = (i) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, "0")}`;
const ASHA = U(1), RAVI = U(2), PRIYA = U(3), NOBODY = U(9);
await q(`insert into public.users (id, name, phone) values ('${ASHA}', 'Asha Rao', '+919000000001'), ('${RAVI}', 'Ravi Kumar', '+919000000002'),
  ('${PRIYA}', 'Priya Sharma', '+919000000003'), ('${NOBODY}', 'Nobody Here', '+919000000009')`);
const rpc = async (fn, args) => (await one(`select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")}) r`, args)).r;
const tok = (s) => `ExponentPushToken[${s.padEnd(22, "x")}]`;
const note = async (user) =>
  (await one(`insert into public.notifications (user_id, type, title, message, metadata) values ($1, 'game_request', 'New request', 'Ravi wants to join', '{}') returning id`, [user])).id;
const posts = async () => (await one(`select count(*)::int n from net.posts where url like '%/api/push/expo/dispatch'`)).n;

// Before the file: nothing is posted to the expo route.
await note(ASHA);
eq(await posts(), 0, "before the file nothing is posted");

for (let i = 0; i < 2; i++) await db.exec(sql);
passed++; // safe to run again

eq((await q(`select table_name from information_schema.role_table_grants where grantee in ('anon', 'authenticated', 'public') and table_schema = 'private' and table_name like 'expo%'`)).length, 0,
  "no grant on the expo tables");
for (const role of ["anon", "authenticated"]) {
  await assert.rejects(asRole(role, () => q(`select * from private.expo_push_tokens`)), /permission denied/, `${role} cannot read the tokens`);
  passed++;
}

// Register.
eq(await rpc("expo_push_register", ["wrong", ASHA, tok("a1"), "ios"]), { r: "unavailable" }, "a wrong key is refused");
eq(await rpc("expo_push_register", [KEY, ASHA, "ExponentPushToken[short]", "ios"]), { r: "bad" }, "a malformed token is refused");
eq(await rpc("expo_push_register", [KEY, ASHA, tok("a1"), "web"]), { r: "bad" }, "a platform that is not ios or android is refused");
// The brackets are written as bracket lists, not escapes: both must still be asked for, one each, at the ends.
for (const t of ["ExponentPushToken" + "a".repeat(24), "ExponentPushToken[" + "a".repeat(22), "ExponentPushToken" + "a".repeat(22) + "]", "ExponentPushToken[[" + "a".repeat(22) + "]]",
  "ExponentPushToken(" + "a".repeat(22) + ")", "xExponentPushToken[" + "a".repeat(22) + "]", "ExponentPushToken[" + "a".repeat(22) + "]x", "ExponentPushToken[" + "a".repeat(11) + " " + "a".repeat(11) + "]", "OtherToken[" + "a".repeat(22) + "]"]) {
  eq(await rpc("expo_push_register", [KEY, ASHA, t, "ios"]), { r: "bad" }, `refused: ${t}`);
}
eq((await one(`select count(*)::int n from private.expo_push_tokens`)).n, await (async () => (await one(`select count(*)::int n from private.expo_push_tokens where token ~ '^(ExponentPushToken|ExpoPushToken)[[][A-Za-z0-9_-]{10,200}[]]$'`)).n)(), "every token kept has the full shape");
eq(await rpc("expo_push_register", [KEY, ASHA, tok("a1"), "ios"]), { r: "ok", devices: 1 }, "a token saved");
eq(await rpc("expo_push_register", [KEY, ASHA, tok("a1"), "ios"]), { r: "ok", devices: 1 }, "the same token again is one device");
eq(await rpc("expo_push_register", [KEY, RAVI, tok("a1"), "ios"]), { r: "ok", devices: 1 }, "another account on that phone takes the token");
eq((await rpc("expo_push_register", [KEY, ASHA, tok("a2"), "android"])).devices, 1, "Asha has only her new phone");
for (let i = 0; i < 11; i++) await rpc("expo_push_register", [KEY, PRIYA, tok(`p${i}`), "android"]);
eq((await one(`select count(*)::int n from private.expo_push_tokens where user_id = $1 and status = 'active'`, [PRIYA])).n, 10, "10 active at most");
eq((await one(`select gone_reason from private.expo_push_tokens where token = $1`, [tok("p0")])).gone_reason, "replaced", "the one seen least lately is replaced");

// Unregister: only the caller's own.
eq(await rpc("expo_push_unregister", [KEY, ASHA, tok("a1")]), { r: "ok", devices: 1 }, "Asha cannot turn off Ravi's token");
eq((await one(`select status from private.expo_push_tokens where token = $1`, [tok("a1")])).status, "active", "Ravi's token is still on");

// The trigger.
const before = await posts();
const n1 = await note(ASHA);
eq(await posts(), before + 1, "a notification for an account with a token is posted to the expo route");
const p = await one(`select headers, body from net.posts order by id desc limit 1`);
eq(p.body, { id: n1 }, "the post carries the notification id only");
eq(p.headers["x-revalidate-secret"], "reval-secret", "with the revalidate secret");
await note(NOBODY);
eq(await posts(), before + 1, "nothing is posted for an account without a token");
await q(`set test.net = 'broken'`);
await note(ASHA);
await q(`reset test.net`);
passed++; // the insert went through with pg_net down

// Targets.
eq((await rpc("expo_push_targets", ["wrong", n1])).r, "unavailable", "a wrong key gets nothing");
const t1 = await rpc("expo_push_targets", [KEY, n1]);
eq(t1.r, "ok", "handed out");
eq(t1.notification.url, "/dashboard?tab=notifications", "the page is the web push's own (push_url)");
eq(t1.targets.map((x) => x.token), [tok("a2")], "Asha's active tokens only");
eq((await rpc("expo_push_targets", [KEY, n1])).r, "sent", "never twice");
await db.exec(`begin;
  with n as (insert into public.notifications (user_id, type, title, message) values ('${ASHA}', 'username_public', 't', 'm') returning id, user_id)
  insert into private.push_sends (kind, notification_id, user_id, targets, sent, gone, failed, reported_at) select 'notification', id, user_id, 0, 0, 0, 0, now() from n;
  commit;`);
const held = (await one(`select id from public.notifications where type = 'username_public'`)).id;
eq((await rpc("expo_push_targets", [KEY, held])).r, "held", "a notification kept off phones on the web is kept off here");
const old = await note(ASHA);
await q(`update public.notifications set created_at = now() - interval '2 days' where id = $1`, [old]);
eq((await rpc("expo_push_targets", [KEY, old])).r, "old", "over a day old is not sent");

// Report.
const a2 = (await one(`select id from private.expo_push_tokens where token = $1`, [tok("a2")])).id;
const ravi1 = (await one(`select id from private.expo_push_tokens where token = $1`, [tok("a1")])).id;
eq(await rpc("expo_push_report", [KEY, t1.send_id, JSON.stringify([{ id: a2, result: "gone" }, { id: ravi1, result: "gone" }])]), { r: "ok", sent: 0, gone: 1, failed: 0 },
  "only that send's account's tokens");
eq(await one(`select status, gone_reason from private.expo_push_tokens where id = $1`, [a2]), { status: "gone", gone_reason: "expired" }, "DeviceNotRegistered: gone, expired");
eq((await one(`select status from private.expo_push_tokens where id = $1`, [ravi1])).status, "active", "Ravi's token untouched");
eq((await rpc("expo_push_report", [KEY, t1.send_id, "[]"])).r, "done", "reported once");
for (let i = 0; i < 8; i++) {
  const n = await note(RAVI);
  const t = await rpc("expo_push_targets", [KEY, n]);
  await rpc("expo_push_report", [KEY, t.send_id, JSON.stringify([{ id: ravi1, result: "failed" }])]);
}
eq(await one(`select status, gone_reason from private.expo_push_tokens where id = $1`, [ravi1]), { status: "gone", gone_reason: "failing" }, "the 8th failure in a row: gone, failing");

console.log(`expo_push: ${passed} checks passed`);
