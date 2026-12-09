// Applies 20261216_auctions.sql and then 20270103_auctions_page.sql (twice) to an in-memory Postgres (PGlite)
// with stand-ins for what they read (Supabase's roles, the key check, pg_cron as it is shaped), and checks the
// Auctions page's rules (the site owner, 10 Dec 2026): an auction is listed when its organiser chose Public, or
// chose nothing and it was set up after the page went up; one set up before, with nothing chosen, is not
// listed until its organiser says so; only its organiser can choose; one taken down or without an account is
// never listed; which list an auction is on (being run, coming up, finished) and for how long; that the list
// names its organiser only for a public auction and only while their profile is public, and never names a
// player, an owner or a secret; and the file's own rules (additive, nothing
// from before changed, safe to run again without moving the day the page went up). Never touches a real
// database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auctions_page.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: auctions_page.check.mjs <supabase/migrations>");
const BASE = fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8");
const NAME = "20270103_auctions_page.sql";
const FILE = fs.readFileSync(`${M}/${NAME}`, "utf8");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CASES = JSON.parse(fs.readFileSync(path.join(HERE, "../../lib/auction/rules.cases.json"), "utf8"));
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

// ── The file's own rules ──
const code = FILE.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive keywords, not in a comment, not inside a word");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(FILE, new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`), "no em or en dashes");
assert.match(code.trimStart(), /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /cron\.|create policy|create (?:or replace )?trigger|create index|alter table (?!private\.auction_listed(?:_since)? enable row level security)/i, "no job, policy, trigger or index, and no table from before is altered");
passed += 5;
const FNS = ["private.auction_is_listed", "private.auction_host_of", "public.auction_host", "public.auction_listed_set", "public.auction_listed_get", "public.auction_browse"];
eq([...FILE.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), FNS, "exactly these functions");
eq((code.match(/set search_path = ''/g) ?? []).length, FNS.length, "each with an empty search_path");
eq([...code.matchAll(/create table if not exists ([a-z_.]+)/g)].map((m) => m[1]), ["private.auction_listed", "private.auction_listed_since"], "two new tables");
for (const t of ["private.auction_listed", "private.auction_listed_since"]) {
  ok(code.includes(`alter table ${t} enable row level security;`) && code.includes(`revoke all on ${t} from public, anon, authenticated;`), `${t} is nobody's to read`);
}
for (const f of fs.readdirSync(M).filter((x) => x.endsWith(".sql") && x < NAME)) {
  const sql = fs.readFileSync(`${M}/${f}`, "utf8");
  for (const fn of FNS) assert.ok(!sql.includes(`function ${fn}(`), `${fn} is new (found in ${f})`);
}
passed++;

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

// ── The guard ──
{
  const db = new PGlite();
  await db.exec(PRELUDE);
  await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /auctions_page needs 20261216_auctions\.sql first/, "without the auctions it stops");
  await db.exec("rollback");
  passed++;
  await db.exec(BASE);
  await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /auctions_page needs the usernames, the verified tick and 20261121_player_badges\.sql first/, "nor without the profiles it reads");
  await db.exec("rollback");
  passed++;
  await db.close();
}

// What the file reads of a person: stand-ins shaped as production's (20261021_accounts_usernames.sql,
// 20261027_verified_tick.sql, 20261121_player_badges.sql).
const PEOPLE = `
create table public.users (id uuid primary key, name text, email text, phone text, profile_image_url text);
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean not null default true);
create table private.verified (user_id uuid primary key);
create function private.user_verified(p_user_id uuid) returns boolean language sql stable set search_path = '' as
  $$ select exists (select 1 from private.verified v where v.user_id = p_user_id) $$;
create table private.player_badges (user_id uuid primary key, medal text, medals integer not null default 0);
`;

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(PRELUDE);
await db.exec(BASE);
await db.exec(PEOPLE);

