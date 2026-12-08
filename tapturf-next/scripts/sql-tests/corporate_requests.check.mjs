// Applies 20270101_corporate_requests.sql (twice) to an in-memory Postgres
// (PGlite) with stand-ins for what it calls (private.account_key_ok,
// private.email_suppressed, private.email_site_owner, public._caller_key,
// public._is_admin_key, public.users, public.notifications) and checks: the
// file's rules (additive, none of the destructive keywords even inside a
// word or a comment, no backslash, search_path '', nothing from before
// replaced); the grants (the table for nobody, the two server-key functions
// for anon alone, the admin's two behind the site owner check); a request
// only with the key and only in the shapes the form can send
// (lib/corporate/request.ts, whose limits and lists are compared with the
// file's); a repeat within ten minutes kept once; the caps an address, a
// number and a day; whether a confirmation may be mailed; one notice to the
// site owner's own accounts, never more than ten a day, and a failure there
// never failing the request; that a row holds nothing about who sent it but
// what they typed; the mailed marks; the admin's list and its marks. Never
// touches a real database. Made-up offices, addresses and numbers.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/corporate_requests.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: corporate_requests.check.mjs <supabase/migrations>");
const NAME = "20270101_corporate_requests.sql";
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
assert.doesNotMatch(code, /public\.turfs/, "writes and reads no turf: nothing is reserved or listed by this");
assert.doesNotMatch(code, /\bpolicy\b|\btrigger\b|cron\.schedule|references\s/i, "no policy, trigger, job or foreign key");
const tableAt = code.indexOf("create table if not exists private.corporate_requests (");
const TABLE = code.slice(tableAt, code.indexOf("\n);", tableAt));
assert.doesNotMatch(TABLE, /user_id|account|ip_|anon|device|network/i, "the table keeps no account, network address or device tag");
passed += 7;
const MADE = [...NEW.matchAll(/create or replace function (\w+)\.(\w+)\(/gi)].map((m) => `${m[1]}.${m[2]}`);
eq([...MADE].sort(), ["private.corporate_text_ok", "public.admin_corporate_request_set", "public.admin_corporate_requests", "public.corporate_request_add", "public.corporate_request_mailed"], "exactly these five functions");
const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql") && f !== NAME);
for (const fn of MADE) {
  const [s, f] = fn.split(".");
  const re = new RegExp(`function\\s+${s}\\.${f}\\s*\\(`, "i");
  ok(!FILES.some((file) => re.test(fs.readFileSync(`${M}/${file}`, "utf8"))), `${fn} is new: nothing from before is replaced`);
}
eq([...code.matchAll(/create table if not exists (\w+\.\w+)/gi)].map((m) => m[1]), ["private.corporate_requests"], "one table, private");
eq((code.match(/create index if not exists/g) ?? []).length, 2, "two indexes, each only if missing");
eq((code.match(/security definer/g) ?? []).length, 4, "the four public functions are security definer");
eq((code.match(/set search_path = ''/g) ?? []).length, 5, "each function has an empty search_path");
eq((code.match(/revoke all on function \w+\.\w+\([^)]*\) from public, anon, authenticated;/g) ?? []).length, 5, "each revoked from public, anon and authenticated");
eq((code.match(/insert into public\.notifications/g) ?? []).length, 1, "one write outside its own table: the site owner's notice");
for (const w of ["Replaced: none.", "The app works before this file", "Nothing is reserved, charged or listed by any of this.", "clear the row by hand"]) ok(NEW.replace(/\s*\n--\s*/g, " ").includes(w), `the header says ${w}`);

