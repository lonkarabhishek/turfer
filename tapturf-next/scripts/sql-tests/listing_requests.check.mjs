// Applies 20261208_listing_requests.sql (twice) to an in-memory Postgres
// (PGlite) with stand-ins for what it calls (private.account_key_ok,
// public._is_site_owner, private.email_site_owner, public.users,
// public.notifications) and checks: the file's rules (additive, none of the
// destructive keywords even inside a word or a comment, no backslash,
// search_path '', nothing from before replaced); the grants (the table for
// nobody, the send for anon alone behind the server key, the admin's two for
// the site owner); a request only with the key and only in the shapes the
// form can send (lib/listing/request.ts); the same number and name kept
// once; the caps a number and a day; one notice to the site owner's own
// accounts and never more than ten a day, and that a failure there never
// fails the send; that a row holds nothing about who sent it; the admin's
// list (new first, the counts) and its marks. Never touches a real
// database. Made-up turfs and numbers.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/listing_requests.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: listing_requests.check.mjs <supabase/migrations>");
const NAME = "20261208_listing_requests.sql";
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
assert.doesNotMatch(code, /public\.turfs/, "writes and reads no turf: nothing is listed by this");
assert.doesNotMatch(code, /\bpolicy\b|\btrigger\b|cron\.schedule|references\s/i, "no policy, trigger, job or foreign key");
const TABLE = code.slice(code.indexOf("create table if not exists private.listing_requests ("), code.indexOf("\n);", code.indexOf("create table if not exists private.listing_requests (")));
assert.doesNotMatch(TABLE, /user|account|ip_|anon|device|email|network/i, "the table keeps no account, network address or device tag");
passed += 7;
const MADE = [...NEW.matchAll(/create or replace function (\w+)\.(\w+)\(/gi)].map((m) => `${m[1]}.${m[2]}`);
eq([...MADE].sort(), ["private.listing_line_ok", "public.admin_listing_request_set", "public.admin_listing_requests", "public.listing_request_add"], "exactly these four functions");
const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql") && f !== NAME);
for (const fn of MADE) {
  const [s, f] = fn.split(".");
  const re = new RegExp(`function\\s+${s}\\.${f}\\s*\\(`, "i");
  ok(!FILES.some((file) => re.test(fs.readFileSync(`${M}/${file}`, "utf8"))), `${fn} is new: nothing from before is replaced`);
}
eq([...code.matchAll(/create table if not exists (\w+\.\w+)/gi)].map((m) => m[1]), ["private.listing_requests"], "one table, private");
eq((code.match(/create index if not exists/g) ?? []).length, 2, "two indexes, each only if missing");
eq((code.match(/security definer/g) ?? []).length, 3, "the three public functions are security definer");
eq((code.match(/set search_path = ''/g) ?? []).length, 4, "each function has an empty search_path");
eq((code.match(/revoke all on function \w+\.\w+\([^)]*\) from public, anon, authenticated;/g) ?? []).length, 4, "each revoked from public, anon and authenticated");
eq((code.match(/insert into public\.notifications/g) ?? []).length, 1, "one write outside its own table: the site owner's notice");
for (const w of ["Replaced: none.", "The app works before this", "Nothing in this file writes public.turfs", "clear the row by hand"]) ok(NEW.replace(/\s*\n--\s*/g, " ").includes(w), `the header says ${w}`);

// ── 1. A database to run it on. ──
const db = new PGlite();
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const val = async (sql, params = []) => Object.values(await one(sql, params))[0];
const OWNER = "11111111-1111-4111-8111-111111111111";
const OWNER2 = "11111111-1111-4111-8111-222222222222";
const PLAYER = "22222222-2222-4222-8222-222222222222";
await db.exec(`
  create role anon; create role authenticated;
  create schema private;
  create table public.users (id uuid primary key, email text, phone text);
  insert into public.users values ('${OWNER}', 'o@example.test', null), ('${OWNER2}', null, '9000000001'), ('${PLAYER}', 'p@example.test', null);
  create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid, type text not null, title text not null, message text not null, metadata jsonb default '{}'::jsonb, is_read boolean default false, created_at timestamptz default now());
  create table public.switches (owner_yes boolean, notices_break boolean not null);
  insert into public.switches values (true, false);
  create function private.account_key_ok(p_key text) returns boolean language sql stable as $f$ select p_key = 'k' $f$;
  create function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as $f$ select owner_yes and p_firebase_token = 'owner' from public.switches $f$;
  create function private.email_site_owner(p_user_id uuid) returns boolean language plpgsql stable as $f$
  begin
    if (select notices_break from public.switches) then raise exception 'broken on purpose'; end if;
    return p_user_id in ('${OWNER}', '${OWNER2}');
  end $f$;
`);
await db.exec(NEW);
await db.exec(NEW);
passed++; // safe to run twice

