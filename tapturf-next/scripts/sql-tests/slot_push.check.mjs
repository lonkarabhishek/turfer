// Applies 20270201_slot_push.sql (twice, then once more at the end) to an in-memory Postgres (PGlite) built as
// slot_reminders.check.mjs builds its own (owners_email.db.mjs, "all"), with the real 20261129_slot_reminders.sql and
// 20270111_expo_push.sql under it, so the push trigger and the email outbox are the real ones.
// Checks: the file's own text rules; it refuses without the files it needs; the job runs at 9:00 AM India time only;
// the mode starts owner_only (the site owner's accounts alone) and is never reset by a second run; who gets one and
// who never does (no app, the switch off, updated today, an email reminder that morning, a claim under 48 hours, a turf
// not listed or without a number, no claim at all); one notification for two turfs; the words, with the slot asks of
// the last 7 days only and never "book"; once an India day; the stop after 7 in a row and the restart after an update;
// the trigger hands each one to the phone push dispatch; the sample goes to the site owner's account alone; the switch's
// two functions; the grants; the job is made once and one stopped by hand stays stopped.
// Never touches a real database. Made-up people, numbers and turfs only.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/slot_push.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";
import { KEY } from "./games_lockdown.db.mjs";
import { ownersEmailDb } from "./owners_email.db.mjs";

