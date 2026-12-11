// Applies 20270108_app_waitlist.sql (twice) to an in-memory Postgres (PGlite)
// with stand-ins for what it reads (private.account_key_ok,
// public._is_site_owner, private.email_address, private.email_suppressed,
// private.email_prefs, public.users, public.usernames, public.games,
// private.auctions, public.notifications) and checks: the file's rules
// (additive, none of the destructive keywords even inside a word or a
// comment, no backslash, search_path '', nothing from before replaced, no
// job, trigger or policy); the grants; that a person is kept once (by
// account, by address, and an account taking over its own guest row); what
// a guest may type; referral codes and counts; the Founding Player rule;
// that the list's size is public only from the admin's threshold; the stop
// link; the funnel counts; the admin's totals, search, settings and the
// launch email claim (only with a store link, only the wanted platform,
// never a stopped or bounced address, never past the daily cap, one in-app
// notice per account) and that nothing here sends or schedules anything.
// Never touches a real database. Made-up people and addresses.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/app_waitlist.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: app_waitlist.check.mjs <supabase/migrations>");
const NAME = "20270108_app_waitlist.sql";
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
assert.doesNotMatch(code, /\bpolicy\b|\btrigger\b|cron\.schedule|references\s|net\.http|http_post|http_get/i, "no policy, trigger, job, foreign key or outbound call: nothing here sends or schedules");
passed += 5;
const MADE = [...NEW.matchAll(/create or replace function (\w+)\.(\w+)\(/gi)].map((m) => `${m[1]}.${m[2]}`);
eq([...MADE].sort(), [
  "private.app_waitlist_founding", "private.app_waitlist_label", "private.app_waitlist_setting",
  "public.admin_app_waitlist", "public.admin_app_waitlist_rows", "public.admin_app_waitlist_send_claim", "public.admin_app_waitlist_send_done", "public.admin_app_waitlist_set",
  "public.app_founding", "public.app_waitlist_count", "public.app_waitlist_join", "public.app_waitlist_mine", "public.app_waitlist_off", "public.app_waitlist_state",
], "exactly these functions");
// Files from before this one: a later file may make some of these again (20270110_app_waitlist_contact.sql does).
const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql") && f < NAME);
for (const fn of MADE) {
  const [s, f] = fn.split(".");
  const re = new RegExp(`function\\s+${s}\\.${f}\\s*\\(`, "i");
  ok(!FILES.some((file) => re.test(fs.readFileSync(`${M}/${file}`, "utf8"))), `${fn} is new: nothing from before is replaced`);
}
eq([...code.matchAll(/create table if not exists (\w+\.\w+)/gi)].map((m) => m[1]), ["private.app_waitlist", "private.app_waitlist_sends", "private.app_waitlist_settings", "private.app_waitlist_funnel"], "four tables, all private");
eq((code.match(/security definer/g) ?? []).length, 11, "the eleven public functions are security definer");
eq((code.match(/set search_path = ''/g) ?? []).length, 14, "each function has an empty search_path");
eq((code.match(/revoke all on function \w+\.\w+\([^)]*\) from public, anon, authenticated;/g) ?? []).length, 14, "each revoked from public, anon and authenticated");
eq((code.match(/insert into public\.notifications/g) ?? []).length, 1, "one write outside its own tables: an account's launch notice, inside the site owner's claim");
const TABLE = code.slice(code.indexOf("create table if not exists private.app_waitlist ("), code.indexOf("\n);", code.indexOf("create table if not exists private.app_waitlist (")));
assert.doesNotMatch(TABLE, /ip_|network|device|agent|phone/i, "a row keeps no network address, device tag or phone number");
passed++;
for (const w of ["Replaced: none.", "The app works before this", "On an account erasure", "an email goes only when the site owner presses Send"]) ok(NEW.replace(/\s*\n--\s*/g, " ").includes(w), `the header says: ${w}`);