// ── Helpers ──
const S1 = "ab".repeat(32);
const S2 = "cd".repeat(32);
const NET = (n = 0) => String(n).padStart(32, "0");
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const team = (name, over = {}) => ({ name, short: null, color: "#e11d48", owner: null, purse: null, ...over });
const data = (name, at = null) => ({ name, settings: { ...CASES.settings, at }, teams: [team("Titans", { owner: "Ravi Kulkarni" }), team("Strikers", { color: "#0ea5e9" }), team("Royals")] });
const player = (name) => ({ name, role: null, set: null, base: null, stats: {}, username: null });
const act = async (code, op, d = {}) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [code, S1, op, JSON.stringify(d)]))[0].r.r;
let made = 0;
/** A new auction with four players, each from another account and network (the create limits are not what is checked here). */
const make = async (code, name, at = null) => {
  made++;
  const r = (await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5) as r`, [code, S1, U(made), JSON.stringify(data(name, at)), NET(made)]))[0].r;
  assert.equal(r.r, "ok", `created ${code}: ${JSON.stringify(r)}`);
  assert.equal(await act(code, "players_add", { players: ["Imran Shaikh", "Sachin Pawar", "Kedar Joshi", "Ajay More"].map(player) }), "ok");
};
const C = (n) => `a${String(n).padStart(11, "0")}`;
const setListed = async (code, listed, { key = "live-key", secret = S1 } = {}) => (await q(`select public.auction_listed_set($1, $2, $3, $4) as r`, [key, code, secret, listed]))[0].r;
const getListed = async (code, { key = "live-key", secret = S1 } = {}) => (await q(`select public.auction_listed_get($1, $2, $3) as r`, [key, code, secret]))[0].r;
const browse = async (key = "live-key") => (await q(`select public.auction_browse($1) as r`, [key]))[0].r;
const codes = (list) => list.map((c) => c.code);
const india = (days) => new Date(Date.now() + 330 * 60_000 + days * 86_400_000).toISOString().slice(0, 10);

// Two auctions from before the page: one being run, one finished.
const [OLD_LIVE, OLD_DONE] = [1, 2].map(C);
await make(OLD_LIVE, "Old Premier League");
await make(OLD_DONE, "Old Cup");
assert.equal(await act(OLD_LIVE, "start"), "ok");
assert.equal(await act(OLD_DONE, "start"), "ok");
assert.equal(await act(OLD_DONE, "finish"), "ok");
// Set up a while before the page went up.
await db.exec(`update private.auctions set created_at = now() - interval '2 days'`);

const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname !~ '^auction_(is_listed|host_of|host|listed_set|listed_get|browse)$' order by 1`);
const before = await fns();
const rowsBefore = await q(`select code, status, paused, rev, writes, updated_at from private.auctions order by code`);
await db.exec(`begin; ${FILE}; commit;`);
const since = (await q(`select at from private.auction_listed_since`))[0].at;
await db.exec(`begin; ${FILE}; commit;`);
ok(true, "the file runs, and runs again");
eq(await fns(), before, "every function from before is as it was");
eq(await q(`select code, status, paused, rev, writes, updated_at from private.auctions order by code`), rowsBefore, "no auction is touched by the file");
eq(await q(`select at from private.auction_listed_since`), [{ at: since }], "the day the page went up is kept from the first run");
eq((await q(`select count(*)::int as n from private.auction_listed`))[0].n, 0, "nobody's choice is written by the file");
eq((await q(`select count(*)::int as n from cron.job`))[0].n, 1, "no job is made (the hourly one from the auctions file is the only one)");
for (const f of ["public.auction_listed_set(text,text,text,boolean)", "public.auction_listed_get(text,text,text)", "public.auction_browse(text)", "public.auction_host(text,text)"]) {
  eq((await q(`select has_function_privilege('anon', $1, 'execute') as a, has_function_privilege('authenticated', $1, 'execute') as b`, [f]))[0], { a: true, b: true }, `${f} is granted as the auction reads are`);
}
eq((await q(`select has_function_privilege('anon', 'private.auction_is_listed(text)', 'execute') as a`))[0].a, false, "the rule itself is nobody's to call");
eq((await q(`select has_function_privilege('anon', 'private.auction_host_of(text)', 'execute') as a, has_function_privilege('authenticated', 'private.auction_host_of(text)', 'execute') as b`))[0], { a: false, b: false }, "nor the organiser's read without the key");
eq((await q(`select has_table_privilege('anon', 'private.auction_listed', 'select') as a, has_table_privilege('authenticated', 'private.auction_listed', 'select') as b`))[0], { a: false, b: false }, "nor the choices to read");

// ── From before the page: not listed until its organiser says so ──
eq(await browse("wrong"), { r: "unavailable" }, "the list needs the key");
eq(await browse(null), { r: "unavailable" }, "and is nothing without one");
eq(await browse(), { r: "ok", live: [], soon: [], done: [] }, "auctions from before the page are on no list");
eq(await getListed(OLD_LIVE), { r: "ok", listed: false, chosen: false }, "its organiser reads: not listed, nothing chosen");