// The form's lists and limits are the file's (lib/corporate/request.ts).
const TS = fs.readFileSync(new URL("../../lib/corporate/request.ts", import.meta.url), "utf8");
const listOf = (name) => {
  const at = TS.indexOf(`export const ${name} = [`);
  return [...TS.slice(at, TS.indexOf("] as const;", at)).matchAll(/^\s*\["([a-z-]+)",/gm)].map((m) => m[1]);
};
const sqlList = (name) => [...code.match(new RegExp(`${name} constant text\\[\\] := array\\[([^\\]]+)\\]`))[1].matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
eq(sqlList("v_sports"), listOf("SPORTS"), "the same sports, in the same order");
eq(sqlList("v_needs_all"), listOf("NEEDS"), "the same must-haves");
eq([...TABLE.match(/sport in \(([^)]+)\)/)[1].matchAll(/'([a-z-]+)'/g)].map((m) => m[1]), listOf("SPORTS"), "the table's own check too");
eq(listOf("KINDS"), ["match", "tournament", "regular"], "the kinds");
const limits = Object.fromEntries([...TS.match(/export const LIMITS = \{([^}]+)\}/)[1].matchAll(/(\w+): (\d+)/g)].map((m) => [m[1], Number(m[2])]));
eq(limits, { companyMin: 2, company: 80, nameMin: 2, name: 60, email: 120, cityMin: 2, city: 40, area: 60, budget: 80, note: 500, playersMin: 2, players: 500, grounds: 10, hoursMax: 12, daysAhead: 180 }, "the limits the file's checks are written to");
ok(/days_ahead constant integer := 180;/.test(code) && /max_email_day constant integer := 3;/.test(code) && /same_minutes constant integer := 10;/.test(code), "and the file's own constants");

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
  create table public.switches (notices_break boolean not null);
  insert into public.switches values (false);
  create table private.bounced (address text primary key);
  create function private.account_key_ok(p_key text) returns boolean language sql stable as $f$ select p_key = 'k' $f$;
  create function private.email_suppressed(p_address text) returns boolean language sql stable as $f$ select exists (select 1 from private.bounced b where b.address = p_address) $f$;
  create function public._caller_key(p_token text) returns text language sql stable as $f$ select case when p_token like 'key:%' then substr(p_token, 5) end $f$;
  create function public._is_admin_key(k text) returns boolean language sql stable as $f$ select k = 'the-owner' $f$;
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
const can = (role, what) => val(`select has_function_privilege($1, $2, 'execute')`, [role, what]);
for (const fn of ["public.corporate_request_add(text, jsonb)", "public.corporate_request_mailed(text, uuid, boolean, boolean)"]) {
  eq(await can("anon", fn), true, `${fn}: anon, behind the server key`);
  eq(await can("authenticated", fn), false, `${fn}: not authenticated`);
}
for (const fn of ["public.admin_corporate_requests(text, integer)", "public.admin_corporate_request_set(text, uuid, text)"]) {
  eq(await can("anon", fn), true, `${fn}: callable, the site owner check inside is the gate`);
  eq(await can("authenticated", fn), true, fn);
}
eq(await can("anon", "private.corporate_text_ok(text, integer, integer)"), false, "the helper is nobody's");
for (const role of ["anon", "authenticated"]) for (const p of ["select", "insert", "update"]) eq(await val(`select has_table_privilege($1, 'private.corporate_requests', $2)`, [role, p]), false, `${role} cannot ${p} the table`);
eq(await val(`select relrowsecurity from pg_class where oid = 'private.corporate_requests'::regclass`), true, "row level security is on");
eq(await val(`select count(*)::int from pg_policies where tablename = 'corporate_requests'`), 0, "and no policy");

