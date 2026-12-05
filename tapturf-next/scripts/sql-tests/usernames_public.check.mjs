// Applies 20261219_usernames_public.sql (twice) and then 20261220_usernames_public_existing.sql (twice) to an
// in-memory Postgres (PGlite) built as usernames_assigned.check.mjs builds its own: the real public.usernames and
// its history, the real username rules and write, the real public readers, the real "is this account empty" rule
// as it was, the real push and email triggers on notifications (pg_net replaced by a table), and
// 20261128_usernames_assigned.sql itself with its backfill of made-up people.
//
// The site owner, 5 Dec 2026: "if we have given the username, by default it should be taggable ... If they want to
// untag it then they can turn it Off". It checks:
//   the two files' rules (none of the destructive keywords, no backslash, the guard first, the three bodies made
//   again are the ones production has, and the guard names their md5 before and after);
//   applying the first file changes no row and no reader's answer;
//   an account given a name after it is public at once, and can keep it, change it once free of the 3 in 30 days
//   (the given name kept as theirs), or turn the switch off;
//   an account given a name before it still waits privately until its person keeps it;
//   an untouched account with a given public name still counts as never used, and when its Google sign-in is
//   linked to another account its switch goes off;
//   the second file makes the waiting names public, tells each person once in the app (no email, no push), leaves
//   the right accounts alone, and run again changes nobody.
// Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/usernames_public.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: usernames_public.check.mjs <supabase/migrations>");
const BEFORE = "20261128_usernames_assigned.sql";
const NAME = "20261219_usernames_public.sql";
const EXISTING = "20261220_usernames_public_existing.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
const OLD = fs.readFileSync(`${M}/${EXISTING}`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };
const md5 = (s) => createHash("md5").update(s).digest("hex");

// ── 0. The files. ──
const strip = (s) => s.replace(/^\s*--.*$/gm, "");
for (const [file, text] of [[NAME, NEW], [EXISTING, OLD]]) {
  assert.doesNotMatch(text, /drop|delete|truncate/i, `${file}: none of the destructive keywords, not in a comment, not inside a word`);
  assert.ok(!text.includes(String.fromCharCode(92)), `${file}: no backslash anywhere`);
  assert.doesNotMatch(text, /[—–]/, `${file}: no em or en dashes`);
  assert.match(text, /^set local lock_timeout = '5s';\n/, `${file}: starts with the lock timeout`);
  const c = strip(text);
  assert.ok(c.indexOf("do $$") >= 0 && c.indexOf("do $$") < Math.min(...["create ", "alter ", "insert ", "update "].map((w) => c.indexOf(w)).filter((i) => i >= 0)), `${file}: the guard comes before anything is made or written`);
  // The first file carries account_is_empty's own body, which reads a number only to find claims made under it, as before.
  if (file === EXISTING) assert.doesNotMatch(c, /phone/i, `${file}: the code never reads a phone number`);
  assert.doesNotMatch(c, /\bpolicy\b|cron\.schedule|disable|session_replication_role/i, `${file}: no policy, no job, nothing switched off`);
  passed += 6;
}
const code = strip(NEW);
eq([...code.matchAll(/create or replace function (\w+\.\w+)\(/gi)].map((m) => m[1]).sort(), ["private.account_is_empty", "private.username_given", "private.username_given_unreachable", "public.username_choose", "public.username_ensure"], "the first file makes these five functions");
eq([...code.matchAll(/create or replace trigger (\w+)\s+after ([a-z_ ]+?) on (\w+\.\w+)/gi)].map((m) => [m[1], m[2].trim(), m[3]]), [["account_google_links_given_username", "insert or update of ended_at", "private.account_google_links"]], "and one trigger, on the Google links");
eq([...code.matchAll(/alter table (\w+\.\w+) add column if not exists (\w+)/gi)].map((m) => `${m[1]}.${m[2]}`), ["private.username_assigned.public_at"], "one new column, on its own private table");
// Outside its function bodies and its guard (everything between dollar quotes) there is no write at all.
assert.doesNotMatch(code.replace(/\$\$[\s\S]*?\$\$/g, ""), /\binsert\s+into\b|^\s*update\s/im, "the first file writes no row when it is applied (every write is inside a function)");
passed++;
eq((code.match(/security definer/g) ?? []).length, 5, "each function is security definer");
eq((code.match(/set search_path = ''/g) ?? []).length, 5, "each with an empty search_path");
eq((code.match(/revoke all on function (public|private)\.\w+\([^)]*\) from public, anon, authenticated;/g) ?? []).length, 5, "each revoked from public, anon and authenticated");
eq([...code.matchAll(/grant execute on function (\w+\.\w+)\([^)]*\) to anon, authenticated;/g)].map((m) => m[1]).sort(), ["public.username_choose", "public.username_ensure"], "only the two server functions are granted, as before");
const code2 = strip(OLD);
assert.doesNotMatch(code2, /create\s|alter\s|grant\s|revoke\s/i, "the second file makes nothing: it only writes rows");
eq([...code2.matchAll(/insert into (\w+\.\w+)/gi)].map((m) => m[1]), ["public.usernames", "public.notifications", "private.push_sends"], "into these three tables");
eq([...code2.matchAll(/^\s*update (\w+\.\w+)/gim)].map((m) => m[1]), ["private.username_assigned"], "and one column of the given names");
passed++;
const head = (t) => t.split("\n").filter((l) => l.startsWith("--")).map((l) => l.replace(/^--\s?/, "").trim()).join(" ").replace(/\s+/g, " ");
for (const w of [
  '"if we have given the username, by default it should be taggable ... If they want to untag it then they can turn it Off"',
  "An account given a name before this file that has not acted on it: nothing changes here.",
  "Nothing is written by this file",
  "To undo by hand, removing no row",
  "The app works before this file",
  "Safe to run again.",
]) ok(head(NEW).includes(w), `the first file's header says: ${w}`);
for (const w of [
  "APPLY ONLY ON THE SITE OWNER'S WORD.",
  "every one of those people was told the opposite",
  '"It stays private until you say so"',
  "No email: private.email_kind_of knows no such type.",
  "Run again, it changes nobody a second time",
  "what was seen while they were public cannot be unseen",
]) ok(head(OLD).includes(w), `the second file's header says: ${w}`);