// ── Only the organiser chooses ──
eq(await setListed(OLD_LIVE, true, { key: "wrong" }), { r: "unavailable" }, "the choice needs the key");
eq(await setListed(OLD_LIVE, true, { secret: S2 }), { r: "forbidden" }, "and the organiser's secret");
eq(await setListed(OLD_LIVE, true, { secret: null }), { r: "forbidden" }, "no secret is no organiser");
eq(await setListed(OLD_LIVE, null), { r: "bad" }, "no choice is no choice");
eq(await setListed("BAD", true), { r: "bad" }, "a code that isn't one");
eq(await setListed(C(999), true), { r: "gone" }, "no such auction");
eq(await getListed(OLD_LIVE, { secret: S2 }), { r: "forbidden" }, "nobody else reads the choice");
eq(await getListed(OLD_LIVE, { key: "wrong" }), { r: "unavailable" }, "nor without the key");
eq((await q(`select count(*)::int as n from private.auction_listed`))[0].n, 0, "none of those wrote anything");

const liveRow = (await q(`select rev, writes, updated_at from private.auctions where code = $1`, [OLD_LIVE]))[0];
eq(await setListed(OLD_LIVE, true), { r: "ok", listed: true }, "its organiser makes it public");
eq((await q(`select rev, writes, updated_at from private.auctions where code = $1`, [OLD_LIVE]))[0], liveRow, "which is no change to the auction: its rev and last change stay");
eq(await getListed(OLD_LIVE), { r: "ok", listed: true, chosen: true }, "and reads it back");
eq(codes((await browse()).live), [OLD_LIVE], "now it is on the list");
eq(codes((await browse()).done), [], "the other old one still is not");
eq(await setListed(OLD_LIVE, false), { r: "ok", listed: false }, "private again");
eq(await browse(), { r: "ok", live: [], soon: [], done: [] }, "and off the list");
eq((await q(`select count(*)::int as n from private.auction_listed`))[0].n, 1, "one row for one auction, however often it is changed");
eq(await setListed(OLD_LIVE, true), { r: "ok", listed: true }, "public once more");

// ── Set up after the page went up: public unless its organiser says otherwise ──
const [NEW_LIVE, NEW_SOON, NEW_DONE, NEW_SETUP, NEW_PRIVATE, NEW_GONE, NEW_PAUSED, NEW_NOBODY] = [11, 12, 13, 14, 15, 16, 17, 18].map(C);
await make(NEW_LIVE, "Sunday Premier League");
await make(NEW_SOON, "Winter Box League", `${india(3)}T18:30`);
await make(NEW_DONE, "Society Cup");
await make(NEW_SETUP, "No Day Yet League");
await make(NEW_PRIVATE, "Office League");
await make(NEW_GONE, "Taken Down League");
await make(NEW_PAUSED, "Paused League");
await make(NEW_NOBODY, "Nobody's League");
for (const c of [NEW_LIVE, NEW_DONE, NEW_PRIVATE, NEW_GONE, NEW_PAUSED, NEW_NOBODY]) assert.equal(await act(c, "start"), "ok", `started ${c}`);
assert.equal(await act(NEW_DONE, "finish"), "ok");
assert.equal(await act(NEW_PAUSED, "pause"), "ok");
assert.equal(await act(NEW_GONE, "remove"), "ok");
await db.query(`update private.auctions set user_id = null where code = $1`, [NEW_NOBODY]);
eq(await getListed(NEW_LIVE), { r: "ok", listed: true, chosen: false }, "a new one is public with nothing chosen");
eq(await setListed(NEW_PRIVATE, false), { r: "ok", listed: false }, "one organiser picks Private");
eq(await getListed(NEW_GONE), { r: "gone" }, "one taken down has no choice to read");
eq(await setListed(NEW_GONE, true), { r: "gone" }, "nor to make");

let b = await browse();
eq(b.r, "ok", "the list answers");
eq(codes(b.live).sort(), [OLD_LIVE, NEW_LIVE, NEW_PAUSED].sort(), "being run: the live ones, a just paused one among them");
eq(codes(b.soon), [NEW_SOON], "coming up: the one with a day given");
eq(codes(b.done), [NEW_DONE], "finished: the new one (the old one's organiser chose nothing)");
const all = [...b.live, ...b.soon, ...b.done];
ok(!all.some((c) => [NEW_PRIVATE, NEW_GONE, NEW_SETUP, NEW_NOBODY, OLD_DONE].includes(c.code)), "never a private one, one taken down, one with no day and not started, one with no account, or an old one nobody made public");

