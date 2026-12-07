// Applies 20261226_booking_emails.sql (twice, then once more at the end) to the in-memory Postgres (PGlite) the
// owners' email checks share (owners_email.db.mjs: the games, email and game confirmed files, the owners' side and
// their stand-ins), with 20261129_slot_reminders.sql on it (so private.email_job and private.email_prefs_all_off are
// the bodies this file starts from) and the booking requests' own table and helper functions taken word for word
// from 20261106_booking_requests.sql (private.booking_requests, booking_clock, booking_when, booking_owners,
// booking_state, booking_notify). The two notices are written through the real private.booking_notify, in the words
// public.booking_request_send and public.booking_request_cancel use.
// Checks: the file's own text rules; each of the two functions made again is its body from before plus the one
// block, and the guard refuses any other body; it refuses without the files it needs; the constants are the ones in
// lib/email/bookingEmail.ts; who is emailed (the owner and the manager, never staff, never an account with no
// confirmed address, the switch off, every email off, over the day's cap) and that the notification is written
// whatever happens to the email; one email per request and person; what the email is handed when it is sent (never
// a name, a number or a note) and every skip; a player's cancel; that every other email is written as before; the
// switch's two functions and "all off"; the grants; the file applied again changes nothing.
// Never touches a real database. Made-up people, numbers and addresses only.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/booking_emails.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { KEY } from "./games_lockdown.db.mjs";
import { ownersEmailDb } from "./owners_email.db.mjs";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: booking_emails.check.mjs <supabase/migrations>");
const NAME = "20261226_booking_emails.sql";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const sql = fs.readFileSync(`${M}/${NAME}`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };
const md5 = (s) => crypto.createHash("md5").update(s).digest("hex");
const { build, fnFrom, bodyOf, read } = ownersEmailDb(PGlite, M);