// ── 3. A request. ──
const TODAY = await val(`select to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD')`);
const dayPlus = (n) => val(`select to_char((now() at time zone 'Asia/Kolkata')::date + $1::int, 'YYYY-MM-DD')`, [n]);
const SOON = await dayPlus(11);
const base = { company: "Acme India", name: "Asha Rao", email: "asha@acme.test", phone: "9820000001", whatsapp: true, city: "Pune", area: "Baner", sport: "box-cricket", kind: "match", date: SOON, flexible: true, start: "18:00", hours: 2, players: 16, grounds: 1, budget: "About 3000 an hour", needs: ["floodlights", "parking"], note: "Two teams of 8." };
const add = async (o = {}, key = "k") => val(`select public.corporate_request_add($1, $2::jsonb)`, [key, JSON.stringify({ ...base, ...o })]);
const raw = async (data, key = "k") => val(`select public.corporate_request_add($1, $2::jsonb)`, [key, data]);
const rows = () => val(`select count(*)::int from private.corporate_requests`);
const notices = () => val(`select count(*)::int from public.notifications`);

eq(await add({}, "no"), { r: "unavailable" }, "without the server key: nothing");
eq(await add({}, null), { r: "unavailable" }, "a null key too");
eq(await raw(null), { r: "bad" }, "no data");
eq(await raw("[]"), { r: "bad" }, "data that is no object");
eq(await rows(), 0, "and nothing kept");

const NL = String.fromCharCode(10);
const BAD = [
  { company: null }, { company: "A" }, { company: "x".repeat(81) }, { company: " Acme" }, { company: "Acme  India" }, { company: `Acme${NL}India` }, { company: "Acme www.acme.test" }, { company: "see https://acme.test" },
  { name: null }, { name: "A" }, { name: "x".repeat(61) }, { name: "Asha http://x" },
  { email: null }, { email: "asha" }, { email: "asha@acme" }, { email: "Asha@acme.test" }, { email: "a b@acme.test" }, { email: "asha@acme.test, boss@acme.test" }, { email: "asha..rao@acme.test" }, { email: "<asha@acme.test>" }, { email: `${"a".repeat(64)}@${"b".repeat(60)}.test` },
  { phone: null }, { phone: "982000000" }, { phone: "5820000001" }, { phone: "+919820000001" }, { phone: "98200 00001" },
  { whatsapp: null }, { whatsapp: "yes" }, { flexible: null }, { flexible: 1 },
  { city: null }, { city: "P" }, { city: "x".repeat(41) }, { city: "Pune ://" },
  { area: "" }, { area: "x".repeat(61) },
  { sport: null }, { sport: "chess" }, { sport: "Cricket" },
  { kind: null }, { kind: "party" },
  { date: null }, { date: "19-12-2026" }, { date: "2026-13-40" }, { date: await dayPlus(-2) }, { date: await dayPlus(182) },
  { start: "6 pm" }, { start: "24:00" }, { start: "18:60" },
  { hours: null }, { hours: "2" }, { hours: 0 }, { hours: 0.5 }, { hours: 12.5 }, { hours: 2.25 },
  { players: null }, { players: "16" }, { players: 1 }, { players: 501 }, { players: 16.5 }, { players: -4 },
  { grounds: null }, { grounds: 0 }, { grounds: 11 }, { grounds: 1.5 },
  { budget: "" }, { budget: "x".repeat(81) }, { budget: "www.x.test" },
  { needs: null }, { needs: "floodlights" }, { needs: ["a helicopter"] }, { needs: ["floodlights", "floodlights"] }, { needs: [1] }, { needs: ["Floodlights"] }, { needs: Array.from({ length: 13 }, () => "parking") },
  { note: "" }, { note: " " }, { note: "x".repeat(501) }, { note: "more at https://x.test" },
];
for (const b of BAD) eq(await add(b), { r: "bad" }, `bad: ${JSON.stringify(b).slice(0, 70)}`);
eq(await rows(), 0, "nothing that is no request is kept");
eq(await notices(), 0, "and nobody is told");

