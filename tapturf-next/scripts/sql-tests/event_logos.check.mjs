// Applies the live tournaments' files (20261021_live_matches.sql, the key checks of
// 20261021_accounts_usernames.sql, 20261102_live_tournaments.sql, 20261215, 20261128's activity log,
// 20261225_tournament_helpers.sql), 20261216_auctions.sql and then 20261228_event_logos.sql (twice) to an
// in-memory Postgres (PGlite) with stand-ins, and checks an auction's and a tournament's logo: the file's
// rules (additive, none of the destructive keywords even inside a word or a comment, no backslash, no
// function from before made again); who may set one (the auction's organiser; the tournament's organiser
// or a manager, never a scorer or a stranger) and what each refusal answers; that only a real picture of
// one of three types within 60000 bytes is kept, whatever is sent; that a version is never used twice and
// one taken off is served to nobody, its bytes written over; the 200 changes; that the picture and its
// version are read only while its auction or tournament is on; that taking either down writes the logo
// over and can never fail the take-down; that nothing else of an auction or a tournament changes; and
// the keys. Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/event_logos.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: event_logos.check.mjs <supabase/migrations>");
const NAME = "20261228_event_logos.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CASES = JSON.parse(fs.readFileSync(path.join(HERE, "../../lib/auction/rules.cases.json"), "utf8"));
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

// ── 1. The file's own rules ──
const code = NEW.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(NEW, /drop|delete|truncate/i, "none of the destructive keywords, not in a comment, not inside a word");
assert.ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(NEW, /[—–]/, "no em or en dashes");
assert.match(code.trimStart(), /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /cron\.|create policy|create index|alter table (?!private\.event_logos)/i, "no job, policy or index, and no table from before is altered");
passed += 5;
const NEW_FNS = ["private.event_logo_may", "private.event_logo_on", "private.event_logo_bytes_ok", "public.event_logo_set", "public.event_logo_clear", "public.event_logo", "public.event_logo_v", "private.event_logo_on_removed"];
eq([...NEW.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), NEW_FNS, "exactly these functions, every one new");
eq((code.match(/set search_path = ''/g) ?? []).length, NEW_FNS.length, "each with an empty search_path");
eq([...code.matchAll(/create table if not exists ([a-z_.]+)/g)].map((m) => m[1]), ["private.event_logos"], "one new table");
eq([...new Set([...code.matchAll(/insert into ([a-z_.]+)/g)].map((m) => m[1]))], ["private.event_logos"], "it writes its own table");
eq([...new Set([...code.matchAll(/update ([a-z_.]+) l\b/g)].map((m) => m[1]))], ["private.event_logos"], "and changes rows of its own table alone");
ok(/alter table private\.event_logos enable row level security;/.test(code) && /revoke all on private\.event_logos from public, anon, authenticated;/.test(code), "the table is nobody's to read");
eq([...code.matchAll(/create or replace trigger ([a-z_]+)\s+after update of status on ([a-z_.]+)/g)].map((m) => [m[1], m[2]]), [["auctions_logo_on_removed", "private.auctions"], ["tournaments_logo_on_removed", "private.tournaments"]], "two triggers, each only on a status change");

