// Applies 20270108_app_waitlist.sql and then 20270110_app_waitlist_contact.sql
// (twice) to an in-memory Postgres (PGlite) with the stand-ins the waitlist's
// own check uses, and checks: the file's rules (additive, none of the
// destructive keywords even inside a word or a comment, no backslash, the
// guard first); that the guard refuses a database without the waitlist and
// one whose functions are not the bodies the file was written against; that
// an account with no confirmed address must type one and one with a
// confirmed address still joins with its id alone; what is kept (the typed
// address on the row, lower case, never the name); that an account already
// on the list is never refused and can give or correct its address; that a
// guest's join is as it was; that only the account itself is told whether
// its row has an address; the admin's list (the typed address first, marked,
// searchable); and the launch email claim (the typed address first, an
// account with all emails off and a bounced address skipped, and one email
// an address however many rows have it).
// Never touches a real database. Made-up people and addresses.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/app_waitlist_contact.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: app_waitlist_contact.check.mjs <supabase/migrations>");
const BASE = fs.readFileSync(`${M}/20270108_app_waitlist.sql`, "utf8");
const NAME = "20270110_app_waitlist_contact.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

// ── 0. The file. ──
const code = NEW.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(NEW, /drop|delete|truncate/i, "none of the destructive keywords, not in a comment, not inside a word");
assert.ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(NEW, /[—–]/, "no em or en dashes");
assert.match(NEW, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /\bpolicy\b|\btrigger\b|cron\.schedule|references\s|net\.http|http_post|http_get|create table|create (unique )?index/i, "no policy, trigger, job, foreign key, outbound call, table or index");
passed += 5;
ok(code.indexOf("do $$") < code.indexOf("alter table") && code.indexOf("do $$") < code.indexOf("create or replace function"), "the guard comes before anything is made");
const MADE = [...NEW.matchAll(/create or replace function (\w+)\.(\w+)\(/gi)].map((m) => `${m[1]}.${m[2]}`);
eq([...MADE].sort(), ["private.app_waitlist_address", "public.admin_app_waitlist_rows", "public.admin_app_waitlist_send_claim", "public.app_waitlist_join", "public.app_waitlist_mine"], "exactly these functions");
const REPLACED = MADE.filter((f) => f !== "private.app_waitlist_address");
for (const fn of REPLACED) ok(new RegExp(`function\\s+${fn.replace(".", "\\.")}\\s*\\(`, "i").test(BASE), `${fn} is the waitlist file's own`);
const OTHERS = fs.readdirSync(M).filter((f) => f.endsWith(".sql") && f !== NAME && f !== "20270108_app_waitlist.sql");
for (const fn of MADE) ok(!OTHERS.some((file) => new RegExp(`function\\s+${fn.replace(".", "\\.")}\\s*\\(`, "i").test(fs.readFileSync(`${M}/${file}`, "utf8"))), `${fn}: no other file makes it`);
eq((code.match(/alter table private\.app_waitlist add /g) ?? []).length, 2, "one column and its check, nothing else altered");
eq((code.match(/set search_path = ''/g) ?? []).length, 5, "each function has an empty search_path");
eq((code.match(/revoke all on function [\w.]+\([^)]*\) from public, anon, authenticated;/g) ?? []).length, 5, "each revoked from public, anon and authenticated");
eq((code.match(/insert into public\.notifications/g) ?? []).length, 1, "still one write outside its own tables: the launch notice inside the site owner's claim");
for (const w of ["Additive and safe to run twice", "The app works before this file", "It still sends nothing itself", "not checked by a code or a link"]) ok(NEW.replace(/\s*\n--\s*/g, " ").includes(w), `the header says: ${w}`);
// The md5 each body has in this file is the second one its guard takes, and the first is the waitlist file's.
const md5 = async (text) => (await import("node:crypto")).createHash("md5").update(text, "utf8").digest("hex");
const bodyOf = (src, fn) => { const at = src.indexOf(`create or replace function ${fn}(`); const a = src.indexOf("as $$", at) + 5; return src.slice(a, src.indexOf("$$;", a)); };
for (const fn of REPLACED) {
  const line = NEW.split("\n").find((l, i, all) => l.includes("v_md5 not in (") && all[i - 1].includes(`to_regprocedure('${fn}(`));
  ok(line && line.includes(`'${await md5(bodyOf(BASE, fn))}'`) && line.includes(`'${await md5(bodyOf(NEW, fn))}'`), `${fn}: the guard takes the body from before and the one this file leaves`);
}