/* ---------------- the file itself ---------------- */
const code = sql.replace(/^\s*--.*$/gm, "");
ok(sql.startsWith("set local lock_timeout = '5s';\n"), "starts by waiting 5 s at most for a lock");
ok(!/drop|delete|truncate/i.test(sql), "the words drop, delete and truncate are nowhere in it (not even inside a word)");
ok(!sql.includes("\\"), "no backslash anywhere");
ok(!/[—–]/.test(sql), "no em or en dashes");
ok(!/create\s+table/i.test(sql), "makes no table");
ok(!/\breferences\b|foreign\s+key/i.test(code), "no foreign key");
ok(!/(alter|create)\s+policy|cron\./i.test(code), "no policy and no job");
eq([...code.matchAll(/alter\s+table\s+([\w.]+)/gi)].map((m) => m[1]), ["private.email_prefs"], "alters one table, private.email_prefs (one column)");
eq([...new Set([...code.matchAll(/insert\s+into\s+([\w.]+)/gi)].map((m) => m[1]))].sort(), ["private.email_outbox", "private.email_prefs"], "writes the outbox and the switches, nothing else");
ok(!/(insert\s+into|update)\s+public\./i.test(code), "writes no public table");
ok(!/player_name|player_phone|\.note\b/.test(code), "never reads the player's name, number or note");
const SLOTS = read("20261129_slot_reminders.sql");
const added = (was, now) => {
  const o = was.split("\n");
  const out = [];
  let i = 0;
  for (const line of now.split("\n")) {
    if (i < o.length && line === o[i]) i++;
    else out.push(line);
  }
  return { kept: i === o.length, lines: out };
};
{
  const was = bodyOf(SLOTS, "private.email_job");
  const now = bodyOf(sql, "private.email_job");
  eq(md5(was), "cbb5e19cae817c2ca3d04a683b858f0e", "private.email_job in 20261129_slot_reminders.sql is the body production has (md5 read from production on 7 Dec 2026)");
  const d = added(was, now);
  ok(d.kept, "email_job keeps every line of that body, in order");
  eq(d.lines, [
    "  -- 20261226_booking_emails.sql: a turf's people are emailed about a booking request, with a switch of its own.",
    "  if p_row.kind = 'reminder' and p_row.refs ->> 'about' = 'booking' then",
    "    return private.booking_email_job(p_row, v_to);",
    "  end if;",
  ], "and adds one block of 4 lines");
  const n = now.split("\n");
  const at = n.indexOf(d.lines[1]);
  ok(n[at - 3].includes("return private.slot_reminder_job(p_row, v_to);") && n[at + 3].includes("if not private.email_ok(p_row.user_id, p_row.kind) then"), "right after the slot reminder's own, before the game switches");
  ok(sql.includes(`started from  cbb5e19cae817c2ca3d04a683b858f0e\n--     becomes       ${md5(now)}\n`) && sql.includes(`'cbb5e19cae817c2ca3d04a683b858f0e', '${md5(now)}'`), "the header and the guard name both md5s");
}
{
  const was = bodyOf(SLOTS, "private.email_prefs_all_off");
  const now = bodyOf(sql, "private.email_prefs_all_off");
  eq(md5(was), "bacf35c06383d51a60e1b4662b969d1c", "private.email_prefs_all_off in 20261129_slot_reminders.sql is the body production has");
  const d = added(was, now);
  ok(d.kept, "it keeps every line of that body, in order");
  eq(d.lines, ["    new.bookings := false;"], "and adds the one line");
  ok(sql.includes(`started from  bacf35c06383d51a60e1b4662b969d1c\n--     becomes       ${md5(now)}\n`) && sql.includes(`'bacf35c06383d51a60e1b4662b969d1c', '${md5(now)}'`), "the header and the guard name both md5s");
}
const FNS = [...sql.matchAll(/create or replace function ((?:public|private)\.[a-z_0-9]+)\(/g)].map((m) => m[1]);
eq(FNS, ["private.email_prefs_all_off", "private.booking_email_on", "private.booking_email_delay_minutes", "private.booking_email_late_hours", "private.booking_email_on_notification", "private.booking_email_job", "private.email_job", "public.booking_email_pref", "public.booking_email_pref_set"], "exactly these functions");
{
  const EARLIER = fs.readdirSync(M).filter((f) => f.endsWith(".sql") && f < NAME).map(read);
  eq(FNS.filter((f) => EARLIER.some((t) => t.includes(`create or replace function ${f}(`))), ["private.email_prefs_all_off", "private.email_job"], "no other function from before is made again");
}
const TS = fs.readFileSync(path.join(ROOT, "lib/email/bookingEmail.ts"), "utf8");
eq([Number(/export const NEW_DELAY_MIN = (\d+);/.exec(TS)?.[1]), Number(/export const LATE_HOURS = (\d+);/.exec(TS)?.[1])], [2, 12], "lib/email/bookingEmail.ts has the two constants");

/* ---------------- the databases ---------------- */
const BOOKING = read("20261106_booking_requests.sql");
const BOOKING_PARTS = `${/create table if not exists private\.booking_requests \([^;]*\);/.exec(BOOKING)[0]}
${["private.booking_clock", "private.booking_when", "private.booking_owners", "private.booking_state", "private.booking_notify"].map((f) => fnFrom(BOOKING, f)).join("\n")}`;
{
  const bare = await build("all");
  await bare.exec(SLOTS);
  await assert.rejects(bare.exec(sql), /booking emails: apply 20261106_booking_requests\.sql, 20261110_email\.sql and 20261129_slot_reminders\.sql first/, "without the booking requests it refuses");
  passed++;
  eq((await bare.query(`select count(*)::int n from information_schema.columns where table_schema = 'private' and table_name = 'email_prefs' and column_name = 'bookings'`)).rows[0].n, 0, "and changes nothing: no column");
  await bare.exec(BOOKING_PARTS);
  await bare.exec(fnFrom(SLOTS, "private.email_job").replace("  v_players integer;\n", "  v_players integer;\n  v_other integer;\n"));
  await assert.rejects(bare.exec(sql), /booking emails: private\.email_job is not the body this file starts from/, "an email_job it does not know: refused");
  passed++;
  eq((await bare.query(`select count(*)::int n from pg_trigger where tgname = 'notifications_booking_email'`)).rows[0].n, 0, "and no trigger was made");
  await bare.close();
}

const db = await build("all");
await db.exec(SLOTS);
await db.exec(BOOKING_PARTS);
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const rpc = async (fn, args) => (await one(`select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")}) r`, args)).r;
await q(`update private.email_settings set value = 'on' where name = 'mode'`);

// People (made up) and their turfs.
const U = (i) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, "0")}`;
const T = (i) => `bbbbbbbb-bbbb-4bbb-8bbb-${String(i).padStart(12, "0")}`;
const R = (i) => `cccccccc-cccc-4ccc-8ccc-${String(i).padStart(12, "0")}`;
const PEOPLE = { ASHA: [1, "Asha Rao"], PRIYA: [3, "Priya Sharma"], KIRAN: [4, "Kiran Patil"], NEHA: [5, "Neha Joshi"], MEERA: [7, "Meera Iyer"], STAFF: [15, "Imran Shaikh"], PLAYER: [17, "Kabir Mehta"], OTHER: [18, "Leela Pillai"] };
const P = Object.fromEntries(Object.entries(PEOPLE).map(([k, [i]]) => [k, U(i)]));
const phone10 = (who) => `90000001${String(PEOPLE[who][0]).padStart(2, "0")}`;
const address = (who) => `${who.toLowerCase()}.standin@example.com`;
for (const [who, [i, name]] of Object.entries(PEOPLE)) {
  await q(`insert into public.users (id, name, phone, email, created_at) values ($1, $2, $3, $4, now() - interval '90 days')`, [U(i), name, `+91${phone10(who)}`, address(who)]);
}
// Google confirmed everyone's address but Kiran's.
await q(`insert into private.test_proven select id from public.users where id <> $1`, [P.KIRAN]);
for (const [i, name] of [[1, "Kings Turf Arena"], [4, "Kiran's Cage"], [5, "Neha's Nets"], [7, "Meera's Meadow"]]) {
  await q(`insert into public.turfs (id, name, slug, city, area, is_active, sports, owner_phone) values ($1, $2, $3, 'pune', 'Baner', true, '["Football"]', '9000000201')`, [T(i), name, name.toLowerCase().replace(/[^a-z]+/g, "-")]);
}
const claim = (who, turf, role = "owner", status = "active") =>
  q(`insert into public.turf_owners (turf_id, user_key, status, via, name, role, user_id, created_at, decided_at) values ($1, $2, $3, 'admin', $4, $5, $6, now() - interval '60 days', now() - interval '60 days')`,
    [T(turf), `p:${phone10(who)}`, status, PEOPLE[who][1], role, P[who]]);
await claim("ASHA", 1);
await claim("PRIYA", 1, "manager");
await claim("STAFF", 1, "staff");
await claim("KIRAN", 4);
await claim("NEHA", 5);
await claim("MEERA", 7);
// Meera turned every TapTurf email off before the file.
eq((await rpc("email_unsubscribe", [KEY, P.MEERA, "all"])).r, "ok", "Meera turned every TapTurf email off, before the file");

const before = { job: (await one(`select md5(prosrc) m from pg_proc where proname = 'email_job'`)).m, off: (await one(`select md5(prosrc) m from pg_proc where proname = 'email_prefs_all_off'`)).m };
eq(before, { job: "cbb5e19cae817c2ca3d04a683b858f0e", off: "bacf35c06383d51a60e1b4662b969d1c" }, "before the file: both functions are the bodies it starts from");
const others = () => q(`select p.oid::regprocedure::text f, md5(p.prosrc) h from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private') and p.proname not like 'booking_email%' and p.proname not in ('email_job', 'email_prefs_all_off') order by 1`);
const wasOthers = await others();
await db.exec(sql);
await db.exec(sql); // safe to run again
eq(await others(), wasOthers, "every other function is as it was");
eq((await one(`select md5(prosrc) m from pg_proc where proname = 'email_job'`)).m, md5(bodyOf(sql, "private.email_job")), "email_job is the body the file says");
eq((await one(`select count(*)::int n from pg_trigger where tgname = 'notifications_booking_email' and tgrelid = 'public.notifications'::regclass`)).n, 1, "one trigger after running it twice");
eq((await one(`select column_default d, is_nullable n from information_schema.columns where table_schema = 'private' and table_name = 'email_prefs' and column_name = 'bookings'`)), { d: "true", n: "NO" }, "the switch: on until turned off");
eq((await one(`select bookings b, slots s from private.email_prefs where user_id = $1`, [P.MEERA])), { b: false, s: false }, "an account with every email off before the file: this one is off too");
eq([(await one(`select private.booking_email_delay_minutes() v`)).v, (await one(`select private.booking_email_late_hours() v`)).v], [2, 12], "the constants are the ones in lib/email/bookingEmail.ts");
for (const f of FNS.filter((x) => x.startsWith("private."))) {
  const r = await one(`select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) x from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = $1`, [f.split(".")[1]]);
  eq(r.x, false, `${f} is nobody's to call`);
}
for (const f of ["booking_email_pref(text, uuid)", "booking_email_pref_set(text, uuid, boolean)"]) {
  eq(await one(`select has_function_privilege('anon', 'public.${f}', 'execute') a, has_function_privilege('authenticated', 'public.${f}', 'execute') u`), { a: true, u: true }, `public.${f}: the key is the gate`);
}