const first = await add();
eq([first.r, typeof first.id, /^CT-[0-9A-F]{6}$/.test(first.ref), first.mail, first.again], ["ok", "string", true, true, undefined], "a request is kept: an id, a reference, and its confirmation may be mailed");
eq(await rows(), 1, "one row");
const row = await one(`select *, to_char(day, 'YYYY-MM-DD') as d, hours::float8 as h from private.corporate_requests`);
eq([row.ref, row.company, row.name, row.email, row.phone, row.whatsapp, row.city, row.area, row.sport, row.kind, row.d, row.flexible, row.start_time, row.h, row.players, row.grounds, row.budget, row.needs, row.note, row.status, row.handled_at, row.team_mailed_at, row.them_mailed_at],
  [first.ref, "Acme India", "Asha Rao", "asha@acme.test", "9820000001", true, "Pune", "Baner", "box-cricket", "match", SOON, true, "18:00", 2, 16, 1, "About 3000 an hour", ["floodlights", "parking"], "Two teams of 8.", "new", null, null, null], "as it was sent, new, nothing mailed yet");
eq(Object.keys(row).filter((k) => !["d", "h"].includes(k)).sort(), ["area", "budget", "city", "company", "created_at", "day", "email", "flexible", "grounds", "handled_at", "hours", "id", "kind", "name", "needs", "note", "phone", "players", "ref", "sport", "start_time", "status", "team_mailed_at", "them_mailed_at", "whatsapp"].sort(), "the row's columns: what was typed, where it stands, which emails went");

// The site owner's own accounts are told, and nobody else.
eq(await db.query(`select user_id, type, title, message, metadata, is_read from public.notifications order by user_id`).then((r) => r.rows), [
  { user_id: OWNER, type: "corporate_request_new", title: "A corporate turf request came in", message: "Acme India, Pune. See it in Admin, under Corporate requests.", metadata: { kind: "corporate_request" }, is_read: false },
  { user_id: OWNER2, type: "corporate_request_new", title: "A corporate turf request came in", message: "Acme India, Pune. See it in Admin, under Corporate requests.", metadata: { kind: "corporate_request" }, is_read: false },
], "one notice each to the site owner's accounts: the office and the city, no person's name, number or address");

// The edges that are fine: the least a request can be, and the limits themselves.
const least = await add({ email: "least@acme.test", phone: "9820000002", area: null, start: null, budget: null, note: null, needs: [], hours: 1, players: 2, grounds: 10, date: TODAY, flexible: false, whatsapp: false });
eq(least.r, "ok", "the least a request can be, for today");
const most = await add({ email: "most@acme.test", phone: "9820000003", company: "x".repeat(80), name: "y".repeat(60), city: "z".repeat(40), area: "a".repeat(60), budget: "b".repeat(80), note: "n".repeat(500), hours: 12, players: 500, date: await dayPlus(180), start: "23:59", hours2: 1, needs: ["floodlights", "parking", "washrooms", "changing", "water", "equipment", "umpire", "scorer", "food", "seating", "covered", "invoice"] });
eq(most.r, "ok", "and the most, 180 days on, with every must-have");
eq(await add({ email: "half@acme.test", phone: "9820000004", hours: 2.5 }).then((a) => a.r), "ok", "half hours are taken");
ok(new Set([first.ref, least.ref, most.ref]).size === 3, "each has its own reference");

// The same request again within ten minutes: kept once.
const again = await add();
eq(again, { r: "ok", again: true, id: first.id, ref: first.ref }, "a repeat moments later is the same request: its id and reference, marked again");
eq(await add({ city: "PUNE", note: "sent twice" }), { r: "ok", again: true, id: first.id, ref: first.ref }, "the city's case and the note make no difference");
eq(await rows(), 4, "no new row");
eq(await notices(), 8, "and no new notice (two accounts, four requests)");
// Another day, sport or city is another request; and so is the same one after ten minutes.
eq(await add({ sport: "football" }).then((a) => [a.r, a.again]), ["ok", undefined], "another sport is another request");
await db.exec(`update private.corporate_requests set created_at = created_at - interval '11 minutes' where email = 'asha@acme.test'`);
eq(await add().then((a) => [a.r, a.again]), ["ok", undefined], "the same one after ten minutes is new (the third for this address today)");

