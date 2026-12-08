// Applies 20261021_live_matches.sql, the key checks of 20261021_accounts_usernames.sql and then
// 20261229_player_stats.sql (twice) to an in-memory Postgres (PGlite) with stand-ins, and checks a
// player's cricket stats: the file's rules (additive, none of the destructive keywords even inside a word
// or a comment, no backslash, no function from before made again); that lines are kept only for the
// finished cricket match a link holds right now, at the write it is at; that only a username that is a
// public profile's now gets a line (an old username is followed; a profile that is not public, an unknown
// name and a second line for the same account do not); that only bounded numbers are kept, whatever is
// sent; that sending a match again writes its lines over, keeps a player's own "not me" and tells nobody
// twice; that a player whose tag is off stops being counted; who is told, with what, and how often; the
// 12 matches a day; that a player reads and hides only their own lines; that a finished match scored
// again stops counting until it is sent afresh, and that this can never fail a score update; and the
// keys. Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/player_stats.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: player_stats.check.mjs <supabase/migrations>");
const NAME = "20261229_player_stats.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

// ── 1. The file's own rules ──
const code = NEW.replace(/^\s*--.*$/gm, "");
assert.doesNotMatch(NEW, /drop|delete|truncate/i, "none of the destructive keywords, not in a comment, not inside a word");
assert.ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
assert.doesNotMatch(NEW, /[—–]/, "no em or en dashes");
assert.match(code.trimStart(), /^set local lock_timeout = '5s';\n/, "starts with the lock timeout");
assert.doesNotMatch(code, /cron\.|create policy|alter table (?!private\.player_stats)/i, "no job or policy, and no table from before is altered");
passed += 5;
const NEW_FNS = ["private.player_stat_int", "private.player_stat_numbers", "public.player_stats_put", "public.player_stats_of", "public.player_stat_hide", "private.player_stats_on_reopen"];
eq([...NEW.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), NEW_FNS, "exactly these functions, every one new");
eq((code.match(/set search_path = ''/g) ?? []).length, NEW_FNS.length, "each with an empty search_path");
eq([...code.matchAll(/create table if not exists ([a-z_.]+)/g)].map((m) => m[1]), ["private.player_stats"], "one new table");
eq([...code.matchAll(/create index if not exists [a-z_]+ on ([a-z_.]+)/g)].map((m) => m[1]), ["private.player_stats"], "one index, on it");
eq([...new Set([...code.matchAll(/insert into ([a-z_.]+)/g)].map((m) => m[1]))], ["private.player_stats", "public.notifications"], "it writes its own table and a notice");
eq([...new Set([...code.matchAll(/update ([a-z_.]+) s\b/g)].map((m) => m[1]))], ["private.player_stats"], "and changes rows of its own table alone");
ok(/alter table private\.player_stats enable row level security;/.test(code) && /revoke all on private\.player_stats from public, anon, authenticated;/.test(code), "the table is nobody's to read");
eq([...code.matchAll(/create or replace trigger ([a-z_]+)\s+after update of status on ([a-z_.]+)\s+for each row\s+when \(old\.status = 'done' and new\.status = 'live'\)/g)].map((m) => [m[1], m[2]]), [["live_matches_stats_reopen", "public.live_matches"]], "one trigger, only when a finished match goes live again");
// No function from before is named for making: none of these is in any earlier file.
for (const f of fs.readdirSync(M).filter((x) => x.endsWith(".sql") && x < NAME)) {
  const sql = fs.readFileSync(`${M}/${f}`, "utf8");
  for (const fn of NEW_FNS) assert.ok(!sql.includes(`function ${fn}(`), `${fn} is new (found in ${f})`);
}
passed++;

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
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid references public.users (id), type text not null, title text not null, message text not null, metadata jsonb, is_read boolean default false, created_at timestamptz default now());
`);
// Without the accounts' file it stops and says which it needs.
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /player_stats needs 20261021_accounts_usernames\.sql first/, "without the accounts it stops");
await db.exec("rollback");
passed++;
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
create table public.usernames (user_id uuid primary key, username text not null unique, taggable boolean default true);
create table public.username_history (username text primary key, user_id uuid not null, released_at timestamptz not null default now());
`);
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /player_stats needs 20261021_live_matches\.sql first/, "without the live links it stops");
await db.exec("rollback");
passed++;
await db.exec(fs.readFileSync(`${M}/20261021_live_matches.sql`, "utf8"));
await db.exec(`
insert into private.app_secrets (name, value) values ('account', 'account-key') on conflict (name) do update set value = excluded.value;
insert into private.app_secrets (name, value) values ('live_write', 'live-key') on conflict (name) do update set value = excluded.value;
`);
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /player_stats needs 20261029_live_link_starts\.sql first/, "without who started a link it stops");
await db.exec("rollback");
passed++;
await db.exec(`create table private.live_link_starts (code text primary key, user_id uuid not null, tool text not null, method text not null, started_at timestamptz not null default now());`);