const [M] = process.argv.slice(2);
const sql = fs.readFileSync(`${M}/20270201_slot_push.sql`, "utf8");
const reminders = fs.readFileSync(`${M}/20261129_slot_reminders.sql`, "utf8");
const expo = fs.readFileSync(`${M}/20270111_expo_push.sql`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

/* ---------------- the file itself ---------------- */
const code = sql.replace(/^--.*$/gm, "");
ok(sql.startsWith("set local lock_timeout = '5s';\n"), "starts by waiting 5 s at most for a lock");
ok(!/drop|delete|truncate/i.test(sql), "the words drop, delete and truncate are nowhere in it");
ok(!sql.includes(String.fromCharCode(92)), "no backslash anywhere");
ok(!/[—–]/.test(sql), "no em or en dashes");
ok(!/\bbook/i.test(code), "never says book in what it writes");
ok(!/alter\s+table\s+(public\.|private\.(?!slot_push_))/i.test(code), "alters no table from before");
ok(!/create\s+or\s+replace\s+function\s+(public|private)\.(?!slot_push_)/i.test(code), "replaces no function from before (all of its functions are slot_push_*)");
ok(!/(insert\s+into|update)\s+public\.(?!notifications)/i.test(code), "writes no public table but notifications");

const { build } = ownersEmailDb(PGlite, M);
{
  const bare = await build("confirmed");
  await assert.rejects(bare.exec(sql), /slot push: apply 20261129_slot_reminders\.sql and 20270111_expo_push\.sql first/, "without the files under it, it refuses");
  eq((await bare.query(`select to_regclass('private.slot_push_settings') t`)).rows[0].t, null, "and makes nothing then");
  await bare.close();
}

const db = await build("all");
await db.exec(reminders);
await db.exec(expo);
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const fn = async (name, args) => (await one(`select ${name}(${args.map((_, i) => `$${i + 1}`).join(", ")}) r`, args)).r;

// The clock: day 0 is 30 India days ago; the job's own time is 9:00 AM and 5 seconds.
const DAY0 = new Date(Date.now() + 330 * 60000 - 30 * 86400000).toISOString().slice(0, 10);
const day = (d) => new Date(Date.parse(`${DAY0}T00:00:00+05:30`) + d * 86400000 + 330 * 60000).toISOString().slice(0, 10);
const at = (d, hhmmss = "09:00:05") => new Date(`${day(d)}T${hhmmss}+05:30`).toISOString();

const U = (i) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, "0")}`;
const T = (i) => `bbbbbbbb-bbbb-4bbb-8bbb-${String(i).padStart(12, "0")}`;
const PEOPLE = {
  ASHA: 1, RAVI: 2, KIRAN: 3, NEHA: 4, OMAR: 5, MEERA: 6, DEV: 7, ISHA: 8, LATE: 9, PLAYER: 10, SITE: 11,
};
const P = Object.fromEntries(Object.entries(PEOPLE).map(([k, i]) => [k, U(i)]));
const phone10 = (who) => `90000003${String(PEOPLE[who]).padStart(2, "0")}`;
const { ADMIN_EMAIL } = ownersEmailDb(PGlite, M);
for (const [who, i] of Object.entries(PEOPLE)) {
  await q(`insert into public.users (id, name, phone, email, created_at) values ($1, $2, $3, $4, now() - interval '90 days')`,
    [U(i), `Stand-in ${who.toLowerCase()}`, `+91${phone10(who)}`, who === "SITE" ? ADMIN_EMAIL : `${who.toLowerCase()}.standin@example.com`]);
}
await q(`insert into private.test_proven select id from public.users`);
const TURFS = [
  [1, "Kings Turf Arena", true, "9000000401"], [2, "Dribble Den", true, "9000000402"], [3, "Dribble Den Box", true, "9000000403"],
  [4, "Third Turf", true, "9000000404"], [5, "Fourth Turf", true, "9000000405"], [6, "Fifth Turf", true, "9000000406"],
  [7, "Sixth Turf", true, "9000000407"], [8, "Closed Turf", false, "9000000408"], [9, "No Number Turf", true, null],
  [10, "New Claim Turf", true, "9000000410"], [11, "Site Test Turf", true, "9000000411"],
];
for (const [i, name, active, phone] of TURFS) {
  await q(`insert into public.turfs (id, name, slug, city, area, is_active, sports, owner_phone) values ($1, $2, $3, 'pune', 'Baner', $4, '["Football"]', $5)`,
    [T(i), name, name.toLowerCase().replace(/[^a-z]+/g, "-"), active, phone]);
}
const claim = (who, turf, days = 60) =>
  q(`insert into public.turf_owners (turf_id, user_key, status, via, name, role, user_id, created_at, decided_at)
     values ($1, $2, 'active', 'admin', $3, 'owner', $4, now() - make_interval(days => $5), now() - make_interval(days => $5))`,
    [T(turf), `p:${phone10(who)}`, `Stand-in ${who.toLowerCase()}`, P[who], days]);
await claim("ASHA", 1);
await claim("RAVI", 2);
await claim("RAVI", 3);
await claim("KIRAN", 4);
await claim("NEHA", 5);
await claim("OMAR", 6);
await claim("MEERA", 7);
await claim("DEV", 8);
await claim("ISHA", 9);
await claim("SITE", 11);
// Everyone with the app and notifications on, but Kiran.
let tk = 0;
for (const who of ["ASHA", "RAVI", "NEHA", "OMAR", "MEERA", "DEV", "ISHA", "LATE", "PLAYER", "SITE"]) {
  await q(`insert into private.expo_push_tokens (user_id, token, platform) values ($1, $2, 'ios')`, [P[who], `ExponentPushToken[standin${String(++tk).padStart(6, "0")}]`]);
}
// Slot asks at Kings Turf Arena: 3 in the last 7 days of day 1, one older.
for (const d of [1, 0, -3, -9]) {
  await q(`insert into private.slot_asks (turf_id, slot_date, slot_hour, minutes, created_at) values ($1, $2, 19, 60, $3)`, [T(1), day(d), at(d, "12:00:00")]);
}

/* ---------------- the file, twice ---------------- */
await db.exec(sql);
await db.exec(sql);
eq((await q(`select mode from private.slot_push_settings`)).map((r) => r.mode), ["owner_only"], "one settings row, owner_only to start");
eq((await q(`select jobname, schedule, command, active from cron.job where jobname = 'slot-push'`)),
  [{ jobname: "slot-push", schedule: "30 3 * * *", command: "select private.slot_push_run()", active: true }], "one job, 03:30 UTC (9:00 AM in India)");

// The late claim is made after the file, 1 day old.
await claim("LATE", 10, 1);
// Omar updated today before 9; Meera got the email reminder this morning; Neha turned the push off.
await q(`insert into private.turf_availability (turf_id, updated_at) values ($1, $2)`, [T(6), at(1, "08:10:00")]);
await q(`insert into private.email_outbox (user_id, kind, dedupe_key, refs, created_at) values ($1, 'reminder', 'slot_reminder:test', '{"about": "slots"}', $2)`, [P.MEERA, at(1, "09:00:01")]);
eq((await fn("public.slot_push_pref_set", [KEY, P.NEHA, false])).on, false, "Neha's switch off");

const pushes = async (who) => q(`select title, message, metadata, created_at from public.notifications where user_id = $1 and type = 'slot_push' order by created_at`, [P[who]]);

/* ---------------- when ---------------- */
eq((await fn("private.slot_push_run", [at(1, "08:59:59")])).r, "not_now", "not at 8:59");
eq((await fn("private.slot_push_run", [at(1, "10:00:00")])).r, "not_now", "not at 10:00");

/* ---------------- owner_only: the site owner alone ---------------- */
eq(await fn("private.slot_push_run", [at(1)]), { r: "ok", sent: 1, no_app: 0, emailed: 0, stopped: 0 }, "owner_only: one, to the site owner");
eq((await pushes("SITE")).length, 1, "the site owner got it");
eq((await pushes("ASHA")).length, 0, "Asha did not, in owner_only");

/* ---------------- on: every owner ---------------- */
await q(`update private.slot_push_settings set mode = 'on', updated_at = now()`);
eq(await fn("private.slot_push_run", [at(1)]), { r: "ok", sent: 2, no_app: 1, emailed: 1, stopped: 0 }, "on: Asha and Ravi; Kiran has no app; Meera got the email");
const [a1] = await pushes("ASHA");
eq(a1.title, "Mark today's free hours", "the title");
eq(a1.message, "Kings Turf Arena: players see free hours only for 24 hours after you update. Players asked for a slot 3 times in the last 7 days.", "Asha's words, with the asks of the last 7 days");
eq(a1.metadata, { turf_id: T(1), turf_ids: [T(1)], day: day(1), n: 1 }, "what it carries: the turf, the day, the count");
const [r1] = await pushes("RAVI");
eq(r1.message, "Dribble Den and 1 more: players see free hours only for 24 hours after you update.", "two turfs, one notification; no asks, no asks line");
for (const who of ["KIRAN", "NEHA", "OMAR", "MEERA", "DEV", "ISHA", "LATE", "PLAYER"]) eq((await pushes(who)).length, 0, `${who.toLowerCase()} got none`);
ok(!/\bbook/i.test(a1.message + r1.message), "never says book");
eq(await fn("private.slot_push_run", [at(1, "09:30:00")]), { r: "ok", sent: 0, no_app: 1, emailed: 1, stopped: 0 }, "a second run that morning sends nothing twice");

// The trigger already there hands each to the phone push dispatch.
const posts = await q(`select body from net.posts where url = 'https://www.tapturf.in/api/push/expo/dispatch'`);
const ids = (await q(`select id from public.notifications where type = 'slot_push' order by created_at`)).map((r) => r.id);
eq(posts.map((p) => (typeof p.body === "string" ? JSON.parse(p.body) : p.body).id).sort(), [...ids].sort(), "every one was posted to the phone push dispatch");

/* ---------------- the stop after 7, and the restart ---------------- */
for (let d = 2; d <= 7; d++) await fn("private.slot_push_run", [at(d)]);
const seven = await pushes("ASHA");
eq(seven.length, 7, "seven mornings in a row");
ok(seven[6].message.endsWith(" This is the last morning reminder until you next update."), "the 7th says it is the last");
eq((await fn("private.slot_push_run", [at(8)])).stopped >= 1, true, "the 8th morning: stopped");
eq((await pushes("ASHA")).length, 7, "no 8th");
await q(`insert into private.turf_availability (turf_id, updated_at) values ($1, $2) on conflict (turf_id) do update set updated_at = excluded.updated_at`, [T(1), at(8, "10:00:00")]);
await fn("private.slot_push_run", [at(9)]);
const after = await pushes("ASHA");
eq(after.length, 8, "after an update, it starts again the next morning");
eq(after[7].metadata.n, 1, "counted from 1 again");

/* ---------------- the switch ---------------- */
eq(await fn("public.slot_push_pref", [KEY, P.ASHA]), { r: "ok", owner: true, on: true }, "Asha: an owner, on");
eq(await fn("public.slot_push_pref", [KEY, P.PLAYER]), { r: "ok", owner: false, on: true }, "a player: not an owner (the app shows no switch)");
eq((await fn("public.slot_push_pref", ["wrong-key", P.ASHA])).r, "unavailable", "a wrong key");
eq((await fn("public.slot_push_pref", [KEY, U(999)])).r, "bad", "no such account");
eq((await fn("public.slot_push_pref_set", [KEY, P.ASHA, false])).on, false, "Asha turns it off");
await fn("private.slot_push_run", [at(10)]);
eq((await pushes("ASHA")).length, 8, "off: none");
eq((await fn("public.slot_push_pref_set", [KEY, P.ASHA, true])).on, true, "and on again");
await fn("private.slot_push_run", [at(11)]);
eq((await pushes("ASHA")).length, 9, "on: the next morning's comes");

/* ---------------- the sample ---------------- */
const s1 = await fn("private.slot_push_sample", [P.SITE]);
eq(s1.r, "ok", "a sample to the site owner");
eq((await one(`select title, message, metadata from public.notifications where id = $1`, [s1.id])),
  { title: "[Test] Mark today's free hours", message: "Your turf: players see free hours only for 24 hours after you update.", metadata: { sample: true } }, "labelled as a test");
eq((await fn("private.slot_push_sample", [P.ASHA])).r, "not_owner", "to anyone else: refused");

/* ---------------- grants ---------------- */
await q(`set role anon`);
await assert.rejects(q(`select * from private.slot_push_settings`), /permission denied/, "the settings are closed to the API roles");
await assert.rejects(q(`select * from private.slot_push_prefs`), /permission denied/, "the switches too");
await assert.rejects(q(`select private.slot_push_run()`), /permission denied/, "the job can't be run by the API roles");
await assert.rejects(q(`select private.slot_push_sample($1)`, [P.SITE]), /permission denied/, "nor the sample");
passed += 4;
eq((await one(`select public.slot_push_pref('wrong-key', $1) r`, [P.ASHA])).r.r, "unavailable", "the switch's read answers only the server key");
await q(`reset role`);

/* ---------------- again ---------------- */
await q(`select cron.alter_job((select jobid from cron.job where jobname = 'slot-push'), active := false)`);
await db.exec(sql);
eq((await q(`select active from cron.job where jobname = 'slot-push'`)).map((r) => r.active), [false], "a job stopped by hand stays stopped, and there is still one");
eq((await q(`select mode from private.slot_push_settings`)).map((r) => r.mode), ["on"], "the mode is never reset");

await db.close();
console.log(`slot_push: ${passed} checks passed`);
