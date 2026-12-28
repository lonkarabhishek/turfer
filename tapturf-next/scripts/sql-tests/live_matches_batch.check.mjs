// Applies 20270201_live_matches_batch.sql (twice) to an in-memory Postgres (PGlite) on top of the real live links
// (20261021_live_matches.sql, 20261026_admin_live_links.sql, 20261029_live_link_starts.sql,
// 20261029_live_idle_close.sql) and the real key check and single read, all read from the repo's migrations, with
// stand-ins only for what those read (Supabase's roles, the key table, pg_cron, public.users, the site owner check),
// and checks: the file's rules (additive, none of the destructive keywords even inside a word or a comment, no
// backslash, no em or en dash, the lock timeout first, the guard before the function, nothing written, no table, index
// or job, one function, search_path '', its header's md5s are the repo's latest key check and its own body); it
// refuses to run before the live links are there; it refuses a function of its name with another body; applying it
// changes no other function, column or index; its settings and grants are the single read's; a wrong key, a null list
// and more than 40 codes are refused; every row it answers is exactly what public.live_match_get_k answers for that
// code (a live match, a finished one, a board, a stopped link with no match); a code with no row and a text that is
// no code have no key; the same code twice is one key; no codes is no rows; reading writes nothing. Never touches a
// real database. Made-up matches.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/live_matches_batch.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: live_matches_batch.check.mjs <supabase/migrations>");
const NAME = "20270201_live_matches_batch.sql";
const NEW = fs.readFileSync(`${M}/${NAME}`, "utf8");
let passed = 0;
const ok = (c, w) => { assert.ok(c, w); passed++; };
const eq = (a, b, w) => { assert.deepEqual(a, b, w); passed++; };
const md5 = (s) => createHash("md5").update(s).digest("hex");