// ── 1. A database to run it on. ──
const U = (n) => `22222222-2222-4222-8222-${String(n).padStart(12, "0")}`;
const STAND_INS = `
  create role anon; create role authenticated;
  create schema private;
  create table public.users (id uuid primary key, name text, email text, phone text);
  create table public.usernames (user_id uuid primary key, username text);
  create table public.games (id uuid primary key default gen_random_uuid(), status text not null, removed_at timestamptz);
  create table private.auctions (id uuid primary key default gen_random_uuid(), status text not null);
  create table private.email_prefs (user_id uuid primary key, unsubscribed_all_at timestamptz);
  create table private.suppressed (addr text primary key);
  create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid, type text not null, title text not null, message text not null, metadata jsonb default '{}'::jsonb, is_read boolean default false, created_at timestamptz default now());
  create function private.account_key_ok(p_key text) returns boolean language sql stable as $f$ select p_key = 'k' $f$;
  create function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as $f$ select p_firebase_token = 'owner' $f$;
  create function private.email_address(p_user_id uuid) returns text language sql stable as $f$ select u.email from public.users u where u.id = p_user_id and u.email is not null $f$;
  create function private.email_suppressed(p_address text) returns boolean language sql stable as $f$ select exists (select 1 from private.suppressed s where s.addr = lower(p_address)) $f$;
`;
// The guard: no waitlist yet, and a body that is not the one it was written against.
{
  const bare = new PGlite();
  await bare.exec(STAND_INS);
  await assert.rejects(() => bare.exec(NEW), /run this after 20270108_app_waitlist/, "refused before the waitlist file");
  passed++;
  const other = new PGlite();
  await other.exec(STAND_INS);
  await other.exec(BASE);
  await other.exec(`create or replace function public.app_waitlist_mine(p_key text, p_user_id uuid default null, p_code text default null) returns jsonb language sql stable security definer set search_path = '' as $f$ select '{}'::jsonb $f$;`);
  await assert.rejects(() => other.exec(NEW), /app_waitlist_mine is not the body this file was written against/, "refused over a body it does not know");
  passed++;
  eq(Object.values((await other.query(`select count(*)::int from information_schema.columns where table_schema = 'private' and table_name = 'app_waitlist' and column_name = 'contact_email'`)).rows[0])[0], 0, "and a refused run adds nothing");
}

const db = new PGlite();
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const val = async (sql, params = []) => Object.values(await one(sql, params))[0];
await db.exec(STAND_INS);
await db.exec(`
  insert into public.users values
    ('${U(1)}', 'Asha Rao', 'Asha@Example.test', null),
    ('${U(2)}', 'Rohan', null, '9000000002'),
    ('${U(3)}', 'Kabir', 'kabir@example.test', null),
    ('${U(4)}', 'Meera', null, '9000000004'),
    ('${U(5)}', 'Irfan', null, '9000000005'),
    ('${U(6)}', 'Tara', null, '9000000006'),
    ('${U(7)}', 'Neel', null, '9000000007'),
    ('${U(8)}', 'Zoya', null, '9000000008');
  insert into public.usernames values ('${U(2)}', 'rohan_k');
`);
await db.exec(BASE);
const join = async (o = {}) => {
  const a = { key: "k", user: null, name: "Dev Patel", email: "dev@example.test", platform: "ios", ref: null, ...o };
  return val(`select public.app_waitlist_join($1, $2, $3, $4, $5, $6, null, null, null)`, [a.key, a.user, a.name, a.email, a.platform, a.ref]);
};
const mine = (user, codeOf = null) => val(`select public.app_waitlist_mine('k', $1, $2)`, [user, codeOf]);
const row = (user) => one(`select * from private.app_waitlist where user_id = $1`, [user]);
const rows = () => val(`select count(*)::int from private.app_waitlist`);

