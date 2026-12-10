// Applies 20261216_auctions.sql, 20270103_auctions_page.sql and then 20270104_auctions_all.sql (twice) and
// 20270104_auctions_all_notice.sql (twice) to an in-memory Postgres (PGlite) with stand-ins for what they read, and
// checks the site owner's ask of 10 Dec 2026 ("show regardless of if it's open or close etc. Sorted by time
// created at first. Show created date, last updated datetime"; and, asked, "List, and tell them"): every
// auction is listed unless its organiser chose Private, whenever it was set up and whatever its status; one
// list, the one set up last first, 100 at most, each card with when it was set up; never one taken down, one
// with no account or a private one; the organiser still named only through a public profile; each organiser
// of an older auction told once, and nobody else; and the files' own rules (two functions made again only
// from the bodies they were written against, nothing else changed, nothing written by the first file, safe
// to run again). Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auctions_all.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: auctions_all.check.mjs <supabase/migrations>");
const BASE = fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8");
const PAGE = fs.readFileSync(`${M}/20270103_auctions_page.sql`, "utf8");
const NAME = "20270104_auctions_all.sql";
const FILE = fs.readFileSync(`${M}/${NAME}`, "utf8");
const NOTICE = fs.readFileSync(`${M}/20270104_auctions_all_notice.sql`, "utf8");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CASES = JSON.parse(fs.readFileSync(path.join(HERE, "../../lib/auction/rules.cases.json"), "utf8"));
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

// ── The files' own rules ──
for (const [name, text] of [[NAME, FILE], ["the notice", NOTICE]]) {
  assert.doesNotMatch(text, /drop|delete|truncate/i, `${name}: none of the destructive keywords, not in a comment, not inside a word`);
  assert.ok(!text.includes(String.fromCharCode(92)), `${name}: no backslash anywhere`);
  assert.doesNotMatch(text, new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`), `${name}: no em or en dashes`);
  assert.match(text.replace(/^\s*--.*$/gm, "").trimStart(), /^set local lock_timeout = '5s';\n/, `${name}: starts with the lock timeout`);
  passed += 4;
}
const code = FILE.replace(/^\s*--.*$/gm, "");
eq([...FILE.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), ["private.auction_is_listed", "public.auction_browse"], "exactly these two functions are made again");
assert.doesNotMatch(code, /cron\.|create policy|create (?:or replace )?trigger|create index|create table|alter table|insert into|update private|grant |revoke /i, "no job, policy, trigger, index, table, grant or row");
passed++;
const noticeCode = NOTICE.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(noticeCode, /create |alter |grant |revoke |update /i, "the notice writes rows and nothing else");
eq((noticeCode.match(/insert into ([a-z_.]+)/g) ?? []), ["insert into public.notifications"], "into the notifications alone");
passed++;
const md5 = async (db, f) => (await db.query(`select md5(p.prosrc) as h from pg_proc p where p.oid = to_regprocedure($1)`, [f])).rows[0].h;

const PRELUDE = `
create role anon; create role authenticated;
create schema private;
create table private.app_secrets (name text primary key, value text not null);
insert into private.app_secrets values ('live_write', 'live-key');
create function private.live_key_ok(p_key text) returns boolean language sql stable security definer set search_path = '' as
  $$ select p_key is not null and p_key = (select s.value from private.app_secrets s where s.name = 'live_write') $$;
create schema cron;
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text not null, command text not null, active boolean not null default true);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as
  $$ insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
     on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command, active = true returning jobid $$;
`;

const PEOPLE = `
create table public.users (id uuid primary key, name text, email text, phone text, profile_image_url text);
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean not null default true);
create table private.verified (user_id uuid primary key);
create function private.user_verified(p_user_id uuid) returns boolean language sql stable set search_path = '' as
  $$ select exists (select 1 from private.verified v where v.user_id = p_user_id) $$;