// ── What a card says, and what it never says ──
{
  const c = b.live.find((x) => x.code === NEW_LIVE);
  eq(Object.keys(c).sort(), ["at", "code", "host", "logo", "name", "paused", "players", "sold", "status", "teams", "updated"], "exactly these fields");
  eq(all.map((x) => x.host), all.map(() => null), "nobody is named while no organiser has a public profile");
  eq([c.name, c.status, c.paused, c.teams, c.players, c.sold, c.at, c.logo], ["Sunday Premier League", "live", false, 3, 4, 0, null, 0], "its name, where it stands and its counts");
  ok(Number.isSafeInteger(c.updated) && Math.abs(c.updated - Date.now()) < 120_000, "its last change, in server ms");
  eq(b.soon[0].at, `${india(3)}T18:30`, "the day its organiser gave, as kept");
  eq(b.live.find((x) => x.code === NEW_PAUSED).paused, true, "a paused one says so");
  const text = JSON.stringify(b);
  for (const secret of ["Ravi Kulkarni", "Imran Shaikh", "Sachin Pawar", S1, U(1), "secret", "token", "user_id", "ip_hash"]) ok(!text.includes(secret), `the list never says ${secret}`);
}

// ── Who organises it: only a public auction, only a profile that is public right now ──
{
  const host = async (code, key = "live-key") => (await q(`select public.auction_host($1, $2) as r`, [key, code]))[0].r;
  const owner = async (code) => (await q(`select user_id from private.auctions where code = $1`, [code]))[0].user_id;
  const person = async (code, name, username, taggable = true) => {
    const id = await owner(code);
    await db.query(`insert into public.users (id, name, email, phone, profile_image_url) values ($1, $2, $3, $4, $5)`, [id, name, `${username}@example.com`, "+919999900000", `https://example.com/${username}.jpg`]);
    await db.query(`insert into public.usernames (user_id, username, taggable) values ($1, $2, $3)`, [id, username, taggable]);
    return id;
  };
  const asha = await person(NEW_LIVE, "Asha Rao", "asha_rao");
  await person(NEW_PRIVATE, "Meera Nair", "meera_nair");
  await person(OLD_DONE, "Farhan Khan", "farhan_khan");
  await person(NEW_GONE, "Gauri Patil", "gauri_patil");
  const hidden = await person(NEW_SOON, "Hidden Organiser", "hidden_one", false);
  const blank = await person(NEW_DONE, "   ", "blank_name");
  eq(await host(NEW_LIVE, "wrong"), { r: "unavailable" }, "the organiser's read needs the key");
  eq(await host("BAD"), null, "a code that isn't one names nobody");
  eq(await host(C(999)), null, "nor an auction that isn't there");
  const SHOWN = { u: "asha_rao", name: "Asha Rao", photo: "https://example.com/asha_rao.jpg", verified: false, m: null, n: 0 };
  eq(await host(NEW_LIVE), SHOWN, "a public auction names its organiser as their public profile shows them");
  eq(await host(NEW_PRIVATE), null, "a private auction names nobody");
  eq(await host(OLD_DONE), null, "nor one from before the page whose organiser chose nothing");
  eq(await host(NEW_GONE), null, "nor one taken down");
  eq(await host(NEW_SOON), null, "nor an organiser whose profile is not public");
  eq(await host(NEW_DONE), null, "nor one with no name");
  eq(await host(NEW_NOBODY), null, "nor an auction kept with no account");
  eq(await host(NEW_SETUP), null, "nor an organiser with no username");
  let l = await browse();
  eq(l.live.find((x) => x.code === NEW_LIVE).host, SHOWN, "the list says the same");
  eq([...l.live, ...l.soon, ...l.done].filter((x) => x.host).map((x) => x.code), [NEW_LIVE], "and names nobody else");
  await db.query(`insert into private.verified values ($1)`, [asha]);
  await db.query(`insert into private.player_badges (user_id, medal, medals) values ($1, 'turf-veteran', 7)`, [asha]);
  eq(await host(NEW_LIVE), { ...SHOWN, verified: true, m: "turf-veteran", n: 7 }, "with their tick and their best medal");
  await db.query(`update public.usernames set taggable = true where user_id = $1`, [hidden]);
  eq((await host(NEW_SOON)).u, "hidden_one", "a profile made public is named at the next read");
  await db.query(`update public.usernames set taggable = false where user_id = $1`, [hidden]);
  await db.query(`update public.usernames set taggable = false where user_id = $1`, [asha]);
  eq(await host(NEW_LIVE), null, "and a profile switched off is gone at the next read");
  l = await browse();
  eq([...l.live, ...l.soon, ...l.done].filter((x) => x.host).length, 0, "from the list too");
  await db.query(`update public.usernames set taggable = true where user_id = $1`, [asha]);
  eq(await setListed(NEW_LIVE, false), { r: "ok", listed: false }, "its organiser makes it private");
  eq(await host(NEW_LIVE), null, "and is no longer named on its page");
  eq(await setListed(NEW_LIVE, true), { r: "ok", listed: true }, "public again");
  eq((await host(NEW_LIVE)).u, "asha_rao", "named again");
  const text = JSON.stringify(await browse()) + JSON.stringify(await host(NEW_LIVE));
  for (const secret of [asha, blank, "asha_rao@example.com", "+919999900000", "Meera Nair", "Farhan Khan", "Gauri Patil", "Hidden Organiser", "Ravi Kulkarni", "Imran Shaikh", S1]) ok(!text.includes(secret), `neither read ever says ${secret}`);
}