// ── 0. The file. ──
const code = NEW.replace(/^\s*--.*$/gm, "");
ok(!/drop|delete|truncate/i.test(NEW), "none of the destructive keywords, not in a comment, not inside a word");
ok(!NEW.includes(String.fromCharCode(92)), "no backslash anywhere in the file");
ok(!/[\u2014\u2013]/.test(NEW), "no em or en dashes");
ok(NEW.startsWith("set local lock_timeout = '5s';\n"), "starts with the lock timeout");
ok(NEW.indexOf("do $$") > 0 && NEW.indexOf("do $$") < NEW.indexOf("create or replace function"), "the guard comes before the function");
ok(!/\b(update|insert\s+into)\b/i.test(code), "writes nothing anywhere");
ok(!/\b(create|alter)\s+(table|index|unique|policy|trigger|schema|type|view)\b|cron\.schedule/i.test(code), "no table, index, policy, trigger or job");
const MADE = [...NEW.matchAll(/create or replace function (\w+)\.(\w+)\(/gi)].map((m) => `${m[1]}.${m[2]}`);
eq(MADE, ["public.live_matches_get_k"], "exactly one function");
eq((code.match(/security definer/g) ?? []).length, 1, "security definer");
eq((code.match(/set search_path = ''/g) ?? []).length, 1, "with an empty search_path");
eq((code.match(/\bstable\b/g) ?? []).length, 1, "stable");
eq((code.match(/revoke all on function public\.live_matches_get_k\(text, text\[\]\) from public, anon, authenticated;/g) ?? []).length, 1, "revoked from public, anon and authenticated before its grant");
eq((code.match(/grant execute on function public\.live_matches_get_k\(text, text\[\]\) to anon, authenticated;/g) ?? []).length, 1, "granted as the single read is");
const from = NEW.indexOf("as $$", NEW.indexOf("create or replace function public.live_matches_get_k")) + 5;
const BODY = NEW.slice(from, NEW.indexOf("$$;", from));
const FN_SQL = NEW.slice(NEW.indexOf("create or replace function public.live_matches_get_k"), NEW.indexOf("$$;", from) + 3);
ok(BODY.startsWith("\nbegin\n  if not private.live_key_ok(p_key) then\n    return jsonb_build_object('r', 'unavailable');\n  end if;"), "the key is checked before anything is read, and refused as the single read refuses it");
eq((NEW.match(new RegExp(md5(BODY), "g")) ?? []).length, 2, "its own body's md5 is in the header and in the guard");
for (const w of ["Replaced: none.", "No table is altered", "no index is added", "nothing\n-- is written", "The app works before this file", "Safe to run again."])
  ok(NEW.includes(w), `the header says: ${w.replace(/\n--\s+/g, " ")}`);

// The latest body of a function in the repo's migrations (file name order), as md5(prosrc) gives it.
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
      last = { body: rest.slice(start, end), sql: rest.slice(0, end + d[1].length) + ";", file };
    }
  }
  return last;
};
const HEADER = [...NEW.matchAll(/^--\s+(public|private)\.(\w+)\s+([0-9a-f]{32})\b(?:\s+(\S+\.sql))?/gm)].map((m) => ({ fn: `${m[1]}.${m[2]}`, md5: m[3], file: m[4] ?? null }));
eq(HEADER.map((h) => h.fn), ["private.live_key_ok"], "the header lists the one function it calls");
eq(md5(repoDef("private.live_key_ok")?.body ?? ""), HEADER[0].md5, "private.live_key_ok: the header's md5 is the repo's latest body");
eq(repoDef("private.live_key_ok")?.file, HEADER[0].file, "and the header names the file that has it");
const calls = new Set([...BODY.matchAll(/\b(public|private)\.(\w+)\s*\(/g)].map((m) => `${m[1]}.${m[2]}`).filter((f) => !MADE.includes(f)));
eq([...calls].sort(), ["private.live_key_ok"], "its body calls exactly that one");
eq([...new Set([...BODY.matchAll(/\b(?:from|join)\s+((?:public|private)\.\w+)/g)].map((m) => m[1]))], ["public.live_matches"], "it reads exactly one table");
eq(repoDef("public.live_matches_get_k"), null, "the function is new: no earlier file has it");

// ── The database before it: the real files, with stand-ins for what they read. ──
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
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
`);

// Refuses to run without what it needs, changing nothing.
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /live_matches_batch needs/, "before the live links it refuses");
await db.exec("rollback");
passed++;
eq((await one(`select to_regprocedure('public.live_matches_get_k(text, text[])') as f`)).f, null, "and leaves nothing behind");

await db.exec(fs.readFileSync(`${M}/20261021_live_matches.sql`, "utf8"));
await db.exec(repoDef("private.account_key_ok").sql);
await db.exec(repoDef("private.live_key_ok").sql);
await db.exec(repoDef("public.live_match_get_k").sql);
await db.exec(fs.readFileSync(`${M}/20261026_admin_live_links.sql`, "utf8"));
await db.exec(fs.readFileSync(`${M}/20261029_live_link_starts.sql`, "utf8"));
await db.exec(fs.readFileSync(`${M}/20261029_live_idle_close.sql`, "utf8"));
await db.exec(`insert into private.app_secrets (name, value) values ('live_write', 'live-key') on conflict (name) do update set value = excluded.value;`);
const LIVE = "live-key";

const fns = () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h, p.prosecdef, p.proconfig, p.provolatile from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private') and p.proname <> 'live_matches_get_k' order by 1`);
const columns = () => q(`select table_schema, table_name, column_name, data_type from information_schema.columns where table_schema in ('public', 'private') order by 1, 2, ordinal_position`);
const indexes = () => q(`select schemaname, tablename, indexname from pg_indexes where schemaname in ('public', 'private') order by 1, 2, 3`);
const before = { fns: await fns(), columns: await columns(), indexes: await indexes() };

// A function of this name with another body is refused, and stays as it was.
await db.exec(FN_SQL.replace("> 40", "> 41"));
await assert.rejects(db.exec(`begin; ${NEW}; commit;`), /a body this file does not know/, "refuses a function of its name it was not written against");
await db.exec("rollback");
passed++;
await db.exec(FN_SQL);

