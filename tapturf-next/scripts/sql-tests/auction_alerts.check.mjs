// Applies 20261216_auctions.sql, 20261222_auction_owner_tags.sql, 20261102_web_push.sql's private.push_url and
// 20270106_auction_alerts.sql (twice) to an in-memory Postgres (PGlite) with stand-ins for what they read, and checks
// the auction notifications: the file's rules; that it refuses to run without what it needs, or over a push_url it
// does not know; Notify me (on, off, the limit, finished and taken-down auctions); who is told what on a bid, a sale,
// a pause, a resume and the finish; the throttles (outbid a minute, sales 2 minutes folded into the next, pause and
// resume 5 minutes); that an undo sends nothing; that following ends 12 hours on and at the finish; that a failing
// insert never stops the desk's change; the amounts as the pages write them; and where each notification opens.
// Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auction_alerts.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: auction_alerts.check.mjs <supabase/migrations>");
const BASE = fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8");
const TAGS = fs.readFileSync(`${M}/20261222_auction_owner_tags.sql`, "utf8");
const WEB = fs.readFileSync(`${M}/20261102_web_push.sql`, "utf8");
const FILE = fs.readFileSync(`${M}/20270106_auction_alerts.sql`, "utf8");
const grab = (t, name) => {
  const i = t.indexOf(`create or replace function ${name}`);
  return t.slice(i, t.indexOf("$$;", t.indexOf("$$", t.indexOf("as $$", i) + 5)) + 3);
};
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