/* ---------------- who is emailed ---------------- */
// A request as public.booking_request_send writes it, and the notice it sends each of the turf's people.
const inDays = (d, hh = 19) => new Date(Date.parse(`${new Date(Date.now() + 330 * 60000 + d * 86400000).toISOString().slice(0, 10)}T${String(hh).padStart(2, "0")}:00:00+05:30`)).toISOString();
const request = async (n, turf, starts, hours = 2, status = "waiting") => {
  await q(`insert into private.booking_requests (id, turf_id, user_id, starts_at, hours, ends_at, note, player_name, player_phone, status)
           values ($1, $2, $3, $4::timestamptz, $5::int, $4::timestamptz + make_interval(hours => $5::int), 'Bringing ten players', 'Kabir Mehta', '+919000000117', $6)`, [R(n), T(turf), P.PLAYER, starts, hours, status]);
  return R(n);
};
const notify = async (n, turf, type = "booking_request") => {
  const { w, name } = await one(`select private.booking_when(b.starts_at, b.hours) w, (select t.name from public.turfs t where t.id = b.turf_id) as name from private.booking_requests b where b.id = $1`, [R(n)]);
  const [title, message] = type === "booking_request"
    ? ["New booking request", `A player asked for ${w} at ${name}. Confirm or decline it on myTapturf.`]
    : ["Booking cancelled", `A player cancelled ${w} at ${name}. Those hours are free again.`];
  return (await one(`select coalesce(sum(private.booking_notify(o, $1::text, $2::text, $3::text, jsonb_build_object('turfId', $4::uuid, 'requestId', $5::uuid))), 0)::int n from private.booking_owners($4::uuid) o`, [type, title, message, T(turf), R(n)])).n;
};
const rows = (where = "true", p = []) => q(`select o.user_id, o.kind, o.dedupe_key, o.refs, o.status, o.last_error, o.created_at, o.next_attempt_at from private.email_outbox o where o.refs ->> 'about' = 'booking' and ${where} order by o.user_id`, p);
const who = (list) => list.map((r) => Object.keys(P).find((k) => P[k] === r.user_id)).sort();
const notices = async (type) => (await one(`select count(*)::int n from public.notifications where type = $1`, [type])).n;