create table private.player_badges (user_id uuid primary key, medal text, medals integer not null default 0);
`;
const NOTES = `create table public.notifications (id bigserial primary key, user_id uuid not null, type text not null, title text not null, message text not null, metadata jsonb, is_read boolean not null default false, created_at timestamptz not null default now());`;

// ── The guards ──
{
  const db = new PGlite();
  await db.exec(PRELUDE);
  await db.exec(BASE);
  await db.exec(PEOPLE);
  await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /auctions_all needs 20270103_auctions_page\.sql first/, "without the Auctions page's file it stops");
  await db.exec("rollback");
  await db.exec(`begin; ${PAGE}; commit;`);
  // A body it was not written against is left alone.
  await db.exec(`create or replace function public.auction_browse(p_key text) returns jsonb language sql stable security definer set search_path = '' as $$ select '{}'::jsonb $$;`);
  await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /public\.auction_browse is not the body it was written against/, "another body of the list is not replaced");
  await db.exec("rollback");
  await assert.rejects(db.exec(`begin; ${NOTICE}; commit;`), /relation "public\.notifications" does not exist|auctions_all_notice needs/, "the notice needs what it writes to");
  await db.exec("rollback");
  passed += 3;
  await db.close();
}

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(PRELUDE);
await db.exec(BASE);
await db.exec(PEOPLE);
await db.exec(NOTES);

const S1 = "ab".repeat(32);
const NET = (n = 0) => String(n).padStart(32, "0");
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const team = (name, over = {}) => ({ name, short: null, color: "#e11d48", owner: null, purse: null, ...over });
const data = (name, at = null) => ({ name, settings: { ...CASES.settings, at }, teams: [team("Titans", { owner: "Ravi Kulkarni" }), team("Strikers", { color: "#0ea5e9" }), team("Royals")] });
const player = (name) => ({ name, role: null, set: null, base: null, stats: {}, username: null });
const act = async (code, op, d = {}) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [code, S1, op, JSON.stringify(d)]))[0].r.r;
let made = 0;
const make = async (code, name, at = null) => {
  made++;
  const r = (await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5) as r`, [code, S1, U(made), JSON.stringify(data(name, at)), NET(made)]))[0].r;
  assert.equal(r.r, "ok", `created ${code}: ${JSON.stringify(r)}`);
  assert.equal(await act(code, "players_add", { players: ["Imran Shaikh", "Sachin Pawar", "Kedar Joshi", "Ajay More"].map(player) }), "ok");
  return U(made);
};
const C = (n) => `a${String(n).padStart(11, "0")}`;
const setListed = async (code, listed) => (await q(`select public.auction_listed_set('live-key', $1, $2, $3) as r`, [code, S1, listed]))[0].r;
const getListed = async (code) => (await q(`select public.auction_listed_get('live-key', $1, $2) as r`, [code, S1]))[0].r;
const browse = async (key = "live-key") => (await q(`select public.auction_browse($1) as r`, [key]))[0].r;
const host = async (code) => (await q(`select public.auction_host('live-key', $1) as r`, [code]))[0].r;
const person = async (id, name, username, taggable = true) => {
  await db.query(`insert into public.users (id, name, email, phone, profile_image_url) values ($1, $2, $3, $4, $5)`, [id, name, `${username}@example.com`, "+919999900000", `https://example.com/${username}.jpg`]);
  await db.query(`insert into public.usernames (user_id, username, taggable) values ($1, $2, $3)`, [id, username, taggable]);
};