// ── 1. A database to run it on. ──
const db = new PGlite();
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const val = async (sql, params = []) => Object.values(await one(sql, params))[0];
const U = (n) => `22222222-2222-4222-8222-${String(n).padStart(12, "0")}`;
await db.exec(`
  create role anon; create role authenticated;
  create schema private;
  create table public.users (id uuid primary key, name text, email text, phone text);
  create table public.usernames (user_id uuid primary key, username text);
  create table public.games (id uuid primary key default gen_random_uuid(), status text not null, removed_at timestamptz);
  create table private.auctions (id uuid primary key default gen_random_uuid(), status text not null);
  create table private.email_prefs (user_id uuid primary key, unsubscribed_all_at timestamptz);
  create table private.suppressed (addr text primary key);
  create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid, type text not null, title text not null, message text not null, metadata jsonb default '{}'::jsonb, is_read boolean default false, created_at timestamptz default now());
  create table public.switches (owner_yes boolean);
  insert into public.switches values (true);
  create function private.account_key_ok(p_key text) returns boolean language sql stable as $f$ select p_key = 'k' $f$;
  create function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as $f$ select owner_yes and p_firebase_token = 'owner' from public.switches $f$;
  create function private.email_address(p_user_id uuid) returns text language sql stable as $f$ select u.email from public.users u where u.id = p_user_id and u.email is not null $f$;
  create function private.email_suppressed(p_address text) returns boolean language sql stable as $f$ select exists (select 1 from private.suppressed s where s.addr = lower(p_address)) $f$;
  insert into public.users values ('${U(1)}', 'Asha Rao', 'Asha@Example.test', null), ('${U(2)}', 'Rohan', null, '9000000002'), ('${U(3)}', 'Kabir', 'kabir@example.test', null), ('${U(4)}', 'Meera', 'meera@example.test', null);
  insert into public.usernames values ('${U(1)}', 'asha_rao');
  insert into public.games (status, removed_at) values ('open', null), ('completed', null), ('cancelled', null), ('completed', now());
  insert into private.auctions (status) values ('live'), ('done'), ('setup'), ('removed');
`);
await db.exec(NEW);
await db.exec(NEW);
passed++; // safe to run twice
eq(await val(`select count(*)::int from private.app_waitlist_settings`), 6, "six settings, made once");

// ── 2. Grants. ──
const can = (role, what) => val(`select has_function_privilege($1, $2, 'execute')`, [role, what]);
const SERVER = ["public.app_waitlist_join(text, uuid, text, text, text, text, text, text, jsonb)", "public.app_waitlist_mine(text, uuid, text)", "public.app_waitlist_state(text)", "public.app_waitlist_count(text, text)", "public.app_waitlist_off(text, text, boolean)", "public.app_founding(text, uuid)"];
for (const fn of SERVER) { eq(await can("anon", fn), true, `${fn}: anon, behind the server key`); eq(await can("authenticated", fn), false, `${fn}: not authenticated`); }
const ADMIN = ["public.admin_app_waitlist(text)", "public.admin_app_waitlist_rows(text, text, integer, integer)", "public.admin_app_waitlist_set(text, text, jsonb)", "public.admin_app_waitlist_send_claim(text, text, integer, boolean)", "public.admin_app_waitlist_send_done(text, text, uuid[], uuid[])"];
for (const fn of ADMIN) { eq(await can("anon", fn), true, `${fn}: callable, the site owner check inside is the gate`); eq(await can("authenticated", fn), true, fn); }
for (const fn of ["private.app_waitlist_setting(text)", "private.app_waitlist_founding(timestamp with time zone)", "private.app_waitlist_label(text, integer)"]) eq(await can("anon", fn), false, `${fn} is nobody's`);
for (const t of ["app_waitlist", "app_waitlist_sends", "app_waitlist_settings", "app_waitlist_funnel"]) {
  for (const role of ["anon", "authenticated"]) for (const p of ["select", "insert", "update"]) eq(await val(`select has_table_privilege($1, $2, $3)`, [role, `private.${t}`, p]), false, `${role} cannot ${p} ${t}`);
  eq(await val(`select relrowsecurity from pg_class where oid = $1::regclass`, [`private.${t}`]), true, `${t}: row level security is on`);
  eq(await val(`select count(*)::int from pg_policies where tablename = $1`, [t]), 0, `${t}: and no policy`);
}