const code = FILE.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(FILE, /drop|delete|truncate/i, "none of the destructive words, not even inside another word");
assert.ok(!FILE.includes(String.fromCharCode(92)), "no backslash anywhere (the apply tool mangles them)");
assert.doesNotMatch(FILE, /[—–]/, "no em or en dashes");
assert.match(FILE, /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.deepEqual([...code.matchAll(/create table if not exists ([a-z_.]+)/g)].map((m) => m[1]), ["private.auction_follows", "private.auction_alert_marks"], "two new tables");
assert.deepEqual([...code.matchAll(/insert into ([a-z_.]+)/g)].map((m) => m[1]).sort(), ["private.auction_alert_marks", "private.auction_follows", "public.notifications"], "it writes only its own tables and notifications");
passed += 6;

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(`
create role anon; create role authenticated;
create schema private;
create table private.app_secrets (name text primary key, value text not null);
insert into private.app_secrets values ('live_write', 'live-key');
create function private.live_key_ok(p_key text) returns boolean language sql stable security definer set search_path = '' as
  $$ select p_key is not null and p_key = (select s.value from private.app_secrets s where s.name = 'live_write') $$;
`);
await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /apply 20261216_auctions.sql first/, "without the auctions file it stops");
await db.exec("rollback");
passed++;
await db.exec(BASE);
await db.exec(`
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean not null default true);
create table private.player_badges (user_id uuid primary key, medal text, medals smallint not null default 0);
`);
await db.exec(`begin; ${TAGS}; commit;`);
await db.exec(`create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null, type text not null, title text not null, message text not null, metadata jsonb, is_read boolean not null default false, created_at timestamptz not null default clock_timestamp());`);
await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /apply 20261102_web_push.sql first/, "without push_url it stops");
await db.exec("rollback");
passed++;
await db.exec(`create function private.push_url(p_type text, p_metadata jsonb) returns text language sql immutable set search_path = '' as $$ select 'x' $$;`);
await assert.rejects(db.exec(`begin; ${FILE}; commit;`), /not the body this file expects/, "over a push_url it doesn't know it stops");
await db.exec("rollback");
passed++;
await db.exec(grab(WEB, "private.push_url"));
const before = await q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname <> 'push_url' order by 1`);
await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`); // safe to run again
const after = await q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname <> 'push_url' order by 1`);
eq(after.filter((x) => before.some((b) => b.f === x.f)), before, "every function from before (but push_url) is as it was");
eq((await q(`select count(*)::int as n from pg_trigger where tgname = 'auction_events_alerts'`))[0].n, 1, "one trigger after running it twice");

// Where a notification opens: as before, and an auction's page.
const url = async (t, m) => (await q(`select private.push_url($1, $2::jsonb) as u`, [t, JSON.stringify(m)]))[0].u;
eq(await url("game_request", { gameId: "11111111-1111-4111-8111-111111111111" }), "/game/11111111-1111-4111-8111-111111111111", "a game's as before");
eq(await url("game_request", { game_id: "11111111-1111-4111-8111-111111111111" }), "/game/11111111-1111-4111-8111-111111111111", "the other key as before");
eq(await url("note", {}), "/dashboard?tab=notifications", "anything else: the Alerts, as before");
eq(await url("note", null), "/dashboard?tab=notifications", "no metadata: the Alerts");
eq(await url("auction_sale", { auction: "t00000000001" }), "/auction/t00000000001", "an auction's notification opens the auction");
eq(await url("auction_sale", { auction: "../evil" }), "/dashboard?tab=notifications", "never anything that is not an auction code");

// Amounts as the pages write them.
const money = async (n, u) => (await q(`select private.auction_money($1, $2) as m`, [n, u]))[0].m;
eq(await money(9000, "points"), "9,000 pts");
eq(await money(45000, "points"), "45,000 pts");
eq(await money(1250000, "rupees"), "₹12.5 L");
eq(await money(100000, "rupees"), "₹1 L");
eq(await money(12500000, "points"), "1.25 Cr pts");
eq(await money(500, "rupees"), "₹500");
eq(await money(99999, "rupees"), "₹99,999");

const S1 = "ab".repeat(32);
const ORG = "00000000-0000-4000-8000-000000000000";
const ASHA = "11111111-1111-4111-8111-111111111111";
const MEERA = "22222222-2222-4222-8222-222222222222";
const FAN = "33333333-3333-4333-8333-333333333333";
const FAN2 = "44444444-4444-4444-8444-444444444444";
const settings = { purse: 100000, minSquad: 1, maxSquad: 6, basePrice: 1000, steps: [{ upTo: null, by: 500 }], timer: 30, bidTimer: 15, mode: "room", autoSell: false, autoNext: "off", unit: "points", registration: false, tournament: null };
const team = (name) => ({ name, short: null, color: "#e11d48", owner: null, purse: null });
const A = "t00000000001";
await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5)`, [A, S1, ORG, JSON.stringify({ name: "Cup", settings, teams: [team("Kings"), team("Titans"), team("Royals")] }), "0".repeat(32)]);
await db.exec(`insert into public.usernames values ('${ASHA}', 'asha_rao', true), ('${MEERA}', 'meera_k', true)`);
const act = async (op, d = {}) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [A, S1, op, JSON.stringify(d)]))[0].r;
const follow = async (who, on, o = {}) => (await q(`select public.auction_follow($1, $2, $3, $4) as r`, [o.key ?? "live-key", o.code ?? A, who, on]))[0].r;
const state = async (who) => (await q(`select public.auction_follow_state('live-key', $1, $2) as r`, [A, who]))[0].r;
const inbox = async (who) => (await q(`select type, title, message, metadata from public.notifications where user_id = $1 order by created_at, title`, [who])).map((n) => `${n.type}|${n.title}|${n.message}`);
const count = async (who, type) => (await q(`select count(*)::int as n from public.notifications where user_id = $1 and ($2::text is null or type = $2)`, [who, type ?? null]))[0].n;
const ago = async (minutes) => {
  await db.exec(`update private.auction_follows set last_sale_at = last_sale_at - interval '${minutes} minutes' where last_sale_at is not null;
                 update private.auction_alert_marks set at = at - interval '${minutes} minutes';`);
};

eq((await q(`select public.auction_team_tag('live-key', $1, $2, 1, 'asha_rao') as r`, [A, S1]))[0].r.r, "ok", "Asha tagged as Kings' owner");
eq((await q(`select public.auction_team_tag('live-key', $1, $2, 2, 'meera_k') as r`, [A, S1]))[0].r.r, "ok", "Meera as Titans'");
for (const n of ["Rahul", "Vik", "Sam", "Dev", "Om"]) eq((await act("player_add", { name: n, role: null, set: null, base: null, stats: {}, username: null })).r, "ok", `player ${n} added`);