// ── Auctions from before the page: every status, and every kind of organiser ──
const [OLD_LIVE, OLD_DONE, OLD_SETUP, OLD_PAUSED, OLD_SECOND, OLD_GONE, OLD_NOBODY, OLD_PRIVATE, OLD_PUBLIC, OLD_STRAY] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(C);
const asha = await make(OLD_LIVE, "Old Premier League");
const ravi = await make(OLD_DONE, "Old Cup");
const meera = await make(OLD_SETUP, "Old No Day League");
const gopi = await make(OLD_PAUSED, "Old Paused League");
await make(OLD_SECOND, "Asha's Second League");
const farah = await make(OLD_GONE, "Old Taken Down League");
await make(OLD_NOBODY, "Old Nobody's League");
const zoya = await make(OLD_PRIVATE, "Old Private League");
const kabir = await make(OLD_PUBLIC, "Old Public League");
const stray = await make(OLD_STRAY, "Old Stray League");
for (const c of [OLD_LIVE, OLD_DONE, OLD_PAUSED, OLD_GONE]) assert.equal(await act(c, "start"), "ok", `started ${c}`);
assert.equal(await act(OLD_DONE, "finish"), "ok");
assert.equal(await act(OLD_PAUSED, "pause"), "ok");
assert.equal(await act(OLD_GONE, "remove"), "ok");
await db.query(`update private.auctions set user_id = $2 where code = $1`, [OLD_SECOND, asha]);
await db.query(`update private.auctions set user_id = null where code = $1`, [OLD_NOBODY]);
// Set up over the last weeks, each on its own day; the finished one long ago, the paused one untouched for days.
await db.exec(`update private.auctions set created_at = now() - make_interval(days => 40 - (right(code, 2))::int), updated_at = now() - interval '10 days'`);
await db.query(`update private.auctions set updated_at = now() - interval '2 days' where code = $1`, [OLD_SECOND]);
for (const [id, name, u] of [[asha, "Asha Rao", "asha_rao"], [ravi, "Ravi Kumar", "ravi_kumar"], [meera, "Meera Nair", "meera_nair"], [gopi, "Gopi Menon", "gopi_menon"], [farah, "Farah Khan", "farah_khan"], [zoya, "Zoya Ali", "zoya_ali"], [kabir, "Kabir Das", "kabir_das"]]) await person(id, name, u);
void stray; // An organiser whose account is gone: no row in public.users.

await db.exec(`begin; ${PAGE}; commit;`);
// Two organisers had already chosen, one each way, before this file.
eq(await setListed(OLD_PRIVATE, false), { r: "ok", listed: false }, "one older organiser had picked Private");
eq(await setListed(OLD_PUBLIC, true), { r: "ok", listed: true }, "and one Public");
// Two set up after the page went up.
const [NEW_LIVE, NEW_PRIVATE] = [21, 22].map(C);
const nina = await make(NEW_LIVE, "Sunday Premier League", "2026-12-13T18:30");
const omar = await make(NEW_PRIVATE, "Office League");
await person(nina, "Nina Roy", "nina_roy");
await person(omar, "Omar Shah", "omar_shah");
assert.equal(await act(NEW_LIVE, "start"), "ok");
eq(await setListed(NEW_PRIVATE, false), { r: "ok", listed: false }, "a new one's organiser picks Private");

const before = await browse();
eq([Object.keys(before).sort(), before.live.map((c) => c.code), before.soon.length, before.done.length], [["done", "live", "r", "soon"], [NEW_LIVE, OLD_PUBLIC].filter((c) => c === NEW_LIVE), 0, 0], "before: three lists, and only the new one being run is on any (the older one made public is not started and has no day)");
eq(await getListed(OLD_LIVE), { r: "ok", listed: false, chosen: false }, "before: an older auction nobody chose is on no list");
eq(await host(OLD_LIVE), null, "and names nobody");

const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname !~ '^auction_(is_listed|browse)$' order by 1`);
const fnsBefore = await fns();
const rowsBefore = await q(`select code, status, paused, rev, writes, updated_at, created_at from private.auctions order by code`);
const chosenBefore = await q(`select code, listed, set_at from private.auction_listed order by code`);
const since = await q(`select at from private.auction_listed_since`);
const grants = async () => q(`select f, has_function_privilege('anon', f, 'execute') as anon, has_function_privilege('authenticated', f, 'execute') as auth from unnest(array['public.auction_browse(text)', 'private.auction_is_listed(text)']) f`);
const grantsBefore = await grants();
eq([await md5(db, "private.auction_is_listed(text)"), await md5(db, "public.auction_browse(text)")], ["ed5c1bf1371ec23bd759f08af82bee71", "6de3a8aae84afb25f4514ac7e1d904dc"], "the two bodies as production has them (20270103, applied 10 Dec 2026)");

await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`);
ok(true, "the file runs, and runs again");
const [hListed, hBrowse] = [await md5(db, "private.auction_is_listed(text)"), await md5(db, "public.auction_browse(text)")];
ok(FILE.includes(`'ed5c1bf1371ec23bd759f08af82bee71', '${hListed}'`) && FILE.includes(`'6de3a8aae84afb25f4514ac7e1d904dc', '${hBrowse}'`), "the guard names each body as it was and as it is now");
eq(await fns(), fnsBefore, "every other function is as it was");
eq(await q(`select code, status, paused, rev, writes, updated_at, created_at from private.auctions order by code`), rowsBefore, "no auction is touched");
eq(await q(`select code, listed, set_at from private.auction_listed order by code`), chosenBefore, "nobody's choice is written or changed");
eq(await q(`select at from private.auction_listed_since`), since, "when the page went up is kept");
eq(await grants(), grantsBefore, "the grants are as they were: the list for the app's keys, the rule for nobody");
eq((await q(`select count(*)::int as n from public.notifications`))[0].n, 0, "the file itself tells nobody");