// ── 4. The caps. ──
eq(await add({ date: await dayPlus(20) }), { r: "capped" }, "a fourth from one address in a day is not kept");
eq(await add({ email: "other@acme.test", date: await dayPlus(20) }), { r: "capped" }, "nor a fourth from one number");
eq(await add({ email: "other@acme.test", phone: "9820000009", date: await dayPlus(20) }).then((a) => a.r), "ok", "another address and number is fine");
await db.exec(`update private.corporate_requests set created_at = created_at - interval '1 day 1 hour' where email = 'asha@acme.test'`);
eq(await add({ date: await dayPlus(21) }).then((a) => a.r), "ok", "yesterday's do not count today");
const todays = () => val(`select count(*)::int from private.corporate_requests where created_at >= ((now() at time zone 'Asia/Kolkata')::date)::timestamp at time zone 'Asia/Kolkata'`);
const before = await todays();
await db.exec(`insert into private.corporate_requests (ref, company, name, email, phone, city, sport, kind, day, hours, players, grounds)
  select 'CT-' || upper(lpad(to_hex(g), 6, '0')), 'Filler ' || g, 'Someone', 'f' || g || '@fill.test', (9000000000 + g)::text, 'Pune', 'cricket', 'match', current_date + 5, 2, 10, 1 from generate_series(1, 200 - ${before}) g`);
eq(await todays(), 200, "200 today");
eq(await add({ email: "late@acme.test", phone: "9820000077" }), { r: "capped" }, "the 201st in a day is not kept");
await db.exec(`update private.corporate_requests set created_at = created_at - interval '2 days' where email like '%@fill.test'`);

// ── 5. Whether the confirmation may be mailed. ──
await db.exec(`insert into private.bounced values ('bounced@acme.test')`);
const b = await add({ email: "bounced@acme.test", phone: "9820000010" });
eq([b.r, b.mail], ["ok", false], "an address that bounced or complained before: kept, and no confirmation is to be sent");

// ── 6. Notices: ten a day at most, and a failure never fails the request. ──
const told = await val(`select count(distinct created_at)::int from public.notifications where type = 'corporate_request_new'`);
ok(told >= 1, "notices were written");
await db.exec(`update public.notifications set created_at = now() - interval '2 days'`);
for (let i = 0; i < 6; i++) await add({ email: `n${i}@acme.test`, phone: `98200001${String(i).padStart(2, "0")}` });
eq(await val(`select count(*)::int from public.notifications where created_at > now() - interval '1 day'`), 10, "after ten notices in a day no more are written (two accounts a request, so the fifth request is the last told)");
await db.exec(`update public.notifications set created_at = now() - interval '2 days'; update public.switches set notices_break = true`);
const n0 = await notices();
eq(await add({ email: "quiet@acme.test", phone: "9820000200" }).then((a) => a.r), "ok", "when the notice cannot be written the request is still kept");
eq(await notices(), n0, "and no notice");
await db.exec(`update public.switches set notices_break = false`);
eq(await val(`select count(*)::int from public.notifications where type <> 'corporate_request_new'`), 0, "nothing else is ever written to notifications");