// ── 3. Joining. ──
const join = async (o = {}) => {
  const a = { key: "k", user: null, name: "Dev Patel", email: "dev@example.test", platform: "ios", ref: null, via: null, source: null, utm: null, ...o };
  return val(`select public.app_waitlist_join($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`, [a.key, a.user, a.name, a.email, a.platform, a.ref, a.via, a.source, a.utm === null ? null : JSON.stringify(a.utm)]);
};
const rows = () => val(`select count(*)::int from private.app_waitlist`);
eq(await join({ key: "no" }), { r: "unavailable" }, "without the server key: nothing");
eq(await join({ key: null }), { r: "unavailable" }, "a null key too");
const BAD = [
  { platform: null }, { platform: "windows" }, { platform: "iOS" },
  { name: null }, { name: "D" }, { name: "x".repeat(61) }, { name: "Dev  Patel" }, { name: "Dev 9820000001" }, { name: "dev@x" }, { name: "see http://x.test" }, { name: "<b>Dev</b>" }, { name: "Dev" + String.fromCharCode(10) + "Patel" },
  { email: null }, { email: "dev" }, { email: "dev@" }, { email: "dev@example" }, { email: "d v@example.test" }, { email: "dev@exa mple.test" }, { email: "a@b.c" }, { email: "dev@example.test, x@example.test" }, { email: "<dev@example.test>" }, { email: `${"x".repeat(250)}@e.test` },
  { user: U(99) },
];
for (const b of BAD) eq(await join(b), { r: "bad" }, `bad: ${JSON.stringify(b).slice(0, 60)}`);
eq(await rows(), 0, "nothing that is no join is kept");

const g1 = await join({ email: "  Dev@Example.TEST ", name: " Dev Patel ", via: "toss", source: "whatsapp", utm: { source: "ig", medium: "story", campaign: "launch_1", other: "x" } });
eq([g1.r, g1.founding, g1.account, /^[0-9a-f]{10}$/.test(g1.code), "again" in g1], ["ok", true, false, true, false], "a guest is kept and gets a referral code");
const r1 = await one(`select * from private.app_waitlist`);
eq([r1.user_id, r1.name, r1.email, r1.platform, r1.via, r1.source, r1.utm_source, r1.utm_medium, r1.utm_campaign, r1.ref_by, r1.off_at], [null, "Dev Patel", "dev@example.test", "ios", "toss", "whatsapp", "ig", "story", "launch_1", null, null], "the row: trimmed, the address in lower case, where it came from");
ok(/^[0-9a-f]{64}$/.test(r1.off_token) && r1.consent_at instanceof Date, "with a stop token and the time they agreed");
eq(Object.keys(r1).sort(), ["code", "consent_at", "created_at", "email", "id", "name", "off_at", "off_token", "platform", "ref_by", "source", "user_id", "utm_campaign", "utm_medium", "utm_source", "via"], "and nothing else in a row");
eq(await join({ email: "DEV@example.test", name: "Somebody Else", platform: "android" }), { r: "ok", code: g1.code, founding: true, account: false }, "the same address again: the same answer a new row gets, kept once");
eq([await rows(), (await one(`select name, platform from private.app_waitlist`))], [1, { name: "Dev Patel", platform: "ios" }], "and a stranger typing the address changes nothing");
eq((await join({ email: "x1@example.test", via: "Bad Via", source: "a b", utm: { source: "UPPER", medium: "ok-1" } })).r, "ok", "labels that are no labels are left out, the join stands");
eq(await one(`select via, source, utm_source, utm_medium from private.app_waitlist where email = 'x1@example.test'`), { via: null, source: null, utm_source: null, utm_medium: "ok-1" }, "left out, not kept as typed");