// Notify me.
eq((await follow(FAN, true)).r, "ok", "a fan taps Notify me");
eq((await follow(FAN, true)).following, true, "tapping again keeps it on");
eq((await state(FAN)).following, true, "the button reads it");
eq((await state(FAN2)).following, false, "someone else isn't following");
eq((await follow(FAN, true, { key: "wrong" })).r, "unavailable", "not without the key");
eq((await follow(FAN, true, { code: "zzzzzzzzzzzz" })).r, "gone", "no such auction");
eq((await follow(null, true)).r, "bad", "no account");
eq((await follow(FAN2, true)).r, "ok", "a second fan");

// The auction starts; a lot opens; a bidding war.
eq((await act("start")).r, "ok", "the auction starts");
eq((await act("open", { player: 1 })).r, "ok", "Rahul on the block");
eq((await act("bid", { player: 1, team: 1, amount: 1000 })).r, "ok", "Kings bid");
eq(await count(ASHA), 0, "nobody is outbid by the first bid");
eq((await act("bid", { player: 1, team: 2, amount: 1500 })).r, "ok", "Titans top it");
eq(await inbox(ASHA), ["auction_outbid|You were outbid on Rahul|Titans bid 1,500 pts in Cup."], "Kings' owner hears they were outbid");
eq((await act("bid", { player: 1, team: 1, amount: 2000 })).r, "ok", "Kings again");
eq(await count(MEERA, "auction_outbid"), 1, "Titans' owner hears it");
eq((await act("bid", { player: 1, team: 2, amount: 2500 })).r, "ok", "Titans again, within the minute");
eq(await count(ASHA, "auction_outbid"), 1, "no second outbid alert within a minute");
await ago(2);
eq((await act("bid", { player: 1, team: 1, amount: 3000 })).r, "ok", "Kings again");
eq((await act("bid", { player: 1, team: 2, amount: 3500 })).r, "ok", "Titans again, a minute on");
eq(await count(ASHA, "auction_outbid"), 2, "a minute on, another one");
eq(await count(FAN, null), 0, "followers hear nothing about bids");

// Sold.
eq((await act("sold", { player: 1 })).r, "ok", "Rahul sold to Titans");
eq((await inbox(MEERA)).filter((x) => x.startsWith("auction_won")), ["auction_won|Rahul joins Titans|Titans bought Rahul for 3,500 pts in Cup."], "the winning owner hears it");
eq(await inbox(FAN), ["auction_sale|Sold: Rahul to Titans|For 3,500 pts in Cup."], "a follower hears the sale");
eq(await count(ASHA, "auction_sale"), 0, "an owner who isn't following hears no sales");

// The next sales within 2 minutes are folded into the next alert.
eq((await act("open", { player: 2 })).r, "ok", "Vik on the block");
eq((await act("bid", { player: 2, team: 3, amount: 1000 })).r, "ok", "Royals bid");
eq((await act("sold", { player: 2 })).r, "ok", "Vik sold");
eq((await act("open", { player: 3 })).r, "ok", "Sam on the block");
eq((await act("bid", { player: 3, team: 3, amount: 1000 })).r, "ok", "Royals bid");
eq((await act("sold", { player: 3 })).r, "ok", "Sam sold");
eq(await count(FAN, "auction_sale"), 1, "no alert for sales within 2 minutes");
eq((await q(`select pending from private.auction_follows where code = $1 and user_id = $2`, [A, FAN]))[0].pending, 2, "they are counted");
await ago(3);
eq((await act("open", { player: 4 })).r, "ok", "Dev on the block");
eq((await act("bid", { player: 4, team: 1, amount: 2000 })).r, "ok", "Kings bid");
eq((await act("sold", { player: 4 })).r, "ok", "Dev sold to Kings");
eq((await inbox(FAN)).at(-1), "auction_sale|Sold: Dev to Kings|For 2,000 pts in Cup. And 2 more sold since the last alert.", "the next alert says how many it folded in");
eq((await inbox(ASHA)).filter((x) => x.startsWith("auction_won")).length, 1, "Kings' owner hears they won Dev");

// An undo sends nothing and takes nothing back.
const n0 = (await q(`select count(*)::int as n from public.notifications`))[0].n;
eq((await act("undo")).r, "ok", "the sale undone");
eq((await q(`select count(*)::int as n from public.notifications`))[0].n, n0, "an undo sends nothing");