// ── 2. A database as production has it ──
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(`
create role anon; create role authenticated;
create schema private;
create schema cron;
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text not null, command text not null, active boolean not null default true);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as
  $$ insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
     on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
create table private.app_secrets (name text primary key, value text not null);
create table public.users (id uuid primary key, name character varying, email text, phone text, profile_image_url text);
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean default true);
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid references public.users (id), type text not null, title text not null, message text not null, metadata jsonb, is_read boolean default false, created_at timestamptz default now());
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
await db.exec(fs.readFileSync(`${M}/20261102_live_tournaments.sql`, "utf8"));
await db.exec(`begin; ${fs.readFileSync(`${M}/20261215_tournament_fixture_choices.sql`, "utf8")}; commit;`);
await db.exec(`begin; ${fs.readFileSync(`${M}/20261128_tournament_activity.sql`, "utf8")}; commit;`);

// Without the auctions, or without the managers and scorers, the file stops and says which it needs.
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /event_logos needs 20261216_auctions\.sql first/, "without the auctions it stops");
await db.exec("rollback");
await db.exec(fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8"));
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /event_logos needs 20261225_tournament_helpers\.sql first/, "without the managers and scorers it stops");
await db.exec("rollback");
passed += 2;
await db.exec(`begin; ${fs.readFileSync(`${M}/20261225_tournament_helpers.sql`, "utf8")}; commit;`);

const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [ASHA, RAVI, UMPIRE] = [1, 2, 3].map(U);
await db.exec(`
insert into public.users (id, name) values ('${ASHA}', 'Asha Rao'), ('${RAVI}', 'Ravi Kulkarni'), ('${UMPIRE}', 'Umpire Suresh');
insert into public.usernames (user_id, username, taggable) values ('${ASHA}', 'asha', true), ('${RAVI}', 'ravi_k', true), ('${UMPIRE}', 'umpire_suresh', true);
`);

const S = (c) => c.repeat(32);
const HOST = S("ab");
const STRANGER = S("cd");
const MANAGER = S("e1");
const SCORER = S("e2");
const NET = (n = 0) => String(n).padStart(32, "0");
const one = async (sql, params) => (await q(sql, params))[0].r;
const tSettings = { format: "league", legs: 1, matches: 0, playoffs: "none", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: null, starts: null, ends: null };
const fx = (id, home, away) => ({ id, stage: "league", slot: null, round: id, seq: id - 1, home, away, day: null, time: null, result: null });
const makeTournament = (c, net = NET()) => one(`select public.tournament_create($1, $2, $3, $4::jsonb, $5) as r`, ["live-key", c, HOST, JSON.stringify({ name: "Nashik Winter Cup", settings: tSettings, teams: ["Titans", "Strikers", "Royals"].map((name) => ({ name, short: null })), fixtures: [fx(1, 1, 2), fx(2, 2, 3)] }), net]);
const tUpdate = async (c, secret, op, d = {}) => (await one(`select public.tournament_update($1, $2, $3, $4, $5::jsonb) as r`, ["live-key", c, secret, op, JSON.stringify(d)])).r;
const tGet = (c) => one(`select public.tournament_get($1, $2) as r`, ["live-key", c]);
const team = (name, over = {}) => ({ name, short: null, color: "#e11d48", owner: null, purse: null, ...over });
const makeAuction = async (c, net = NET()) => one(`select public.auction_create($1, $2, $3, $4, $5::jsonb, $6) as r`, ["live-key", c, HOST, ASHA, JSON.stringify({ name: "Sunday Premier League", settings: CASES.settings, teams: [team("Titans"), team("Strikers", { color: "#0ea5e9" })] }), net]);
const aAct = async (c, op, d = {}, secret = HOST) => (await one(`select public.auction_act($1, $2, $3, $4, $5::jsonb) as r`, ["live-key", c, secret, op, JSON.stringify(d)])).r;
const aGet = (c) => one(`select public.auction_get($1, $2) as r`, ["live-key", c]);

// Pictures: the first bytes of each type, then filler.
const bytes = (head, n) => Buffer.concat([Buffer.from(head, "hex"), Buffer.alloc(Math.max(0, n - head.length / 2), 7)]);
const JPEG = (n = 400) => bytes("ffd8ffe0", n).toString("base64");
const PNG = (n = 400) => bytes("89504e470d0a1a0a", n).toString("base64");
const WEBP = (n = 400) => bytes("524946460000000057454250", n).toString("base64");
const set = (kind, c, secret, mime, data, key = "live-key") => one(`select public.event_logo_set($1, $2, $3, $4, $5, $6) as r`, [key, kind, c, secret, mime, data]);
const clear = (kind, c, secret, key = "live-key") => one(`select public.event_logo_clear($1, $2, $3, $4) as r`, [key, kind, c, secret]);
const logo = (kind, c, key = "live-key") => one(`select public.event_logo($1, $2, $3) as r`, [key, kind, c]);
const ver = (kind, c, key = "live-key") => one(`select public.event_logo_v($1, $2, $3) as r`, [key, kind, c]);
const rows = () => q(`select kind, code, mime, octet_length(data)::int as size, v, changes, encode(substring(data from 1 for 4), 'hex') as head from private.event_logos order by kind, code`);
const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname !~ '^event_logo' order by 1`);
const shape = async () => q(`select c.relname, (select count(*)::int from pg_attribute a where a.attrelid = c.oid and a.attnum > 0) as cols, (select count(*)::int from pg_constraint k where k.conrelid = c.oid) as checks from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private') and c.relkind = 'r' and c.relname <> 'event_logos' order by 1`);
const triggers = async () => q(`select c.relname, g.tgname from pg_trigger g join pg_class c on c.oid = g.tgrelid where not g.tgisinternal order by 1, 2`);

