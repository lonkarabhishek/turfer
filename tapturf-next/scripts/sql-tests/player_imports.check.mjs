// Applies the key checks of 20261021_accounts_usernames.sql and then 20261230_player_imports.sql (twice) to an
// in-memory Postgres (PGlite) with stand-ins, and checks a player's self-declared CricHeroes numbers: the file's
// rules (additive, none of the destructive keywords even inside a word or a comment, no backslash, no function
// from before made again, and no word of private.player_stats in any statement: the two are never mixed); that
// only bounded numbers under the known keys are kept, the ones not given left out; what cannot be anyone's
// career is refused; that only a CricHeroes player profile's link is taken; the 5 saves and the 6 screenshot
// reads an India day; that a player reads, changes and takes off only their own set, and one taken off is
// blank and shown to nobody; and the keys. Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/player_imports.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: player_imports.check.mjs <supabase/migrations>");
const NAME = "20261230_player_imports.sql";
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
assert.doesNotMatch(code, /cron\.|create policy|create (?:or replace )?trigger|create index|alter table (?!private\.player_import)/i, "no job, policy, trigger or index, and no table from before is altered");
assert.doesNotMatch(code, /player_stats|public\.notifications|public\.usernames|username_history/, "it never touches the stats scored on TapTurf, sends nothing, and reads no username");
passed += 6;
const NEW_FNS = ["private.player_import_int", "private.player_import_dec", "private.player_import_numbers", "public.player_import_set", "public.player_import_of", "public.player_import_clear", "public.player_import_read_note"];
eq([...NEW.matchAll(/create or replace function ((?:public|private)\.[a-z_]+)/g)].map((m) => m[1]), NEW_FNS, "exactly these functions, every one new");
eq((code.match(/set search_path = ''/g) ?? []).length, NEW_FNS.length, "each with an empty search_path");
eq([...code.matchAll(/create table if not exists ([a-z_.]+)/g)].map((m) => m[1]), ["private.player_imports", "private.player_import_reads"], "two new tables");
eq([...new Set([...code.matchAll(/insert into ([a-z_.]+)/g)].map((m) => m[1]))], ["private.player_imports", "private.player_import_reads"], "it writes its own tables alone");
eq([...new Set([...code.matchAll(/update ([a-z_.]+) x\b/g)].map((m) => m[1]))], ["private.player_imports"], "and changes rows of its own table alone");
for (const t of ["player_imports", "player_import_reads"]) ok(new RegExp(`alter table private\\.${t} enable row level security;`).test(code) && new RegExp(`revoke all on private\\.${t} from public, anon, authenticated;`).test(code), `${t} is nobody's to read`);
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
create table private.app_secrets (name text primary key, value text not null);
create table public.users (id uuid primary key, name character varying);
`);
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /player_imports needs 20261021_accounts_usernames\.sql first/, "without the accounts it stops");
await db.exec("rollback");
passed++;
const accounts = fs.readFileSync(`${M}/20261021_accounts_usernames.sql`, "utf8");
const a = accounts.indexOf("create or replace function private.account_key_ok");
await db.exec(accounts.slice(a, accounts.indexOf("$$;", a) + 3));
await db.exec(`insert into private.app_secrets (name, value) values ('account', 'account-key'), ('live_write', 'live-key');`);
await db.exec(`begin; ${NEW}; commit;`);
await db.exec(`begin; ${NEW}; commit;`);
ok(true, "the file runs, and runs again");

const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [ASHA, RAVI, NOBODY] = [1, 2, 9].map(U);
await db.exec(`insert into public.users (id, name) values ('${ASHA}', 'Asha Rao'), ('${RAVI}', 'Ravi Kulkarni');`);

const KEY = "account-key";
const LINK = "https://cricheroes.com/player-profile/6610560/asha-rao";
const set = async (user, link, numbers, method = "typed", key = KEY) => (await q("select public.player_import_set($1, $2, $3, $4::jsonb, $5) as r", [key, user, link, numbers === null ? null : JSON.stringify(numbers), method]))[0].r;
const of = async (user, key = KEY) => (await q("select public.player_import_of($1, $2) as r", [key, user]))[0].r;
const clear = async (user, key = KEY) => (await q("select public.player_import_clear($1, $2) as r", [key, user]))[0].r;
const note = async (user, key = KEY) => (await q("select public.player_import_read_note($1, $2) as r", [key, user]))[0].r;
const rows = () => q("select user_id, source, link, n, method, shown, day_saves, saves from private.player_imports order by user_id");
const TODAY = (await q("select to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD') as d"))[0].d;
const FULL = { m: 120, i: 104, no: 18, r: 2456, hs: 98, hsno: true, avg: 28.56, sr: 131.4, f4: 210, s6: 96, c50: 11, c100: 0, ob: 1262, wr: 1620, w: 88, bw: 5, br: 14, eco: 7.7, c: 41, st: 2, ro: 9 };

// ── 3. The keys, and what is refused ──
eq(await set(ASHA, LINK, FULL, "typed", "wrong"), { r: "unavailable" }, "not without the account key");
eq(await set(ASHA, LINK, FULL, "typed", "live-key"), { r: "unavailable" }, "the live key is not it");
eq(await of(ASHA, "wrong"), { r: "unavailable" }, "a read needs it");
eq(await clear(ASHA, "wrong"), { r: "unavailable" }, "so does taking it off");
eq(await note(ASHA, "wrong"), { r: "unavailable" }, "and a screenshot read");
for (const [user, link, n, method, why] of [
  [null, LINK, FULL, "typed", "no account"],
  [ASHA, LINK, FULL, "copied", "a method that is neither"],
  [ASHA, LINK, null, "typed", "no numbers"],
  [ASHA, LINK, [FULL], "typed", "numbers that are a list"],
  [ASHA, LINK, {}, "typed", "no match count"],
  [ASHA, LINK, { m: 0 }, "typed", "no matches"],
  [ASHA, LINK, { m: "12" }, "typed", "a match count that is not a number"],
  [ASHA, LINK, { m: 10, i: 11 }, "typed", "more innings than matches"],
  [ASHA, LINK, { m: 10, i: 8, no: 9 }, "typed", "more not outs than innings"],
  [ASHA, LINK, { m: 10, no: 11 }, "typed", "more not outs than matches"],
  [ASHA, LINK, { m: 10, r: 40, hs: 41 }, "typed", "a highest score above the runs"],
  [ASHA, LINK, { m: 4, c50: 3, c100: 2 }, "typed", "more fifties and hundreds than innings"],
  [ASHA, LINK, { m: 10, w: 3, bw: 4 }, "typed", "best bowling with more wickets than the total"],
  [ASHA, LINK, { m: 10, br: 12 }, "typed", "best bowling runs with no wickets"],
  [ASHA, "https://cricheroes.com/team-profile/1/x", FULL, "typed", "a link that is no player's profile"],
  [ASHA, "http://cricheroes.com/player-profile/1/x", FULL, "typed", "a link that is not https"],
  [ASHA, "https://www.cricheroes.com/player-profile/1/x", FULL, "typed", "a link that is not in the kept form"],
  [ASHA, "https://cricheroes.com.evil.example/player-profile/1/x", FULL, "typed", "a link to another site"],
  [ASHA, "https://cricheroes.com/player-profile/1/x/stats", FULL, "typed", "a link with more after the name"],
  [ASHA, `${LINK}?next=https://evil.example`, FULL, "typed", "a link with a query"],
]) eq(await set(user, link, n, method), { r: "bad" }, `bad: ${why}`);
eq(await set(NOBODY, LINK, FULL), { r: "none" }, "none: no such account");
eq(await rows(), [], "nothing was kept by any of that");
eq(await of(ASHA), { r: "ok", import: null }, "and she has no set");