// ── 2. Grants. ──
const can = (role, what, priv = "execute") => val(`select has_function_privilege($1, $2, $3)`, [role, what, priv]);
const ADD = "public.listing_request_add(text, text, text, text, text, text[], text, boolean, text, text, text, text)";
eq(await can("anon", ADD), true, "the send: anon, behind the server key");
eq(await can("authenticated", ADD), false, "the send: not authenticated");
for (const fn of ["public.admin_listing_requests(text, integer)", "public.admin_listing_request_set(text, uuid, text)"]) {
  eq(await can("anon", fn), true, `${fn}: callable, the site owner check inside is the gate`);
  eq(await can("authenticated", fn), true, fn);
}
eq(await can("anon", "private.listing_line_ok(text, integer, integer)"), false, "the helper is nobody's");
for (const role of ["anon", "authenticated"]) for (const p of ["select", "insert", "update"]) eq(await val(`select has_table_privilege($1, 'private.listing_requests', $2)`, [role, p]), false, `${role} cannot ${p} the table`);
eq(await val(`select relrowsecurity from pg_class where oid = 'private.listing_requests'::regclass`), true, "row level security is on");
eq(await val(`select count(*)::int from pg_policies where tablename = 'listing_requests'`), 0, "and no policy");

// ── 3. The send. ──
const base = { key: "k", name: "Kings Turf Arena", city: "Pune", area: "Baner", maps: "https://maps.app.goo.gl/AbC123xyz", sports: ["football", "box-cricket"], phone: "9820000001", whatsapp: true, hours: "6 AM to 12 AM", prices: "Rs 800 an hour", relation: "owner", note: null };
const add = async (o = {}) => {
  const a = { ...base, ...o };
  return (await val(`select public.listing_request_add($1, $2, $3, $4, $5, $6::text[], $7, $8, $9, $10, $11, $12)`, [a.key, a.name, a.city, a.area, a.maps, a.sports, a.phone, a.whatsapp, a.hours, a.prices, a.relation, a.note]));
};
const rows = () => val(`select count(*)::int from private.listing_requests`);
const notices = () => val(`select count(*)::int from public.notifications`);

eq(await add({ key: "no" }), { r: "unavailable" }, "without the server key: nothing");
eq(await add({ key: null }), { r: "unavailable" }, "a null key too");
eq(await rows(), 0, "and nothing kept");

const BAD = [
  { name: null }, { name: "K" }, { name: "x".repeat(81) }, { name: " Kings" }, { name: "Kings  Turf" }, { name: "Kings" + String.fromCharCode(10) + "Turf" }, { name: "Kings" + String.fromCharCode(9) + "Turf" },
  { city: null }, { city: "P" }, { city: "x".repeat(41) },
  { area: "" }, { area: "x".repeat(61) },
  { hours: "" }, { hours: "x".repeat(81) },
  { prices: "x".repeat(161) }, { note: "x".repeat(301) }, { note: " " },
  { phone: null }, { phone: "982000000" }, { phone: "98200000011" }, { phone: "5820000001" }, { phone: "+919820000001" }, { phone: "98200 00001" },
  { whatsapp: null },
  { relation: null }, { relation: "player" },
  { sports: null }, { sports: [] }, { sports: ["kabaddi"] }, { sports: ["football", "football"] }, { sports: ["Football"] },
  { sports: ["football", "box-cricket", "cricket", "badminton", "pickleball", "tennis", "basketball", "volleyball", "table-tennis"] },
  { maps: "http://maps.app.goo.gl/abc" }, { maps: "https://example.com/maps/place" }, { maps: "https://maps.app.goo.gl.evil.example/abc" }, { maps: "https://www.google.com/search?q=x" },
  { maps: "https://www.google.com/mapsfake" }, { maps: "https://maps.app.goo.gl/a b" }, { maps: "https://maps.app.goo.gl" }, { maps: "https://MAPS.app.goo.gl/abc" }, { maps: "https://maps.app.goo.gl/" + "a".repeat(300) }, { maps: "javascript:alert(1)" },
];
for (const b of BAD) eq(await add(b), { r: "bad" }, `bad: ${JSON.stringify(b).slice(0, 70)}`);
eq(await rows(), 0, "nothing that is no request is kept");
eq(await notices(), 0, "and nobody is told");

