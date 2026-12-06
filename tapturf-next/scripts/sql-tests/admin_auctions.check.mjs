// Applies 20261221_admin_auctions.sql (twice) to an in-memory Postgres (PGlite) on top of the real
// 20261216_auctions.sql and 20261217_auction_guardrails.sql, the real private.traffic_pages (its create
// statement, read from 20261104_traffic.sql) and the real public._is_admin_key (so no key is written here),
// with stand-ins only for what those read (Supabase's roles, the key checks, public.usernames, public.users
// and the site owner's accounts), and checks the admin's Auctions read: the file's rules (one new function,
// none of the destructive keywords even inside a word or a comment, no backslash, nothing written, no table);
// that it refuses to run without what it reads; the gate (nobody but the site owner gets a number); an empty
// database; then every number against hand-built rows: India-day edges of the 7 and 30 day windows, each
// state, organisers counted as accounts, the site owner's own, teams taken out, players by how they came in,
// events taken back, views by page with a look-alike path left out; the list's own counts, order and cap;
// that nothing personal is in the answer; and that the read writes nothing. Never touches a real database.
// Made-up people and auctions.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/admin_auctions.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: admin_auctions.check.mjs <supabase/migrations>");
const NAME = "20261221_admin_auctions.sql";
const FILE = fs.readFileSync(`${M}/${NAME}`, "utf8");
const BASE = fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8");
const GUARD = fs.readFileSync(`${M}/20261217_auction_guardrails.sql`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

// ── 0. The file. ──
const code = FILE.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive keywords, not in a comment, not inside a word");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
assert.match(FILE, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /\b(update|insert\s+into)\b/i, "writes nothing anywhere");
assert.doesNotMatch(code, /\b(create|alter)\s+(table|index|unique|policy|trigger|schema|type|view)\b|cron\.schedule/i, "no table, index, policy, trigger or job");
assert.deepEqual([...FILE.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), ["public.admin_auctions"], "one new function");
assert.doesNotMatch(code, /\bgrant\b[^;]*\bon\s+(?!function public\.admin_auctions\()/i, "the grant is on its own function");
assert.doesNotMatch(FILE, /to_regproc\s*\(/, "a function is looked for by its arguments, never by a bare name");
const flat = (s) => s.replace(/\s+/g, " ");
ok(flat(code).includes("if k is null or not coalesce(public._is_admin_key(k), false) then return jsonb_build_object('error', 'forbidden'); end if;"), "the gate is admin_growth's own, word for word");
ok(flat(fs.readFileSync(`${M}/20261130_growth_numbers.sql`, "utf8")).includes("if k is null or not coalesce(public._is_admin_key(k), false) then return jsonb_build_object('error', 'forbidden'); end if;"), "(which is what admin_growth has)");
passed += 9;

// The real public._is_admin_key, as the repo's migrations last make it: its keys are never written here.
const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql")).sort();
const repoDef = (fn) => {
  const [s, f] = fn.split(".");
  let last = null;
  for (const file of FILES) {
    const txt = fs.readFileSync(`${M}/${file}`, "utf8");
    const re = new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+${s}\\.${f}\\s*\\(`, "gi");
    for (let m; (m = re.exec(txt)); ) {
      const rest = txt.slice(m.index);
      const d = /\bas\s+(\$[A-Za-z_]*\$)/i.exec(rest);
      if (!d) continue;
      const start = d.index + d[0].length;
      const end = rest.indexOf(d[1], start);
      last = { body: rest.slice(start, end), sql: rest.slice(0, end + d[1].length) + ";" };
    }
  }
  return last;
};
const tableSql = (file, table) => {
  const txt = fs.readFileSync(`${M}/${file}`, "utf8");
  const from = txt.indexOf(`create table if not exists ${table} (`);
  assert.ok(from >= 0, `${file} makes ${table}`);
  return txt.slice(from, txt.indexOf("\n);", from) + 3);
};
const ADMIN_KEYS = [...repoDef("public._is_admin_key").body.matchAll(/'([ep]:[^']+)'/g)].map((m) => m[1]);
eq(ADMIN_KEYS.length, 2, "the site owner's two sign-ins");
const ADMIN = `key:${ADMIN_KEYS[0]}`;

const ROLES = `create role anon; create role authenticated; create schema private; grant usage on schema public to anon, authenticated;`;
const AUCTION_NEEDS = `
create table private.app_secrets (name text primary key, value text not null);
insert into private.app_secrets values ('live_write', 'live-key');
create function private.live_key_ok(p_key text) returns boolean language sql stable security definer set search_path = '' as
  $$ select p_key is not null and p_key = (select s.value from private.app_secrets s where s.name = 'live_write') $$;
-- The site owner's accounts, as private.email_site_owner answers them (20261110_email.sql): a test list here.
create table private.test_owners (user_id uuid primary key);
create function private.email_site_owner(p_user_id uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from private.test_owners o where o.user_id = p_user_id) $$;
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean not null default true);
`;
// Firebase can't be reached here: a "key:<caller key>" token stands for a verified sign-in (as growth_numbers.check.mjs's stand-in).
const KEYS = `create function public._caller_key(p_token text) returns text language sql stable as $$ select case when p_token like 'key:%' then substr(p_token, 5) end $$;`;
const USERS = `create table public.users (id uuid primary key, name text, email text, phone text);`;
const TRAFFIC = tableSql("20261104_traffic.sql", "private.traffic_pages");
const made = async (d) => (await d.query(`select count(*)::int as n from pg_proc where proname = 'admin_auctions'`)).rows[0].n;

// ── 1. It refuses to run without what it reads, changing nothing. ──
{
  const d = new PGlite();
  await d.exec(ROLES);
  await assert.rejects(d.exec(FILE), /the admin key functions are not here/, "without the admin key functions it refuses");
  await d.exec(KEYS);
  await d.exec(repoDef("public._is_admin_key").sql);
  await assert.rejects(d.exec(FILE), /apply 20261216_auctions.sql and 20261217_auction_guardrails.sql first/, "without the auctions it refuses");
  await d.exec(AUCTION_NEEDS);
  await d.exec(BASE);
  await assert.rejects(d.exec(FILE), /20261217_auction_guardrails.sql first/, "with the auctions but not the guardrails it refuses");
  await d.exec(GUARD);
  await assert.rejects(d.exec(FILE), /apply 20261104_traffic.sql first/, "without the page counts it refuses");
  eq(await made(d), 0, "and leaves nothing behind");
  passed += 4;
  await d.close();
}

// ── 2. Applied, twice, with nothing from before touched. ──
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(ROLES);
await db.exec(KEYS);
await db.exec(repoDef("public._is_admin_key").sql);
await db.exec(AUCTION_NEEDS);
await db.exec(BASE);
await db.exec(GUARD);
await db.exec(USERS);
await db.exec(TRAFFIC);
const others = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname <> 'admin_auctions' order by 1`);
const tables = async () => q(`select table_schema || '.' || table_name || '.' || column_name as c from information_schema.columns where table_schema in ('public', 'private') order by 1`);
const before = [await others(), await tables()];
await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`);
eq([await others(), await tables()], before, "every function, table and column from before is as it was");
eq(await made(db), 1, "one function, no overload after running it twice");
const [fn] = await q(`select p.provolatile as v, p.prosecdef as d, p.proconfig as c from pg_proc p where p.oid = 'public.admin_auctions(text)'::regprocedure`);
eq([fn.v, fn.d, fn.c], ["s", true, ['search_path=""']], "stable, security definer, search_path ''");
for (const role of ["anon", "authenticated"]) {
  const [{ can }] = await q(`select has_function_privilege($1, 'public.admin_auctions(text)', 'execute') as can`, [role]);
  ok(can, `${role} may call it (the check inside is the gate, as admin_growth)`);
}

// ── 3. The gate. ──
const read = async (token = ADMIN) => (await q(`select public.admin_auctions($1) as r`, [token]))[0].r;
eq(await read(null), { error: "forbidden" }, "no sign-in: forbidden, and nothing else");
eq(await read("key:p:+919999999999"), { error: "forbidden" }, "any other signed-in person: forbidden");
eq(await read("not a token"), { error: "forbidden" }, "a token that is no sign-in: forbidden");
eq((await read(`key:${ADMIN_KEYS[1]}`)).error, undefined, "the site owner's other sign-in is let in too");

// ── 4. An empty database. ──
const ZERO = {
  auctions: 0, setup: 0, live: 0, done: 0, removed: 0, organisers: 0, own: 0, online: 0, registration: 0, for_tournament: 0, teams: 0,
  players: 0, by_organiser: 0, imported: 0, registered: 0, reg_waiting: 0, reg_turned_away: 0, tagged: 0, retained: 0,
  lots: 0, bids: 0, bids_owner: 0, sold: 0, unsold: 0,
  views: 0, visits: 0, views_home: 0, views_new: 0, views_watch: 0, views_register: 0, views_bid: 0, views_screen: 0, views_manage: 0, views_other: 0,
};
const [{ today, d6, d29, d40 }] = await q(`select t::text as today, (t - 6)::text as d6, (t - 29)::text as d29, (t - 40)::text as d40 from (select (now() at time zone 'Asia/Kolkata')::date as t) x`);
{
  const r = await read();
  eq(Object.keys(r).sort(), ["list", "list_max", "today", "total", "windows"], "the answer's keys");
  eq([r.today, r.total, r.list, r.list_max], [today, 0, [], 50], "today is India's date; no auction, an empty list");
  eq(r.windows.d7, { days: 7, since: d6, ...ZERO }, "7 days: today and the 6 before it, all zero");
  eq(r.windows.d30, { days: 30, since: d29, ...ZERO }, "30 days: today and the 29 before it, all zero");
  eq(r.windows.all, { days: null, since: null, ...ZERO }, "all time: no first day yet");
}

// ── 5. Hand-built rows. ──
const OWNER = "00000000-0000-4000-8000-000000000001";
const ASHA = "11111111-1111-4111-8111-111111111111";
const RAVI = "22222222-2222-4222-8222-222222222222";
const A1 = "a00000000001", A2 = "a00000000002", A3 = "a00000000003", A4 = "a00000000004", A5 = "a00000000005";
const TOUR = "abcdefghijkl";
/** An India day and time as a time with its zone, in SQL: n days before today. */
const ist = (daysAgo, hm) => `((((now() at time zone 'Asia/Kolkata')::date - ${daysAgo}) + time '${hm}') at time zone 'Asia/Kolkata')`;
const settings = (o = {}) => JSON.stringify({ purse: 10000, minSquad: 1, maxSquad: 4, basePrice: 1000, steps: [{ upTo: null, by: 500 }], timer: 30, bidTimer: 15, mode: "room", autoSell: false, autoNext: "off", unit: "points", registration: true, tournament: null, ...o });
const auction = (codeOf, name, user, status, at, set) =>
  `insert into private.auctions (code, secret_hashes, name, settings, user_id, status, created_at, updated_at) values ('${codeOf}', array[sha256('s'::bytea)], '${name}', '${set}'::jsonb, ${user ? `'${user}'` : "null"}, '${status}', ${at}, ${at});`;
let teamNo = 0;
const team = (codeOf, id, removed = false) => `insert into private.auction_teams (code, id, name, purse, token, removed) values ('${codeOf}', ${id}, 'Team ${id}', 10000, '${(++teamNo).toString(16).padStart(32, "0")}', ${removed});`;
const player = (codeOf, id, source, status, at, o = {}) =>
  `insert into private.auction_players (code, id, name, base, status, source, team, price, retained, username, created_at) values ('${codeOf}', ${id}, 'Player ${id}', 1000, '${status}', '${source}', ${o.team ?? "null"}, ${o.price ?? "null"}, ${o.retained ?? false}, ${o.username ? `'${o.username}'` : "null"}, ${at});`;
const event = (codeOf, k, who, at, undone = false) => `insert into private.auction_events (code, at, k, who, undone) values ('${codeOf}', ${at}, '${k}', '${who}', ${undone});`;
const view = (daysAgo, path, views, visits) => `insert into private.traffic_pages (day, path, kind, views, visits) values ((now() at time zone 'Asia/Kolkata')::date - ${daysAgo}, '${path}', 'other', ${views}, ${visits});`;

await db.exec(`
insert into private.test_owners values ('${OWNER}');
insert into public.users (id, name, email, phone) values ('${OWNER}', 'Site Owner', 'owner@example.test', '+910000000001'), ('${ASHA}', 'Asha Rao', 'asha@example.test', '+910000000002'), ('${RAVI}', 'Ravi K', 'ravi@example.test', '+910000000003');
${auction(A1, "Sunday Cup", ASHA, "setup", ist(0, "12:00"), settings())}
${auction(A2, "Night League", RAVI, "done", ist(10, "18:30"), settings({ mode: "online", registration: false, tournament: TOUR, unit: "rupees" }))}
${auction(A3, "Old One", OWNER, "removed", ist(40, "09:00"), settings())}
${auction(A4, "Edge In", ASHA, "live", ist(6, "00:01"), settings())}
${auction(A5, "Edge Out", null, "setup", ist(7, "23:59"), settings())}
${team(A1, 1)}${team(A1, 2)}
${team(A2, 1)}${team(A2, 2)}${team(A2, 3, true)}
${team(A3, 1)}${team(A3, 2)}
${team(A4, 1)}${team(A4, 2)}
${team(A5, 1)}${team(A5, 2)}
${player(A1, 1, "organiser", "upcoming", ist(0, "12:05"))}
${player(A1, 2, "organiser", "upcoming", ist(0, "12:05"))}
${player(A1, 3, "import", "upcoming", ist(0, "12:06"))}
${player(A1, 4, "registered", "pending", ist(0, "13:00"))}
${player(A1, 5, "registered", "rejected", ist(0, "13:01"))}
${player(A1, 6, "registered", "upcoming", ist(0, "13:02"), { username: "asha_rao" })}
${player(A2, 1, "organiser", "sold", ist(10, "18:40"), { team: 1, price: 3000, retained: true, username: "ravi_k" })}
${player(A2, 2, "import", "sold", ist(10, "18:40"), { team: 2, price: 1500 })}
${player(A2, 3, "organiser", "unsold", ist(10, "18:40"))}
${player(A2, 4, "organiser", "removed", ist(10, "18:40"), { username: "gone_one" })}
${player(A3, 1, "organiser", "upcoming", ist(40, "09:10"))}
${event(A2, "start", "auctioneer", ist(9, "19:00"))}
${event(A2, "open", "auctioneer", ist(9, "19:01"))}${event(A2, "open", "timer", ist(9, "19:10"))}${event(A2, "open", "auctioneer", ist(9, "19:20"))}
${event(A2, "bid", "auctioneer", ist(9, "19:02"))}${event(A2, "bid", "owner", ist(9, "19:03"))}${event(A2, "bid", "auctioneer", ist(9, "19:04"))}${event(A2, "bid", "owner", ist(9, "19:11"))}${event(A2, "bid", "auctioneer", ist(9, "19:12"))}
${event(A2, "bid", "owner", ist(9, "19:13"), true)}
${event(A2, "sold", "auctioneer", ist(9, "19:05"))}${event(A2, "sold", "timer", ist(9, "19:15"))}${event(A2, "unsold", "auctioneer", ist(9, "19:25"))}
${event(A2, "sold", "auctioneer", ist(9, "19:26"), true)}
${event(A2, "finish", "auctioneer", ist(9, "19:30"))}
${event(A4, "open", "auctioneer", ist(0, "10:00"))}${event(A4, "bid", "auctioneer", ist(0, "10:01"))}${event(A4, "bid", "owner", ist(0, "10:02"))}
${view(0, "/auction", 10, 4)}
${view(0, "/auction/new", 3, 0)}
${view(0, `/auction/${A1}`, 20, 8)}
${view(0, `/auction/${A1}/register`, 7, 5)}
${view(0, `/auction/${A1}/manage`, 2, 0)}
${view(0, "/auction/something/else/deep", 1, 0)}
${view(0, "/auctions-guide", 99, 99)}
${view(0, "/tournament/abcdefghijkl", 50, 50)}
${view(10, `/auction/${A2}`, 30, 10)}
${view(10, `/auction/${A2}/bid`, 6, 3)}
${view(10, `/auction/${A2}/screen`, 4, 1)}
${view(40, "/auction", 5, 5)}
`);
const counts = async () => q(`select (select count(*) from private.auctions)::int a, (select count(*) from private.auction_teams)::int t, (select count(*) from private.auction_players)::int p, (select count(*) from private.auction_events)::int e, (select count(*) from private.traffic_pages)::int v, (select max(updated_at) from private.auctions) u`);
const rowsBefore = await counts();
const r = await read();
eq(await counts(), rowsBefore, "the read writes nothing");

eq(r.windows.d7, {
  days: 7, since: d6,
  auctions: 2, setup: 1, live: 1, done: 0, removed: 0, organisers: 1, own: 0, online: 0, registration: 2, for_tournament: 0, teams: 4,
  players: 6, by_organiser: 2, imported: 1, registered: 3, reg_waiting: 1, reg_turned_away: 1, tagged: 1, retained: 0,
  lots: 1, bids: 2, bids_owner: 1, sold: 0, unsold: 0,
  views: 43, visits: 17, views_home: 10, views_new: 3, views_watch: 20, views_register: 7, views_bid: 0, views_screen: 0, views_manage: 2, views_other: 1,
}, "7 days: the auction started at 00:01 six India days ago is in, the one at 23:59 the day before is not; a look-alike path is no auction page");
eq(r.windows.d30, {
  days: 30, since: d29,
  auctions: 4, setup: 2, live: 1, done: 1, removed: 0, organisers: 2, own: 0, online: 1, registration: 3, for_tournament: 1, teams: 8,
  players: 10, by_organiser: 5, imported: 2, registered: 3, reg_waiting: 1, reg_turned_away: 1, tagged: 3, retained: 1,
  lots: 4, bids: 7, bids_owner: 3, sold: 2, unsold: 1,
  views: 83, visits: 31, views_home: 10, views_new: 3, views_watch: 50, views_register: 7, views_bid: 6, views_screen: 4, views_manage: 2, views_other: 1,
}, "30 days: an auction with no account is counted and is nobody's; a team taken out is no team; a bid and a hammer taken back are not counted");
eq(r.windows.all, {
  days: null, since: d40,
  auctions: 5, setup: 2, live: 1, done: 1, removed: 1, organisers: 3, own: 1, online: 1, registration: 4, for_tournament: 1, teams: 10,
  players: 11, by_organiser: 6, imported: 2, registered: 3, reg_waiting: 1, reg_turned_away: 1, tagged: 3, retained: 1,
  lots: 4, bids: 7, bids_owner: 3, sold: 2, unsold: 1,
  views: 88, visits: 36, views_home: 15, views_new: 3, views_watch: 50, views_register: 7, views_bid: 6, views_screen: 4, views_manage: 2, views_other: 1,
}, "all time: since the first auction's India day; one taken down is still counted, as taken down; one is the site owner's own");
for (const k of ["d7", "d30", "all"]) {
  const w = r.windows[k];
  ok(w.setup + w.live + w.done + w.removed === w.auctions, `${k}: the states add up to the auctions`);
  ok(w.by_organiser + w.imported + w.registered === w.players, `${k}: how players came in adds up to the players`);
  ok(w.views_home + w.views_new + w.views_watch + w.views_register + w.views_bid + w.views_screen + w.views_manage + w.views_other === w.views, `${k}: the views by page add up to the views`);
}

// The list: newest first, each auction's own counts.
eq([r.total, r.list_max, r.list.map((x) => x.code)], [5, 50, [A1, A4, A5, A2, A3]], "the list is every auction, newest first");
const item = (c) => r.list.find((x) => x.code === c);
const { created_at: c1, updated_at: u1, ...one } = item(A1);
eq(one, {
  code: A1, name: "Sunday Cup", status: "setup", paused: false, own: false, organiser: "Asha Rao", mode: "room", unit: "points", registration: true, tournament: null,
  teams: 2, players: 4, waiting: 1, sold: 0, unsold: 0, registered: 3, tagged: 1, spent: 0, bids: 0, bids_owner: 0, views: 29, visits: 13,
}, "an auction being set up: its players on the list, one waiting, the views of its own pages only");
ok(typeof c1 === "string" && !Number.isNaN(Date.parse(c1)) && typeof u1 === "string", "with when it was started and last changed");
const two = Object.fromEntries(Object.entries(item(A2)).filter(([key]) => key !== "created_at" && key !== "updated_at"));
eq(two, {
  code: A2, name: "Night League", status: "done", paused: false, own: false, organiser: "Ravi K", mode: "online", unit: "rupees", registration: false, tournament: TOUR,
  teams: 2, players: 3, waiting: 0, sold: 2, unsold: 1, registered: 0, tagged: 1, spent: 4500, bids: 5, bids_owner: 2, views: 40, visits: 14,
}, "a finished one: sold prices added up in its own unit, a player taken out is on no count, bids taken back left out");
eq([item(A3).own, item(A3).organiser, item(A3).status], [true, "Site Owner", "removed"], "the site owner's own, taken down, says so");
eq([item(A5).own, item(A5).organiser], [false, null], "one with no account names nobody");
await db.exec(`update public.users set name = null where id = '${RAVI}'`);
eq((await read()).list.find((x) => x.code === A2).organiser, null, "an account with no name names nobody");

// Nothing personal.
const text = JSON.stringify(r);
ok(![OWNER, ASHA, RAVI].some((id) => text.includes(id)), "never an account id");
ok(!/example\.test|\+91|asha_rao|ravi_k|user_id|secret|token|ip_hash/.test(text), "never an address, a number, a username, a secret or a team owner's link");
ok(!/Player \d/.test(text), "and no player's name");

// The cap.
await db.exec(Array.from({ length: 55 }, (_, i) => auction(`b${String(i).padStart(11, "0")}`, `More ${i}`, ASHA, "setup", ist(50 + i, "10:00"), settings())).join("\n"));
{
  const more = await read();
  eq([more.total, more.list.length, more.list[0].code, more.windows.all.auctions], [60, 50, A1, 60], "60 auctions: all are counted, the newest 50 are listed");
}

console.log(`admin_auctions: ${passed} checks passed`);
await db.close();