// ── 4. Saving and reading ──
eq(await set(ASHA, LINK, FULL, "screenshot"), { r: "ok" }, "a full set is kept");
eq(await of(ASHA), { r: "ok", import: { source: "cricheroes", link: LINK, method: "screenshot", on: TODAY, n: FULL } }, "and read back as it was given");
eq(await of(RAVI), { r: "ok", import: null }, "another account has none");
eq(await of(null), { r: "bad" }, "no account, no read");
// Whatever is sent, only bounded numbers under the known keys are kept, and what was not given is left out.
eq(await set(RAVI, null, { m: 1e9, r: 1e12, hs: 5000, hsno: true, avg: 12345.678, eco: 7.777, w: -3, i: 3.9, sr: "131", c: null, st: {}, user_id: ASHA, extra: "kept nowhere" }), { r: "ok" }, "a wild set is still a set");
eq((await of(RAVI)).import, { source: "cricheroes", link: null, method: "typed", on: TODAY, n: { m: 5000, r: 200000, hs: 999, hsno: true, avg: 999.99, eco: 7.78, i: 3 } }, "each number within its bound, two decimal places, nothing else kept, no link");
eq(await set(RAVI, "https://cricheroes.com/player-profile/42", { m: 3, hsno: true }), { r: "ok" }, "matches alone, and a link with no name");
eq((await of(RAVI)).import, { source: "cricheroes", link: "https://cricheroes.com/player-profile/42", method: "typed", on: TODAY, n: { m: 3 } }, "not out is said only of a highest score that was given; the set before is written over");
eq((await rows()).map((r) => [r.user_id, r.saves, r.day_saves]), [[ASHA, 1, 1], [RAVI, 2, 2]], "one row an account, its saves counted");
ok(JSON.stringify(await of(ASHA)).indexOf(ASHA) < 0, "no account id in the answer");