// Pause and resume, at most one of each every 5 minutes.
eq((await act("resume")).r, "ok", "an undo leaves the lot paused: back on (the first resume alert)");
eq((await act("pause")).r, "ok", "paused");
eq((await inbox(FAN2)).filter((x) => x.startsWith("auction_paused")), ["auction_paused|Cup is paused|Bidding stopped for now. You'll hear when it is back on."], "followers hear it");
eq((await act("resume")).r, "ok", "resumed");
eq((await act("pause")).r, "ok", "paused again at once");
eq((await act("resume")).r, "ok", "and resumed");
eq(await count(FAN2, "auction_paused"), 1, "one pause alert in 5 minutes");
eq(await count(FAN2, "auction_resumed"), 1, "one resume alert in 5 minutes");

// Off.
eq((await follow(FAN2, false)).following, false, "the second fan turns it off");
eq((await state(FAN2)).following, false, "and it reads off");

// The finish: followers and tagged owners, once each; following ends.
eq((await act("sold", { player: 4 })).r, "ok", "Dev sold again (after the undo)");
eq((await follow(ASHA, true)).r, "ok", "Kings' owner follows too");
eq((await act("finish")).r, "ok", "the auction finishes");
for (const who of [FAN, ASHA, MEERA]) eq(await count(who, "auction_finished"), 1, "told once that it finished");
eq(await count(FAN2, "auction_finished"), 0, "not someone who turned it off");
eq((await state(FAN)).following, false, "following ends with the finish");
eq((await follow(FAN, true)).r, "gone", "a finished auction can't be followed");
eq((await q(`select metadata from public.notifications where type = 'auction_finished' limit 1`))[0].metadata, { auction: A }, "each one carries the auction, to open it");

// 12 hours, and the limit of 20 at once.
const B = "t00000000002";
await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5)`, [B, S1, ORG, JSON.stringify({ name: "Two", settings, teams: [team("A"), team("B")] }), "1".repeat(32)]);
eq((await follow(FAN, true, { code: B })).r, "ok", "follows another auction");
await db.exec(`update private.auction_follows set until = now() - interval '1 minute' where code = '${B}'`);
eq((await q(`select public.auction_follow_state('live-key', $1, $2) as r`, [B, FAN]))[0].r.following, false, "12 hours on it has ended");
for (let i = 0; i < 20; i++) {
  const c = `u${String(i).padStart(11, "0")}`;
  await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5)`, [c, S1, ORG, JSON.stringify({ name: `N${i}`, settings, teams: [team("A"), team("B")] }), String(i % 10).repeat(32)]);
  const r = (await follow(FAN2, true, { code: c })).r;
  if (i < 20) eq(r, "ok", `following ${i + 1}`);
}
eq((await follow(FAN2, true, { code: B })).r, "limit", "a 21st at once is refused");

// A failing insert never stops the desk's change.
await db.exec(`alter table public.notifications add constraint no_more check (title <> 'Sold: Om to Kings')`);
const C = "t00000000003";
await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5)`, [C, S1, ORG, JSON.stringify({ name: "Three", settings, teams: [team("Kings"), team("B")] }), "2".repeat(32)]);
const actC = async (op, d = {}) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [C, S1, op, JSON.stringify(d)]))[0].r;
eq((await actC("player_add", { name: "Om", role: null, set: null, base: null, stats: {}, username: null })).r, "ok", "a player");
eq((await follow(FAN, true, { code: C })).r, "ok", "followed");
eq((await actC("start")).r, "ok", "started");
eq((await actC("open", { player: 1 })).r, "ok", "on the block");
eq((await actC("bid", { player: 1, team: 1, amount: 1000 })).r, "ok", "a bid");
eq((await actC("sold", { player: 1 })).r, "ok", "sold, though its notification could not be written");
eq((await q(`select status from private.auction_players where code = $1 and id = 1`, [C]))[0].status, "sold", "the sale stands");

for (const [fn, args] of [["auction_follow", "text, text, uuid, boolean"], ["auction_follow_state", "text, text, uuid"]]) {
  for (const role of ["anon", "authenticated"]) {
    const [{ can }] = await q(`select has_function_privilege($1, 'public.${fn}(${args})', 'execute') as can`, [role]);
    ok(can, `${role} can call the keyed ${fn}`);
  }
}
for (const fn of ["private.auction_alerts_on_event()", "private.auction_alert(uuid, text, text, text, text)", "private.auction_money(bigint, text)"]) {
  const [{ can }] = await q(`select has_function_privilege('anon', '${fn}', 'execute') as can`);
  ok(!can, `${fn} is nobody's to call`);
}