// An account: one click, nothing copied from it.
const a1 = await join({ user: U(2), name: null, email: null, platform: "android", ref: g1.code });
eq([a1.r, a1.account, a1.founding, "again" in a1], ["ok", true, true, false], "an account joins with its id alone");
const ar = await one(`select name, email, platform, ref_by from private.app_waitlist where user_id = $1`, [U(2)]);
eq([ar.name, ar.email, ar.platform, ar.ref_by], [null, null, "android", r1.id], "no name or address copied; the referral is kept");
eq(await join({ user: U(2), name: null, email: null, platform: "both" }), { r: "ok", code: a1.code, founding: true, account: true, again: true }, "again: the same row, and the platform is theirs to change");
eq(await val(`select platform from private.app_waitlist where user_id = $1`, [U(2)]), "both", "changed");
// A guest who later signs in with the same confirmed address: that row becomes the account's.
const g3 = await join({ email: "kabir@example.test", name: "Kabir", platform: "ios" });
const a3 = await join({ user: U(3), name: null, email: null, platform: "android" });
eq([a3.code, a3.account, a3.again], [g3.code, true, true], "the guest row is taken over, the code stays");
eq(await one(`select user_id, platform from private.app_waitlist where email = 'kabir@example.test'`), { user_id: U(3), platform: "android" }, "one row, now the account's");
eq(await val(`select count(*)::int from private.app_waitlist where user_id = $1 or email = 'kabir@example.test'`, [U(3)]), 1, "never two");
// A referral code that is nobody's, or one's own, is no referral.
eq((await join({ email: "x2@example.test", ref: "0000000000" })).r, "ok", "an unknown code: the join stands");
eq(await val(`select ref_by from private.app_waitlist where email = 'x2@example.test'`), null, "with no referral");
eq((await join({ email: "x3@example.test", ref: "not-a-code" })).r, "ok", "a code that is no code too");

// ── 4. Mine, founding, state. ──
const mine = (user, code = null, key = "k") => val(`select public.app_waitlist_mine($1, $2, $3)`, [key, user, code]);
eq(await mine(U(2), null, "no"), { r: "unavailable" }, "mine: the key");
eq(await mine(U(4)), { r: "ok", joined: false }, "not on the list");
eq(await mine(null, "0000000000"), { r: "ok", joined: false }, "a code that is nobody's");
eq(await mine(null, null), { r: "ok", joined: false }, "nothing asked");
eq(await mine(U(2)), { r: "ok", joined: true, code: a1.code, platform: "both", founding: true, account: true, referred: 0 }, "an account's own row");
eq(await mine(null, g1.code), { r: "ok", joined: true, code: g1.code, platform: "ios", founding: true, account: false, referred: 1 }, "a guest by the code their device kept, with how many joined on their link");
const founding = (user, key = "k") => val(`select public.app_founding($1, $2)`, [key, user]);
eq(await founding(U(2), "no"), { r: "unavailable" }, "founding: the key");
eq([await founding(U(2)), await founding(U(4))], [{ r: "ok", founding: true }, { r: "ok", founding: false }], "on the list: a Founding Player; not on it: not");

const state = (key = "k") => val(`select public.app_waitlist_state($1)`, [key]);
eq(await state("no"), { r: "unavailable" }, "state: the key");
const s0 = await state();
eq(s0, { r: "ok", announce: true, count: null, founding_open: true, ios_url: null, android_url: null, players: 4, games: 2, auctions: 2 }, "the page's state: the list's size hidden under the threshold; games not called off or hidden; auctions that ran");