// ── 5. 5 saves an India day ──
for (let i = 2; i <= 5; i++) eq(await set(ASHA, LINK, { ...FULL, m: 120 + i }), { r: "ok" }, `save ${i} of the day`);
eq(await set(ASHA, LINK, { ...FULL, m: 999 }), { r: "limit" }, "the 6th save of one day is refused");
eq((await of(ASHA)).import.n.m, 125, "and changes nothing");
await q("update private.player_imports set day = day - 1 where user_id = $1", [ASHA]);
eq(await set(ASHA, null, { m: 130 }), { r: "ok" }, "the next day she can save again");
eq((await rows()).find((r) => r.user_id === ASHA).day_saves, 1, "and the day's count starts again");
eq((await of(ASHA)).import, { source: "cricheroes", link: null, method: "typed", on: TODAY, n: { m: 130 } }, "a save without a link takes the link off");

// ── 6. Taking it off ──
eq(await clear(NOBODY), { r: "none" }, "nothing to take off for an account with none");
eq(await clear(null), { r: "bad" }, "bad: no account");
eq(await clear(ASHA), { r: "ok" }, "she takes hers off");
eq(await of(ASHA), { r: "ok", import: null }, "it is shown to nobody");
eq((await rows()).find((r) => r.user_id === ASHA), { user_id: ASHA, source: "cricheroes", link: null, n: { m: 0 }, method: "typed", shown: false, day_saves: 1, saves: 6 }, "the row stays, blank");
eq(await clear(ASHA), { r: "none" }, "taken off once");
eq((await of(RAVI)).import.n, { m: 3 }, "the other account's set is untouched");
eq(await set(ASHA, LINK, FULL), { r: "ok" }, "and she can add them again");
eq((await of(ASHA)).import.n, FULL, "shown again");
// A row blanked by hand (the header's SQL) is shown to nobody either.
await q(`update private.player_imports set shown = true, n = '{"m": 0}'::jsonb where user_id = $1`, [RAVI]);
eq(await of(RAVI), { r: "ok", import: null }, "a set with no matches is never shown");

// ── 7. 6 screenshot reads an India day ──
for (let i = 1; i <= 6; i++) eq(await note(ASHA), { r: "ok", left: 6 - i }, `read ${i} of the day`);
eq(await note(ASHA), { r: "limit" }, "the 7th read of one day is refused");
eq(await note(ASHA), { r: "limit" }, "and the count does not run on");
eq((await q("select n from private.player_import_reads where user_id = $1", [ASHA]))[0].n, 6, "6 is the most a day holds");
eq(await note(RAVI), { r: "ok", left: 5 }, "another account has its own count");
await q("update private.player_import_reads set day = day - 1 where user_id = $1", [ASHA]);
eq(await note(ASHA), { r: "ok", left: 5 }, "the next day she can again");
eq(await note(null), { r: "bad" }, "bad: no account");

// ── 8. Who may call what ──
const may = async (role, fn) => (await q("select has_function_privilege($1, $2, 'execute') as r", [role, fn]))[0].r;
for (const fn of ["public.player_import_set(text, uuid, text, jsonb, text)", "public.player_import_of(text, uuid)", "public.player_import_clear(text, uuid)", "public.player_import_read_note(text, uuid)"]) {
  eq([await may("anon", fn), await may("authenticated", fn)], [true, false], `${fn}: the server's key role only`);
}
for (const fn of ["private.player_import_int(jsonb, text, integer)", "private.player_import_dec(jsonb, text, numeric)", "private.player_import_numbers(jsonb)"]) {
  eq([await may("anon", fn), await may("authenticated", fn)], [false, false], `${fn}: nobody's to call`);
}
for (const t of ["private.player_imports", "private.player_import_reads"]) {
  eq((await q("select has_table_privilege('anon', $1, 'select') as a, has_table_privilege('authenticated', $1, 'select') as b, (select relrowsecurity from pg_class where oid = $1::regclass) as rls", [t]))[0], { a: false, b: false, rls: true }, `${t}: read by neither, row level security on`);
}

await db.close();
console.log(`player_imports: ${passed} checks passed`);