eq(await add(), { r: "ok" }, "a request is kept");
eq(await rows(), 1, "one row");
const row = await one(`select * from private.listing_requests`);
eq([row.name, row.city, row.area, row.maps, row.sports, row.phone, row.whatsapp, row.hours, row.prices, row.relation, row.note, row.status, row.handled_at], ["Kings Turf Arena", "Pune", "Baner", "https://maps.app.goo.gl/AbC123xyz", ["football", "box-cricket"], "9820000001", true, "6 AM to 12 AM", "Rs 800 an hour", "owner", null, "new", null], "as it was sent, new");
eq(Object.keys(row).sort(), ["area", "city", "created_at", "handled_at", "hours", "id", "maps", "name", "note", "phone", "prices", "relation", "sports", "status", "whatsapp"], "and nothing else in a row");

// The site owner's own accounts are told, once each.
const told = (await db.query(`select user_id, type, title, message, metadata, is_read from public.notifications order by user_id`)).rows;
eq(told.map((n) => n.user_id), [OWNER, OWNER2], "only the site owner's accounts");
eq([told[0].type, told[0].title, told[0].message, told[0].metadata, told[0].is_read], ["listing_request_new", "A turf was sent in on Ask TapTurf", "Kings Turf Arena, Pune. See it in Admin, under Turfs sent in.", { kind: "listing_request" }, false], "what the notice says");

// The same number and name again: ok, kept once, nobody told again.
eq(await add(), { r: "ok", again: true }, "sent again: ok");
eq(await add({ name: "KINGS TURF ARENA", city: "Mumbai" }), { r: "ok", again: true }, "whatever the case of the name");
eq(await rows(), 1, "still one row");
eq(await notices(), 2, "and no new notice");

// Each shape the form can send.
for (const [i, o] of [
  { name: "Arena Two", area: null, maps: null, hours: null, prices: null, note: null, whatsapp: false, relation: "manager", sports: ["other"] },
  { name: "Arena Three", maps: "https://www.google.com/maps/place/Kings+Turf/@18.5,73.8,17z", relation: "other", note: "two grounds" },
].entries()) eq(await add(o), { r: "ok" }, `shape ${i}`);
for (const [i, maps] of ["https://google.com/maps?q=18.5,73.8", "https://maps.google.com/?cid=123", "https://goo.gl/maps/abc", "https://www.google.co.in/maps", "https://g.co/kgs/abc", "https://share.google/abc"].entries())
  eq(await add({ name: `Maps ${i}`, phone: `98200001${String(i).padStart(2, "0")}`, maps }), { r: "ok" }, `a Maps link: ${maps}`);
eq(await add({ name: "किंग्स टर्फ", phone: "9820000300" }), { r: "ok" }, "a name in another script");

// The cap a number a day: three, whatever the names.
eq(await add({ name: "Arena Four" }), { r: "capped" }, "a fourth turf from one number in a day");
await db.exec(`update private.listing_requests set created_at = created_at - interval '2 days' where phone = '9820000001'`);
eq(await add({ name: "Arena Four" }), { r: "ok" }, "another day, it is taken");
eq(await add(), { r: "ok", again: true }, "the first one is still the same request within 30 days");
await db.exec(`update private.listing_requests set created_at = created_at - interval '31 days' where name = 'Kings Turf Arena'`);
eq(await add(), { r: "ok" }, "after 30 days it is a new one");

