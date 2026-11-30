// Applies 20261205_saved_matches.sql (twice) to an in-memory Postgres
// (PGlite) with the real account key check from the repo's migrations and
// stand-ins for what that reads (Supabase's roles, the key table,
// public.users), and checks: the file's rules (none of the destructive
// keywords even in a comment or inside a word, no backslash, the guard
// first, one new table and three functions, no table from before altered);
// a wrong key is refused by all three; a match is kept for an account that
// exists, kept again in place, and read back only by that account, newest
// played first; what is malformed or too big is refused; 300 a account at
// most; a match taken off the history is cleared at once, is in no list,
// and is never put back by a later save; nothing of another account is
// ever answered. Never touches a real database. Made-up people.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/saved_matches.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: saved_matches.check.mjs <supabase/migrations>");
const NEW = fs.readFileSync(`${M}/20261205_saved_matches.sql`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };

// ── 0. The file. ──
const code = NEW.replace(/^\s*--.*$/gm, "");
ok(!/drop|delete|truncate/i.test(NEW), "none of the destructive keywords, not in a comment, not inside a word");
ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
ok(!/[—–]/.test(NEW), "no em or en dashes");
ok(/^set local lock_timeout = '5s';\n/.test(NEW), "starts with the lock timeout");
ok(code.indexOf("do $$") >= 0 && code.indexOf("do $$") < code.indexOf("create "), "the guard comes before anything is made");
eq([...code.matchAll(/create table if not exists (\S+)/gi)].map((m) => m[1]), ["private.saved_matches"], "one new table");
eq([...code.matchAll(/\balter\s+table\s+(\S+)\s+([a-z ]+);/gi)].map((m) => `${m[1]} ${m[2]}`), ["private.saved_matches enable row level security"], "the only alter is row level security on the new table");
eq([...code.matchAll(/create or replace function (\w+\.\w+)\(/gi)].map((m) => m[1]), ["public.match_save", "public.matches_saved", "public.match_saved_remove"], "three functions");
eq((code.match(/security definer/g) ?? []).length, 3, "each security definer");
eq((code.match(/set search_path = ''/g) ?? []).length, 3, "with an empty search_path");
eq((code.match(/if not private\.account_key_ok\(p_key\) then\n    return jsonb_build_object\('r', 'unavailable'\);/g) ?? []).length, 3, "each checks the account key before anything else");
ok(!/create\s+trigger|create\s+policy|cron\.schedule/i.test(code), "no trigger, policy or job");
ok(!/\bgrant\b[^;]*\bon\s+(?!function public\.(match_save|matches_saved|match_saved_remove)\()/i.test(code), "its grants are on its own functions, never on a table");
eq([...new Set([...code.matchAll(/\b(?:from|join|into|update)\s+((?:public|private)\.\w+)/g)].map((m) => m[1]))].sort(), ["private.saved_matches", "public.users"], "it touches its own table and reads public.users, nothing else");

// ── 1. The database before it. ──
const FILES = fs.readdirSync(M).filter((f) => f.endsWith(".sql")).sort();
const def = (fn) => {
  const [s, f] = fn.split(".");
  let last = null;
  for (const file of FILES) {
    const txt = fs.readFileSync(`${M}/${file}`, "utf8");
    const re = new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+${s}\\.${f}\\s*\\(`, "gi");
    for (let m; (m = re.exec(txt)); ) {
      const rest = txt.slice(m.index);
      const d = /\bas\s+(\$[A-Za-z_]*\$)/i.exec(rest);
      const end = rest.indexOf(d[1], d.index + d[0].length);
      last = rest.slice(0, end + d[1].length) + ";";
    }
  }
  return last;
};
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
await db.exec(`
create role anon; create role authenticated;
create schema private;
create table private.app_secrets (name text primary key, value text not null);
insert into private.app_secrets values ('account', 'account-key'), ('live_write', 'live-key');
`);
await assert.rejects(db.exec(NEW), /saved_matches needs/, "the guard refuses a database without the account key check");
passed++;
await db.exec(def("private.account_key_ok"));
await db.exec(`create table public.users (id uuid primary key, name text, phone text, email text);`);
await db.exec(NEW);
await db.exec(NEW);
passed++; // applies, and applies again
const KEY = "account-key";
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
for (const n of [1, 2]) await q(`insert into public.users (id, name, phone, email) values ($1, $2, $3, $4)`, [U(n), `Person ${n}`, `+91980000000${n}`, `p${n}@example.test`]);

eq(await one(`select relrowsecurity as rls, (select count(*)::int from pg_policies where schemaname = 'private' and tablename = 'saved_matches') as policies, has_table_privilege('anon', 'private.saved_matches', 'select') as anon, has_table_privilege('authenticated', 'private.saved_matches', 'select') as auth from pg_class where oid = 'private.saved_matches'::regclass`), { rls: true, policies: 0, anon: false, auth: false }, "the table: row level security on, no policy, no grant");
for (const [fn, args] of [["match_save", "text, uuid, text, text, text, timestamptz, jsonb"], ["matches_saved", "text, uuid, integer"], ["match_saved_remove", "text, uuid, text"]]) {
  eq(await one(`select has_function_privilege('anon', 'public.${fn}(${args})', 'execute') as anon, has_function_privilege('authenticated', 'public.${fn}(${args})', 'execute') as auth, has_function_privilege('public', 'public.${fn}(${args})', 'execute') as pub`), { anon: true, auth: true, pub: false }, `${fn}: anon and authenticated (the key is the gate), never public's default`);
}

const card = (a, b, extra = {}) => ({ kind: "cricket", state: "done", a, b, result: `${a} won by 5 runs`, headline: `${a} won by 5 runs`, ...extra });
const save = async (user, id, c = card("Titans", "Royals"), o = {}) =>
  (await one(`select public.match_save($1, $2, $3, $4, $5, $6, $7::jsonb) as r`, [o.key === undefined ? KEY : o.key, user, id, o.tool ?? "cricket", o.status ?? "done", o.at ?? "2026-11-29T13:30:00Z", c === null ? null : JSON.stringify(c)])).r.r;
const list = async (user, limit = null, key = KEY) => (await one(`select public.matches_saved($1, $2, $3) as r`, [key, user, limit])).r;
const remove = async (user, id, key = KEY) => (await one(`select public.match_saved_remove($1, $2, $3) as r`, [key, user, id])).r.r;

// ── 2. A wrong key. ──
for (const k of [null, "", "wrong", "live-key", KEY + "x"]) {
  eq(await save(U(1), "m1", card("A", "B"), { key: k }), "unavailable", `match_save refused without the account key (${k === null ? "null" : `"${k}"`})`);
  eq(await list(U(1), null, k), { r: "unavailable" }, "and matches_saved");
  eq(await remove(U(1), "m1", k), "unavailable", "and match_saved_remove");
}
eq((await one(`select count(*)::int as n from private.saved_matches`)).n, 0, "nothing was kept by a refused call");

// ── 3. Keeping, reading back, keeping again. ──
eq(await list(U(1)), { r: "ok", total: 0, list: [] }, "nothing kept yet: an empty list, not null");
eq(await save(U(1), "m1"), "ok", "a finished cricket match is kept");
eq(await save(U(1), "b7", { kind: "board", state: "done", a: "Red FC", b: "Blue FC", headline: "Red FC 2-1 Blue FC, full time" }, { tool: "board", at: "2026-11-30T05:00:00Z" }), "ok", "and a scoreboard");
eq(await save(U(2), "m1", card("Lions", "Tigers")), "ok", "another account's match with the same id on its own phone is its own row");
const mine = await list(U(1));
eq([mine.total, mine.list.map((x) => x.id)], [2, ["b7", "m1"]], "the one played last first");
eq(Object.keys(mine.list[0]).sort().join(), "card,id,played_at,status,tool,updated_at", "six keys and no other");
eq([mine.list[1].card.a, mine.list[1].tool, mine.list[1].status], ["Titans", "cricket", "done"], "the card as it was kept");
ok(!JSON.stringify(mine).includes("Lions") && !JSON.stringify(mine).includes(U(2)), "nothing of another account");
eq((await list(U(2))).list.map((x) => x.card.a), ["Lions"], "which reads its own");
eq((await list(U(3))).total, 0, "an account with nothing kept");
// Kept again: the same row, the new card.
const before = await one(`select saved_at::text as s from private.saved_matches where user_id = $1 and match_id = 'm1'`, [U(1)]);
eq(await save(U(1), "m1", card("Titans XI", "Royals")), "ok", "kept again");
const again = await one(`select saved_at::text as s, card ->> 'a' as a, (select count(*)::int from private.saved_matches where user_id = $1) as n from private.saved_matches where user_id = $1 and match_id = 'm1'`, [U(1)]);
eq([again.s, again.a, again.n], [before.s, "Titans XI", 2], "in place: still two rows, first kept when it was, with the new card");
eq((await list(U(1), 1)).list.length, 1, "the limit asked for");
eq([(await list(U(1), 0)).list.length, (await list(U(1), 9999)).list.length], [1, 2], "1 to 300");

// ── 4. What is refused. ──
eq(await save(null, "m2"), "bad", "no account");
eq(await save(U(404), "m2"), "bad", "an account that does not exist");
for (const id of [null, "", "has space", "x".repeat(25), "m-1", "m;1"]) eq(await save(U(1), id), "bad", `a malformed match id (${id})`);
eq(await save(U(1), "m2", card("A", "B"), { tool: "football" }), "bad", "a tool it does not know");
eq(await save(U(1), "m2", card("A", "B"), { status: "stopped" }), "bad", "a status it does not know");
eq(await save(U(1), "m2", null), "bad", "no card");
eq((await one(`select public.match_save($1, $2, 'm2', 'cricket', 'done', now(), '[1,2]'::jsonb) as r`, [KEY, U(1)])).r.r, "bad", "a card that is no object");
eq(await save(U(1), "m2", { kind: "cricket", pad: "x".repeat(24000) }), "bad", "a card over 24000 bytes");
eq(await save(U(1), "m2", card("A", "B"), { at: "2019-12-31T00:00:00Z" }), "bad", "a match from before 2020");
eq(await save(U(1), "m2", card("A", "B"), { at: "2099-01-01T00:00:00Z" }), "bad", "a match from the future");
eq((await list(U(1))).total, 2, "none of those kept anything");

// ── 5. Taking one off the history. ──
eq(await remove(U(1), "nope"), "gone", "no such match kept");
eq(await remove(U(2), "b7"), "gone", "another account cannot take mine off");
eq(await remove(U(1), "m1"), "ok", "taken off");
eq(await one(`select card, hidden_at is not null as hidden from private.saved_matches where user_id = $1 and match_id = 'm1'`, [U(1)]), { card: null, hidden: true }, "its card is cleared at once; the row stays as a marker");
eq([(await list(U(1))).total, (await list(U(1))).list.map((x) => x.id)], [1, ["b7"]], "and it is in no list");
eq(await remove(U(1), "m1"), "gone", "twice: nothing more to take off");
eq(await save(U(1), "m1"), "removed", "a later save from the phone that still has it does not put it back");
eq((await one(`select card from private.saved_matches where user_id = $1 and match_id = 'm1'`, [U(1)])).card, null, "its card stays cleared");
eq((await list(U(2))).list.length, 1, "the other account's match with the same id is untouched");

// ── 6. 300 an account at most; taken-off ones do not count, and a kept one can always be kept again. ──
await db.exec(`insert into private.saved_matches (user_id, match_id, tool, status, played_at, card) select '${U(1)}', 'f' || g, 'cricket', 'done', now() - (g || ' minutes')::interval, '{"kind":"cricket"}'::jsonb from generate_series(1, 299) g`);
eq((await list(U(1))).total, 300, "300 kept");
eq(await save(U(1), "m301"), "full", "the 301st is refused");
eq(await save(U(1), "f5", card("Again", "B")), "ok", "one already kept is still kept again");
eq((await list(U(1), 9999)).list.length, 300, "the list answers 300 at most");
eq(await remove(U(1), "f1"), "ok", "one taken off");
eq(await save(U(1), "m301"), "ok", "makes room for a new one");
eq(await save(U(2), "m9"), "ok", "another account has its own 300");

console.log(`saved_matches: ${passed} checks passed`);