// ── Every public auction, whatever its status, the one set up last first ──
eq(await browse("wrong"), { r: "unavailable" }, "the list needs the key");
eq(await browse(null), { r: "unavailable" }, "and is nothing without one");
let b = await browse();
eq(Object.keys(b).sort(), ["list", "r"], "one list");
eq(b.list.map((c) => c.code), [NEW_LIVE, OLD_STRAY, OLD_PUBLIC, OLD_SECOND, OLD_PAUSED, OLD_SETUP, OLD_DONE, OLD_LIVE], "the newest first: being run, paused for days, not started with no day, finished long ago, set up before the page or after");
ok(![OLD_PRIVATE, NEW_PRIVATE, OLD_GONE, OLD_NOBODY].some((c) => b.list.some((x) => x.code === c)), "never a private one (older or new), one taken down, or one kept with no account");
eq(b.list.map((c) => c.status), ["live", "setup", "setup", "setup", "live", "setup", "done", "live"], "each says where it stands");
eq(b.list.find((c) => c.code === OLD_PAUSED).paused, true, "a paused one says so");
{
  const c = b.list[0];
  eq(Object.keys(c).sort(), ["at", "code", "created", "host", "logo", "name", "paused", "players", "sold", "status", "teams", "updated"], "exactly these fields");
  eq([c.name, c.teams, c.players, c.sold, c.at, c.logo], ["Sunday Premier League", 3, 4, 0, "2026-12-13T18:30", 0], "its name, its counts and its day");
  ok(Number.isSafeInteger(c.created) && Math.abs(c.created - Date.now()) < 120_000 && Number.isSafeInteger(c.updated) && c.updated >= c.created, "when it was set up and when it last changed, in server ms");
  const old = b.list.find((x) => x.code === OLD_DONE);
  ok(Math.abs(old.created - (Date.now() - 38 * 86_400_000)) < 120_000 && Math.abs(old.updated - (Date.now() - 10 * 86_400_000)) < 120_000, "an old one's own days");
  ok(b.list.every((x, i) => i === 0 || b.list[i - 1].created >= x.created), "in the order they were set up, the last first");
}

// ── Public or Private is still the organiser's, and an older auction is now public until they say otherwise ──
eq(await getListed(OLD_LIVE), { r: "ok", listed: true, chosen: false }, "an older auction nobody chose is listed");
eq(await getListed(OLD_PRIVATE), { r: "ok", listed: false, chosen: true }, "one whose organiser picked Private stays private");
eq(await setListed(OLD_LIVE, false), { r: "ok", listed: false }, "its organiser picks Private");
ok(!(await browse()).list.some((c) => c.code === OLD_LIVE), "and it is off the list");
eq(await setListed(OLD_LIVE, true), { r: "ok", listed: true }, "public again");
ok((await browse()).list.some((c) => c.code === OLD_LIVE), "and back");

// ── Who organises it: named as before, only through a public profile, now for the older ones too ──
eq((await host(OLD_DONE))?.u, "ravi_kumar", "an older auction now names its organiser");
eq(b.list.find((c) => c.code === OLD_DONE).host, { u: "ravi_kumar", name: "Ravi Kumar", photo: "https://example.com/ravi_kumar.jpg", verified: false, m: null, n: 0 }, "on the list as on its page");
eq(b.list.find((c) => c.code === OLD_STRAY).host, null, "nobody for an account that is gone");
eq(await host(OLD_PRIVATE), null, "nor for a private one");
await db.query(`update public.usernames set taggable = false where user_id = $1`, [ravi]);
eq(await host(OLD_DONE), null, "a profile switched off is gone at the next read");
await db.query(`update public.usernames set taggable = true where user_id = $1`, [ravi]);
{
  const text = JSON.stringify(await browse());
  for (const secret of [asha, ravi, "@example.com", "+919999900000", "Zoya Ali", "Omar Shah", "Farah Khan", "Ravi Kulkarni", "Imran Shaikh", S1, "secret", "token", "user_id", "ip_hash"]) ok(!text.includes(secret), `the list never says ${secret}`);
}