// Ten notices a day at most, and a failure there never fails the send.
for (let i = 0; i < 8; i++) await add({ name: `Flood ${i}`, phone: `98111111${String(i).padStart(2, "0")}` });
const after = await notices();
eq(after, 10, "ten notices in a day and no more (two accounts, the first five requests), however many are sent");
const rowsThen = await rows();
eq(await add({ name: "After the cap", phone: "9822222200" }), { r: "ok" }, "past the notice cap a request is still kept");
eq(await rows(), rowsThen + 1, "kept");
eq(await notices(), after, "with no notice");
await db.exec(`update public.notifications set created_at = created_at - interval '3 days'`);
await db.exec(`update public.switches set notices_break = true`);
const n0 = await notices();
eq(await add({ name: "Broken notice", phone: "9822222201" }), { r: "ok" }, "a notice that fails does not fail the send");
eq(await val(`select count(*)::int from private.listing_requests where name = 'Broken notice'`), 1, "the row is kept");
eq(await notices(), n0, "and no notice was written");
await db.exec(`update public.switches set notices_break = false`);

// The cap a day for everyone: 200.
await db.exec(`insert into private.listing_requests (name, city, sports, phone, relation) select 'Bulk ' || g, 'Pune', array['football'], '97' || lpad(g::text, 8, '0'), 'owner' from generate_series(1, 200) g`);
eq(await add({ name: "One too many", phone: "9833333300" }), { r: "capped" }, "past 200 in one India day");
await db.exec(`update private.listing_requests set created_at = created_at - interval '2 days' where name like 'Bulk %'`);
eq(await add({ name: "Next day", phone: "9833333301" }), { r: "ok" }, "and taken again the next day");

// ── 4. The admin's list and marks. ──
const list = (token = "owner", limit = 50) => val(`select public.admin_listing_requests($1, $2)`, [token, limit]);
const set = (id, status, token = "owner") => val(`select public.admin_listing_request_set($1, $2, $3)`, [token, id, status]);
await assert.rejects(() => list("someone"), /not allowed/, "the list: only the site owner");
await assert.rejects(() => list(null), /not allowed/, "no token: refused");
await db.exec(`update public.switches set owner_yes = null`);
await assert.rejects(() => list("owner"), /not allowed/, "anything but a plain yes is refused");
await db.exec(`update public.switches set owner_yes = true`);
passed += 3;
const total = await rows();
const l = await list();
eq([l.waiting, l.total, l.rows.length], [total, total, 50], "every row waits, 50 are returned");
eq((await list("owner", 9999)).rows.length, 200, "200 at most");
eq((await list("owner", 0)).rows.length, 1, "one at least");
eq(Object.keys(l.rows[0]).sort(), ["area", "at", "city", "handled_at", "hours", "id", "maps", "name", "note", "phone", "prices", "relation", "sports", "status", "whatsapp"], "a row's keys");
eq(l.rows[0].name, "Next day", "the newest first");

const first = l.rows[0].id;
await assert.rejects(() => set(first, "added", "someone"), /not allowed/, "marks: only the site owner");
passed++;
eq(await set(first, "done"), "bad", "a status that is not one");
eq(await set(null, "added"), "bad", "no id");
eq(await set("99999999-9999-4999-8999-999999999999", "added"), "gone", "no such row");
eq(await set(first, "added"), "ok", "marked added");
const marked = await one(`select status, handled_at is not null as handled from private.listing_requests where id = $1`, [first]);
eq(marked, { status: "added", handled: true }, "with when");
eq(await set(first, "added"), "ok", "marked the same again: ok");
const l2 = await list();
eq([l2.waiting, l2.total], [total - 1, total], "one fewer waits");
ok(l2.rows.every((r) => r.status === "new"), "the new ones come first");
await db.exec(`update private.listing_requests set status = 'declined', handled_at = now() where name like 'Bulk %'`);
const l3 = (await list("owner", 200)).rows;
const lastNew = l3.findLastIndex((r) => r.status === "new");
ok(l3.slice(0, lastNew + 1).every((r) => r.status === "new") && l3.slice(lastNew + 1).every((r) => r.status !== "new") && lastNew < l3.length - 1, "the new ones first, then the rest");
ok(l3.some((r) => r.id === first && r.status === "added" && r.handled_at), "the marked one is still listed, with when");
eq(await set(first, "declined"), "ok", "then declined");
eq(await set(first, "new"), "ok", "and back to new");
eq(await one(`select status, handled_at from private.listing_requests where id = $1`, [first]), { status: "new", handled_at: null }, "which clears when");
eq(await val(`select count(*)::int from public.notifications where type <> 'listing_request_new'`), 0, "nothing else is ever written to notifications");

console.log(`listing_requests: ${passed} checks passed`);