// ── Sold players are counted ──
assert.equal(await act(NEW_LIVE, "open", { player: 1 }), "ok");
assert.equal(await act(NEW_LIVE, "bid", { player: 1, team: 1, amount: CASES.settings.basePrice }), "ok");
assert.equal(await act(NEW_LIVE, "sold", { player: 1 }), "ok");
b = await browse();
eq(b.live.find((x) => x.code === NEW_LIVE).sold, 1, "one sold");
eq(b.live[0].code, NEW_LIVE, "and the one changed last comes first");

// ── How long each list keeps an auction ──
await db.query(`update private.auctions set updated_at = now() - interval '4 hours' where code = $1`, [NEW_PAUSED]);
ok(!codes((await browse()).live).includes(NEW_PAUSED), "paused with no change for over 3 hours: no longer being run");
await db.query(`update private.auctions set updated_at = now() - interval '2 days' where code = $1`, [NEW_LIVE]);
ok(codes((await browse()).live).includes(NEW_LIVE), "live and not paused stays, however long (the idle job pauses it within the hour)");
await db.query(`update private.auctions set updated_at = now() - interval '13 days' where code = $1`, [NEW_DONE]);
ok(codes((await browse()).done).includes(NEW_DONE), "finished 13 days ago: still under finished");
await db.query(`update private.auctions set updated_at = now() - interval '15 days' where code = $1`, [NEW_DONE]);
ok(!codes((await browse()).done).includes(NEW_DONE), "15 days ago: no longer");
const setAt = async (code, at) => db.query(`update private.auctions set settings = jsonb_set(settings, '{at}', to_jsonb($2::text)) where code = $1`, [code, at]);
await setAt(NEW_SOON, india(0));
ok(codes((await browse()).soon).includes(NEW_SOON), "a day that is today (India) is coming up");
await setAt(NEW_SOON, india(-1));
ok(!codes((await browse()).soon).includes(NEW_SOON), "yesterday is not");
await setAt(NEW_SOON, india(90));
ok(codes((await browse()).soon).includes(NEW_SOON), "90 days on is");
await setAt(NEW_SOON, india(91));
ok(!codes((await browse()).soon).includes(NEW_SOON), "91 is not yet");
await setAt(NEW_SOON, india(5));
await setAt(NEW_SETUP, `${india(2)}T07:00`);
eq(codes((await browse()).soon), [NEW_SETUP, NEW_SOON], "the soonest first");

// ── A logo's version, where logos are kept ──
await db.exec(`
create table private.event_logos (kind text not null, code text not null, mime text not null, data bytea not null, v integer not null default 1, primary key (kind, code));
insert into private.event_logos (kind, code, mime, data, v) values ('auction', '${NEW_LIVE}', 'image/png', 'x', 4), ('auction', '${NEW_SETUP}', 'image/png', 'x', 0), ('tournament', '${NEW_SOON}', 'image/png', 'x', 9);
`);
b = await browse();
eq(b.live.find((x) => x.code === NEW_LIVE).logo, 4, "an auction's logo version");
eq(b.soon.map((x) => x.logo), [0, 0], "none for one taken off, and a tournament's logo is not an auction's");
ok(!JSON.stringify(b).includes("image/png"), "never the picture itself");

// ── 24 of each at most ──
await db.exec(`
  insert into private.auctions (code, secret_hashes, name, settings, status, user_id, updated_at)
  select 'b' || lpad(g::text, 11, '0'), secret_hashes, 'League ' || g, settings, 'done', user_id, now() - make_interval(mins => g)
    from private.auctions, generate_series(1, 30) g where code = '${NEW_LIVE}'`);
b = await browse();
eq(b.done.length, 24, "24 finished at most");
eq(b.done[0].code, "b00000000001", "the latest first");

console.log(`auctions_page.check: ${passed} checks passed`);
await db.close();