await db.exec(`begin; ${NEW}; commit;`);
await db.exec(`begin; ${NEW}; commit;`);
ok(true, "the file runs, and runs again");

const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [ASHA, RAVI, SCORER, HIDDEN, MOVED] = [1, 2, 3, 4, 5].map(U);
await db.exec(`
insert into public.users (id, name) values ('${ASHA}', 'Asha Rao'), ('${RAVI}', 'Ravi Kulkarni'), ('${SCORER}', 'Umpire Suresh'), ('${HIDDEN}', 'Private Person'), ('${MOVED}', 'Meera Now');
insert into public.usernames (user_id, username, taggable) values ('${ASHA}', 'asha', true), ('${RAVI}', 'ravi_k', true), ('${SCORER}', 'suresh', true), ('${HIDDEN}', 'quiet_one', false), ('${MOVED}', 'meera_now', true);
insert into public.username_history (username, user_id) values ('meera_old', '${MOVED}'), ('quiet_before', '${HIDDEN}');
`);

const LIVE = "live-key";
const ACCT = "account-key";
const put = async (code, match, rev, lines, key = LIVE) => (await q("select public.player_stats_put($1, $2, $3, $4, $5::jsonb) as r", [key, code, match, rev, lines === null ? null : JSON.stringify(lines)]))[0].r;
const of = async (user, key = ACCT) => (await q("select public.player_stats_of($1, $2) as r", [key, user]))[0].r;
const hide = async (user, code, match, on, key = ACCT) => (await q("select public.player_stat_hide($1, $2, $3, $4, $5) as r", [key, user, code, match, on]))[0].r;
const all = () => q("select code, match_id, user_id, rev, counted, hidden_at is not null as hidden, to_char(played_on, 'YYYY-MM-DD') as day, team, vs, res, n from private.player_stats order by code, match_id, user_id");
const notices = (user) => q("select type, title, message, metadata from public.notifications where user_id = $1 order by created_at, id", [user]);
/** A live link holding a match: straight into the table, as live_match_put leaves it. */
const link = async (code, { id = "m1", status = "done", rev = 5, kind = null, at = "now()", starter = SCORER } = {}) => {
  const match = { v: 1, id, setup: {}, events: [], ...(kind ? { kind } : {}) };
  await q(`insert into public.live_matches (code, secret_hash, match, rev, status, updated_at) values ($1, sha256('x'::bytea), $2::jsonb, $3, $4, ${at})
           on conflict (code) do update set match = excluded.match, rev = excluded.rev, status = excluded.status, updated_at = excluded.updated_at`, [code, JSON.stringify(match), rev, status]);
  if (starter) await q("insert into private.live_link_starts (code, user_id, tool, method) values ($1, $2, 'cricket', 'google') on conflict (code) do nothing", [code, starter]);
};
const line = (u, over = {}) => ({ u, team: "Titans", vs: "Strikers", res: "w", bi: 1, bo: 1, r: 34, b: 21, f4: 2, s6: 3, hs: 34, hso: true, wi: 1, wb: 12, wr: 12, w: 2, m: 0, bw: 2, br: 12, c: 1, st: 0, ro: 0, pm: false, ...over });
const NUM = { bi: 1, bo: 1, r: 34, b: 21, f4: 2, s6: 3, hs: 34, hso: true, wi: 1, wb: 12, wr: 12, w: 2, m: 0, bw: 2, br: 12, c: 1, st: 0, ro: 0, pm: false };