// ── 5. Settings. ──
const set = (name, value, token = "owner") => val(`select public.admin_app_waitlist_set($1, $2, $3::jsonb)`, [token, name, JSON.stringify(value)]);
await assert.rejects(() => set("announce", false, "nope"), /not allowed/, "settings: the site owner only");
await db.exec(`update public.switches set owner_yes = null`);
await assert.rejects(() => set("announce", false), /not allowed/, "a check that answers null is no yes");
await db.exec(`update public.switches set owner_yes = true`);
passed += 2;
const BAD_SET = [["announce", "yes"], ["announce", 1], ["counter_min", 0], ["counter_min", -1], ["counter_min", 1.5], ["counter_min", "100"], ["send_daily_max", 91], ["send_daily_max", -1], ["founding_until", "soon"], ["founding_until", 5],
  ["ios_url", "https://example.com/app"], ["ios_url", "http://apps.apple.com/in/app/x/id1"], ["ios_url", "https://apps.apple.com.evil.test/x"], ["android_url", "https://play.google.com/store/apps/details?id=in.tapturf.app&x=<s>"], ["android_url", "https://apps.apple.com/in/app/x/id1"], ["other", true]];
for (const [n, v] of BAD_SET) eq(await set(n, v), "bad", `a setting that is none: ${n} ${JSON.stringify(v)}`);
eq(await val(`select public.admin_app_waitlist_set('owner', null, 'true'::jsonb)`), "bad", "no name");
eq(await set("counter_min", 5), "ok", "the threshold");
eq((await state()).count, 6, "from the threshold on, the list's size is public");
eq(await set("counter_min", 7), "ok", "raised");
eq((await state()).count, null, "hidden again");
eq(await set("announce", false), "ok", "the announcement off");
eq((await state()).announce, false, "and the page hears it");
eq(await set("announce", true), "ok", "on again");
// Founding closes: rows from before stay Founding Players, later ones are not.
eq(await set("founding_until", new Date(Date.now() + 60_000).toISOString()), "ok", "a close in the future");
eq([(await state()).founding_open, (await founding(U(2))).founding], [true, true], "still open");
await db.exec(`update private.app_waitlist set created_at = now() - interval '2 days'`);
eq(await set("founding_until", new Date(Date.now() - 86_400_000).toISOString()), "ok", "closed a day ago");
eq((await state()).founding_open, false, "closed");
eq((await founding(U(2))).founding, true, "who joined before stays a Founding Player");
const late = await join({ user: U(4), name: null, email: null, platform: "ios" });
eq([late.r, late.founding, (await founding(U(4))).founding], ["ok", false, false], "who joins after is on the list, and no Founding Player");
eq(await set("founding_until", null), "ok", "opened again");

// ── 6. The stop link and the funnel. ──
const off = (token, apply = false, key = "k") => val(`select public.app_waitlist_off($1, $2, $3)`, [key, token, apply]);
eq(await off(r1.off_token, true, "no"), { r: "unavailable" }, "stop: the key");
eq([await off("x"), await off(null), await off("0".repeat(64))], [{ r: "gone" }, { r: "gone" }, { r: "gone" }], "a link we did not make");
eq(await off(r1.off_token), { r: "ok", off: false }, "looking changes nothing");
eq(await off(r1.off_token, true), { r: "ok", off: true }, "stopped");
eq(await off(r1.off_token, true), { r: "ok", off: true }, "twice is once");
ok((await val(`select off_at from private.app_waitlist where id = $1`, [r1.id])) instanceof Date, "noted on the row");
const count = (step, key = "k") => val(`select public.app_waitlist_count($1, $2)`, [key, step]);
eq([await count("view", "no"), await count("nope"), await count(null)], [{ r: "unavailable" }, { r: "bad" }, { r: "bad" }], "the funnel: the key, and only its own steps");
for (const s of ["view", "view", "view", "cta", "start", "share", "copy", "announce_click", "announce_close"]) eq(await count(s), { r: "ok" }, `counted: ${s}`);
eq((await db.query(`select step, n::int from private.app_waitlist_funnel order by step`)).rows.map((r) => `${r.step}:${r.n}`).join(" "), "announce_click:1 announce_close:1 copy:1 cta:1 share:1 start:1 view:3", "per step, for today");
eq(await val(`select count(*)::int from information_schema.columns where table_schema = 'private' and table_name = 'app_waitlist_funnel'`), 3, "day, step and a count: nothing about who");

