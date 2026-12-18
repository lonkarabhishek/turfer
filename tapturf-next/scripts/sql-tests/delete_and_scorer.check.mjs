// Applies 20270125_delete_and_scorer.sql (twice) to an in-memory Postgres (PGlite) on stand-in tables with the
// production columns and foreign keys (read from production on 16 Dec 2026, no-action keys as there), and checks the
// site owner's asks of 16 Dec 2026 (scorers and organisers delete their own matches, tournaments and auctions, with
// the players' stats; "Scored by" on a scorecard with a switch to hide it): the file's own rules (the word that
// removes rows only inside the three delete functions, no other destructive keyword, no backslash, no em or en
// dash, the guard first); the key; only the owner (secret or account) is answered mine and can delete, anyone else
// changes nothing; asking changes nothing; each delete takes exactly its own rows and leaves another item's alone;
// a deleted match cannot be put back by its scorer's phone; "Scored by" only for a public profile with the switch
// on, while the scorecard shows a score, and nothing about who anyone is beyond what a public profile shows.
// Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/delete_and_scorer.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: delete_and_scorer.check.mjs <supabase/migrations>");
const NAME = "20270125_delete_and_scorer.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };
const noComments = (s) => s.replace(/^\s*--.*$/gm, "");

// ── 0. The file. ──
const code = noComments(NEW);
const DELETERS = ["public.live_match_delete", "public.tournament_delete", "public.auction_delete"];
const bodyOf = (fn) => {
  const at = NEW.indexOf(`create or replace function ${fn}(`);
  ok(at >= 0, `${fn} is made`);
  const from = NEW.indexOf("as $$", at) + 5;
  return NEW.slice(from, NEW.indexOf("$$;", from));
};
let outside = code;
for (const fn of DELETERS) outside = outside.replace(noComments(bodyOf(fn)), "");
ok(!/\bdelete\s+from\b/i.test(outside), "no statement removes rows outside the three delete functions");
ok(!/drop|truncate/i.test(NEW), "no other destructive keyword, not in a comment, not inside a word");
ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
ok(!new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`).test(NEW), "no em or en dashes");
ok(/^set local lock_timeout = '5s';\n/.test(code.trimStart()), "starts with the lock timeout");
ok(code.indexOf("do $$") >= 0 && code.indexOf("do $$") < code.search(/\ncreate\b/), "the guard block comes before anything is made");
eq([...code.matchAll(/create or replace function (\w+\.\w+)\(/gi)].map((m) => m[1]),
  [...DELETERS, "public.scorer_name_get", "public.scorer_name_set", "public.live_scorer"], "six functions, all new");
for (const fn of [...DELETERS, "public.scorer_name_get", "public.scorer_name_set", "public.live_scorer"]) {
  const b = bodyOf(fn);
  ok(/begin\n  if not private\.account_key_ok\(p_key\) then\n    return jsonb_build_object\('r', 'unavailable'\);\n  end if;/.test(b), `${fn}: the key check comes first`);
  for (const f of fs.readdirSync(M).filter((x) => x.endsWith(".sql") && x !== NAME)) {
    ok(!new RegExp(`function\\s+${fn.replace(".", "\\.")}\\s*\\(`, "i").test(fs.readFileSync(`${M}/${f}`, "utf8")), `no other file makes ${fn} (${f})`);
  }
}
for (const fn of DELETERS) {
  const b = noComments(bodyOf(fn));
  ok(b.indexOf("'mine', false") < b.search(/\bdelete\s+from\b/i), `${fn}: whose it is is settled before anything is removed`);
  ok(b.indexOf("if p_apply is not true then") < b.search(/\bdelete\s+from\b/i), `${fn}: asking returns before anything is removed`);
}
ok(!/\b(email|phone|ip_hash|secret_hash)\b/.test(noComments(bodyOf("public.live_scorer")).replace("ip_hash = null", "")), "live_scorer reads no email, phone or secret");

// ── 1. Stand-ins with production's columns and keys. ──
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
await db.exec(`
create role anon; create role authenticated;
create schema private;
create table private.app_secrets (name text primary key, value text);
insert into private.app_secrets values ('account', 'ACC');
create function private.account_key_ok(p_key text) returns boolean language sql stable as
  $$ select p_key is not null and p_key = (select s.value from private.app_secrets s where s.name = 'account') $$;
create function private.auction_secret_ok(p_hashes bytea[], p_secret text) returns boolean language sql immutable as
  $$ select p_secret is not null and p_secret ~ '^[0-9a-f]{64}$' and sha256(convert_to(p_secret, 'UTF8')) = any (p_hashes) $$;
create table public.users (id uuid primary key, name text, email text, phone text, profile_image_url text);
create table public.usernames (user_id uuid primary key, username text unique, taggable boolean not null default true);
create table public.live_matches (code text primary key, secret_hash bytea not null, match jsonb, rev bigint not null default 0,
  status text not null default 'live' check (status in ('live', 'done', 'stopped', 'expired')), writes integer not null default 0,
  ip_hash text, stoppers bytea[], created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table private.live_link_starts (code text primary key, user_id uuid not null, tool text, method text, started_at timestamptz default now());
create table private.live_link_views (code text primary key, views bigint, viewers bigint, first_viewed_at timestamptz, last_viewed_at timestamptz);
create table private.live_listed (code text primary key, listed boolean, set_at timestamptz);
create table private.player_stats (code text not null, match_id text not null, user_id uuid not null, n jsonb not null default '{}',
  primary key (code, match_id, user_id));
create table private.tournaments (code text primary key, secret_hashes bytea[] not null, name text not null, settings jsonb not null default '{}',
  status text not null default 'on', user_id uuid, rev bigint not null default 0, updated_at timestamptz not null default now());
create table private.tournament_teams (code text not null references private.tournaments (code), id smallint not null, name text, primary key (code, id));
create table private.tournament_fixtures (code text not null references private.tournaments (code), id smallint not null, home smallint, away smallint,
  live_code text, live_result jsonb, live_rev bigint not null default 0, updated_at timestamptz not null default now(), primary key (code, id),
  foreign key (code, home) references private.tournament_teams (code, id), foreign key (code, away) references private.tournament_teams (code, id));
create table private.tournament_views (code text primary key references private.tournaments (code), views bigint);
create table private.tournament_helpers (code text not null references private.tournaments (code), user_id uuid, n smallint, primary key (code, n));
create table private.auctions (code text primary key, secret_hashes bytea[] not null, name text not null, settings jsonb not null default '{}',
  status text not null default 'setup', user_id uuid, rev bigint not null default 0, updated_at timestamptz not null default now());
create table private.auction_teams (code text not null references private.auctions (code), id smallint not null, name text, token text, primary key (code, id));
create table private.auction_players (code text not null references private.auctions (code), id integer not null, name text, team smallint,
  primary key (code, id), foreign key (code, team) references private.auction_teams (code, id));
create table private.auction_events (id bigserial primary key, code text not null references private.auctions (code), k text);
create table private.auction_images (code text not null references private.auctions (code), kind text, id integer, data bytea);
create table private.auction_follows (code text not null references private.auctions (code), user_id uuid);
create table private.auction_listed (code text primary key references private.auctions (code), listed boolean);
create table private.auction_alert_marks (code text not null references private.auctions (code), user_id uuid, k text);
create table private.auction_pause_warnings (code text primary key, warned_at timestamptz);
create table private.event_logos (kind text not null, code text not null, data bytea, primary key (kind, code));
`);
for (let i = 0; i < 2; i++) await db.exec(NEW);
ok(true, "applies twice");
eq((await one(`select has_function_privilege('anon', 'public.live_match_delete(text, text, text, uuid, boolean)', 'execute') as x`)).x, true, "anon may call it (the key inside is the gate)");
eq((await one(`select relrowsecurity from pg_class where oid = 'private.scorer_names'::regclass`)).relrowsecurity, true, "the switch table has row level security");

// ── 2. Data. ──
const S = (n) => n.repeat(64).slice(0, 64); // a made-up 64 hex secret
const H = (s) => crypto.createHash("sha256").update(s).digest();
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const [ASHA, RAVI, MEERA, STRANGER] = [U(1), U(2), U(3), U(4)];
await q(`insert into public.users values ($1, 'Asha Rao', 'asha@example.com', '+919900000001', 'https://x/asha.jpg'), ($2, 'Ravi K', null, '+919900000002', null), ($3, 'Meera', null, null, null)`, [ASHA, RAVI, MEERA]);
await q(`insert into public.usernames values ($1, 'asha_rao', true), ($2, 'ravi_k', false)`, [ASHA, RAVI]);
const live = async (c, secret, status, starter) => {
  await q(`insert into public.live_matches (code, secret_hash, match, status, writes) values ($1, $2, '{"x":1}', $3, 5)`, [c, H(secret), status]);
  if (starter) await q(`insert into private.live_link_starts (code, user_id) values ($1, $2)`, [c, starter]);
  await q(`insert into private.live_link_views (code, views) values ($1, 9)`, [c]);
  await q(`insert into private.live_listed (code, listed) values ($1, true)`, [c]);
  for (const u of [ASHA, RAVI, MEERA]) await q(`insert into private.player_stats (code, match_id, user_id) values ($1, 'm1', $2)`, [c, u]);
};
await live("matchaaaaaa1", S("a"), "done", ASHA);
await live("matchaaaaaa2", S("b"), "done", RAVI);
await live("tourmatch001", S("c"), "done", ASHA);
await live("tourmatch002", S("d"), "live", null);
await q(`insert into private.tournaments (code, secret_hashes, name, user_id) values ('tourneyaaaa1', $1, 'Sunday League', $2), ('tourneyaaaa2', $3, 'Other Cup', $4)`, [[H(S("e"))], ASHA, [H(S("f"))], RAVI]);
for (const t of ["tourneyaaaa1", "tourneyaaaa2"]) {
  await q(`insert into private.tournament_teams values ($1, 1, 'Titans'), ($1, 2, 'Kings')`, [t]);
  await q(`insert into private.tournament_views values ($1, 4)`, [t]);
  await q(`insert into private.tournament_helpers values ($1, $2, 1)`, [t, MEERA]);
  await q(`insert into private.event_logos values ('tournament', $1, 'x')`, [t]);
}
await q(`insert into private.tournament_fixtures (code, id, home, away, live_code, live_result) values
  ('tourneyaaaa1', 1, 1, 2, 'tourmatch001', '{"w":1}'), ('tourneyaaaa1', 2, 2, 1, 'tourmatch002', null), ('tourneyaaaa1', 3, 1, 2, null, null),
  ('tourneyaaaa2', 1, 1, 2, 'matchaaaaaa2', '{"w":2}')`);
await q(`insert into private.auctions (code, secret_hashes, name, user_id, settings) values
  ('auctionaaaa1', $1, 'IDPL', $2, '{"tournament":"tourneyaaaa1"}'), ('auctionaaaa2', $3, 'Other', $4, '{}')`, [[H(S("1"))], ASHA, [H(S("2"))], RAVI]);
for (const a of ["auctionaaaa1", "auctionaaaa2"]) {
  await q(`insert into private.auction_teams values ($1, 1, 'Team A', 'tok'), ($1, 2, 'Team B', 'tok2')`, [a]);
  await q(`insert into private.auction_players values ($1, 1, 'P1', 1), ($1, 2, 'P2', null), ($1, 3, 'P3', 2)`, [a]);
  await q(`insert into private.auction_events (code, k) values ($1, 'sold'), ($1, 'bid')`, [a]);
  await q(`insert into private.auction_images values ($1, 'player', 1, 'x')`, [a]);
  await q(`insert into private.auction_follows values ($1, $2)`, [a, MEERA]);
  await q(`insert into private.auction_listed values ($1, true)`, [a]);
  await q(`insert into private.auction_alert_marks values ($1, $2, 'sold')`, [a, MEERA]);
  await q(`insert into private.auction_pause_warnings values ($1, now())`, [a]);
  await q(`insert into private.event_logos values ('auction', $1, 'x')`, [a]);
}
const call = async (fn, c, secret, user, apply, key = "ACC") => (await one(`select public.${fn}($1, $2, $3, $4, $5) as r`, [key, c, secret, user, apply])).r;
const snapshot = async () => {
  const out = {};
  for (const t of ["public.live_matches", "private.live_link_starts", "private.live_link_views", "private.live_listed", "private.player_stats", "private.tournaments",
    "private.tournament_teams", "private.tournament_fixtures", "private.tournament_views", "private.tournament_helpers", "private.auctions", "private.auction_teams",
    "private.auction_players", "private.auction_events", "private.auction_images", "private.auction_follows", "private.auction_listed", "private.auction_alert_marks",
    "private.auction_pause_warnings", "private.event_logos"]) out[t] = await q(`select * from ${t} order by 1, 2`);
  return JSON.stringify(out);
};

// ── 3. The gate. ──
const before = await snapshot();
for (const fn of ["live_match_delete", "tournament_delete", "auction_delete"]) {
  eq(await call(fn, "matchaaaaaa1", S("a"), null, true, "wrong"), { r: "unavailable" }, `${fn}: a wrong key`);
  eq(await call(fn, "BAD", null, ASHA, true), { r: "bad" }, `${fn}: a bad code`);
  eq(await call(fn, "zzzzzzzzzzzz", null, ASHA, true), { r: "gone" }, `${fn}: no such item`);
}
eq(await call("live_match_delete", "matchaaaaaa1", S("9"), STRANGER, true), { r: "ok", mine: false }, "match: another secret and account are not the scorer");
eq(await call("live_match_delete", "matchaaaaaa1", null, RAVI, true), { r: "ok", mine: false }, "match: another account");
eq(await call("live_match_delete", "matchaaaaaa1", S("b"), null, true), { r: "ok", mine: false }, "match: another match's secret");
eq(await call("tournament_delete", "tourneyaaaa1", null, MEERA, true), { r: "ok", mine: false }, "tournament: a helper is not the organiser");
eq(await call("tournament_delete", "tourneyaaaa1", S("f"), RAVI, true), { r: "ok", mine: false }, "tournament: another tournament's secret and owner");
eq(await call("auction_delete", "auctionaaaa1", S("9"), RAVI, true), { r: "ok", mine: false }, "auction: another secret and another account are not the organiser");
eq(await call("live_match_delete", "matchaaaaaa1", null, ASHA, false), { r: "ok", mine: true, players: 3, shows: true, tournaments: [] }, "match: the starter's account asks");
eq(await call("live_match_delete", "tourmatch002", S("d"), null, false), { r: "ok", mine: true, players: 3, shows: true, tournaments: ["tourneyaaaa1"] }, "match: the secret asks, and its tournament is named");
eq(await call("tournament_delete", "tourneyaaaa1", S("e"), null, false), { r: "ok", mine: true, name: "Sunday League", matches: 2, players: 3 }, "tournament: the secret asks");
eq(await call("auction_delete", "auctionaaaa1", null, ASHA, false), { r: "ok", mine: true, name: "IDPL", players: 3, teams: 2, status: "setup" }, "auction: the owner asks");
eq(await snapshot(), before, "refusals and asking change nothing");

// ── 4. Delete a match. ──
eq(await call("live_match_delete", "matchaaaaaa1", S("a"), null, true), { r: "ok", mine: true, done: true, players: 3, tournaments: [] }, "match: deleted with its secret");
const m1 = await one(`select match, status, rev, ip_hash from public.live_matches where code = 'matchaaaaaa1'`);
eq([m1.match, m1.status, Number(m1.rev), m1.ip_hash], [null, "stopped", 1, null], "the scorecard is cleared and the row is only a stop marker");
for (const t of ["private.player_stats", "private.live_link_views", "private.live_listed", "private.live_link_starts"]) {
  eq((await one(`select count(*)::int as n from ${t} where code = 'matchaaaaaa1'`)).n, 0, `its ${t} rows are gone`);
}
eq((await one(`select count(*)::int as n from private.player_stats where code <> 'matchaaaaaa1'`)).n, 9, "other matches' stats stay");
eq(await call("live_match_delete", "matchaaaaaa1", null, ASHA, true), { r: "ok", mine: false }, "after it, the start record is gone too");
eq(await call("live_match_delete", "matchaaaaaa1", S("a"), null, true), { r: "ok", mine: true, done: true, players: 0, tournaments: [] }, "the secret can run it again; nothing left");

// A tournament's match, by its scorer: the fixture loses the link and its result, the tournament moves on.
eq(await call("live_match_delete", "tourmatch002", S("d"), null, true), { r: "ok", mine: true, done: true, players: 3, tournaments: ["tourneyaaaa1"] }, "a tournament's match");
const f2 = await one(`select live_code, live_result, live_rev from private.tournament_fixtures where code = 'tourneyaaaa1' and id = 2`);
eq([f2.live_code, f2.live_result, Number(f2.live_rev)], [null, null, 0], "its fixture loses the link");
eq(Number((await one(`select rev from private.tournaments where code = 'tourneyaaaa1'`)).rev), 1, "the tournament's rev moved on, so its page refreshes");

// ── 5. Delete a tournament (with its matches and their stats). ──
const t2before = await q(`select * from private.tournament_fixtures where code = 'tourneyaaaa2'`);
eq(await call("tournament_delete", "tourneyaaaa1", null, ASHA, true), { r: "ok", mine: true, done: true, matches: 1, players: 3, lives: ["tourmatch001"], auctions: ["auctionaaaa1"] }, "tournament: deleted by its owner's account");
for (const t of ["private.tournaments", "private.tournament_teams", "private.tournament_fixtures", "private.tournament_views", "private.tournament_helpers"]) {
  eq((await one(`select count(*)::int as n from ${t} where code = 'tourneyaaaa1'`)).n, 0, `its ${t} rows are gone`);
}
eq((await one(`select count(*)::int as n from private.event_logos where kind = 'tournament' and code = 'tourneyaaaa1'`)).n, 0, "its logo is gone");
eq((await one(`select count(*)::int as n from private.player_stats where code = 'tourmatch001'`)).n, 0, "its match's stats are gone");
eq((await one(`select status from public.live_matches where code = 'tourmatch001'`)).status, "stopped", "its match is cleared");
eq((await one(`select settings from private.auctions where code = 'auctionaaaa1'`)).settings, {}, "the auction linked to it is unlinked");
eq(await q(`select * from private.tournament_fixtures where code = 'tourneyaaaa2'`), t2before, "another tournament is untouched");
eq((await one(`select count(*)::int as n from private.player_stats where code = 'matchaaaaaa2'`)).n, 3, "another tournament's match keeps its stats");
eq(await call("tournament_delete", "tourneyaaaa1", null, ASHA, true), { r: "gone" }, "a second delete finds nothing");

// ── 6. Delete an auction. ──
eq(await call("auction_delete", "auctionaaaa1", S("1"), null, true), { r: "ok", mine: true, done: true, players: 3, teams: 2, tournament: null }, "auction: deleted with its secret");
for (const t of ["private.auctions", "private.auction_teams", "private.auction_players", "private.auction_events", "private.auction_images", "private.auction_follows",
  "private.auction_listed", "private.auction_alert_marks", "private.auction_pause_warnings"]) {
  eq((await one(`select count(*)::int as n from ${t} where code = 'auctionaaaa1'`)).n, 0, `its ${t} rows are gone`);
  eq((await one(`select count(*)::int as n from ${t} where code = 'auctionaaaa2'`)).n > 0, true, `another auction keeps its ${t} rows`);
}
eq((await one(`select count(*)::int as n from private.event_logos where kind = 'auction' and code = 'auctionaaaa1'`)).n, 0, "its logo is gone");

// ── 7. "Scored by". ──
const scorer = async (c, key = "ACC") => (await one(`select public.live_scorer($1, $2) as r`, [key, c])).r;
await live("scoredbyasha", S("5"), "live", ASHA);
await live("scoredbyravi", S("6"), "done", RAVI);
await live("scoredbynone", S("7"), "done", null);
eq(await scorer("scoredbyasha", "nope"), { r: "unavailable" }, "scorer: the key");
eq(await scorer("scoredbyasha"), { r: "ok", scorer: { u: "asha_rao", name: "Asha Rao", photo: "https://x/asha.jpg" } }, "a public profile is named, with its photo; no email or number");
eq(await scorer("scoredbyravi"), { r: "ok", scorer: null }, "a profile that is not public is not named");
eq(await scorer("scoredbynone"), { r: "ok", scorer: null }, "a link started signed out names nobody");
eq(await scorer("matchaaaaaa1"), { r: "ok", scorer: null }, "a deleted scorecard names nobody");
eq((await one(`select public.scorer_name_get('ACC', $1) as r`, [ASHA])).r, { r: "ok", show: true }, "the switch is on by default");
eq((await one(`select public.scorer_name_set('ACC', $1, false) as r`, [ASHA])).r, { r: "ok", show: false }, "turned off");
eq(await scorer("scoredbyasha"), { r: "ok", scorer: null }, "off: named nowhere");
eq((await one(`select public.scorer_name_get('ACC', $1) as r`, [ASHA])).r, { r: "ok", show: false }, "read back off");
await one(`select public.scorer_name_set('ACC', $1, true) as r`, [ASHA]);
eq((await scorer("scoredbyasha")).scorer.u, "asha_rao", "on again: named");
eq((await one(`select public.scorer_name_set('nope', $1, false) as r`, [ASHA])).r, { r: "unavailable" }, "the switch needs the key");
await q(`update public.live_matches set status = 'stopped', match = null where code = 'scoredbyasha'`);
eq(await scorer("scoredbyasha"), { r: "ok", scorer: null }, "a stopped scorecard names nobody");

console.log(`delete_and_scorer: ${passed} passed`);