await request(1, 1, inDays(2));
eq(await notify(1, 1), 2, "a new request at Kings Turf Arena: its owner and its manager are told in the app (never staff)");
{
  const got = await rows();
  eq(who(got), ["ASHA", "PRIYA"], "and each gets an email queued");
  const a = got.find((r) => r.user_id === P.ASHA);
  eq([a.kind, a.status, a.dedupe_key, a.refs], ["reminder", "queued", `booking_owner:new:${R(1)}:${P.ASHA}`, { about: "booking", what: "new", request_id: R(1), turf_id: T(1) }], "kept as a reminder row about a booking: ids only");
  eq(Math.round((Date.parse(a.next_attempt_at) - Date.parse(a.created_at)) / 1000), 120, "due 2 minutes later");
  ok(!JSON.stringify(got).match(/Kabir|9000000117|Bringing/), "nothing of the player is in the outbox");
}
eq(await notify(1, 1), 2, "the same notice written again");
eq((await rows()).length, 2, "queues nothing twice");

await request(2, 4, inDays(2));
eq(await notify(2, 4), 1, "a request at Kiran's Cage: Kiran is told in the app");
eq((await rows(`o.user_id = $1`, [P.KIRAN])).length, 0, "but has no address Google confirmed, so no email is queued");

eq(await rpc("booking_email_pref_set", [KEY, P.PRIYA, false]), { r: "ok", owner: true, bookings: false }, "Priya turns these emails off");
await request(3, 1, inDays(3));
eq(await notify(3, 1), 2, "the next request at Kings Turf Arena: both are told in the app");
eq(who(await rows(`o.refs ->> 'request_id' = $1`, [R(3)])), ["ASHA"], "only Asha gets the email");