// ── 3. The keys, and what is refused ──
const C1 = "match0000001";
await link(C1);
eq(await put(C1, "m1", 5, [line("asha")], "wrong"), { r: "unavailable" }, "not without the live write key");
eq(await put(C1, "m1", 5, [line("asha")], ACCT), { r: "unavailable" }, "the account key is not it");
eq(await of(ASHA, "wrong"), { r: "unavailable" }, "a read needs the account key");
eq(await of(ASHA, LIVE), { r: "unavailable" }, "the live key is not it");
eq(await hide(ASHA, C1, "m1", true, "wrong"), { r: "unavailable" }, "so does taking a match out");
for (const [c, m, rev, lines, why] of [
  ["NOPE", "m1", 5, [], "a malformed code"],
  [C1, "bad id!", 5, [], "a malformed match id"],
  [C1, "m1", 0, [], "a rev under 1"],
  [C1, "m1", 5, null, "no list"],
  [C1, "m1", 5, { u: "asha" }, "a list that is not one"],
  [C1, "m1", 5, Array.from({ length: 41 }, () => line("asha")), "more than 40 lines"],
]) eq(await put(c, m, rev, lines), { r: "bad" }, `bad: ${why}`);
eq(await put("match0000009", "m1", 5, [line("asha")]), { r: "gone" }, "gone: no such link");
eq(await put(C1, "m2", 5, [line("asha")]), { r: "gone" }, "gone: the link holds another match");
eq(await put(C1, "m1", 4, [line("asha")]), { r: "stale" }, "stale: the link is at a later write");
eq(await put(C1, "m1", 6, [line("asha")]), { r: "stale" }, "stale: or an earlier one");
await link("match0000002", { status: "live" });
eq(await put("match0000002", "m1", 5, [line("asha")]), { r: "gone" }, "gone: the match is not finished");
await link("match0000003", { kind: "board" });
eq(await put("match0000003", "m1", 5, [line("asha")]), { r: "gone" }, "gone: a board is not a cricket match");
await q("update public.live_matches set match = null, status = 'stopped' where code = 'match0000003'");
eq(await put("match0000003", "m1", 5, [line("asha")]), { r: "gone" }, "gone: a link turned off");
eq(await all(), [], "nothing was kept by any of that");
eq(await notices(ASHA), [], "and nobody was told");

// ── 4. Keeping a match's lines ──
eq(
  await put(C1, "m1", 5, [
    line("asha"),
    line("asha", { r: 999 }), // a second line for the same account: the first stands
    line("quiet_one"), // not a public profile
    line("quiet_before"), // an old username of someone not public
    line("meera_old", { res: "l", team: "  Strikers  ", vs: "Titans" }), // an old username: followed
    line("nobody_here"), // no such username
    line("Asha"), // not a username at all
    "junk",
    null,
    line("suresh", { bi: 0, bo: 0, r: 0, b: 0, f4: 0, s6: 0, hs: 0, hso: false, wi: 0, wb: 0, wr: 0, w: 0, bw: 0, br: 0, c: 0 }), // the one who is scoring it
  ]),
  { r: "ok", n: 3, told: 2 },
  "three public profiles get a line; two of them are told",
);
const TODAY = (await q("select to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD') as d"))[0].d;
eq(
  await all(),
  [
    { code: C1, match_id: "m1", user_id: ASHA, rev: 5, counted: true, hidden: false, day: TODAY, team: "Titans", vs: "Strikers", res: "w", n: NUM },
    { code: C1, match_id: "m1", user_id: SCORER, rev: 5, counted: true, hidden: false, day: TODAY, team: "Titans", vs: "Strikers", res: "w", n: { ...NUM, bi: 0, bo: 0, r: 0, b: 0, f4: 0, s6: 0, hs: 0, hso: false, wi: 0, wb: 0, wr: 0, w: 0, bw: 0, br: 0, c: 0 } },
    { code: C1, match_id: "m1", user_id: MOVED, rev: 5, counted: true, hidden: false, day: TODAY, team: "Strikers", vs: "Titans", res: "l", n: NUM },
  ].sort((a, b) => a.user_id.localeCompare(b.user_id)),
  "exactly those rows, the day India's, the sides trimmed",
);
eq(
  await notices(ASHA),
  [{ type: "stats_added", title: "A match was added to your cricket stats", message: "You were tagged in a cricket match scored on TapTurf (34 off 21, 2/12, 1 catch). It now counts on your stats. Not you? Take it out under Matches on your Me tab.", metadata: { about: "stats" } }],
  "the notice: numbers only, no name of a side",
);
eq((await notices(MOVED)).length, 1, "the player under their new username is told too");
eq(await notices(SCORER), [], "the one who started the link is not told about their own match");
eq(await notices(HIDDEN), [], "someone whose profile is not public hears nothing");