// ── 7. Which emails went. ──
const mailed = (id, team, them, key = "k") => val(`select public.corporate_request_mailed($1, $2, $3, $4)`, [key, id, team, them]);
eq(await mailed(first.id, true, true, "no"), { r: "unavailable" }, "the marks need the server key");
eq(await mailed("99999999-9999-4999-8999-999999999999", true, true), { r: "none" }, "no such request");
eq(await mailed(first.id, true, false), { r: "ok" }, "the team's went");
const m1 = await one(`select team_mailed_at, them_mailed_at from private.corporate_requests where id = $1`, [first.id]);
ok(m1.team_mailed_at !== null && m1.them_mailed_at === null, "only the team's is noted");
eq(await mailed(first.id, true, true), { r: "ok" }, "then the sender's");
const m2 = await one(`select team_mailed_at, them_mailed_at from private.corporate_requests where id = $1`, [first.id]);
ok(m2.them_mailed_at !== null && String(m2.team_mailed_at) === String(m1.team_mailed_at), "each is noted once: the first time stays");
eq(await mailed(first.id, false, false), { r: "ok" }, "a call that says neither went changes nothing");
eq(await one(`select team_mailed_at is not null as t, them_mailed_at is not null as m from private.corporate_requests where id = $1`, [first.id]), { t: true, m: true }, "and takes nothing back");

// ── 8. The site owner's list and marks. ──
const list = (token, limit = 100) => val(`select public.admin_corporate_requests($1, $2)`, [token, limit]);
const set = (token, id, status) => val(`select public.admin_corporate_request_set($1, $2, $3)`, [token, id, status]);
for (const t of [null, "", "key:someone-else", "the-owner"]) {
  eq(await list(t), { error: "forbidden" }, `the list is the site owner's alone (${t})`);
  eq(await set(t, first.id, "done"), { error: "forbidden" }, `and so are the marks (${t})`);
}
const all = await list("key:the-owner", 500);
const total = await rows();
eq([all.r, all.total, all.waiting, all.list.length], ["ok", total, total, 200], "everything waits, and the list stops at 200");
const mine = all.list.find((x) => x.id === first.id);
eq({ ...mine, at: typeof mine.at }, { id: first.id, ref: first.ref, status: "new", at: "number", company: "Acme India", name: "Asha Rao", email: "asha@acme.test", phone: "9820000001", whatsapp: true, city: "Pune", area: "Baner", sport: "box-cricket", kind: "match", date: SOON, flexible: true, start: "18:00", hours: 2, players: 16, grounds: 1, budget: "About 3000 an hour", needs: ["floodlights", "parking"], note: "Two teams of 8.", team_mailed: true, them_mailed: true }, "a row as the admin reads it");
eq((await list("key:the-owner", 3)).list.length, 3, "the limit asked for");
eq(await set("key:the-owner", first.id, "booked"), { r: "bad" }, "a mark that is not one");
eq(await set("key:the-owner", null, "done"), { r: "bad" }, "no id");
eq(await set("key:the-owner", "99999999-9999-4999-8999-999999999999", "done"), { r: "none" }, "no such request");
eq(await set("key:the-owner", first.id, "working"), { r: "ok" }, "marked working");
eq(await one(`select status, handled_at is not null as h from private.corporate_requests where id = $1`, [first.id]), { status: "working", h: true }, "with when");
const after = await list("key:the-owner", 500);
eq([after.waiting, after.total], [total - 1, total], "one fewer waits");
await db.exec(`update private.corporate_requests set status = 'done', handled_at = now() where email like '%@fill.test' and phone::bigint % 4 <> 0`);
const mixed = (await list("key:the-owner", 500)).list;
const news = mixed.filter((x) => x.status === "new").length;
ok(news > 10 && news < mixed.length && mixed.slice(0, news).every((x) => x.status === "new") && mixed.slice(news).every((x) => x.status !== "new"), "the new ones come first");
ok(mixed.slice(1, news).every((x, i) => x.at <= mixed[i].at), "and among them the newest first");
eq(await set("key:the-owner", first.id, "new"), { r: "ok" }, "and back to new");
eq(await one(`select status, handled_at from private.corporate_requests where id = $1`, [first.id]), { status: "new", handled_at: null }, "which clears when");
const n1 = await notices();
for (const s of ["done", "declined"]) eq(await set("key:the-owner", first.id, s), { r: "ok" }, `marked ${s}`);
eq(await notices(), n1, "a mark tells nobody");

console.log(`corporate_requests: ${passed} checks passed`);
