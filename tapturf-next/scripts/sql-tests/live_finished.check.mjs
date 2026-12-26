// 20270130_live_finished.sql: a tournament whose final has a result says finished and has no next match on the Live
// page and a turf's page (the site owner, 22 Dec 2026: "Second tournament nashik premier league is finished still shown
// here for some reason"). Runs live_takedown.check.mjs's own stand-in database and checks as they are (read from that
// file, so the two cannot drift), then: the file's rules (no destructive keyword, no backslash, no em or en dash, the
// guard first); both bodies are 20261206_live_takedown.sql's with exactly the 'finished' key and the null next added;
// the guard refuses a body it does not know; applied twice; and on a league with a final: before the file, a final with
// a result and one league match nobody played still gives that match as next (the bug); after it, finished and no next
// on both lists, played and total unchanged; a final without a result keeps its next match; a league with no playoffs
// is as before. Never touches a real database. Made-up people and turfs.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/live_finished.check.mjs supabase/migrations
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const M = path.resolve(process.argv[2] ?? "supabase/migrations");
const base = fs.readFileSync(path.join(here, "live_takedown.check.mjs"), "utf8");
const last = base.lastIndexOf("console.log(`live_takedown:");
if (last < 0) throw new Error("live_takedown.check.mjs has changed: its last line is not there");
const scenarios = String.raw`
// ── live_finished ──
const FIN_NAME = "20270130_live_finished.sql";
const FIN = fs.readFileSync(${JSON.stringify(path.join(M, "20270130_live_finished.sql"))}, "utf8");
ok(!/\b(drop|delete|truncate)\b/i.test(FIN), "no destructive keyword");
ok(!FIN.includes("\\"), "no backslash");
ok(!/[\u2014\u2013]/.test(FIN), "no em or en dash");
ok(FIN.indexOf("do $$") < FIN.indexOf("create or replace function"), "the guard comes first");
const FD = "exists (select 1 from private.tournament_fixtures z where z.code = k.code and z.status <> 'removed' and z.stage = 'final' and (z.result is not null or z.live_result is not null))";
for (const fn of ["public.live_browse", "public.turf_events_now"]) {
  const was = bodyOf(NEW, fn);
  const now = bodyOf(FIN, fn);
  const startWas = was.indexOf("'next', (select jsonb_build_object(");
  const endWas = was.indexOf("limit 1)", startWas) + "limit 1)".length;
  const indent = was.slice(0, startWas).split("\n").at(-1);
  const expected = was.slice(0, startWas) + "'finished', " + FD + ",\n" + indent + "-- No next match once the final has a result (the site owner, 22 Dec 2026: a finished tournament still showed on Live).\n" + indent + "'next', case when " + FD + " then null else " + was.slice(startWas + "'next', ".length, endWas) + " end" + was.slice(endWas);
  eq(now, expected, fn + ": the 20261206 body with only 'finished' and the null next added");
}
// A league of four with a final (stage final), at Kings, kept with Asha's account.
const FINALS = T(9);
await q("insert into public.turfs (id, name, slug, city, area, is_active) values ($1, 'Finals Ground', 'finals-ground', 'pune', 'Baner', true)", [FINALS]);
const withFinal = (name) => { const t = league(name, venueOf(FINALS, "Finals Ground"), { playoffs: "final" }); t.fixtures.push({ id: 7, stage: "final", slot: "f", round: 4, seq: 6, home: null, away: null, day: null, time: null, result: null }); return t; };
eq(await create(20, withFinal("Finals Cup")), "ok", "20: a league with a final");
eq(await create(21, withFinal("Unfinished Cup")), "ok", "21: a league with a final not played yet");
eq(await create(22, league("Plain League", venueOf(KINGS, "Kings Turf Arena"))), "ok", "22: a league with no playoffs");
for (const n of [20, 21, 22]) eq(await attach(n, U(1)), "ok", n + " kept with Asha's account");
const R = JSON.stringify({ a: { runs: 50, wickets: 2, balls: 36, allOut: false }, b: { runs: 40, wickets: 5, balls: 36, allOut: false }, result: "a", battedFirst: "a" });
const played = (n, ids) => db.exec("update private.tournament_fixtures set result = '" + R + "'::jsonb where code = '" + C(n) + "' and id in (" + ids.join(", ") + ")");
await db.exec("update private.tournament_fixtures set home = 1, away = 2 where code = '" + C(20) + "' and id = 7");
await played(20, [2, 3, 4, 5, 6, 7]);
await played(21, [2, 3, 4, 5, 6]);
await played(22, [2, 3, 4, 5, 6]);
const card = async (n) => (await browse()).tournaments.find((t) => t.code === C(n));
const onTurf = async (n) => (await at(FINALS)).find((t) => t.code === C(n));
let c20 = await card(20);
eq([c20.played, c20.total, c20.next?.stage, c20.next?.n, c20.finished], [6, 7, "league", 1, undefined], "before the file: the final has a result, yet Match 1 is next (the bug)");
// The guard: a body it does not know is refused, and nothing changes.
const REAL_B = (await one("select pg_get_functiondef('public.live_browse(text)'::regprocedure) as d")).d;
await db.exec(REAL_B.replace("limit 24", "limit 25"));
await assert.rejects(db.exec("begin; " + FIN + "; commit;"), /live_browse is not the body this file expects/, "refuses a live_browse it was not written against");
await db.exec("rollback");
passed++;
await db.exec(REAL_B);
await db.exec("begin; " + FIN + "; commit;");
await db.exec("begin; " + FIN + "; commit;");
ok(true, "applies twice");
c20 = await card(20);
eq([c20.played, c20.total, c20.next, c20.finished], [6, 7, null, true], "after: finished, no next, 6 of 7 still said");
const t20 = await onTurf(20);
eq([t20.played, t20.total, t20.next, t20.finished], [6, 7, null, true], "the turf's page: the same");
const c21 = await card(21);
eq([c21.played, c21.total, c21.next?.stage, c21.next?.n, c21.finished], [5, 7, "league", 1, false], "a final not played yet: its next match is still given");
const c22 = await card(22);
eq([c22.played, c22.total, c22.next?.stage, c22.next?.n, c22.finished], [5, 6, "league", 1, false], "a league with no playoffs: as before");
await played(22, [1]);
eq([(await card(22)).next, (await card(22)).finished], [null, false], "every match played, no final: no next, as before");
const sigs = await q("select p.proname, p.prosecdef, p.provolatile, array_to_string(p.proconfig, ',') cfg, has_function_privilege('anon', p.oid, 'execute') anon from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('live_browse', 'turf_events_now') order by 1");
eq(sigs.map((x) => [x.proname, x.prosecdef, x.provolatile, x.cfg, x.anon]), [["live_browse", true, "s", 'search_path=""', true], ["turf_events_now", true, "s", 'search_path=""', true]], "security definer, stable, search_path and the anon grant as before");
console.log("live_finished: " + passed + " checks passed (live_takedown's included)");
`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "live-finished-"));
const file = path.join(dir, "check.mjs");
fs.writeFileSync(file, base.slice(0, last) + scenarios);
try {
  execFileSync(process.execPath, [file, M], { stdio: "inherit", env: process.env });
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