const T = "cup000000001";
const A = "auc000000001";
eq(await makeTournament(T), { r: "ok", rev: 1 }, "a tournament is made");
eq((await makeAuction(A)).r, "ok", "an auction is made");
eq((await one(`select public.tournament_attach($1, $2, $3, $4) as r`, ["account-key", T, HOST, ASHA])).r, "ok", "the tournament is kept with Asha's account");

const before = { fns: await fns(), shape: await shape(), triggers: await triggers(), t: await tGet(T), a: await aGet(A) };
await db.exec(`begin; ${NEW}; commit;`);
await db.exec(`begin; ${NEW}; commit;`); // safe to run again
eq(await fns(), before.fns, "every function from before is as it was");
eq(await shape(), before.shape, "no table from before gained or lost a column or a constraint");
eq((await triggers()).filter((r) => !/_logo_on_removed$/.test(r.tgname)), before.triggers, "every trigger from before is there");
eq((await triggers()).filter((r) => /_logo_on_removed$/.test(r.tgname)), [{ relname: "auctions", tgname: "auctions_logo_on_removed" }, { relname: "tournaments", tgname: "tournaments_logo_on_removed" }], "and the two new ones, once each after running the file twice");
eq(await rows(), [], "applying it writes nothing");
for (const f of ["event_logo_may(text, text, text)", "event_logo_on(text, text)", "event_logo_bytes_ok(text, bytea)", "event_logo_on_removed()"]) {
  eq((await q(`select has_function_privilege('anon', 'private.${f}', 'execute') as a, has_function_privilege('authenticated', 'private.${f}', 'execute') as b`))[0], { a: false, b: false }, `private.${f} is nobody's to call`);
}
eq((await q(`select has_table_privilege('anon', 'private.event_logos', 'select') as a, has_table_privilege('authenticated', 'private.event_logos', 'select') as b`))[0], { a: false, b: false }, "and the table is nobody's to read");

// ── 3. No logo yet ──
eq([await ver("tournament", T), await ver("auction", A), await logo("tournament", T), await logo("auction", A)], [0, 0, null, null], "before one is set: version 0 and no picture");

// ── 4. Who may ──
// The organiser adds a manager and a scorer; each one's phone takes its own secret.
eq((await one(`select public.tournament_helper_add($1, $2, $3, $4, $5) as r`, ["live-key", T, HOST, "ravi_k", "manager"])).r, "ok", "Ravi is made a manager");
eq((await one(`select public.tournament_helper_add($1, $2, $3, $4, $5) as r`, ["live-key", T, HOST, "umpire_suresh", "scorer"])).r, "ok", "the umpire a scorer");
eq((await one(`select public.tournament_helper_device($1, $2, $3, $4) as r`, ["account-key", T, RAVI, MANAGER])).r, "ok", "Ravi's phone has its secret");
eq((await one(`select public.tournament_helper_device($1, $2, $3, $4) as r`, ["account-key", T, UMPIRE, SCORER])).r, "ok", "and the umpire's");

eq(await set("tournament", T, STRANGER, "image/jpeg", JPEG()), { r: "forbidden" }, "a stranger's secret sets nothing");
eq(await set("tournament", T, SCORER, "image/jpeg", JPEG()), { r: "forbidden" }, "a scorer may not");
eq(await set("tournament", T, null, "image/jpeg", JPEG()), { r: "forbidden" }, "no secret, no logo");
eq(await set("tournament", T, "short", "image/jpeg", JPEG()), { r: "forbidden" }, "a secret that isn't one");
eq(await set("auction", A, STRANGER, "image/jpeg", JPEG()), { r: "forbidden" }, "a stranger sets no auction's logo");
eq(await set("auction", A, MANAGER, "image/jpeg", JPEG()), { r: "forbidden" }, "a tournament's manager is nobody to an auction");
eq(await set("tournament", T, HOST, "image/jpeg", JPEG(), "wrong"), { r: "unavailable" }, "a wrong key sets nothing");
eq(await set("tournament", T, HOST, "image/jpeg", JPEG(), null), { r: "unavailable" }, "no key sets nothing");
eq(await set("tournament", "nosuch000001", HOST, "image/jpeg", JPEG()), { r: "gone" }, "no such tournament");
eq(await set("auction", "nosuch000001", HOST, "image/jpeg", JPEG()), { r: "gone" }, "no such auction");
eq(await set("tournament", A, HOST, "image/jpeg", JPEG()), { r: "gone" }, "an auction's code is no tournament");
eq(await rows(), [], "none of those kept anything");