// 20270116_auction_owner_alerts.sql: tagged owners hear the start, pauses and resumes; nobody is told they were outbid.
const FILE2 = fs.readFileSync(`${M}/20270116_auction_owner_alerts.sql`, "utf8");
assert.doesNotMatch(FILE2, /drop|delete|truncate/i, "owner alerts file: none of the destructive words");
assert.ok(!FILE2.includes(String.fromCharCode(92)), "owner alerts file: no backslash");
assert.doesNotMatch(FILE2, /[\u2014\u2013]/, "owner alerts file: no em or en dashes");
await db.exec(`alter table public.notifications drop constraint no_more`);
await db.exec(FILE2);
await db.exec(FILE2);
passed++; // runs twice
const D = "t00000000004";
await q(`select public.auction_create('live-key', $1, $2, $3, $4::jsonb, $5)`, [D, S1, ORG, JSON.stringify({ name: "Four", settings, teams: [team("Kings"), team("Titans")] }), "4".repeat(32)]);
const actD = async (op, d = {}) => (await q(`select public.auction_act('live-key', $1, $2, $3, $4::jsonb) as r`, [D, S1, op, JSON.stringify(d)]))[0].r;
eq((await q(`select public.auction_team_tag('live-key', $1, $2, 1, 'asha_rao') as r`, [D, S1]))[0].r.r, "ok", "D: Asha owns Kings");
eq((await q(`select public.auction_team_tag('live-key', $1, $2, 2, 'meera_k') as r`, [D, S1]))[0].r.r, "ok", "D: Meera owns Titans");
for (const n of ["Om", "Raj"]) eq((await actD("player_add", { name: n, role: null, set: null, base: null, stats: {}, username: null })).r, "ok", `D: ${n}`);
eq((await follow(FAN2, false, { code: "u00000000000" })).r, "ok", "a slot freed");
eq((await follow(FAN2, true, { code: D })).r, "ok", "a fan follows D");
const of = async (who, type) => (await q(`select count(*)::int as n from public.notifications where user_id = $1 and type = $2 and metadata ->> 'auction' = $3`, [who, type, D]))[0].n;
eq((await actD("start")).r, "ok", "D started");
eq([await of(ASHA, "auction_started"), await of(MEERA, "auction_started"), await of(FAN2, "auction_started")], [1, 1, 1], "the start: both owners and the fan, once each");
eq((await actD("open", { player: 1 })).r, "ok", "D: Om up");
eq((await actD("bid", { player: 1, team: 1, amount: 1000 })).r, "ok", "Kings bid");
eq((await actD("bid", { player: 1, team: 2, amount: 1500 })).r, "ok", "Titans outbid Kings");
eq(await of(ASHA, "auction_outbid"), 0, "no outbid notification any more");
eq((await actD("pause")).r, "ok", "D paused");
eq([await of(ASHA, "auction_paused"), await of(MEERA, "auction_paused"), await of(FAN2, "auction_paused")], [1, 1, 1], "paused: the owners now too");
eq((await actD("resume")).r, "ok", "D resumed");
eq([await of(ASHA, "auction_resumed"), await of(MEERA, "auction_resumed")], [1, 1], "back on: the owners too");
eq((await actD("pause")).r, "ok", "paused again at once");
eq(await of(ASHA, "auction_paused"), 1, "the 5 minutes still hold");
eq((await actD("resume")).r, "ok", "and on");
eq((await actD("sold", { player: 1 })).r, "ok", "Om sold to Titans");
eq([await of(MEERA, "auction_won"), await of(FAN2, "auction_sale")], [1, 1], "a sale as before: the buyer's owner and the fan");
const [{ t }] = await q(`select pg_get_triggerdef(oid) as t from pg_trigger where tgname = 'auction_events_alerts'`);
ok(!/'bid'/.test(t) && /'start'/.test(t), "the trigger no longer fires on bids, and fires on the start");

console.log(`auction_alerts.check: ${passed} checks passed`);