// The repo's migrations in the order they were applied (the two 21 Oct account files: usernames, then its fixes).
const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql")).sort();
{
  const a = FILES.indexOf("20261021_accounts_fixes.sql");
  FILES.splice(a, 2, "20261021_accounts_usernames.sql", "20261021_accounts_fixes.sql");
}
const TEXT = new Map(FILES.map((f) => [f, fs.readFileSync(`${M}/${f}`, "utf8")]));
/** The latest body of a function in the files before `until` (a file name), or in all of them. */
const repoDef = (fn, until = null) => {
  const [s, f] = fn.split(".");
  let last = null;
  for (const file of FILES) {
    if (file === until) break;
    const txt = TEXT.get(file);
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
// The three bodies made again: what the repo had (equal to production on 5 Dec 2026), and what this file gives.
const AGAIN = {
  "private.account_is_empty": ["7205b1dd4b14bc297621bf733a2c1dfb", "20261026_account_links.sql"],
  "public.username_ensure": ["44491571ac8291314135ddb2390a417d", "20261128_usernames_assigned.sql"],
  "public.username_choose": ["a9274a4946e219b85e6cd1ade10d18c8", "20261128_usernames_assigned.sql"],
};
const AFTER = {};
for (const [fn, [was, file]] of Object.entries(AGAIN)) {
  const def = repoDef(fn, NAME);
  eq([md5(def.body), def.file], [was, file], `${fn}: the body before this file is the one production has`);
  const mine = repoDef(fn);
  eq(mine.file, NAME, `${fn}: its latest body is this file's`);
  AFTER[fn] = md5(mine.body);
  ok(NEW.includes(`if v_md5 not in ('${was}', '${AFTER[fn]}') then`), `${fn}: the guard takes the body from before (${was}) or this file's own (${AFTER[fn]})`);
  ok(head(NEW).includes(`${fn} ${was}`), `${fn}: and the header names the one from before`);
}
// account_is_empty: one condition changed, nothing else (comments apart).
{
  const lines = (s) => s.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("--"));
  const a = lines(repoDef("private.account_is_empty", NAME).body);
  const b = lines(repoDef("private.account_is_empty").body);
  eq(a.length, b.length, "account_is_empty: the same number of lines of code");
  const changed = a.map((l, i) => [l, b[i]]).filter(([x, y]) => x !== y);
  eq(changed, [["and not exists (select 1 from public.usernames x where x.user_id = p_user_id)", "and not exists (select 1 from public.usernames x where x.user_id = p_user_id and not private.username_given(x.user_id))"]], "and exactly one of them differs: a given name nobody acted on is not use");
}

// ── The database before it. ──
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
const r1 = async (sql, params) => (await one(`select ${sql} as r`, params)).r;
const table = (file, name) => {
  const txt = TEXT.get(file);
  const at = txt.indexOf(`create table if not exists ${name} (`);
  assert.ok(at >= 0, `${file} has ${name}`);
  return txt.slice(at, txt.indexOf("\n);", at) + 3);
};
const KEY = "K" + "7".repeat(63);
const LIVE = "L" + "5".repeat(63);
await db.exec(`
create role anon; create role authenticated;
create schema private; create schema auth; create schema net;
grant usage on schema public to anon, authenticated;
create table private.app_secrets (name text primary key, value text not null);
insert into private.app_secrets values ('account', '${KEY}'), ('live_write', '${LIVE}'), ('revalidate', 'R-secret');
create table public.users (id uuid primary key, name text, email text unique, phone text, role text default 'user', profile_image_url text, created_at timestamptz not null default now());
create table auth.users (id uuid primary key, email text);
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid, type text not null, title text, message text, metadata jsonb, is_read boolean default false, created_at timestamptz not null default now());
${table("20261021_accounts_usernames.sql", "public.usernames")}
${table("20261021_accounts_usernames.sql", "public.username_history")}
${table("20261021_accounts_fixes.sql", "private.username_changes")}
${table("20261102_web_push.sql", "private.push_subscriptions")}
${table("20261102_web_push.sql", "private.push_sends")}
create unique index push_sends_notification_uidx on private.push_sends (notification_id) where notification_id is not null;
create table private.user_contact_emails (user_id uuid primary key, email text);
create table private.account_google_links (id bigint generated always as identity primary key, auth_uid uuid not null, user_id uuid not null, email text, ended_at timestamptz);
create table private.player_badges (user_id uuid primary key, medal text, medals smallint not null default 0);
create table private.tournaments (code text primary key, user_id uuid, status text not null default 'on');
create table public.turfs (id uuid primary key, is_active boolean not null default true, owner_id uuid);
create table public.turf_owners (turf_id uuid, user_id uuid, user_key text, role text, status text, decided_at timestamptz, created_at timestamptz default now());
create table public.games (id uuid primary key, creator_id uuid, status text);
create table public.game_participants (game_id uuid, user_id uuid);
create table private.game_tags (id uuid primary key default gen_random_uuid(), game_id uuid, user_id uuid, host_id uuid, status text default 'pending', shown boolean default true, created_at timestamptz default now());
create table public.game_requests (user_id uuid);
create table public.reviews (user_id uuid);
create table public.review_votes (user_id uuid);
create table public.turf_suggestions (user_id uuid);
create table public.bookings (user_id uuid);
create table public.live_matches (code text primary key, match jsonb);
create function private.user_verified(p_user_id uuid) returns boolean language sql stable as $$ select false $$;
create function private.account_for_key(p_key text) returns uuid language sql stable as $$ select null::uuid $$;
create function public._phone10(p text) returns text language sql immutable as $$ select right(p, 10) $$;
create function private.profile_json(p_user_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'name', u.name, 'username', n.username, 'taggable', coalesce(n.taggable, true))
    from public.users u left join public.usernames n on n.user_id = u.id where u.id = p_user_id $$;
create table net.posts (n bigint generated always as identity primary key, url text, body jsonb);
create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds integer) returns bigint language sql as $$
  insert into net.posts (url, body) values (url, body) returning n $$;
create table private.email_asks (n bigint generated always as identity primary key, user_id uuid, kind text);
create function private.email_queue(p_user_id uuid, p_kind text, p_dedupe text, p_refs jsonb, p_due timestamptz default now()) returns void language sql as $$
  insert into private.email_asks (user_id, kind) values (p_user_id, p_kind) $$;
create function private.email_join(p_user_id uuid, p_kind text, p_game uuid, p_key text, p_value jsonb, p_extra jsonb default '{}'::jsonb) returns boolean language sql as $$ select false $$;
`);
const REAL = [
  "private.account_key_ok", "private.live_key_ok", "private.username_problem", "public.username_check", "public.username_pick", "public.username_set",
  "public.profile_get", "public.players_search", "public.usernames_verified", "public.profile_owner", "public.player_badges_for", "public.tournament_host",
  "public.turf_managers", "public.game_tags_shown", "public.game_tags_for", "public.live_tags_check", "private.account_is_empty",
  "private.push_url", "private.push_targets_of", "public.push_targets", "private.push_on_notification",
  "private.email_kind_of", "private.email_uuid", "private.email_on_notification",
];
for (const fn of REAL) await db.exec(repoDef(fn, BEFORE).sql);
await db.exec(`
create trigger notifications_push after insert on public.notifications for each row execute function private.push_on_notification();
create trigger notifications_email after insert on public.notifications for each row execute function private.email_on_notification();
`);

// Refuses to run without what it needs, changing nothing; and the second refuses without the first.
{
  const bare = new PGlite();
  await bare.exec(`create role anon; create role authenticated; create schema private; create schema auth;`);
  await assert.rejects(bare.exec(NEW), /usernames_public needs/, "without the earlier files the first refuses");
  await assert.rejects(bare.exec(OLD), /usernames_public_existing needs 20261219_usernames_public\.sql first/, "and the second refuses without the first");
  passed += 2;
  await bare.close();
}

// ── People (made up). ──
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const day = (n) => `2026-0${1 + Math.floor(n / 28)}-${String(1 + (n % 28)).padStart(2, "0")}T10:00:00Z`;
const person = async (n, name, { email = null, phone = null, username = null, taggable = true } = {}) => {
  await q(`insert into public.users (id, name, email, phone, created_at) values ($1, $2, $3, $4, $5)`, [U(n), name, email, phone, day(n % 150)]);
  if (email) await q(`insert into auth.users (id, email) values ($1, $2)`, [U(n), email]);
  if (username) await q(`insert into public.usernames (user_id, username, taggable) values ($1, $2, $3)`, [U(n), username, taggable]);
};
// Before the given names existed: two with usernames, the rest with none.
await person(1, "Asha Rao", { phone: "+919800000001", username: "asha", taggable: true });
await person(2, "Meera Kulkarni", { phone: "+919800000002", username: "meera_k", taggable: false });
await person(4, "Asha Rao", { phone: "+919800000004" });   // -> asha_rao, waits privately
await person(5, "Kabir Sethi", { phone: "+919800000005" }); // -> kabir_sethi, waits privately
await person(6, "Tara Sen", { phone: "+919800000006" });    // -> tara_sen; runs a turf, has a medal
await person(7, "Dev Malhotra", { phone: "+919800000007" }); // -> dev_malhotra; a phone with push on
await person(8, "Ira Bose", { email: "ira@example.com" });  // -> ira_bose; later its Google sign-in opens another account
await person(9, "Zoya Khan", { phone: "+919800000009" });   // -> zoya_khan; keeps hers before the second file
const TURF = U(900);
await q(`insert into public.turfs (id) values ($1)`, [TURF]);
for (const n of [1, 6]) await q(`insert into public.turf_owners (turf_id, user_id, role, status) values ($1, $2, 'owner', 'active')`, [TURF, U(n)]);
for (const n of [1, 6]) await q(`insert into private.player_badges (user_id, medal, medals) values ($1, 'games-10', 3)`, [U(n)]);
await q(`insert into private.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)`, [U(7), `https://push.example.com/dev/${"x".repeat(20)}`, "B".repeat(87), "a".repeat(22)]);

// 20261128: each of them is given a name that waits privately, and told so.
await db.exec(`begin; ${TEXT.get(BEFORE)}; commit;`);
const assigned = async (n) => one(`select username, source, chosen_how, public_at is not null as public from private.username_assigned where user_id = $1`, [U(n)]).catch(() => undefined);
const nameOf = async (n) => one(`select username, taggable, changes from public.usernames where user_id = $1`, [U(n)]);
const ensure = (n) => r1(`public.username_ensure($1, $2)`, [KEY, U(n)]);
const choose = (n, name = null, tag = null) => r1(`public.username_choose($1, $2, $3, $4)`, [KEY, U(n), name, tag]);
const empty = (n) => r1(`private.account_is_empty($1)`, [U(n)]);
const profile = (u) => r1(`public.profile_get($1)`, [u]);
const found = async (s) => (await r1(`public.players_search($1, $2)`, [KEY, s])).players.map((p) => p.u);
const snapshot = async () => ({
  names: await q(`select user_id, username, taggable, changes, updated_at, xmin::text as x from public.usernames order by user_id`),
  history: await q(`select * from public.username_history order by username`),
  given: await q(`select user_id, username, source, assigned_at, chosen_at, chosen_how from private.username_assigned order by user_id`),
  notes: await q(`select id, user_id, type from public.notifications order by created_at, id`),
  readers: {
    asha_rao: await profile("asha_rao"), kabir_sethi: await profile("kabir_sethi"), asha: (await profile("asha"))?.u, meera: await profile("meera_k"),
    search: await found("asha"), managers: (await r1(`public.turf_managers($1)`, [TURF])).managers.map((m) => m.u), badges: (await r1(`public.player_badges_for($1::uuid[])`, [[1, 2, 4, 5, 6, 7, 8, 9].map(U)])).map((b) => b.u),
    empty: Object.fromEntries(await Promise.all([1, 2, 4, 5, 6, 7, 8, 9].map(async (n) => [n, await empty(n)]))),
  },
});
const before = await snapshot();
eq(before.given.map((r) => r.username), ["asha_rao", "kabir_sethi", "tara_sen", "dev_malhotra", "ira_bose", "zoya_khan"], "20261128 gave each account without a username one, privately");
eq(before.readers, { asha_rao: null, kabir_sethi: null, asha: "asha", meera: null, search: ["asha"], managers: ["asha"], badges: ["asha"], empty: { 1: false, 2: false, 4: true, 5: true, 6: false, 7: true, 8: true, 9: true } }, "before: nobody with only a given name is found, tagged, named or badged");
const notesBefore = (await one(`select count(*)::int as n from public.notifications`)).n;
const postsBefore = (await one(`select count(*)::int as n from net.posts`)).n;

// ── 1. The first file: applying it changes no row and no answer. ──
await db.exec(`begin; ${NEW}; commit;`);
await db.exec(`begin; ${NEW}; commit;`);
passed++; // twice, the second time over its own bodies
eq(await snapshot(), before, "applied (twice): no username, history, given name or notification changed, and every reader answers as before");
eq((await q(`select public_at from private.username_assigned where public_at is not null`)).length, 0, "nobody's given name went public");
for (const [fn, h] of Object.entries(AFTER)) {
  const [s, f] = fn.split(".");
  eq((await one(`select md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = $1 and p.proname = $2`, [s, f])).h, h, `${fn} has this file's body (${h})`);
}
const can = async (role, sig) => (await one(`select has_function_privilege($1, $2, 'execute') as r`, [role, sig])).r;
for (const role of ["anon", "authenticated"]) {
  eq([await can(role, "public.username_ensure(text,uuid)"), await can(role, "public.username_choose(text,uuid,text,boolean)")], [true, true], `${role} may still call the two server functions (the key is the gate)`);
  eq([await can(role, "private.account_is_empty(uuid)"), await can(role, "private.username_given(uuid)"), await can(role, "private.username_given_unreachable()")], [false, false, false], `${role} may call none of the private ones`);
}
eq(await ensure(4), { r: "ok", assigned: "asha_rao", public: false }, "a name given before the file still waits privately: the app is told so");
eq(await nameOf(4), undefined, "and it is no username yet");
eq(await r1(`public.username_ensure($1, $2)`, ["wrong", U(4)]), { r: "unavailable" }, "a wrong key gets nothing");
eq(await r1(`public.username_ensure($1, $2)`, [KEY, U(77)]), { r: "bad" }, "nor an account that does not exist");

// ── 2. An account made after the file: public from the start. ──
await person(20, "Rohan Verma", { phone: "+919800000020" });
eq(await ensure(20), { r: "ok", assigned: "rohan_verma", public: true }, "a new account is given its name as a public username at its first signed-in request");
eq(await nameOf(20), { username: "rohan_verma", taggable: true, changes: 0 }, "a real username, with the switch on");
eq(await assigned(20), { username: "rohan_verma", source: "signin", chosen_how: null, public: true }, "noted as given, public, not acted on yet");
eq((await profile("rohan_verma"))?.u, "rohan_verma", "the profile is public");
eq(await found("rohan"), ["rohan_verma"], "and other players can find and tag them");
eq(await ensure(20), { r: "ok", assigned: "rohan_verma", public: true }, "asked again: the same answer, and nothing more is written");
eq((await one(`select count(*)::int as n from public.usernames where user_id = $1`, [U(20)])).n, 1, "one row");
eq(await empty(20), true, "an account that did nothing but be given a name is still never used");
eq((await one(`select count(*)::int as n from public.notifications`)).n, notesBefore, "nobody is sent a notification for it (the card in the app says it)");

// Keep it.
eq((await choose(20)).r, "ok", "Keep it");
eq([await assigned(20), await nameOf(20)], [{ username: "rohan_verma", source: "signin", chosen_how: "kept", public: true }, { username: "rohan_verma", taggable: true, changes: 0 }], "kept: the same username, nothing counted");
eq(await ensure(20), { r: "ok", assigned: null }, "and nothing is offered any more");
eq(await empty(20), false, "a username its person kept is use of the account");

// Change it: free, and the given name stays theirs.
await person(21, "Sana Mirza", { phone: "+919800000021" });
eq((await ensure(21)).assigned, "sana_mirza", "another new account");
eq(await choose(21, "Asha", null), { r: "taken" }, "a name someone has is taken");
eq(await choose(21, "asha_rao", null), { r: "taken" }, "so is one waiting privately for someone else");
eq(await choose(21, "ad", null), { r: "bad" }, "the username rules hold");
eq([await nameOf(21), (await assigned(21)).chosen_how], [{ username: "sana_mirza", taggable: true, changes: 0 }, null], "and a refused change changes nothing");
eq((await choose(21, "Sana_M", null)).username, "sana_m", "a name of their own in its place");
eq([await nameOf(21), await assigned(21)], [{ username: "sana_m", taggable: true, changes: 0 }, { username: "sana_mirza", source: "signin", chosen_how: "changed", public: true }], "saved, the switch as it was, and not counted as a change");
eq((await one(`select count(*)::int as n from private.username_changes where user_id = $1`, [U(21)])).n, 0, "nothing in the log the 3 in 30 days is counted from");
eq(await q(`select username, user_id from public.username_history where user_id = $1`, [U(21)]), [{ username: "sana_mirza", user_id: U(21) }], "the given name was public, so it is kept as theirs");
eq(await profile("sana_mirza"), { moved_to: "sana_m" }, "an old link to it opens the new profile");
await person(22, "Sana Mirza", { phone: "+919800000022" });
eq((await ensure(22)).assigned, "sana_mirza2", "and nobody else is ever given it");
for (const next of ["sana_a", "sana_b", "sana_c"]) eq((await choose(21, next, null)).r, "ok", `then a change to ${next} is a counted change`);
eq(await choose(21, "sana_d", null), { r: "limit" }, "and the fourth in 30 days is refused: three were still theirs to make");

// Turn it off.
eq((await choose(22, null, false)).taggable, false, "the switch turned off on a given name");
eq([await nameOf(22), (await assigned(22)).chosen_how], [{ username: "sana_mirza2", taggable: false, changes: 0 }, "kept"], "the name stays theirs, hidden");
eq([await profile("sana_mirza2"), await found("sana")], [null, ["sana_c"]], "no public profile, and not found by search");
eq((await choose(22, null, true)).taggable, true, "and on again, through the usual write");

// ── 3. A name given before the file: still private until its person keeps it. ──
eq((await choose(4)).username, "asha_rao", "Keep it on a name that waited privately");
eq([await nameOf(4), await assigned(4)], [{ username: "asha_rao", taggable: true, changes: 0 }, { username: "asha_rao", source: "backfill", chosen_how: "kept", public: false }], "becomes their username by their own tap, as before");
eq((await choose(5, "kabir_s", null)).username, "kabir_s", "or they save another");
eq(await q(`select username from public.username_history where user_id = $1`, [U(5)]), [], "a name that was never public is simply free again");

// ── 4. Never used, and the Google link over such an account. ──
await person(23, "Nikhil Rao", { email: "nikhil@example.com" });
eq(await ensure(23), { r: "ok", assigned: "nikhil_rao", public: true }, "a new Google account, public from the start");
eq(await empty(23), true, "untouched, so adding it to a phone account is still allowed");
await q(`insert into private.account_google_links (auth_uid, user_id, email) values ($1, $2, 'nikhil@example.com')`, [U(23), U(1)]);
eq(await nameOf(23), { username: "nikhil_rao", taggable: false, changes: 0 }, "once its Google sign-in opens another account, its given name's switch goes off");
eq(await profile("nikhil_rao"), null, "so no profile stays public with nobody able to sign in and hide it");
// A username its person kept is theirs: a link row never touches it.
await q(`insert into private.account_google_links (auth_uid, user_id, email) values ($1, $2, 'x@example.com')`, [U(20), U(2)]);
eq((await nameOf(20)).taggable, true, "a kept username is left alone by a link");
await q(`update private.account_google_links set ended_at = now() where auth_uid = $1`, [U(20)]);
// Tagged in a live match by the given name: named in a match, which is use.
await person(24, "Imran Shaikh", { phone: "+919800000024" });
eq((await ensure(24)).assigned, "imran_shaikh", "another");
eq(await empty(24), true, "never used");
await q(`insert into public.live_matches (code, match) values ('m1', $1)`, [JSON.stringify({ batters: [{ name: "Imran", tag: { u: "imran_shaikh" } }] })]);
eq(await empty(24), false, "until someone tags them in a live match");
// An account nobody can sign in to is never made public.
await person(25, "Gauri Kale", { email: "gauri@example.com" });
await q(`insert into private.account_google_links (auth_uid, user_id, email) values ($1, $2, 'gauri@example.com')`, [U(25), U(2)]);
eq(await ensure(25), { r: "ok", assigned: "gauri_kale", public: false }, "an account whose sign-in opens another gets no public username");
eq(await nameOf(25), undefined, "no row");

// ── 5. The second file: the names already given go public, and each person is told. ──
// 8's Google sign-in opens another account now; 9 keeps hers first.
await q(`insert into private.account_google_links (auth_uid, user_id, email) values ($1, $2, 'ira@example.com')`, [U(8), U(1)]);
eq((await choose(9)).username, "zoya_khan", "one of them keeps hers before the second file");
const names5 = await q(`select user_id, username, taggable, changes, updated_at, xmin::text as x from public.usernames order by user_id`);
const notes5 = (await one(`select count(*)::int as n from public.notifications`)).n;
const posts5 = (await one(`select count(*)::int as n from net.posts`)).n;
await db.exec(`begin; ${OLD}; commit;`);
const made = await q(`select n.user_id, n.username, n.taggable, n.changes from public.usernames n where not exists (select 1 from jsonb_array_elements_text($1::jsonb) e where e::uuid = n.user_id) order by n.username`, [JSON.stringify(names5.map((r) => r.user_id))]);
eq(made, [{ user_id: U(7), username: "dev_malhotra", taggable: true, changes: 0 }, { user_id: U(6), username: "tara_sen", taggable: true, changes: 0 }], "exactly the accounts still waiting privately get their given name as a public username");
eq(await q(`select user_id, username, taggable, changes, updated_at, xmin::text as x from public.usernames where user_id = any($1::uuid[]) order by user_id`, [names5.map((r) => r.user_id)]), names5, "nobody who had a username was touched");
eq([await assigned(6), await assigned(7)], [{ username: "tara_sen", source: "backfill", chosen_how: null, public: true }, { username: "dev_malhotra", source: "backfill", chosen_how: null, public: true }], "noted as public, still theirs to act on");
eq([await assigned(8), await nameOf(8)], [{ username: "ira_bose", source: "backfill", chosen_how: null, public: false }, undefined], "the account nobody can sign in to is left alone");
eq([(await assigned(25)).public, await nameOf(25)], [false, undefined], "and so is the other one");
eq([(await profile("tara_sen"))?.u, (await profile("dev_malhotra"))?.u], ["tara_sen", "dev_malhotra"], "their profiles are public");
eq((await r1(`public.turf_managers($1)`, [TURF])).managers.map((m) => m.u).sort(), ["asha", "tara_sen"], "the one who runs a turf shows as Managed by on its page");
ok((await r1(`public.player_badges_for($1::uuid[])`, [[1, 6, 7].map(U)])).map((b) => b.u).includes("tara_sen"), "and wears her medal on her photo");
eq([await empty(6), await empty(7)], [false, true], "being given a public name is still not use (6 runs a turf, which is)");
const told = await q(`select user_id, type, title, message, metadata, is_read from public.notifications order by created_at desc, id limit $1`, [(await one(`select count(*)::int as n from public.notifications`)).n - notes5]);
eq(told.map((t) => t.user_id).sort(), [U(6), U(7)], "one notification each, and only for them");
eq(told.find((t) => t.user_id === U(7)), { user_id: U(7), type: "username_public", title: "Your TapTurf profile is now public", message: "Other players can now find and tag you as @dev_malhotra. Change your username or turn this off any time in Profile.", metadata: { username: "dev_malhotra" }, is_read: false }, "in plain words, with how to turn it off");
eq((await one(`select count(*)::int as n from private.email_asks`)).n, 0, "no email was queued");
const posts = await q(`select body from net.posts order by n offset $1`, [posts5]);
eq(posts.length, 1, "only the one account with push on has anything posted for it");
eq(await r1(`public.push_targets($1, $2)`, [KEY, posts[0].body.id ?? posts[0].body.notification_id]), { r: "sent" }, "and the app's question for it is answered: already handled, nothing goes to a phone");
// Run again: nobody a second time.
const after5 = await snapshot();
await db.exec(`begin; ${OLD}; commit;`);
eq(await snapshot(), after5, "the second file again: no row changed, nobody told twice");
passed++;

// What each of them can do about it.
eq(await ensure(6), { r: "ok", assigned: "tara_sen", public: true }, "the app is told the name is given and public");
eq((await choose(6, null, false)).taggable, false, "turn it off");
eq([await profile("tara_sen"), (await r1(`public.turf_managers($1)`, [TURF])).managers.map((m) => m.u)], [null, ["asha"]], "and the profile and the Managed by line are gone");
eq((await choose(7, "dev_m", null)).username, "dev_m", "or change it, free");
eq([(await nameOf(7)).changes, await profile("dev_malhotra")], [0, { moved_to: "dev_m" }], "not counted, and the old link follows");
eq(postsBefore >= 0, true, "done");

console.log(`usernames_public: ${passed} checks passed`);
for (const [fn, h] of Object.entries(AFTER)) console.log(`  ${fn} after: ${h}`);