// Whatever is sent, only bounded numbers under the known keys are kept.
const C2 = "match0000004";
await link(C2, { starter: null });
eq(await put(C2, "m1", 5, [{ u: "ravi_k", team: "x".repeat(90), vs: 7, res: "zz", bi: 9, bo: 9, r: -5, b: 1e12, f4: "12", s6: 2.9, hs: 5000, hso: "true", wi: null, wb: 4000, wr: {}, w: 99, m: 1000, bw: 99, br: [], c: 21, st: true, ro: 3, pm: 1, extra: "kept nowhere", user_id: ASHA }]), { r: "ok", n: 1, told: 1 }, "a line of nonsense is still one line");
const junk = (await all()).find((x) => x.code === C2);
eq(junk.n, { bi: 2, bo: 2, r: 0, b: 999, f4: 0, s6: 2, hs: 0, hso: false, wi: 0, wb: 999, wr: 0, w: 20, m: 99, bw: 10, br: 0, c: 20, st: 0, ro: 3, pm: false }, "each number within what a match can hold, anything else 0");
eq([junk.user_id, junk.team.length, junk.vs, junk.res], [RAVI, 40, "7", "n"], "the account is the username's, the names are cut, an unknown result is none");
eq((await notices(RAVI))[0].message, "You were tagged in a cricket match scored on TapTurf (0 off 999, 20/0, 20 catches). It now counts on your stats. Not you? Take it out under Matches on your Me tab.", "the notice is made from the kept numbers, never from what was sent");
await link("match0000005", { starter: null });
eq(await put("match0000005", "m1", 5, [line("ravi_k", { bi: 0, bo: 0, r: 0, b: 0, hs: 0, wi: 0, wb: 0, wr: 0, w: 0, bw: 0, br: 0, c: 0 })]), { r: "ok", n: 1, told: 1 }, "a player who only fielded");
eq((await notices(RAVI))[1].message, "You were tagged in a cricket match scored on TapTurf. It now counts on your stats. Not you? Take it out under Matches on your Me tab.", "is told without numbers");

// ── 5. Sent again ──
eq(await hide(MOVED, C1, "m1", true), { r: "ok" }, "a player takes the match out");
await q("update public.live_matches set rev = 7 where code = $1", [C1]);
eq(await put(C1, "m1", 7, [line("asha", { r: 40, hs: 40 }), line("meera_now", { res: "l" })]), { r: "ok", n: 2, told: 0 }, "the match sent again: two lines, nobody told twice");
{
  const rows = (await all()).filter((x) => x.code === C1);
  const by = Object.fromEntries(rows.map((x) => [x.user_id, x]));
  eq([by[ASHA].n.r, by[ASHA].rev, by[ASHA].counted], [40, 7, true], "a line is written over");
  eq([by[MOVED].hidden, by[MOVED].counted, by[MOVED].rev], [true, true, 7], "a match its player took out stays out");
  eq([by[SCORER].counted, by[SCORER].rev], [false, 7], "a player whose tag is off by now is not counted");
  eq(rows.length, 3, "and no row is gone");
}
eq((await notices(ASHA)).length, 1, "still one notice");
await q("update public.live_matches set rev = 8 where code = $1", [C1]);
eq(await put(C1, "m1", 8, [line("asha", { r: 40, hs: 40 }), line("meera_now", { res: "l" }), line("suresh")]), { r: "ok", n: 3, told: 0 }, "tagged again, counted again");
eq((await all()).find((x) => x.code === C1 && x.user_id === SCORER).counted, true, "the row is the same one, counted");
await q("update public.live_matches set rev = 9 where code = $1", [C1]);
eq(await put(C1, "m1", 9, []), { r: "ok", n: 0, told: 0 }, "a finished match with no tag left");
eq((await all()).filter((x) => x.code === C1).map((x) => x.counted), [false, false, false], "counts for nobody");
await q("update public.live_matches set rev = 10 where code = $1", [C1]);
eq(await put(C1, "m1", 10, [line("asha", { r: 40, hs: 40 }), line("meera_now", { res: "l" }), line("suresh")]), { r: "ok", n: 3, told: 0 }, "and back");
// The day a line was first kept is its day, whenever it is sent again.
await q("update private.player_stats set played_on = date '2026-11-30' where code = $1", [C1]);
await q("update public.live_matches set rev = 11 where code = $1", [C1]);
eq((await put(C1, "m1", 11, [line("asha"), line("meera_now"), line("suresh")])).r, "ok", "sent again days later");
eq([...new Set((await all()).filter((x) => x.code === C1).map((x) => x.day))], ["2026-11-30"], "its day has not moved");