await db.exec(`begin; ${NEW}; commit;`);
await db.exec(`begin; ${NEW}; commit;`);
ok(true, "applies twice");
eq({ fns: await fns(), columns: await columns(), indexes: await indexes() }, before, "no other function, column or index changed");
const sig = (name) => one(`select p.prosecdef, p.provolatile, array_to_string(p.proconfig, ',') cfg, has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') auth, md5(p.prosrc) h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [name]);
const mine = await sig("live_matches_get_k");
const single = await sig("live_match_get_k");
eq([mine.prosecdef, mine.provolatile, mine.cfg, mine.anon, mine.auth], [single.prosecdef, single.provolatile, single.cfg, single.anon, single.auth], "security definer, stable, search_path and grants as the single read has them");
eq(mine.h, md5(BODY), "the body in the database is the one the header names");

// ── Made-up links. ──
const L = (n) => `l${String(n).padStart(11, "0")}`;
const SECRET = (n) => createHash("sha256").update(`secret-${n}`).digest("hex");
const NET = (n) => createHash("md5").update(`net-${n}`).digest("hex");
const cricket = (a, b) => ({ v: 1, id: "m1", createdAt: 1, setup: { teamA: a, teamB: b, title: "", venue: "Kings Turf Arena", overs: 6, players: { a: [{ id: "a1", name: "Amit Batter" }], b: [{ id: "b1", name: "Sameer Bowler" }] } }, events: [{ type: "ball", runs: 4, extra: "none", extraRuns: 0 }] });
const board = (sport, a, b) => ({ v: 1, kind: "board", id: "b1", createdAt: 1, sport, setup: { teamA: a, teamB: b, title: "", venue: "Greenfield Sports Hub", rules: { halves: 2 } }, events: [{ type: "goal", side: "a", player: "A Striker" }] });
let made = 0;
const put = async (n, match, status = "live") => (await one(`select public.live_match_put($1, $2, $3, $4::jsonb, $5, 1, $6) as r`, [LIVE, L(n), SECRET(n), JSON.stringify(match), status, NET(++made)])).r.r;
eq(await put(1, cricket("Titans", "Kings")), "ok", "1: a match being scored");
eq(await put(2, cricket("Strikers", "Royals"), "done"), "ok", "2: a finished match");
eq(await put(3, board("football", "Red FC", "Blue FC")), "ok", "3: a board");
eq(await put(4, cricket("Lions", "Tigers")), "ok", "4: a link, then turned off");
await db.exec(`update public.live_matches set match = null, status = 'stopped' where code = '${L(4)}'`);

const many = async (codes, key = LIVE) => (await one(`select public.live_matches_get_k($1, $2::text[]) as r`, [key, codes])).r;
const single1 = async (c) => (await one(`select public.live_match_get_k($1, $2) as r`, [LIVE, c])).r;
const state = async () => (await one(`select md5(coalesce(string_agg(m::text, ',' order by m.code), '')) as h from public.live_matches m`)).h;
const was = await state();

eq(await many([L(1), L(2)], "wrong-key"), { r: "unavailable" }, "a wrong key is refused");
eq(await many(null), { r: "bad" }, "a null list is refused");
eq(await many(Array.from({ length: 41 }, (_, i) => L(100 + i))), { r: "bad" }, "more than 40 codes are refused");
eq((await many(Array.from({ length: 40 }, (_, i) => L(100 + i)))).r, "ok", "40 are taken");
eq(await many([]), { r: "ok", rows: {} }, "no codes: no rows");

const all = await many([L(1), L(2), L(3), L(4), L(9), "NOT A CODE", "", L(1)]);
eq(all.r, "ok", "a mixed list is answered");
eq(Object.keys(all.rows).sort(), [L(1), L(2), L(3), L(4)], "one key per code that has a row: none for a code with no row or a text that is no code, one for a code asked twice");
for (const n of [1, 2, 3, 4]) eq(all.rows[L(n)], await single1(L(n)), `${n}: exactly what the single read answers`);
eq(all.rows[L(4)].match, null, "a link turned off has no match, as the single read says");
eq(Object.keys(all.rows[L(1)]).sort(), ["match", "rev", "status", "updated_at"], "each row is the single read's four fields");
eq(await single1(L(9)), null, "and the single read has no row for the code this one leaves out");
eq(await state(), was, "reading wrote nothing");

console.log(`live_matches_batch: ${passed} checks passed`);