// Before the file: a phone account joins with its id alone and has no address (the case this file is for).
const old4 = await join({ user: U(4), name: null, email: "typed.early@example.test", platform: "ios" });
eq([old4.r, old4.account], ["ok", true], "before the file a typed address is ignored and the join stands");
await db.exec(NEW);
await db.exec(NEW);
passed++; // safe to run twice
eq((await row(U(4))).contact_email, null, "rows from before have no typed address");
eq(await val(`select count(*)::int from pg_constraint where conname = 'app_waitlist_contact_email_check'`), 1, "the check is made once");

// ── 2. Grants. ──
const can = (role, what) => val(`select has_function_privilege($1, $2, 'execute')`, [role, what]);
for (const fn of ["public.app_waitlist_join(text, uuid, text, text, text, text, text, text, jsonb)", "public.app_waitlist_mine(text, uuid, text)"]) { eq(await can("anon", fn), true, `${fn}: anon, behind the server key`); eq(await can("authenticated", fn), false, `${fn}: not authenticated`); }
for (const fn of ["public.admin_app_waitlist_rows(text, text, integer, integer)", "public.admin_app_waitlist_send_claim(text, text, integer, boolean)"]) { eq(await can("anon", fn), true, `${fn}: callable, the site owner check inside is the gate`); eq(await can("authenticated", fn), true, fn); }
for (const role of ["anon", "authenticated"]) eq(await can(role, "private.app_waitlist_address(private.app_waitlist)"), false, `${role} cannot call the address helper`);
await assert.rejects(() => db.query(`select public.admin_app_waitlist_rows('nope')`), /not allowed/, "the list is the site owner's");
await assert.rejects(() => db.query(`select public.admin_app_waitlist_send_claim('nope', 'ios')`), /not allowed/, "and the claim");
passed += 2;
eq(await join({ key: "no", user: U(2), email: "rohan@example.test" }), { r: "unavailable" }, "without the server key: nothing");

// ── 3. An account with no confirmed address must type one. ──
const before = await rows();
eq(await join({ user: U(2), name: null, email: null }), { r: "email" }, "a phone account with no address typed: asked for one");
eq(await join({ user: U(2), name: null, email: "   " }), { r: "email" }, "blank is none");
for (const bad of ["rohan", "rohan@", "rohan@example", "ro han@example.test", "a@b.c", "<rohan@example.test>", "rohan@example.test, x@example.test", `${"x".repeat(250)}@e.test`]) eq(await join({ user: U(2), name: null, email: bad }), { r: "email" }, `no address: ${bad.slice(0, 30)}`);
eq(await rows(), before, "and nothing is kept");
const a2 = await join({ user: U(2), name: "Somebody Typed", email: "  Rohan.K@Example.TEST ", platform: "android" });
eq([a2.r, a2.account, a2.founding, /^[0-9a-f]{10}$/.test(a2.code), "again" in a2], ["ok", true, true, true, false], "with an address it joins");
const r2 = await row(U(2));
eq([r2.name, r2.email, r2.contact_email, r2.platform], [null, null, "rohan.k@example.test", "android"], "the typed address is kept on the row, trimmed and in lower case; no name is copied");
eq(await mine(U(2)), { r: "ok", joined: true, code: a2.code, platform: "android", founding: true, account: true, referred: 0, email: true }, "the account is told its row has an address");
const byCode = await mine(null, a2.code);
eq(["email" in byCode, byCode.joined, byCode.account], [false, true, true], "whoever holds its referral code is not");

// An account Google confirmed an address for: one tap, as before.
const a1 = await join({ user: U(1), name: null, email: null, platform: "ios" });
eq([a1.r, a1.account], ["ok", true], "a confirmed account joins with its id alone");
eq([(await row(U(1))).contact_email, (await mine(U(1))).email], [null, true], "nothing typed, nothing kept, and it has an address all the same");
eq(await join({ user: U(3), name: null, email: "not an address" }), { r: "email" }, "a confirmed account that types something that is no address is told so");
const a3 = await join({ user: U(3), name: null, email: "kabir.other@example.test", platform: "both" });
eq([a3.r, (await row(U(3))).contact_email], ["ok", "kabir.other@example.test"], "and may give another address for this");