// ── 6. A player's own lines ──
{
  const mine = await of(ASHA);
  eq(mine.r, "ok", "a player reads their lines");
  eq(mine.rows, [{ ...NUM, code: C1, match: "m1", on: "2026-11-30", team: "Titans", vs: "Strikers", res: "w", hidden: false }], "their own, with the match and the day");
  eq((await of(MOVED)).rows.map((x) => [x.code, x.hidden]), [[C1, true]], "a match taken out is still in the list, marked");
  eq((await of(HIDDEN)).rows, [], "someone with none has an empty list");
  eq(await of(null), { r: "bad" }, "no account, no read");
  eq((await of(RAVI)).rows.map((x) => x.code).sort(), [C2, "match0000005"].sort(), "two matches of another player");
  ok(JSON.stringify(mine).indexOf(ASHA) < 0 && JSON.stringify(mine).indexOf("user_id") < 0, "no account id in the answer");
}
eq(await hide(ASHA, C2, "m1", true), { r: "none" }, "a player cannot take out a match they have no line of");
eq((await all()).find((x) => x.code === C2).hidden, false, "the other player's line is untouched");
eq(await hide(ASHA, "NOPE", "m1", true), { r: "bad" }, "bad: a malformed code");
eq(await hide(ASHA, C1, "m1", null), { r: "bad" }, "bad: no choice");
eq(await hide(null, C1, "m1", true), { r: "bad" }, "bad: no account");
eq(await hide(ASHA, C1, "m1", true), { r: "ok" }, "out");
const firstHidden = (await q("select hidden_at from private.player_stats where code = $1 and user_id = $2", [C1, ASHA]))[0].hidden_at;
eq(await hide(ASHA, C1, "m1", true), { r: "ok" }, "out again");
eq((await q("select hidden_at from private.player_stats where code = $1 and user_id = $2", [C1, ASHA]))[0].hidden_at, firstHidden, "the first time stands");
eq(await hide(ASHA, C1, "m1", false), { r: "ok" }, "and counted again");
eq((await of(ASHA)).rows[0].hidden, false, "it reads as counted");

// ── 7. A finished match scored again ──
await q("update public.live_matches set status = 'live', rev = 12 where code = $1", [C1]);
eq((await all()).filter((x) => x.code === C1).map((x) => x.counted), [false, false, false], "an undo of the last ball: its lines stop counting at once");
eq((await of(ASHA)).rows, [], "and leave the player's list");
eq(await put(C1, "m1", 12, [line("asha")]), { r: "gone" }, "nothing is kept while it is being scored");
eq(await hide(ASHA, C1, "m1", true), { r: "none" }, "nor taken out");
await q("update public.live_matches set status = 'done', rev = 13 where code = $1", [C1]);
eq(await put(C1, "m1", 13, [line("asha", { r: 36, hs: 36 }), line("meera_now")]), { r: "ok", n: 2, told: 0 }, "finished again and sent afresh");
eq((await of(ASHA)).rows.map((x) => [x.r, x.on]), [[36, "2026-11-30"]], "it counts again, with the new numbers, on its own day");
eq((await of(MOVED)).rows.map((x) => x.hidden), [true], "and a match taken out stayed out through all of it");
// The link kept for a second match: the first match's lines stay.
await link(C1, { id: "m2", status: "live", rev: 14 });
eq((await of(ASHA)).rows.length, 1, "a new match on the same link leaves the first one's lines counted");
await link(C1, { id: "m2", status: "done", rev: 15 });
eq(await put(C1, "m2", 15, [line("asha", { r: 7, hs: 7, res: "l" })]), { r: "ok", n: 1, told: 1 }, "the second match on the link is a line of its own");
eq((await of(ASHA)).rows.map((x) => [x.match, x.r]), [["m2", 7], ["m1", 36]], "both are hers, the newest first");
eq(await put(C1, "m1", 15, [line("asha")]), { r: "gone" }, "the first match cannot be sent any more: the link holds the second");
// Other changes of status leave the lines alone.
await q("update public.live_matches set status = 'expired', match = null where code = $1", [C1]);
eq((await of(ASHA)).rows.length, 2, "a link that ran out keeps its players' stats");
// The trigger can never fail a score update.
{
  const C3 = "match0000006";
  await link(C3, { starter: null });
  eq((await put(C3, "m1", 5, [line("asha")])).r, "ok", "another finished match");
  await db.exec(`create function private.test_refuse() returns trigger language plpgsql as $$ begin raise exception 'no writes today'; end; $$;
    create trigger test_refuse before update on private.player_stats for each row execute function private.test_refuse();`);
  await q("update public.live_matches set status = 'live', rev = 6 where code = $1", [C3]);
  eq((await q("select status from public.live_matches where code = $1", [C3]))[0].status, "live", "the score update goes through though the lines could not be changed");
  await db.exec(`alter table private.player_stats disable trigger test_refuse`);
}