// ── 5. What a picture is ──
for (const [what, kind, c, mime, data] of [
  ["a kind it does not know", "team", T, "image/jpeg", JPEG()],
  ["no kind", null, T, "image/jpeg", JPEG()],
  ["a code that isn't one", "tournament", "BAD", "image/jpeg", JPEG()],
  ["a type it does not serve", "tournament", T, "image/gif", JPEG()],
  ["an SVG", "tournament", T, "image/svg+xml", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>".padEnd(60)).toString("base64")],
  ["no type", "tournament", T, null, JPEG()],
  ["no picture", "tournament", T, "image/jpeg", null],
  ["text that is not base64", "tournament", T, "image/jpeg", "not base64 at all !!".padEnd(40, "!")],
  ["base64 of a broken length", "tournament", T, "image/jpeg", JPEG().slice(0, -1)],
  ["bytes that are not a JPEG", "tournament", T, "image/jpeg", PNG()],
  ["bytes that are not a PNG", "tournament", T, "image/png", JPEG()],
  ["bytes that are not a WebP", "tournament", T, "image/webp", bytes("52494646000000004156492000", 400).toString("base64")],
  ["a script called a picture", "tournament", T, "image/png", Buffer.from("<script>alert(1)</script>".padEnd(60)).toString("base64")],
  ["a picture over 60000 bytes", "tournament", T, "image/jpeg", JPEG(60001)],
  ["a picture under 16 bytes", "tournament", T, "image/jpeg", JPEG(12) + ""],
]) {
  eq(await set(kind, c, HOST, mime, data), { r: "bad" }, `${what}: bad`);
}
eq(await rows(), [], "and nothing was kept");

// ── 6. Set, change, take off ──
eq(await set("tournament", T, HOST, "image/jpeg", JPEG(500)), { r: "ok", v: 1 }, "the organiser sets a JPEG: version 1");
eq(await rows(), [{ kind: "tournament", code: T, mime: "image/jpeg", size: 500, v: 1, changes: 1, head: "ffd8ffe0" }], "kept as bytes");
let got = await logo("tournament", T);
eq([got.mime, got.v, Buffer.from(got.data, "base64").length, Buffer.from(got.data, "base64").equals(Buffer.from(JPEG(500), "base64"))], ["image/jpeg", 1, 500, true], "and read back byte for byte");
eq(await ver("tournament", T), 1, "its version is 1");
eq(await set("tournament", T, MANAGER, "image/png", PNG(300)), { r: "ok", v: 2 }, "a manager changes it to a PNG: version 2");
eq((await rows())[0], { kind: "tournament", code: T, mime: "image/png", size: 300, v: 2, changes: 2, head: "89504e47" }, "the one row holds the new picture");
eq(await set("tournament", T, HOST, "image/webp", WEBP(60000)), { r: "ok", v: 3 }, "a WebP of exactly 60000 bytes: version 3");
eq(await clear("tournament", T, SCORER), { r: "forbidden" }, "a scorer cannot take it off");
eq(await clear("tournament", T, STRANGER), { r: "forbidden" }, "nor a stranger");
eq(await clear("tournament", T, HOST, "wrong"), { r: "unavailable" }, "nor a wrong key");
eq(await ver("tournament", T), 3, "it still shows");
eq(await clear("tournament", T, MANAGER), { r: "ok" }, "a manager takes it off");
eq((await rows())[0], { kind: "tournament", code: T, mime: "image/webp", size: 16, v: -3, changes: 3, head: "00000000" }, "the version is kept as a negative and the bytes are written over");
eq([await ver("tournament", T), await logo("tournament", T)], [0, null], "it is served to nobody");
eq(await clear("tournament", T, HOST), { r: "ok" }, "taking it off again answers ok and changes nothing");
eq((await rows())[0].v, -3, "the version stays");
eq(await set("tournament", T, HOST, "image/jpeg", JPEG(700)), { r: "ok", v: 4 }, "set again: version 4, never 3 or 1 again");
got = await logo("tournament", T);
eq([got.v, Buffer.from(got.data, "base64").length], [4, 700], "the new picture is the one served");
// The auction's own.
eq(await set("auction", A, HOST, "image/jpeg", JPEG(900)), { r: "ok", v: 1 }, "the auction's organiser sets its logo");
eq([await ver("auction", A), (await logo("auction", A)).v, await ver("tournament", T)], [1, 1, 4], "each has its own version");
eq((await rows()).map((r) => [r.kind, r.code, r.v]), [["auction", A, 1], ["tournament", T, 4]], "one row each");
// The keys of the reads.
for (const key of ["wrong", null]) {
  await assert.rejects(logo("auction", A, key), /bad key/, "the picture is read with the server's key only");
  await assert.rejects(ver("auction", A, key), /bad key/, "and so is its version");
  passed += 2;
}
eq([await logo("team", A), await ver("team", A), await logo("auction", "BAD"), await ver("auction", "BAD")], [null, 0, null, 0], "a kind or a code that isn't one reads as none");

// ── 7. Nothing else of the auction or the tournament moved ──
{
  const t = await tGet(T);
  eq([t.rev, t.settings, t.name], [before.t.rev, before.t.settings, before.t.name], "the tournament's own read is as it was: no rev spent, no setting touched");
  const a = await aGet(A);
  eq([a.rev, a.settings, a.teams.map((x) => x.logo)], [before.a.rev, before.a.settings, before.a.teams.map((x) => x.logo)], "and the auction's");
  eq((await q(`select count(*)::int as n from private.auction_images`))[0].n, 0, "an auction's own pictures are not touched");
}

// ── 8. Two hundred changes ──
{
  const T2 = "cup000000002";
  eq(await makeTournament(T2, NET(2)), { r: "ok", rev: 1 }, "another tournament");
  await db.exec(`insert into private.event_logos (kind, code, mime, data, v, changes) values ('tournament', '${T2}', 'image/jpeg', decode('${bytes("ffd8ffe0", 32).toString("hex")}', 'hex'), 199, 199)`);
  eq(await set("tournament", T2, HOST, "image/jpeg", JPEG()), { r: "ok", v: 200 }, "the 200th change is kept");
  eq(await set("tournament", T2, HOST, "image/jpeg", JPEG()), { r: "limit" }, "the 201st is refused");
  eq(await clear("tournament", T2, HOST), { r: "ok" }, "it can still be taken off");
  eq(await ver("tournament", T2), 0, "and is");
}

// ── 9. Taken down ──
eq(await tUpdate(T, HOST, "remove", {}), "ok", "the organiser takes the tournament down");
eq([await ver("tournament", T), await logo("tournament", T)], [0, null], "its logo is served to nobody");
eq((await rows()).find((r) => r.code === T), { kind: "tournament", code: T, mime: "image/jpeg", size: 16, v: -4, changes: 4, head: "00000000" }, "and its bytes are written over");
eq(await set("tournament", T, HOST, "image/jpeg", JPEG()), { r: "gone" }, "none can be set on one taken down");
eq(await clear("tournament", T, HOST), { r: "gone" }, "nor taken off");
eq(await aAct(A, "remove"), "ok", "the organiser takes the auction down");
eq([await ver("auction", A), await logo("auction", A)], [0, null], "its logo is served to nobody");
eq((await rows()).find((r) => r.code === A).head, "00000000", "and written over");
eq(await set("auction", A, HOST, "image/jpeg", JPEG()), { r: "gone" }, "none can be set on an auction taken down");
// A logo whose row could not be written over never stops a take-down: the trigger only warns.
{
  const T3 = "cup000000003";
  eq(await makeTournament(T3, NET(3)), { r: "ok", rev: 1 }, "a third tournament");
  eq((await set("tournament", T3, HOST, "image/png", PNG())).r, "ok", "with a logo");
  await db.exec(`create function private.test_refuse() returns trigger language plpgsql as $$ begin raise exception 'no writes today'; end; $$;
    create trigger test_refuse before update on private.event_logos for each row execute function private.test_refuse();`);
  eq(await tUpdate(T3, HOST, "remove", {}), "ok", "the take-down goes through though the logo could not be written over");
  eq((await tGet(T3)).status, "removed", "and it is down");
  eq([await ver("tournament", T3), await logo("tournament", T3)], [0, null], "its logo is still served to nobody: the read asks whether the tournament is on");
  await db.exec(`alter table private.event_logos disable trigger test_refuse`);
}
// A status change that is not a take-down leaves a logo alone.
{
  const A2 = "auc000000002";
  eq((await makeAuction(A2, NET(4))).r, "ok", "another auction");
  eq((await set("auction", A2, HOST, "image/jpeg", JPEG(333))).r, "ok", "with a logo");
  await db.exec(`update private.auctions set status = 'done' where code = '${A2}'`);
  eq([await ver("auction", A2), Buffer.from((await logo("auction", A2)).data, "base64").length], [1, 333], "a finished auction keeps its logo");
}

await db.close();
console.log(`event_logos: ${passed} checks passed`);
