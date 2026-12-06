// Applies 20261223_me_home.sql (twice) to an in-memory Postgres (PGlite) on top of the real live links
// (20261021_live_matches.sql, 20261026, 20261029 x2), the real live tournaments (20261102), the real auctions
// (20261216, 20261217), the real taps table (20260930_turf_contact_clicks.sql), the real public.usernames,
// private.live_listed and private.live_hidden (their create statements) and the real key checks, with stand-ins
// only for what those read (Supabase's roles, the key table, pg_cron, public.users, public.turfs, the site
// owner's accounts), and checks the one read behind the signed-in home and the Me tab's auctions: the file's
// rules (one index, one function, none of the destructive keywords even inside a word or a comment, no
// backslash, nothing written); that it refuses to run without what it reads; the gate (the account key, as
// live_links_mine); an account with nothing; then each list against hand-built rows: auctions as organiser
// and as a tagged player (never one taken down, never a tag on a player who is waiting, turned away or taken
// out, waiting registrations for the organiser alone), the turfs tapped while signed in (never a signed-out
// tap, another account's tap or a turf that is off), the account's own live links being scored now, scorecards
// that tag it (never a private one, one taken off the lists, or one of a private or taken-down tournament),
// the tournaments it runs; the caps and orders; that nothing of anybody else is in the answer; and that the
// read writes nothing. Never touches a real database. Made-up people, turfs and matches.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/me_home.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: me_home.check.mjs <supabase/migrations>");
const NAME = "20261223_me_home.sql";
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
assert.doesNotMatch(code, /\b(update|insert\s+into)\b/i, "writes nothing anywhere");
assert.doesNotMatch(code, /\b(create|alter)\s+(table|unique|policy|trigger|schema|type|view)\b|cron\.schedule/i, "no table, policy, trigger or job");
assert.deepEqual([...code.matchAll(/create (?:unique )?index[^;]*;/gi)].map((m) => m[0].replace(/\s+/g, " ")), ["create index if not exists turf_contact_clicks_user_idx on public.turf_contact_clicks (user_id, created_at desc) where user_id is not null;"], "one index, made only if it is not there");
assert.deepEqual([...NEW.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), ["public.me_home"], "one new function");
assert.doesNotMatch(code, /\bgrant\b[^;]*\bon\s+(?!function public\.me_home\()/i, "the grant is on its own function");
const from = NEW.indexOf("as $$", NEW.indexOf("create or replace function public.me_home")) + 5;
const BODY = NEW.slice(from, NEW.indexOf("$$;", from));
assert.match(BODY, /\nbegin\n  if not private\.account_key_ok\(p_key\) then\n    return jsonb_build_object\('r', 'unavailable'\);\n  end if;\n  if p_user_id is null then\n    return jsonb_build_object\('r', 'bad'\);\n  end if;/, "the key is checked before anything is read, and refused as live_links_mine refuses it");
assert.doesNotMatch(BODY, /secret|ip_hash|stoppers|\btoken\b|\bemail\b|\bphone\b|public\.users/i, "its body reads no secret, no network hash, no team owner's link, no number, no address and no other person's row");
assert.equal((BODY.match(/\bm\.match\b/g) ?? []).length, (BODY.match(/jsonb_typeof\(m\.match\) = 'object'|\bm\.match ->|jsonb_path_exists\(m\.match,/g) ?? []).length, "it never selects a whole match: only whether it is an object, single values, and whether it tags the username");
passed += 12;

const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql")).sort();
const repoDef = (fn) => {
  const [s, f] = fn.split(".");
  let last = null;
  for (const file of FILES) {
    if (file === NAME) continue;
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
  const start = txt.indexOf(`create table if not exists ${table} (`);
  assert.ok(start >= 0, `${file} makes ${table}`);
  return txt.slice(start, txt.indexOf("\n);", start) + 3);
};
eq(repoDef("public.me_home"), null, "the function is new: no earlier file has it");

// ── The database before it: the real files, with stand-ins for what they read. ──
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
const ACC = fs.readFileSync(`${M}/20261021_accounts_usernames.sql`, "utf8");
const USERNAMES = /create table if not exists public\.usernames \([^;]*\);\nalter table public\.usernames enable row level security;\nrevoke all on public\.usernames from public, anon, authenticated;/.exec(ACC)?.[0];
ok(USERNAMES?.includes("taggable boolean not null default true"), "the real public.usernames, from the repo");
await db.exec(`
create role anon; create role authenticated;
create schema private;
grant usage on schema public to anon, authenticated;
create schema cron;
create table cron.jobs (name text primary key, schedule text, command text);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as
  $$ insert into cron.jobs values (job_name, schedule, command) on conflict (name) do update set schedule = excluded.schedule, command = excluded.command returning 1::bigint $$;
create table private.app_secrets (name text primary key, value text not null);
create table public.users (id uuid primary key, name character varying, email text, phone text, profile_image_url text);
create function public._is_site_owner(p_firebase_token text default null) returns boolean language sql stable as $$ select false $$;
create table public.turfs (id uuid primary key, name character varying, slug text, city text, area text, address text, is_active boolean default true, cover_image text, images jsonb);
-- The site owner's accounts, as private.email_site_owner answers them (20261110_email.sql): nobody here.
create function private.email_site_owner(p_user_id uuid) returns boolean language sql stable security definer set search_path = '' as $$ select false $$;
`);
await db.exec(USERNAMES);
const made = async () => (await one(`select count(*)::int as n from pg_proc where proname = 'me_home'`)).n;
const refuses = async (re, what) => {
  await assert.rejects(db.exec(`begin; ${NEW}; commit;`), re, what);
  await db.exec("rollback");
  passed++;
};
await refuses(/me_home needs the account key check/, "before the key check it refuses");
await db.exec(fs.readFileSync(`${M}/20261021_live_matches.sql`, "utf8"));
await db.exec(repoDef("private.account_key_ok").sql);
await db.exec(repoDef("private.live_key_ok").sql);
await refuses(/me_home needs 20260930_turf_contact_clicks.sql/, "without the taps it refuses");
await db.exec(`begin; ${fs.readFileSync(`${M}/20260930_turf_contact_clicks.sql`, "utf8")}; commit;`);
await refuses(/me_home needs 20261216_auctions.sql/, "without the auctions it refuses");
await db.exec(fs.readFileSync(`${M}/20261216_auctions.sql`, "utf8"));
await db.exec(fs.readFileSync(`${M}/20261217_auction_guardrails.sql`, "utf8"));
await refuses(/me_home needs 20261222_auction_owner_tags.sql/, "without the team owners' tags it refuses");
// private.player_badges as 20261121_player_badges.sql shapes it (the owner tags file reads it).
await db.exec(`create table private.player_badges (user_id uuid primary key, medal text, medals smallint not null default 0);`);
await db.exec(`begin; ${fs.readFileSync(`${M}/20261222_auction_owner_tags.sql`, "utf8")}; commit;`);
await refuses(/me_home needs the live links/, "without the live links' own tables it refuses");
await db.exec(fs.readFileSync(`${M}/20261026_admin_live_links.sql`, "utf8"));
await db.exec(fs.readFileSync(`${M}/20261029_live_link_starts.sql`, "utf8"));
await db.exec(fs.readFileSync(`${M}/20261029_live_idle_close.sql`, "utf8"));
await db.exec(tableSql("20261203_live_page.sql", "private.live_listed"));
await db.exec(tableSql("20261206_live_takedown.sql", "private.live_hidden"));
await refuses(/me_home needs 20261102_live_tournaments.sql/, "without the tournaments it refuses");
eq(await made(), 0, "and leaves nothing behind");
await db.exec(fs.readFileSync(`${M}/20261102_live_tournaments.sql`, "utf8"));
// The read it is gated and shaped like, for the comparison below.
await db.exec(`begin; ${fs.readFileSync(`${M}/20261124_live_mine.sql`, "utf8")}; commit;`);
await db.exec(`
insert into private.app_secrets (name, value) values ('account', 'account-key') on conflict (name) do update set value = excluded.value;
insert into private.app_secrets (name, value) values ('live_write', 'live-key') on conflict (name) do update set value = excluded.value;
`);
const LIVE = "live-key";
const ACCOUNT = "account-key";

const fns = () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h, p.prosecdef, p.proconfig, p.provolatile from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private') and p.proname <> 'me_home' order by 1`);
const columns = () => q(`select table_schema, table_name, column_name, data_type from information_schema.columns where table_schema in ('public', 'private') order by 1, 2, ordinal_position`);
const indexes = () => q(`select schemaname, tablename, indexname from pg_indexes where schemaname in ('public', 'private') order by 1, 2, 3`);
const before = { fns: await fns(), columns: await columns(), indexes: await indexes() };
await db.exec(`begin; ${NEW}; commit;`);
await db.exec(`begin; ${NEW}; commit;`);
eq(await fns(), before.fns, "every function from before is as it was");
eq(await columns(), before.columns, "no table or column is added or changed");
eq((await indexes()).filter((i) => !before.indexes.some((b) => b.indexname === i.indexname)).map((i) => `${i.schemaname}.${i.tablename}.${i.indexname}`), ["public.turf_contact_clicks.turf_contact_clicks_user_idx"], "one new index, on the taps");
eq(await made(), 1, "one function, no overload after running it twice");

// ── 1. Grants and settings: live_links_mine's. ──
const priv = async (fn) => Object.fromEntries(await Promise.all(["anon", "authenticated", "public"].map(async (role) => [role, (await one(`select has_function_privilege($1, 'public.${fn}(text, uuid)', 'execute') as p`, [role])).p])));
eq(await priv("me_home"), await priv("live_links_mine"), "who may call it is exactly who may call live_links_mine");
const shape = async (fn) => one(`select prosecdef, proconfig, provolatile, prorettype::regtype::text as returns, pg_get_function_identity_arguments(oid) as args from pg_proc where proname = $1`, [fn]);
eq(await shape("me_home"), await shape("live_links_mine"), "security definer, search_path empty, stable, the same arguments and return type as live_links_mine");

// ── 2. The gate. ──
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ASHA = U(1), RAVI = U(2), MEERA = U(3), KIRAN = U(4), NOBODY = U(9);
const home = async (user, key = ACCOUNT) => (await one(`select public.me_home($1, $2) as r`, [key, user])).r;
for (const k of [null, "", "wrong", LIVE, ACCOUNT + "x"]) eq(await home(ASHA, k), { r: "unavailable" }, `refused without the account key (${k === null ? "null" : `"${k}"`})`);
eq(await home(null, "wrong"), { r: "unavailable" }, "the key comes first");
eq(await home(null), { r: "bad" }, "the key and no account: bad");
const EMPTY = { r: "ok", auctions: [], contacted: [], live: [], tagged: [], tournaments: [] };
eq(await home(NOBODY), EMPTY, "an account with nothing: five empty lists");

// ── 3. Hand-built rows. ──
for (const [id, name, phone, email] of [[ASHA, "Asha Rao", "+919800000001", "asha@example.test"], [RAVI, "Ravi Kumar", "+919800000002", "ravi@example.test"], [MEERA, "Meera P", "+919800000003", null], [KIRAN, "Kiran Shah", "+919800000004", null]])
  await q(`insert into public.users (id, name, phone, email) values ($1, $2, $3, $4)`, [id, name, phone, email]);
await db.exec(`insert into public.usernames (user_id, username, taggable) values ('${ASHA}', 'asha_rao', true), ('${RAVI}', 'ravi_k', false)`);

// Auctions.
const X = (n) => `x${String(n).padStart(11, "0")}`;
const settings = (o = {}) => JSON.stringify({ purse: 10000, minSquad: 1, maxSquad: 4, basePrice: 1000, steps: [{ upTo: null, by: 500 }], timer: 30, bidTimer: 15, mode: "room", autoSell: false, autoNext: "off", unit: "points", registration: true, tournament: null, ...o });
const ago = (minutes) => `now() - interval '${minutes} minutes'`;
const auction = (n, name, user, status, changedAgo, set = settings()) =>
  `insert into private.auctions (code, secret_hashes, name, settings, user_id, status, created_at, updated_at) values ('${X(n)}', array[sha256('s${n}'::bytea)], '${name}', '${set}'::jsonb, ${user ? `'${user}'` : "null"}, '${status}', ${ago(changedAgo + 500)}, ${ago(changedAgo)});`;
let teamNo = 0;
const team = (n, id, name, removed = false) => `insert into private.auction_teams (code, id, name, short, color, purse, token, removed) values ('${X(n)}', ${id}, '${name}', '${name.slice(0, 3).toUpperCase()}', '#e11d48', 10000, '${(++teamNo).toString(16).padStart(32, "0")}', ${removed});`;
const player = (n, id, name, status, o = {}) =>
  `insert into private.auction_players (code, id, name, role, base, status, source, team, price, retained, username) values ('${X(n)}', ${id}, '${name}', ${o.role ? `'${o.role}'` : "null"}, 1000, '${status}', '${o.source ?? "organiser"}', ${o.team ?? "null"}, ${o.price ?? "null"}, ${o.retained ?? false}, ${o.username ? `'${o.username}'` : "null"});`;
await db.exec(`
${auction(1, "Sunday Cup", ASHA, "setup", 30, settings({ at: "2026-12-13T18:30" }))}
${team(1, 1, "Titans")}${team(1, 2, "Kings")}${team(1, 3, "Gone", true)}
${player(1, 1, "Player One", "upcoming")}${player(1, 2, "Player Two", "upcoming")}
${player(1, 3, "Waiting One", "pending", { source: "registered" })}${player(1, 4, "Waiting Two", "pending", { source: "registered" })}
${auction(2, "Night League", RAVI, "live", 200, settings({ unit: "rupees", tournament: "abcdefghijkl" }))}
${team(2, 1, "Royals")}${team(2, 2, "Strikers")}
${player(2, 1, "Asha R", "sold", { username: "asha_rao", team: 1, price: 3000, role: "all" })}
${player(2, 2, "Ravi", "upcoming", { username: "ravi_k", role: "bat" })}
${player(2, 3, "Somebody Else", "sold", { team: 2, price: 9000 })}
${player(2, 4, "Still Waiting", "pending", { source: "registered" })}
${auction(3, "Taken Down", RAVI, "removed", 5)}
${team(3, 1, "One")}${team(3, 2, "Two")}
${player(3, 1, "Asha", "upcoming", { username: "asha_rao" })}
${auction(4, "Not Really In", KIRAN, "done", 10)}
${team(4, 1, "One")}${team(4, 2, "Two")}
${player(4, 1, "Asha Out", "removed", { username: "asha_rao" })}${player(4, 2, "Asha Waiting", "pending", { username: "asha_rao", source: "registered" })}${player(4, 3, "Asha Away", "rejected", { username: "asha_rao", source: "registered" })}
${auction(5, "Nobodys", null, "done", 60)}
${team(5, 1, "One")}${team(5, 2, "Two")}
${player(5, 1, "Asha Unsold", "unsold", { username: "asha_rao", retained: false })}
`);
const asha = await home(ASHA);
eq(asha.auctions.map((a) => a.code), [X(2), X(1), X(5)], "Asha: the live one first, then the one changed last; never one taken down, never one where her tag is on a player who is waiting, turned away or taken out");
const strip = ({ created_at, updated_at, ...rest }) => { assert.ok(!Number.isNaN(Date.parse(created_at)) && !Number.isNaN(Date.parse(updated_at))); return rest; };
eq(strip(asha.auctions[1]), { code: X(1), name: "Sunday Cup", status: "setup", paused: false, at: "2026-12-13T18:30", unit: "points", tournament: null, organiser: true, teams: 2, players: 2, sold: 0, waiting: 2, player: null, owner: null }, "one she runs: its day, its counts, the registrations waiting for her yes; a team taken out is no team");
eq(strip(asha.auctions[0]), {
  code: X(2), name: "Night League", status: "live", paused: false, at: null, unit: "rupees", tournament: "abcdefghijkl", organiser: false, teams: 2, players: 3, sold: 2, waiting: 0,
  player: { name: "Asha R", role: "all", status: "sold", price: 3000, retained: false, team: "Royals", team_short: "ROY", team_color: "#e11d48" },
  owner: null,
}, "one she plays in: her own entry with her team and price, and no count of who waits (that is the organiser's)");
eq([asha.auctions[2].organiser, asha.auctions[2].player], [false, { name: "Asha Unsold", role: null, status: "unsold", price: null, retained: false, team: null, team_short: null, team_color: null }], "an auction with no account, where she went unsold");
const ravi = await home(RAVI);
eq(ravi.auctions.map((a) => [a.code, a.organiser, a.waiting, a.player?.name ?? null]), [[X(2), true, 1, "Ravi"]], "Ravi: organiser and a player of the same auction, though his profile is private (his own view); his taken-down one is gone");
eq((await home(KIRAN)).auctions.map((a) => [a.code, a.organiser, a.player]), [[X(4), true, null]], "someone with no username sees the one they run, as organiser only");
eq((await home(MEERA)).auctions, [], "someone in none sees none");

// A team's owner tagged with a profile (20261222_auction_owner_tags.sql).
await db.exec(`
insert into public.usernames (user_id, username, taggable) values ('${MEERA}', 'meera_p', true);
update private.auction_teams set owner_username = 'meera_p' where code = '${X(2)}' and id = 2;
update private.auction_teams set owner_username = 'meera_p' where code = '${X(3)}' and id = 1;
update private.auction_teams set owner_username = 'asha_rao' where code = '${X(4)}' and id = 1;
insert into private.auction_teams (code, id, name, short, color, purse, token, removed, owner_username) values ('${X(5)}', 3, 'Left', 'LEF', '#e11d48', 10000, '${"f".repeat(32)}', true, 'meera_p');
`);
const meera = await home(MEERA);
eq(meera.auctions.map((a) => a.code), [X(2)], "Meera: the auction where she is a team's owner; never one taken down, never a team that was taken out");
eq([meera.auctions[0].organiser, meera.auctions[0].waiting, meera.auctions[0].player, meera.auctions[0].owner], [false, 0, null, { team: "Strikers", team_short: "STR", team_color: "#e11d48", purse: 10000, left: 1000, squad: 1 }], "her team with its purse, what is left of it and its squad; no count of who waits");
const ashaOwner = (await home(ASHA)).auctions.find((a) => a.code === X(4));
eq([ashaOwner?.organiser, ashaOwner?.player, ashaOwner?.owner?.team], [false, null, "One"], "Asha: an owner in an auction where she is no listed player");
eq((await home(ASHA)).auctions.map((a) => a.code), [X(2), X(4), X(1), X(5)], "and it takes its place by when it changed");
await db.exec(`update public.usernames set taggable = false where user_id = '${MEERA}'`);
eq((await home(MEERA)).auctions.map((a) => a.code), [X(2)], "her own view is hers whatever her switch says");
await db.exec(`update private.auction_teams set removed = true where code = '${X(2)}' and id = 2`);
eq((await one(`select owner_username from private.auction_teams where code = $1 and id = 2`, [X(2)])).owner_username, null, "a team taken out keeps no tag");
eq((await home(MEERA)).auctions, [], "and its auction leaves her list");
await db.exec(`update private.auction_teams set removed = false where code = '${X(2)}' and id = 2; update private.auction_teams set owner_username = null where code = '${X(4)}' and id = 1;`);

// Turfs tapped.
const T = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
await db.exec(`
insert into public.turfs (id, name, slug, city, area, is_active, cover_image, images) values
  ('${T(1)}', 'Kings Turf Arena', 'kings-turf-arena', 'nashik', 'Gangapur Road', true, 'https://example.test/c1.jpg', '["https://example.test/a.jpg","https://example.test/b.jpg","https://example.test/c.jpg","https://example.test/d.jpg","https://example.test/e.jpg"]'::jsonb),
  ('${T(2)}', 'Closed Turf', null, 'nashik', 'Old Town', false, null, null),
  ('${T(3)}', 'Greenfield', null, 'pune', null, true, null, '"not a list"'::jsonb);
insert into public.turf_contact_clicks (turf_id, kind, source, signed_in, user_id, created_at) values
  ('${T(1)}', 'call', 'turf_bar', true, '${ASHA}', ${ago(60 * 72)}),
  ('${T(1)}', 'whatsapp', 'slot_ask', true, '${ASHA}', ${ago(60 * 24)}),
  ('${T(2)}', 'call', 'turf_bar', true, '${ASHA}', ${ago(5)}),
  ('${T(3)}', 'call', 'turf_bar', false, '${ASHA}', ${ago(4)}),
  ('${T(3)}', 'whatsapp', 'turf_bar', true, '${RAVI}', ${ago(3)}),
  ('${T(3)}', 'call', 'turf_bar', true, null, ${ago(2)});
`);
{
  const c = (await home(ASHA)).contacted;
  eq(c.length, 1, "Asha: one turf; a turf that is off, a signed-out tap, a tap with no account and another account's tap are not hers");
  const { last_at, ...rest } = c[0];
  ok(!Number.isNaN(Date.parse(last_at)), "with when she last tapped");
  eq(rest, { id: T(1), name: "Kings Turf Arena", slug: "kings-turf-arena", area: "Gangapur Road", city: "nashik", cover_image: "https://example.test/c1.jpg", images: ["https://example.test/a.jpg", "https://example.test/b.jpg", "https://example.test/c.jpg", "https://example.test/d.jpg"], last_kind: "whatsapp", taps: 2, call: 1, whatsapp: 1 }, "its name, place and first four photos, how she reached it last and how often");
  const r = (await home(RAVI)).contacted;
  eq(r.map((x) => [x.id, x.images, x.last_kind, x.taps]), [[T(3), [], "whatsapp", 1]], "Ravi: his own one; photos that are not a list are no photos");
}
// The cap and the order.
await db.exec(Array.from({ length: 14 }, (_, i) => `insert into public.turfs (id, name, city, is_active) values ('${T(100 + i)}', 'Turf ${i}', 'nashik', true); insert into public.turf_contact_clicks (turf_id, kind, source, signed_in, user_id, created_at) values ('${T(100 + i)}', 'call', 'turf_bar', true, '${MEERA}', ${ago(100 + i)});`).join("\n"));
eq((await home(MEERA)).contacted.map((x) => x.name), Array.from({ length: 12 }, (_, i) => `Turf ${i}`), "14 turfs tapped: the 12 tapped last, newest first");

// Live links and tags.
const L = (n) => `l${String(n).padStart(11, "0")}`;
const SECRET = (n) => createHash("sha256").update(`secret-${n}`).digest("hex");
const NET = (n) => createHash("md5").update(`net-${n}`).digest("hex");
const cricket = (a, b, tagA = null, title = "") => ({ v: 1, id: "m1", createdAt: 1, setup: { teamA: a, teamB: b, title, venue: "Somewhere", overs: 6, players: { a: [{ id: "a1", name: "Opener", ...(tagA ? { tag: { u: tagA } } : {}) }], b: [{ id: "b1", name: "Bowler" }] } }, events: [{ type: "ball", runs: 4 }] });
const board = (sport, a, b, tags = null) => ({ v: 1, kind: "board", id: "b1", createdAt: 1, sport, setup: { teamA: a, teamB: b, title: "", ...(tags ? { tags } : {}) }, events: [] });
let net = 0;
const put = async (n, match, status = "live") => (await one(`select public.live_match_put($1, $2, $3, $4::jsonb, $5, 1, $6) as r`, [LIVE, L(n), SECRET(n), JSON.stringify(match), status, NET(++net)])).r.r;
const record = async (n, user, tool = "cricket") => (await one(`select public.live_link_start_record($1, $2, $3, $4, 'phone') as r`, [LIVE, L(n), user, tool])).r;
const at = (n, minutesAgo) => db.exec(`update public.live_matches set updated_at = now() - interval '${minutesAgo} minutes' where code = '${L(n)}'`);
// 1: Asha scores, live now, tags Ravi. 2: Asha's, live but idle 3 hours. 3: Asha's, finished. 4: Ravi's board, live, tags Asha by side.
// 5: Kiran's, finished yesterday, tags Asha. 6: tags Asha, finished 4 days ago. 7: tags Asha, live, made private. 8: tags Asha, live, taken off.
// 9: tags Asha, live, a match of a private tournament. 10: tags Asha in an event (a pick), finished an hour ago.
for (const [n, m, status] of [
  [1, cricket("Titans", "Royals", "ravi_k", "Sunday Smash"), "live"], [2, cricket("Idle", "Side"), "live"], [3, cricket("Done", "Side"), "done"],
  [4, board("badminton", "Asha", "Ishaan", { a: { u: "asha_rao" } }), "live"], [5, cricket("Kings", "Strikers", "asha_rao"), "done"], [6, cricket("Old", "Match", "asha_rao"), "done"],
  [7, cricket("Private", "Match", "asha_rao"), "live"], [8, cricket("Off", "Lists", "asha_rao"), "live"], [9, cricket("Cup", "Game", "asha_rao"), "live"],
  [10, { ...cricket("Pick", "Game"), events: [{ type: "pick", role: "striker", id: "a1", tag: { u: "asha_rao" } }] }, "done"],
]) eq(await put(n, m, status), "ok", `scorecard ${n}`);
for (const [n, u, tool] of [[1, ASHA, "cricket"], [2, ASHA, "cricket"], [3, ASHA, "cricket"], [4, RAVI, "board"], [5, KIRAN, "cricket"]]) eq(await record(n, u, tool), "ok", `link ${n}: its starter recorded`);
await at(1, 1); await at(2, 180); await at(3, 30); await at(4, 2); await at(5, 60 * 24); await at(6, 60 * 24 * 4); await at(7, 3); await at(8, 4); await at(9, 5); await at(10, 60);
await db.exec(`insert into private.live_listed (code, listed) values ('${L(7)}', false), ('${L(5)}', true); insert into private.live_hidden (kind, code, hidden) values ('match', '${L(8)}', true), ('match', '${L(4)}', false);`);
// A private tournament whose match is scorecard 9.
const tset = { format: "league", legs: 1, matches: 0, playoffs: "none", overs: 6, points: { win: 2, tie: 1, nr: 1, loss: 0 }, venue: null, starts: null, ends: null };
const TEAMS = ["Titans", "Strikers", "Royals", "Kings"].map((name) => ({ name, short: null }));
const PAIRS = [[1, 2], [3, 4], [1, 3], [2, 4], [1, 4], [2, 3]];
const league = (name, set = tset) => ({ name, settings: set, teams: TEAMS, fixtures: PAIRS.map(([h, a], i) => ({ id: i + 1, stage: "league", slot: null, round: Math.floor(i / 2) + 1, seq: i, home: h, away: a, day: null, time: null, result: null })) });
const C = (n) => `t${String(n).padStart(11, "0")}`;
const TS = (n) => String(n).padStart(2, "0").repeat(32);
const create = async (n, name, set) => (await one(`select public.tournament_create($1, $2, $3, $4::jsonb, $5) as r`, [LIVE, C(n), TS(n), JSON.stringify(league(name, set)), String(n).padStart(32, "0")])).r.r;
const change = async (n, op, d = {}) => (await one(`select public.tournament_update($1, $2, $3, $4, $5::jsonb) as r`, [LIVE, C(n), TS(n), op, JSON.stringify(d)])).r.r;
eq(await create(1, "Private Cup", { ...tset, listed: false }), "ok", "a private tournament");
eq(await change(1, "live_link", { id: 1, live_code: L(9) }), "ok", "scorecard 9 is its match");
{
  const a = await home(ASHA);
  eq(a.live.map((x) => x.code), [L(1)], "Asha's own links being scored now: not the idle one, not the finished one");
  eq(a.live[0], { ...a.live[0], code: L(1), tool: "cricket", status: "live", sport: null, team_a: "Titans", team_b: "Royals", title: "Sunday Smash" }, "with the two sides and the title");
  eq(Object.keys(a.live[0]).sort().join(), "code,sport,status,team_a,team_b,title,tool,updated_at", "eight values and no other");
  eq(a.tagged.map((x) => x.code), [L(4), L(10), L(5)], "scorecards that tag her: the live one first, then the ones finished in the last 3 days; never an older one, a private one, one taken off the lists or a private tournament's match");
  eq([a.tagged[0].sport, a.tagged[0].team_a, a.tagged[0].status, a.tagged[0].tool], ["badminton", "Asha", "live", null], "a board tags by side and says its sport");
  ok(a.tagged.every((x) => Object.keys(x).sort().join() === "code,live,sport,status,team_a,team_b,title,tool,updated_at"), "nothing else of a match");
  const r = await home(RAVI);
  eq([r.live.map((x) => x.code), r.tagged.map((x) => x.code)], [[L(4)], [L(1)]], "Ravi: his own live board, and Asha's match that tags him (his own view, whatever his switch says)");
  eq([(await home(MEERA)).live, (await home(MEERA)).tagged], [[], []], "someone with no username is tagged nowhere");
}
// A tournament taken down, or taken off the lists, hides its match too; made public again it shows.
await db.exec(`update private.tournaments set settings = settings || '{"listed": true}'::jsonb where code = '${C(1)}'`);
ok((await home(ASHA)).tagged.some((x) => x.code === L(9)), "the tournament made public: its match shows");
await db.exec(`insert into private.live_hidden (kind, code, hidden) values ('tournament', '${C(1)}', true)`);
ok(!(await home(ASHA)).tagged.some((x) => x.code === L(9)), "the tournament taken off the lists: its match is gone again");

// Tournaments she runs.
eq(await create(2, "Sunday Smash League"), "ok", "a league");
eq(await create(3, "Quiet League"), "ok", "one nobody touched for a month");
eq(await create(4, "Ravi League"), "ok", "Ravi's");
await db.exec(`
update private.tournaments set user_id = '${ASHA}' where code in ('${C(2)}', '${C(3)}');
update private.tournaments set user_id = '${RAVI}' where code = '${C(4)}';
update private.tournaments set updated_at = now() - interval '30 days' where code = '${C(3)}';
`);
eq(await change(2, "live_link", { id: 2, live_code: L(1) }), "ok", "match 2 of her league is being scored on her live link");
await db.exec(`update private.tournament_fixtures set live_result = '${JSON.stringify({ a: { runs: 60, wickets: 3, balls: 36, allOut: false, name: "Titans" }, b: { runs: 50, wickets: 5, balls: 36, allOut: false, name: "Strikers" }, outcome: "a", battedFirst: "a", text: "Titans won by 10 runs" })}'::jsonb, live_rev = 2 where code = '${C(2)}' and id = 1`);
{
  const t = (await home(ASHA)).tournaments;
  eq(t.map((x) => [x.code, x.name, x.format, x.fixtures, x.played, x.live_now]), [[C(2), "Sunday Smash League", "league", 6, 1, 1]], "Asha: the league she runs, how far it is, one match on now; not the one untouched for a month, not Ravi's");
  eq(Object.keys(t[0]).sort().join(), "code,fixtures,format,live_now,name,played,updated_at", "seven values and no other");
  eq((await home(RAVI)).tournaments.map((x) => x.code), [C(4)], "Ravi: his");
}

// ── 4. Nothing of anybody else, and nothing written. ──
{
  const text = JSON.stringify(await home(ASHA));
  ok(![RAVI, MEERA, KIRAN].some((id) => text.includes(id)) && !text.includes(ASHA), "no account id, hers included");
  ok(!/example\.test\/?"|\+91|asha@|ravi@|Somebody Else|Still Waiting|Waiting One|Opener|Bowler|secret|token|ip_hash/.test(text.replace(/https:\/\/example\.test\/[a-e1c]+\.jpg/g, "")), "no address, no number, no other player, no secret, no team owner's link");
  const state = async () => q(`select (select count(*) from private.auctions)::int a, (select count(*) from private.auction_players)::int p, (select count(*) from public.turf_contact_clicks)::int c, (select count(*) from public.live_matches)::int m, (select max(updated_at) from public.live_matches) mu, (select max(updated_at) from private.tournaments) tu, (select max(updated_at) from private.auctions) au`);
  const was = await state();
  await home(ASHA); await home(RAVI);
  eq(await state(), was, "reading writes nothing");
}

console.log(`me_home: ${passed} checks passed`);
await db.close();