// ── 7. The admin's totals and list. ──
await assert.rejects(() => db.query(`select public.admin_app_waitlist('nope')`), /not allowed/, "totals: the site owner only");
await assert.rejects(() => db.query(`select public.admin_app_waitlist_rows('nope')`), /not allowed/, "the list too");
await assert.rejects(() => db.query(`select public.admin_app_waitlist_send_claim('nope', 'ios')`), /not allowed/, "and the claim");
await assert.rejects(() => db.query(`select public.admin_app_waitlist_send_done('nope', 'ios', null, null)`), /not allowed/, "and its report");
passed += 4;
const t = await val(`select public.admin_app_waitlist('owner')`);
eq([t.total, t.accounts, t.guests, t.stopped, t.referred, t.today], [7, 3, 4, 1, 1, 1], "totals: everyone, accounts and guests, who stopped, who came by a referral, today");
eq(t.platforms, { ios: 5, android: 1, both: 1 }, "platforms");
eq([t.days.length, t.days.reduce((n, d) => n + d.n, 0), t.days[29].n], [30, 7, 1], "thirty India days, every one there, today last");
eq(t.referrers, [{ code: g1.code, name: "Dev Patel", n: 1 }], "who referred");
eq(t.sources.find((s) => s.k === "whatsapp"), { k: "whatsapp", n: 1 }, "sources");
eq(t.placements.find((s) => s.k === "toss"), { k: "toss", n: 1 }, "placements");
eq(t.utm[0], { source: "ig", medium: "story", campaign: "launch_1", n: 1 }, "utm values");
eq([t.funnel.all.view, t.funnel.d7.cta, t.funnel.d30.start], [3, 1, 1], "the funnel's counts");
eq([t.sends.ios.wants, t.sends.ios.waiting, t.sends.android.wants, t.sends.ios.sent, t.sent_today], [6, 5, 2, 0, 0], "launch emails: who wants which, who waits (not the one who stopped), none sent");
eq(t.settings.counter_min, 7, "and the settings");
const list = (q = null, limit = 50, offset = 0) => val(`select public.admin_app_waitlist_rows('owner', $1, $2, $3)`, [q, limit, offset]);
const all = await list();
eq([all.total, all.rows.length], [7, 7], "the list: everyone");
const asha = await join({ user: U(1), name: null, email: null, platform: "ios" });
const byName = await list("asha");
eq([byName.total, byName.rows[0].name, byName.rows[0].email, byName.rows[0].username, byName.rows[0].account, byName.rows[0].founding], [1, "Asha Rao", "asha@example.test", "asha_rao", true, true], "an account's name, address and username are read from the account");
eq((await list("DEV@EXAMPLE")).rows.map((r) => [r.name, r.stopped, r.referred, r.via]), [["Dev Patel", true, 1, "toss"]], "search by address, whatever the case");
eq((await list(g1.code)).total, 1, "by code");
eq((await list("nobody-at-all")).rows, [], "no match");
eq([(await list(null, 3, 0)).rows.length, (await list(null, 3, 6)).rows.length, (await list(null, 9999, 0)).rows.length], [3, 2, 8], "pages");
eq((await list(null, 1, 0)).rows[0].ref, null, "a row's referrer is its code, or none");
eq((await list("rohan")).rows[0].ref, g1.code, "shown by code");