await request(4, 7, inDays(2));
eq(await notify(4, 7), 1, "a request at Meera's Meadow: she is told in the app");
eq((await rows(`o.user_id = $1`, [P.MEERA])).length, 0, "every TapTurf email off: no email");

// The 6 a day cap, every kind counted.
await q(`insert into private.email_outbox (user_id, kind, dedupe_key, refs, status, created_at) select $1, 'reminder', 'cap-test:' || g, '{}'::jsonb, 'sent', now() - interval '2 hours' from generate_series(1, 6) g`, [P.NEHA]);
await request(5, 5, inDays(2));
eq(await notify(5, 5), 1, "a request at Neha's Nets: she is told in the app");
eq((await rows(`o.user_id = $1`, [P.NEHA])).length, 0, "she has had 6 emails in a day: none queued");

// Other notices, and one with nothing to go by, queue nothing here.
const had = (await rows()).length;
for (const [type, meta] of [["booking_confirmed", { turfId: T(1), requestId: R(1) }], ["booking_declined", { turfId: T(1), requestId: R(1) }], ["game_tagged", {}], ["booking_request", {}], ["booking_request", { turfId: T(1), requestId: "nope" }], ["booking_request", { requestId: R(1) }]]) {
  await q(`insert into public.notifications (user_id, type, title, message, metadata, is_read) values ($1, $2, 'x', 'y', $3::jsonb, false)`, [P.ASHA, type, JSON.stringify(meta)]);
}
eq((await rows()).length, had, "a notice to a player, another kind of notice, and one without its turf and request: nothing queued");

// An email that cannot be queued never fails the notice.
await q(`alter table private.email_outbox add constraint no_request_six check (refs ->> 'request_id' is distinct from '${R(6)}')`);
await request(6, 1, inDays(4));
const told = await notices("booking_request");
eq(await notify(6, 1), 2, "a request whose email cannot be queued: its notices are written all the same");
eq([(await notices("booking_request")) - told, (await rows(`o.refs ->> 'request_id' = $1`, [R(6)])).length], [2, 0], "two notices, no email");

/* ---------------- what the email is handed, read when it is sent ---------------- */
const due = () => q(`update private.email_outbox set next_attempt_at = now() where status = 'queued' and refs ->> 'about' = 'booking'`);
await q(`insert into private.email_outbox (user_id, kind, dedupe_key, refs) values ($1, 'welcome', 'welcome-test', '{}'::jsonb)`, [P.PLAYER]);
await due();
{
  const c = await rpc("email_claim", [KEY, 20]);
  eq(c.r, "ok", "the send route's claim");
  const mine = c.jobs.filter((j) => j.kind === "booking_owner");
  eq(mine.map((j) => [Object.keys(P).find((k) => P[k] === j.user_id), j.turf.name]).sort(), [["ASHA", "Kings Turf Arena"], ["ASHA", "Kings Turf Arena"]], "Asha's two are handed to the route (Priya's, queued before she turned them off, is not)");
  const a = mine.find((j) => j.user_id === P.ASHA && j.slot && j.waiting === 2);
  const w1 = (await one(`select private.booking_when(b.starts_at, b.hours) w from private.booking_requests b where b.id = $1`, [R(1)])).w;
  const first = mine.find((j) => j.user_id === P.ASHA && j.slot === w1);
  ok(first && a, "Asha's job for the first request");
  eq([first.kind, first.group, first.to, first.name, first.path, first.what, first.turf, first.hours, first.waiting, first.attempt],
    ["booking_owner", "bookings", address("ASHA"), "Asha", `/my/turf/${T(1)}`, "new", { id: T(1), name: "Kings Turf Arena" }, 2, 2, 1],
    "its kind and group are its own, to her confirmed address, her first name, her turf's page on myTapturf, the hours, and the two other requests waiting there");
  ok(/^[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}, 7 PM to 9 PM$/.test(first.slot), `the hours in the request list's own words (${first.slot})`);
  ok(Math.abs(Date.parse(first.now) - Date.now()) < 60000, "and the time the job was written");
  ok(!/Kabir|9000000117|900000|Bringing/.test(JSON.stringify(mine)), "never the player's name, number or note, nor anyone's number");
  eq(c.jobs.filter((j) => j.user_id === P.PLAYER).map((j) => [j.kind, j.group]), [["welcome", "account"]], "a Welcome is written exactly as before");
  // Priya's was queued before she turned them off: it is claimed, then skipped as off.
  eq((await rows(`o.user_id = $1`, [P.PRIYA])).map((r) => [r.status, r.last_error]), [["skipped", "off"]], "the switch off since it was queued: skipped as off");
}

