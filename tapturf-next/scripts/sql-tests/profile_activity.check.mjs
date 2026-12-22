// Applies 20270131_profile_activity.sql (twice) to an in-memory Postgres (PGlite) on stand-in tables with the columns
// it reads, and checks the site owner's ask of 22 Dec 2026 (a public profile shows the tournaments and auctions the
// player runs and the matches they are scoring now): the file's own rules (no backslash, no destructive keyword, no em
// or en dash, the guard first, one new function); the key; nothing for a profile that is not public; each list only
// what the Live and Auctions pages would list (private, taken down, removed, another account's, a quiet or finished
// scorecard, a scorer who turned "Scored by" off: never); the order and the caps; and nothing about who anyone is
// beyond the public profile. Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/profile_activity.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: profile_activity.check.mjs <supabase/migrations>");
const NAME = "20270131_profile_activity.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };
const noComments = (s) => s.replace(/^\s*--.*$/gm, "");

// ── 0. The file. ──
const code = noComments(NEW);
ok(!/\b(delete|drop|truncate|update|insert)\b/i.test(code), "no statement writes or removes anything");
ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
ok(!new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`).test(NEW), "no em or en dashes");
ok(/^set local lock_timeout = '5s';\n/.test(code.trimStart()), "starts with the lock timeout");
ok(code.indexOf("do $$") >= 0 && code.indexOf("do $$") < code.search(/\ncreate\b/), "the guard comes before anything is made");
eq([...code.matchAll(/create or replace function (\w+\.\w+)\(/gi)].map((m) => m[1]), ["public.profile_activity"], "one function, new");
for (const f of fs.readdirSync(M).filter((x) => x.endsWith(".sql") && x !== NAME)) {
  ok(!/function\s+public\.profile_activity\s*\(/i.test(fs.readFileSync(`${M}/${f}`, "utf8")), `no other file makes it (${f})`);
}
const body = noComments(NEW.slice(NEW.indexOf("as $$", NEW.indexOf("public.profile_activity(")), NEW.lastIndexOf("$$;")));
ok(/begin\n  if not private\.account_key_ok\(p_key\) then\n    return jsonb_build_object\('r', 'unavailable'\);\n  end if;/.test(body), "the key check comes first");
ok(!/\b(email|phone|ip_hash|secret_hash|secret_hashes|token)\b/.test(body), "reads no email, phone, network hash, secret or token");
ok(!/'user_id'|'id', /.test(body), "answers no account id");

// ── 1. Stand-ins with the columns the file reads. ──
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
await db.exec(`
create role anon; create role authenticated;
create schema private;
create function private.account_key_ok(p_key text) returns boolean language sql immutable as $$ select p_key is not null and p_key = 'ACC' $$;
create table public.users (id uuid primary key, name text, email text, phone text);
create table public.usernames (user_id uuid primary key, username text unique, taggable boolean not null default true);
create table public.live_matches (code text primary key, secret_hash bytea, match jsonb, status text not null default 'live',
  ip_hash text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table private.live_link_starts (code text primary key, user_id uuid not null, tool text not null, method text not null default 'google', started_at timestamptz default now());
create table private.live_listed (code text primary key, listed boolean not null, set_at timestamptz default now());
create table private.live_hidden (kind text not null, code text not null, hidden boolean not null, set_at timestamptz default now(), primary key (kind, code));
create table private.scorer_names (user_id uuid primary key, show boolean not null, set_at timestamptz default now());
create table private.tournaments (code text primary key, name text not null, format text not null default 'league', settings jsonb not null default '{}',
  status text not null default 'on', user_id uuid, secret_hashes bytea[], created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table private.tournament_fixtures (code text not null, id integer not null, seq integer, stage text not null default 'league', status text not null default 'on',
  live_code text, result jsonb, live_result jsonb, updated_at timestamptz not null default now(), primary key (code, id));
create table private.auctions (code text primary key, name text not null, settings jsonb not null default '{}', status text not null default 'setup',
  paused boolean not null default false, user_id uuid, secret_hashes bytea[], ip_hash text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table private.auction_teams (code text not null, id smallint not null, name text, token text, removed boolean not null default false, primary key (code, id));
create table private.auction_players (code text not null, id integer not null, name text, status text not null default 'upcoming', primary key (code, id));
create table private.auction_listed (code text primary key, listed boolean not null);
create function private.auction_is_listed(p_code text) returns boolean language sql stable as
  $$ select coalesce((select l.listed from private.auction_listed l where l.code = a.code), true) from private.auctions a where a.code = p_code $$;
create function private.auction_ms(p_at timestamptz) returns bigint language sql immutable as $$ select (extract(epoch from p_at) * 1000)::bigint $$;
`);

// The guard: refused before the files it needs.
const bare = new PGlite();
await bare.exec("create schema private;");
await assert.rejects(bare.exec(NEW), /apply the account, auction, live page, take-down and scorer files first/);
passed++;

await db.exec(NEW);
await db.exec(NEW);
passed++;

const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const C = (p, n) => `${p}${String(n).padStart(11, "0")}`;
const ASHA = U(1), RAVI = U(2), HIDDEN = U(3);
await db.exec(`
insert into public.users values ('${ASHA}', 'Asha Rao', 'asha@example.com', '9000000001'), ('${RAVI}', 'Ravi K', 'ravi@example.com', '9000000002'), ('${HIDDEN}', 'Quiet One', null, null);
insert into public.usernames values ('${ASHA}', 'asha_rao', true), ('${RAVI}', 'ravi_k', true), ('${HIDDEN}', 'quiet_one', false);
`);
const call = async (key, id) => (await one("select public.profile_activity($1, $2) as a", [key, id])).a;

eq(await call("WRONG", ASHA), { r: "unavailable" }, "a wrong key reads nothing");
eq(await call(null, ASHA), { r: "unavailable" }, "no key reads nothing");
eq(await call("ACC", null), { r: "bad" }, "no account is bad");

// Tournaments: Asha's on, one with a match on now, a private one, a taken-down one, a removed one, one of Ravi's.
const ago = (m) => `now() - interval '${m} minutes'`;
const tour = (code, user, o = {}) =>
  db.exec(`insert into private.tournaments (code, name, settings, status, user_id, updated_at) values ('${code}', '${o.name ?? code}', '${JSON.stringify(o.settings ?? {})}', '${o.status ?? "on"}', ${user ? `'${user}'` : "null"}, ${ago(o.ago ?? 60)});`);
await tour(C("t", 1), ASHA, { name: "Sunday League", ago: 600 });
await tour(C("t", 2), ASHA, { name: "Night Cup", ago: 30 });
await tour(C("t", 3), ASHA, { name: "Private Cup", settings: { listed: false } });
await tour(C("t", 4), ASHA, { name: "Taken Down" });
await db.exec(`insert into private.live_hidden values ('tournament', '${C("t", 4)}', true);`);
await tour(C("t", 5), ASHA, { name: "Removed", status: "removed" });
await tour(C("t", 6), RAVI, { name: "Ravi Cup" });
await tour(C("t", 7), ASHA, { name: "Old Finished", ago: 5000 });
// t1: 3 fixtures, 1 played, one being scored live now (l1). t7: a final with a result.
await db.exec(`
insert into public.live_matches (code, match, status, updated_at) values
  ('${C("l", 1)}', '{"kind":"cricket","setup":{"teamA":"Titans","teamB":"Kings"}}', 'live', ${ago(5)});
insert into private.tournament_fixtures (code, id, stage, live_code, result) values
  ('${C("t", 1)}', 1, 'league', null, '{"w":1}'), ('${C("t", 1)}', 2, 'league', '${C("l", 1)}', null), ('${C("t", 1)}', 3, 'league', null, null),
  ('${C("t", 7)}', 1, 'league', null, null), ('${C("t", 7)}', 2, 'final', null, '{"w":1}');
`);
let a = await call("ACC", ASHA);
eq(a.r, "ok", "ok for a public profile");
eq(a.tournaments.map((t) => t.name), ["Sunday League", "Night Cup", "Old Finished"], "on, public, not taken down, theirs; a match on now first, then the one changed last");
eq([a.tournaments[0].played, a.tournaments[0].total, a.tournaments[0].live, a.tournaments[0].finished], [1, 3, 1, false], "played, total, live now");
eq([a.tournaments[2].played, a.tournaments[2].total, a.tournaments[2].finished], [1, 2, true], "a final with a result is finished");
eq(Object.keys(a.tournaments[0]).sort(), ["code", "created", "finished", "format", "live", "name", "played", "total", "updated"], "only what the Live page shows");
ok(typeof a.tournaments[0].updated === "number" && a.tournaments[0].updated > 1e12, "times in milliseconds");

// Auctions: live, set up, done, removed, private, Ravi's.
const auc = (code, user, status, o = {}) =>
  db.exec(`insert into private.auctions (code, name, status, user_id, created_at) values ('${code}', '${o.name ?? code}', '${status}', ${user ? `'${user}'` : "null"}, ${ago(o.ago ?? 60)});`);
await auc(C("a", 1), ASHA, "done", { name: "Old Auction", ago: 900 });
await auc(C("a", 2), ASHA, "setup", { name: "Next Auction", ago: 10 });
await auc(C("a", 3), ASHA, "live", { name: "Live Auction", ago: 400 });
await auc(C("a", 4), ASHA, "removed", { name: "Gone Auction" });
await auc(C("a", 5), ASHA, "done", { name: "Private Auction" });
await db.exec(`insert into private.auction_listed values ('${C("a", 5)}', false);`);
await auc(C("a", 6), RAVI, "live", { name: "Ravi Auction" });
await db.exec(`
insert into private.auction_teams (code, id, name, token, removed) values ('${C("a", 3)}', 1, 'A', 'x', false), ('${C("a", 3)}', 2, 'B', 'y', false), ('${C("a", 3)}', 3, 'C', 'z', true);
insert into private.auction_players (code, id, name, status) values ('${C("a", 3)}', 1, 'P1', 'sold'), ('${C("a", 3)}', 2, 'P2', 'upcoming'), ('${C("a", 3)}', 3, 'P3', 'unsold'), ('${C("a", 3)}', 4, 'P4', 'withdrawn');
`);
a = await call("ACC", ASHA);
eq(a.auctions.map((x) => x.name), ["Live Auction", "Next Auction", "Old Auction"], "live, then set up, then done; never removed, private or another's");
eq([a.auctions[0].teams, a.auctions[0].players, a.auctions[0].sold, a.auctions[0].status, a.auctions[0].paused], [2, 3, 1, "live", false], "its counts, as the Auctions page counts them");
eq(Object.keys(a.auctions[0]).sort(), ["code", "created", "name", "paused", "players", "sold", "status", "teams", "updated"], "only what the Auctions page shows");

// Scoring now: Asha started l1 (live, a tournament's), l2 (live, on its own), l3 (quiet 3 hours), l4 (done),
// l5 (made private), l6 (taken down), l7 (a match of Private Cup); Ravi started l8.
await db.exec(`
insert into public.live_matches (code, match, status, updated_at) values
  ('${C("l", 2)}', '{"kind":"board","sport":"football","setup":{"teamA":"Red FC","teamB":"Blue FC","title":"Friendly"}}', 'live', ${ago(2)}),
  ('${C("l", 3)}', '{"setup":{"teamA":"A","teamB":"B"}}', 'live', ${ago(180)}),
  ('${C("l", 4)}', '{"setup":{"teamA":"A","teamB":"B"}}', 'done', ${ago(5)}),
  ('${C("l", 5)}', '{"setup":{"teamA":"A","teamB":"B"}}', 'live', ${ago(5)}),
  ('${C("l", 6)}', '{"setup":{"teamA":"A","teamB":"B"}}', 'live', ${ago(5)}),
  ('${C("l", 7)}', '{"setup":{"teamA":"A","teamB":"B"}}', 'live', ${ago(5)}),
  ('${C("l", 8)}', '{"setup":{"teamA":"A","teamB":"B"}}', 'live', ${ago(5)});
insert into private.live_link_starts (code, user_id, tool) values
  ('${C("l", 1)}', '${ASHA}', 'cricket'), ('${C("l", 2)}', '${ASHA}', 'board'), ('${C("l", 3)}', '${ASHA}', 'cricket'), ('${C("l", 4)}', '${ASHA}', 'cricket'),
  ('${C("l", 5)}', '${ASHA}', 'cricket'), ('${C("l", 6)}', '${ASHA}', 'cricket'), ('${C("l", 7)}', '${ASHA}', 'cricket'), ('${C("l", 8)}', '${RAVI}', 'cricket');
insert into private.live_listed values ('${C("l", 5)}', false);
insert into private.live_hidden values ('match', '${C("l", 6)}', true);
insert into private.tournament_fixtures (code, id, stage, live_code) values ('${C("t", 3)}', 1, 'league', '${C("l", 7)}');
`);
a = await call("ACC", ASHA);
eq(a.scoring.map((s) => s.code), [C("l", 2), C("l", 1)], "live, fresh, public, not taken down, theirs; the one updated last first");
eq(a.scoring[0], { code: C("l", 2), tool: "board", sport: "football", team_a: "Red FC", team_b: "Blue FC", title: "Friendly", tournament: null, tournament_name: null, updated: a.scoring[0].updated }, "the Live page's own fields");
eq([a.scoring[1].tournament, a.scoring[1].tournament_name, a.scoring[1].sport], [C("t", 1), "Sunday League", null], "a tournament's match names its tournament");

// "Scored by" off: no scoring list; the rest stays.
await db.exec(`insert into private.scorer_names values ('${ASHA}', false);`);
a = await call("ACC", ASHA);
eq(a.scoring, [], "a scorer who turned Scored by off is never shown scoring");
eq(a.tournaments.length, 3, "their tournaments still show");
await db.exec(`update private.scorer_names set show = true where user_id = '${ASHA}';`);
eq((await call("ACC", ASHA)).scoring.length, 2, "on again, shown again");

// A profile that is not public: nothing at all, whatever it runs.
await tour(C("t", 8), HIDDEN, { name: "Quiet Cup" });
await auc(C("a", 7), HIDDEN, "live");
eq(await call("ACC", HIDDEN), { r: "ok", tournaments: [], auctions: [], scoring: [] }, "no public profile, nothing");
await db.exec(`update public.usernames set taggable = false where user_id = '${ASHA}';`);
eq(await call("ACC", ASHA), { r: "ok", tournaments: [], auctions: [], scoring: [] }, "switched off, gone at once");
await db.exec(`update public.usernames set taggable = true where user_id = '${ASHA}';`);
eq(await call("ACC", U(99)), { r: "ok", tournaments: [], auctions: [], scoring: [] }, "no such account, nothing");

// Caps: 10 tournaments, 10 auctions, 5 scorecards.
for (let i = 20; i < 35; i++) {
  await tour(C("t", i), RAVI, { name: `R${i}` });
  await auc(C("a", i), RAVI, "done", { name: `RA${i}` });
  await db.exec(`insert into public.live_matches (code, match, status, updated_at) values ('${C("l", i)}', '{"setup":{"teamA":"A","teamB":"B"}}', 'live', ${ago(1)});
    insert into private.live_link_starts (code, user_id, tool) values ('${C("l", i)}', '${RAVI}', 'cricket');`);
}
a = await call("ACC", RAVI);
eq([a.tournaments.length, a.auctions.length, a.scoring.length], [10, 10, 5], "10 tournaments, 10 auctions, 5 scorecards at most");

// Who may call it.
const grants = await q(`select grantee, privilege_type from information_schema.routine_privileges where routine_name = 'profile_activity' and grantee in ('anon', 'authenticated', 'PUBLIC') order by grantee`);
eq(grants.map((g) => g.grantee), ["anon"], "anon only, as profile_owner");
const fn = await one(`select p.prosecdef, p.provolatile, p.proconfig from pg_proc p where p.proname = 'profile_activity'`);
eq([fn.prosecdef, fn.provolatile, fn.proconfig], [true, "s", ['search_path=""']], "security definer, stable, empty search path");
const text = JSON.stringify(await call("ACC", ASHA));
ok(!/asha@example|9000000001|Asha Rao|00000000-0000/.test(text), "never an email, phone, account name or id");

console.log(`profile_activity: ${passed} checks passed`);