// ── 4. Already on the list: never refused, and the address is theirs to give or correct. ──
eq((await mine(U(4))).email, false, "the row from before the file has no address, and its account is told");
const again4 = await join({ user: U(4), name: null, email: null, platform: "android" });
eq([again4.r, again4.again, again4.code], ["ok", true, old4.code], "joining again with none typed is not refused");
eq([(await row(U(4))).platform, (await row(U(4))).contact_email], ["android", null], "the platform changed, still no address");
eq((await join({ user: U(4), name: null, email: "Meera@Example.test", platform: "android" })).r, "ok", "then they give one");
eq([(await row(U(4))).contact_email, (await mine(U(4))).email], ["meera@example.test", true], "kept");
eq((await join({ user: U(4), name: null, email: "meera.fixed@example.test", platform: "android" })).r, "ok", "and correct it");
eq((await row(U(4))).contact_email, "meera.fixed@example.test", "corrected");
eq((await join({ user: U(4), name: null, email: null, platform: "ios" })).r, "ok", "a change of phone with none typed");
eq([(await row(U(4))).platform, (await row(U(4))).contact_email], ["ios", "meera.fixed@example.test"], "keeps the address");
eq(await join({ user: U(4), name: null, email: "nope" }), { r: "email" }, "something that is no address is still told so");
eq(await val(`select count(*)::int from private.app_waitlist where user_id = $1`, [U(4)]), 1, "one row an account, always");

// ── 5. A guest's join is as it was. ──
const g1 = await join({ email: " Dev@Example.TEST ", name: " Dev Patel " });
eq([g1.r, g1.account], ["ok", false], "a guest joins with a name and an address");
const gr = await one(`select name, email, contact_email, user_id from private.app_waitlist where email = 'dev@example.test'`);
eq(gr, { name: "Dev Patel", email: "dev@example.test", contact_email: null, user_id: null }, "kept as before, nothing in the new column");
for (const b of [{ email: null }, { email: "dev@" }, { name: "D" }, { name: "Dev 9820000001" }, { platform: "windows" }, { user: U(99) }]) eq(await join(b), { r: "bad" }, `bad as before: ${JSON.stringify(b)}`);
eq(await join({ email: "DEV@example.test", name: "Somebody Else" }), { r: "ok", code: g1.code, founding: true, account: false }, "the same address again: the same answer, kept once");
await assert.rejects(() => db.query(`update private.app_waitlist set contact_email = 'x@example.test' where email = 'dev@example.test'`), /app_waitlist_contact_email_check/, "a guest row can hold no typed account address");
await assert.rejects(() => db.query(`update private.app_waitlist set contact_email = 'Upper@Example.test' where user_id = $1`, [U(2)]), /app_waitlist_contact_email_check/, "and a typed address is lower case");
passed += 2;
// A guest who later signs in with the same confirmed address still takes that row over.
await db.exec(`insert into public.users values ('${U(9)}', 'Gita', 'gita@example.test', null)`);
const g9 = await join({ email: "gita@example.test", name: "Gita" });
const t9 = await join({ user: U(9), name: null, email: null, platform: "both" });
eq([t9.r, t9.code, t9.again], ["ok", g9.code, true], "the guest row becomes the account's");
eq(await one(`select email, contact_email, platform from private.app_waitlist where user_id = $1`, [U(9)]), { email: "gita@example.test", contact_email: null, platform: "both" }, "with its address");