// One more email of each kind, queued by hand as the trigger does, then claimed.
let seq = 0;
const again = async (who, what, requestId, o = {}) => {
  await q(`update private.email_outbox set status = 'expired' where status in ('queued', 'sending')`);
  const { id } = await one(`insert into private.email_outbox (user_id, kind, dedupe_key, refs, created_at, next_attempt_at)
    values ($1, 'reminder', $2, $3::jsonb, now() - make_interval(hours => $4), now()) returning id`,
    [P[who], `booking_owner:again:${++seq}`, JSON.stringify({ about: "booking", what, request_id: requestId, turf_id: T(1) }), o.hours ?? 0]);
  const c = await rpc("email_claim", [KEY, 20]);
  return { job: c.jobs.find((j) => j.id === id), row: await one(`select status, last_error from private.email_outbox where id = $1`, [id]) };
};
eq((await again("ASHA", "new", R(1), { hours: 11 })).row.status, "sending", "11 hours after it was queued: still sent");
eq((await again("ASHA", "new", R(1), { hours: 13 })).row, { status: "skipped", last_error: "late" }, "13 hours after: never sent");
eq((await again("ASHA", "new", R(99))).row, { status: "skipped", last_error: "gone" }, "a request that is not there: gone");
eq((await again("ASHA", "sideways", R(1))).row, { status: "skipped", last_error: "gone" }, "a kind it does not know: gone");
eq((await again("OTHER", "new", R(1))).row, { status: "skipped", last_error: "not_yours" }, "an account that does not run that turf: not sent");
eq((await again("STAFF", "new", R(1))).row, { status: "skipped", last_error: "not_yours" }, "staff: not sent");
await q(`update private.booking_requests set status = 'confirmed', changed_by = 'owner', changed_at = now() where id = $1`, [R(1)]);
eq((await again("ASHA", "new", R(1))).row, { status: "skipped", last_error: "answered" }, "confirmed since it was queued: answered");
await q(`update private.booking_requests set status = 'declined' where id = $1`, [R(1)]);
eq((await again("ASHA", "new", R(1))).row, { status: "skipped", last_error: "answered" }, "declined: answered");
await request(7, 1, new Date(Date.now() - 60000).toISOString(), 1);
eq((await again("ASHA", "new", R(7))).row, { status: "skipped", last_error: "answered" }, "past its start (it has expired): nothing to answer");
await q(`update public.turf_owners set status = 'revoked' where user_id = $1`, [P.ASHA]);
eq((await again("ASHA", "new", R(3))).row, { status: "skipped", last_error: "not_yours" }, "her claim revoked since: not sent");
await q(`update public.turf_owners set status = 'active' where user_id = $1`, [P.ASHA]);
await q(`update private.email_settings set value = 'off' where name = 'mode'`);
eq((await again("ASHA", "new", R(3))).row, { status: "skipped", last_error: "mode_off" }, "emails off: skipped as every email is");
await q(`update private.email_settings set value = 'owner_only' where name = 'mode'`);
eq((await again("ASHA", "new", R(3))).row, { status: "skipped", last_error: "test_mode" }, "test mode: skipped for everyone but the site owner");
await q(`update private.email_settings set value = 'on' where name = 'mode'`);
await q(`insert into private.email_suppressions (address_hash, reason) values (md5($1), 'bounce')`, [address("ASHA")]);
eq((await again("ASHA", "new", R(3))).row, { status: "skipped", last_error: "suppressed" }, "an address that bounced: never emailed");
await q(`update private.email_suppressions set address_hash = md5('someone.else@example.com') where address_hash = md5($1)`, [address("ASHA")]);