// ── 8. Launch emails: only on the site owner's Send. ──
const claim = (platform, limit = 20, retry = false) => val(`select public.admin_app_waitlist_send_claim('owner', $1, $2, $3)`, [platform, limit, retry]);
const done = (platform, sent, failed) => val(`select public.admin_app_waitlist_send_done('owner', $1, $2::uuid[], $3::uuid[])`, [platform, sent, failed]);
eq(await claim("windows"), { r: "bad" }, "a platform that is none");
eq(await claim("ios"), { r: "no_url" }, "no store link, no launch: nothing is claimed");
eq(await val(`select count(*)::int from private.app_waitlist_sends`), 0, "nothing noted");
eq(await val(`select count(*)::int from public.notifications`), 0, "and nobody told");
eq(await set("ios_url", "https://apps.apple.com/in/app/tapturf/id1234567890"), "ok", "the App Store link");
eq((await state()).ios_url, "https://apps.apple.com/in/app/tapturf/id1234567890", "the page hears it");
await db.exec(`insert into private.suppressed values ('x2@example.test'); insert into private.email_prefs values ('${U(4)}', now());`);
const c1 = await claim("ios");
eq(c1.r, "ok", "claimed");
// Wants ios: dev (stopped), x1, x2 (bounced), x3, rohan (both, no address), meera (all emails off), asha. Kabir wants android.
eq(c1.list.map((p) => p.to).sort(), ["asha@example.test", "x1@example.test", "x3@example.test"], "only who wants this platform, never a stopped or bounced address, an account by its confirmed address");
ok(c1.list.every((p) => /^[0-9a-f]{64}$/.test(p.token) && typeof p.id === "string"), "each with its stop token");
eq(c1.list.find((p) => p.to === "asha@example.test").name, "Asha Rao", "and the account's own name");
eq((await db.query(`select w.email, w.user_id, s.state, s.note from private.app_waitlist_sends s join private.app_waitlist w on w.id = s.waitlist_id where s.state = 'skipped' order by s.note, w.email`)).rows.map((r) => `${r.email ?? "account"}:${r.note}`), ["account:no_address", "account:no_address", "x2@example.test:suppressed"], "skipped: accounts with no address to use, and the bounced one");
const told = (await db.query(`select user_id, type, title, message, metadata from public.notifications order by user_id`)).rows;
eq(told.map((n) => n.user_id), [U(1), U(2), U(4)], "each account that wants it is told in the app, once");
eq([told[0].type, told[0].title, told[0].message, told[0].metadata], ["app_launch", "The TapTurf app is here", "You asked us to tell you. TapTurf is now on the App Store.", { kind: "app_launch", platform: "ios" }], "the notice");
eq((await claim("ios")).list, [], "claimed once: a second Send finds nobody new");
eq(await val(`select count(*)::int from public.notifications`), 3, "and tells nobody again");
const ids = c1.list.map((p) => p.id);
eq(await done("ios", [ids[0], ids[1]], [ids[2]]), "ok", "what became of them");
eq(await done("windows", [], []), "bad", "a platform that is none");
const t2 = await val(`select public.admin_app_waitlist('owner')`);
eq([t2.sends.ios.sent, t2.sends.ios.failed, t2.sends.ios.skipped, t2.sends.ios.claimed, t2.sends.ios.waiting, t2.sent_today], [2, 1, 3, 0, 0, 2], "the status the admin sees");
ok(typeof t2.sends.ios.last === "string", "with when the last one went");
eq((await claim("ios")).list, [], "a failed one is not tried again by itself");
const again = await claim("ios", 20, true);
eq(again.list.map((p) => p.id), [ids[2]], "only when the site owner asks for the failed ones");
eq(await val(`select count(*)::int from public.notifications`), 3, "a retry tells nobody again");
eq(await done("ios", [ids[2]], []), "ok", "sent this time");
// Android has no link yet; with one, the daily cap holds across platforms.
eq(await claim("android"), { r: "no_url" }, "android: no link yet");
eq(await set("android_url", "https://play.google.com/store/apps/details?id=in.tapturf.app"), "ok", "the Play link");
eq(await set("send_daily_max", 4), "ok", "four a day");
const c2 = await claim("android");
eq([c2.r, c2.list.length], ["ok", 1], "three went today, so one more");
eq((await claim("android")).r, "capped", "then the day's cap");
eq(await set("send_daily_max", 0), "ok", "zero a day is a stop");
eq((await claim("android")).r, "capped", "nothing goes");
// Nobody but the functions wrote anything else.
eq(await val(`select count(*)::int from public.users`), 4, "no account was touched");

console.log(`app_waitlist.check: ${passed} checks passed`);