// ── 8. How often someone is told, and how much a day holds ──
{
  const before = (await notices(ASHA)).length;
  eq(before, 3, "three notices so far today");
  for (let i = 0; i < 3; i++) {
    const c = `flood000000${i}`;
    await link(c, { starter: null });
    eq(await put(c, "m1", 5, [line("asha")]), { r: "ok", n: 1, told: 0 }, `match ${i + 1} more today is kept, and she is not told again`);
  }
  eq((await notices(ASHA)).length, 3, "3 notices a day at most");
  await q("update public.notifications set created_at = now() - interval '2 days' where user_id = $1", [ASHA]);
  await link("flood0000009", { starter: null });
  eq(await put("flood0000009", "m1", 5, [line("asha")]), { r: "ok", n: 1, told: 1 }, "on another day she is told again");
}
{
  // 12 matches for one India day, then no new one.
  await link("day000000000", { starter: null, at: "timestamptz '2026-10-10 10:00+05:30'" });
  for (let i = 0; i < 13; i++) {
    const c = `day0000001${String(i).padStart(2, "0")}`;
    await link(c, { starter: null, at: "timestamptz '2026-10-10 10:00+05:30'" });
    const r = await put(c, "m1", 5, [line("ravi_k"), line("meera_now")]);
    if (i < 12) assert.equal(r.n, 2, `match ${i + 1} of the day is kept`);
    else eq(r, { r: "ok", n: 0, told: 0 }, "the 13th match of one day is kept for neither");
  }
  passed++;
  eq((await q("select count(*)::int as n from private.player_stats where user_id = $1 and played_on = date '2026-10-10'", [RAVI]))[0].n, 12, "12 a day");
  // A line already kept that day is still written over.
  await q("update public.live_matches set rev = 6 where code = 'day000000100'");
  eq(await put("day000000100", "m1", 6, [line("ravi_k", { r: 1, hs: 1 })]), { r: "ok", n: 1, told: 0 }, "one of the 12 sent again is written over");
  // A match finished late at night in India is that India day's.
  await link("day000000200", { starter: null, at: "timestamptz '2026-10-11 19:30+00'" });
  eq((await put("day000000200", "m1", 5, [line("ravi_k")])).n, 1, "a match finished at 1 am India time");
  eq((await q("select to_char(played_on, 'YYYY-MM-DD') as d from private.player_stats where code = 'day000000200'"))[0].d, "2026-10-12", "is the next India day's");
}
{
  // The newest 500 at most.
  await q(`insert into private.player_stats (code, match_id, user_id, rev, played_on, n)
           select 'bulk' || lpad(g::text, 8, '0'), 'm1', $1, 1, date '2025-01-01' + g, '{}'::jsonb from generate_series(1, 520) g`, [HIDDEN]);
  const rows = (await of(HIDDEN)).rows;
  eq([rows.length, rows[0].on > rows[499].on], [500, true], "a read is the newest 500");
}

// ── 9. Who may call what ──
const may = async (role, fn) => (await q("select has_function_privilege($1, $2, 'execute') as r", [role, fn]))[0].r;
for (const fn of ["public.player_stats_put(text, text, text, bigint, jsonb)", "public.player_stats_of(text, uuid)", "public.player_stat_hide(text, uuid, text, text, boolean)"]) {
  eq([await may("anon", fn), await may("authenticated", fn)], [true, false], `${fn}: the server's key role only`);
}
for (const fn of ["private.player_stat_int(jsonb, text, integer)", "private.player_stat_numbers(jsonb)", "private.player_stats_on_reopen()"]) {
  eq([await may("anon", fn), await may("authenticated", fn)], [false, false], `${fn}: nobody's to call`);
}
eq((await q("select has_table_privilege('anon', 'private.player_stats', 'select') as a, has_table_privilege('authenticated', 'private.player_stats', 'select') as b"))[0], { a: false, b: false }, "the table is read by neither");
eq((await q("select relrowsecurity as r from pg_class where oid = 'private.player_stats'::regclass"))[0].r, true, "row level security is on");

await db.close();
console.log(`player_stats: ${passed} checks passed`);