// ── 100 at most ──
await db.exec(`
  insert into private.auctions (code, secret_hashes, name, settings, status, user_id, created_at, updated_at)
  select 'b' || lpad(g::text, 11, '0'), secret_hashes, 'League ' || g, settings, 'done', user_id, now() - make_interval(mins => g), now() - make_interval(mins => g)
    from private.auctions, generate_series(1, 130) g where code = '${NEW_LIVE}'`);
b = await browse();
eq([b.list.length, b.list[0].code, b.list[1].code, b.list[99].code], [100, NEW_LIVE, "b00000000001", "b00000000099"], "100 at most, the newest");
await db.exec(`update private.auctions set status = 'removed' where code like 'b%'`);

// ── The notice: each organiser of an older auction that is now listed, once ──
await db.exec(`begin; ${NOTICE}; commit;`);
const notes = async () => q(`select user_id, type, title, message, metadata, is_read from public.notifications order by user_id`);
let n = await notes();
eq(n.map((x) => x.user_id).sort(), [asha, ravi, meera, gopi].sort(), "the organisers of the older auctions nobody chose for: not one who picked Private or Public, not a new auction's, not one taken down, not an account that is gone");
ok(n.every((x) => x.type === "auction_now_listed" && x.title === "Your auction now shows on TapTurf's Auctions page" && x.is_read === false), "one kind of notice, unread");
{
  const a = n.find((x) => x.user_id === asha);
  // OLD_LIVE was made public by hand above, so it has a choice now: her other old one is the one named, alone.
  eq([a.metadata, a.message], [{ code: OLD_SECOND }, "Asha's Second League is now on TapTurf's Auctions page (tapturf.in/auctions), where anyone can find it. To keep an auction to people with its link, open its desk, tap Share and pick Private."], "it names the auction and says how to make it private");
  const m = n.find((x) => x.user_id === meera);
  eq(m.metadata, { code: OLD_SETUP }, "with the auction's code, for the link");
}
await db.exec(`begin; ${NOTICE}; commit;`);
eq((await notes()).length, n.length, "run again, it tells nobody twice");
// Someone with two older auctions is told once, of the one changed last, and that there are more.
{
  const d2 = new PGlite();
  await d2.exec(PRELUDE); await d2.exec(BASE); await d2.exec(PEOPLE); await d2.exec(NOTES);
  const mk = async (code, name, user) => { const r = (await d2.query(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5) as r`, [code, S1, user, JSON.stringify(data(name)), NET(Number(code.slice(-2)))])).rows[0].r; assert.equal(r.r, "ok", JSON.stringify(r)); };
  await mk(C(31), "First League", U(90));
  await d2.exec(`update private.auctions set created_at = now() - interval '9 days', updated_at = now() - interval '9 days'`);
  await mk(C(32), "Second League", U(91));
  await d2.exec(`update private.auctions set user_id = '${U(90)}', created_at = now() - interval '3 days', updated_at = now() - interval '1 day' where code = '${C(32)}'`);
  await d2.query(`insert into public.users (id, name) values ($1, 'Tara Sen')`, [U(90)]);
  await d2.exec(`begin; ${PAGE}; commit; begin; ${FILE}; commit; begin; ${NOTICE}; commit;`);
  const rows = (await d2.query(`select user_id, message, metadata from public.notifications`)).rows;
  eq(rows, [{ user_id: U(90), metadata: { code: C(32) }, message: "Second League is now on TapTurf's Auctions page (tapturf.in/auctions), where anyone can find it, and so are your other auctions. To keep an auction to people with its link, open its desk, tap Share and pick Private." }], "one notice for two auctions");
  await d2.close();
}

console.log(`auctions_all.check: ${passed} checks passed`);
await db.close();