/* ---------------- a player's cancel ---------------- */
await q(`update private.booking_requests set status = 'cancelled', changed_by = 'player', changed_at = now() where id = $1`, [R(3)]);
eq(await notify(3, 1, "booking_cancelled_by_player"), 2, "a player cancels a confirmed request: the turf's people are told in the app");
{
  const got = await rows(`o.refs ->> 'what' = 'cancelled'`);
  eq(who(got), ["ASHA"], "Asha gets the email (Priya's are off)");
  ok(Math.abs(Date.parse(got[0].next_attempt_at) - Date.parse(got[0].created_at)) < 1000, "due at once");
  const c = await rpc("email_claim", [KEY, 20]);
  const j = c.jobs.find((x) => x.kind === "booking_owner" && x.what === "cancelled");
  eq([j?.user_id, j?.group, j?.path, j?.turf?.name, j?.hours], [P.ASHA, "bookings", `/my/turf/${T(1)}`, "Kings Turf Arena", 2], "handed to the route as a cancel, with the hours and the turf");
}
eq((await again("NEHA", "cancelled", R(5))).row, { status: "skipped", last_error: "past" }, "a request that is not cancelled: no cancel email");
await q(`update private.booking_requests set status = 'cancelled', changed_by = 'owner' where id = $1`, [R(5)]);
eq((await again("NEHA", "cancelled", R(5))).row.last_error, "past", "one the turf itself cancelled: no email to the turf");
await q(`update private.booking_requests set status = 'cancelled', changed_by = 'player' where id = $1`, [R(7)]);
eq((await again("ASHA", "cancelled", R(7))).row, { status: "skipped", last_error: "past" }, "its hours have gone: nothing to say");

/* ---------------- the switch ---------------- */
eq(await rpc("booking_email_pref", ["wrong-key", P.ASHA]), { r: "unavailable" }, "booking_email_pref: the server key first");
eq(await rpc("booking_email_pref_set", ["wrong-key", P.ASHA, false]), { r: "unavailable" }, "booking_email_pref_set: the server key first");
eq(await rpc("booking_email_pref", [KEY, U(999)]), { r: "bad" }, "an account that is not there");
eq(await rpc("booking_email_pref_set", [KEY, P.ASHA, null]), { r: "bad" }, "on or off, nothing else");
eq(await rpc("booking_email_pref", [KEY, P.ASHA]), { r: "ok", owner: true, bookings: true }, "an owner: on until turned off");
eq(await rpc("booking_email_pref", [KEY, P.PRIYA]), { r: "ok", owner: true, bookings: false }, "a manager who turned them off");
eq(await rpc("booking_email_pref", [KEY, P.STAFF]), { r: "ok", owner: false, bookings: true }, "staff are not told of requests, so the switch is not theirs");
eq(await rpc("booking_email_pref", [KEY, P.PLAYER]), { r: "ok", owner: false, bookings: true }, "a player runs no turf");
eq(await rpc("slot_reminder_pref", [KEY, P.PRIYA]), { r: "ok", owner: true, slots: true }, "her slot reminders are still on: the two switches are apart");
eq((await rpc("slot_reminder_pref_set", [KEY, P.ASHA, false])).slots, false, "Asha turns slot reminders off");
eq((await rpc("booking_email_pref", [KEY, P.ASHA])).bookings, true, "and her booking emails stay on");
eq((await rpc("email_unsubscribe", [KEY, P.ASHA, "all"])).r, "ok", "Asha turns every TapTurf email off");
eq((await rpc("booking_email_pref", [KEY, P.ASHA])).bookings, false, "this one goes off with them");
eq(await rpc("booking_email_pref_set", [KEY, P.ASHA, true]), { r: "ok", owner: true, bookings: true }, "turned back on by itself");
eq((await rpc("slot_reminder_pref", [KEY, P.ASHA])).slots, false, "without bringing the slot reminders back");
await request(8, 1, inDays(5));
await notify(8, 1);
eq(who(await rows(`o.refs ->> 'request_id' = $1`, [R(8)])), ["ASHA"], "and the next request emails her again");

/* ---------------- the file again ---------------- */
{
  const snap = async () => ({
    fns: await q(`select p.oid::regprocedure::text f, md5(p.prosrc) h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') order by 1`),
    prefs: await q(`select user_id, bookings, slots, unsubscribed_all_at is null as open from private.email_prefs order by user_id`),
    outbox: (await one(`select count(*)::int n from private.email_outbox`)).n,
    triggers: await q(`select tgname from pg_trigger where tgrelid = 'public.notifications'::regclass and not tgisinternal order by 1`),
  });
  const was = await snap();
  await db.exec(sql);
  eq(await snap(), was, "applied again: every function, switch, row and trigger as it was");
  eq(was.triggers.map((t) => t.tgname), ["notifications_booking_email", "notifications_email", "notifications_push"], "the notices' three triggers");
}
await db.close();
console.log(`booking_emails.check: ${passed} checks passed`);