// ── 6. Two accounts may type the same address; both are kept. ──
eq((await join({ user: U(5), name: null, email: "shared@example.test", platform: "ios" })).r, "ok", "one account types an address");
eq((await join({ user: U(6), name: null, email: "Shared@example.test", platform: "ios" })).r, "ok", "another types the same one");
eq([(await row(U(5))).contact_email, (await row(U(6))).contact_email], ["shared@example.test", "shared@example.test"], "both kept: nobody learns from the answer whether an address is on the list");
eq((await join({ user: U(7), name: null, email: "dev@example.test", platform: "ios" })).r, "ok", "an account typing a guest's address is kept too");
eq(await one(`select user_id, name from private.app_waitlist where email = 'dev@example.test'`), { user_id: null, name: "Dev Patel" }, "and the guest's row is not taken over on the strength of a typed address");
eq((await join({ user: U(8), name: null, email: "zoya@example.test", platform: "ios" })).r, "ok", "one more, for the switches below");

// ── 7. The admin's list. ──
const list = (q = null) => val(`select public.admin_app_waitlist_rows('owner', $1, 50, 0)`, [q]);
const all = await list();
eq(all.total, await rows(), "every row is listed");
const by = (name) => all.rows.find((x) => x.name === name);
eq([by("Rohan").email, by("Rohan").typed, by("Rohan").username, by("Rohan").account], ["rohan.k@example.test", true, "rohan_k", true], "an account's typed address, marked typed");
eq([by("Asha Rao").email, by("Asha Rao").typed], ["asha@example.test", false], "a confirmed account's own address, not typed");
eq([by("Kabir").email, by("Kabir").typed], ["kabir.other@example.test", true], "the typed one comes first");
eq([by("Dev Patel").email, by("Dev Patel").typed, by("Dev Patel").account], ["dev@example.test", false, false], "a guest's address is not marked");
eq((await list("rohan.k@")).rows.map((x) => x.name), ["Rohan"], "found by the typed address");
eq((await list("shared@example")).total, 2, "both of the shared one");

// ── 8. The launch email claim. ──
const claim = (platform, limit = 25, retry = false) => val(`select public.admin_app_waitlist_send_claim('owner', $1, $2, $3)`, [platform, limit, retry]);
eq((await claim("ios")).r, "no_url", "no store link, nothing claimed");
eq(await val(`select public.admin_app_waitlist_set('owner', 'ios_url', '"https://apps.apple.com/in/app/tapturf/id1"'::jsonb)`), "ok", "the store link is set");
await db.exec(`insert into private.email_prefs values ('${U(8)}', now()); insert into private.suppressed values ('kabir.other@example.test');`);
const c = await claim("ios");
eq(c.r, "ok", "claimed");
const to = Object.fromEntries(c.list.map((x) => [x.to, x.name]));
eq(Object.keys(to).sort(), ["asha@example.test", "dev@example.test", "gita@example.test", "meera.fixed@example.test", "shared@example.test"], "one email an address: the typed ones, the confirmed ones and the guest's");
eq([to["meera.fixed@example.test"], to["shared@example.test"], to["dev@example.test"]], ["Meera", "Irfan", "Dev Patel"], "to the account's name, the earlier row first");
const state = async (user) => one(`select s.state, s.note from private.app_waitlist_sends s join private.app_waitlist w on w.id = s.waitlist_id where w.user_id = $1 and s.platform = 'ios'`, [user]);
eq(await state(U(6)), { state: "skipped", note: "same_address" }, "the second account with the same address is skipped");
eq(await state(U(7)), { state: "skipped", note: "same_address" }, "and the account that typed the guest's address");
eq(await state(U(8)), { state: "skipped", note: "no_address" }, "an account with all TapTurf emails off gets none, typed address or not");
eq(await state(U(3)), { state: "skipped", note: "suppressed" }, "a typed address that bounced before gets none");
eq(await state(U(2)), undefined, "an Android row is not in the iPhone claim");
eq(await val(`select count(*)::int from public.notifications where type = 'app_launch'`), 8, "each account in the claim hears of it in the app once, skipped or not");
eq((await claim("ios")).list, [], "a second press claims nobody again");
eq(await val(`select count(*)::int from public.notifications where type = 'app_launch'`), 8, "and writes no second notice");
ok(c.list.every((x) => /^[0-9a-f]{64}$/.test(x.token) && typeof x.id === "string"), "each with its stop token");

console.log(`app_waitlist_contact.check: ${passed} checks passed`);
