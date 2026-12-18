// Applies 20270119_match_kind.sql (twice) and 20270120_match_kind_tapturf_series.sql (twice) to an in-memory Postgres
// (PGlite) over stand-ins for the live, tournament and stats tables, and checks: the files' rules; a stat line takes its
// match's own kind, else its tournament's, else none; a bad value is no kind; a rewrite of the line keeps it; a broken
// lookup never loses a line; the series file touches only that tournament and its lines. Never touches a real database.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/match_kind.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import assert from "node:assert/strict";

const [M] = process.argv.slice(2);
if (!M) throw new Error("usage: match_kind.check.mjs <supabase/migrations>");
const FILE = fs.readFileSync(`${M}/20270119_match_kind.sql`, "utf8");
const SERIES = fs.readFileSync(
  `${M}/20270120_match_kind_tapturf_series.sql`,
  "utf8",
);
let passed = 0;
const eq = (a, b, what) => {
  assert.deepEqual(a, b, what);
  passed++;
};
for (const f of [FILE, SERIES]) {
  assert.doesNotMatch(
    f,
    /drop|delete|truncate/i,
    "none of the destructive words",
  );
  assert.ok(!f.includes(String.fromCharCode(92)), "no backslash anywhere");
  assert.doesNotMatch(f, /[—–]/, "no em or en dashes");
  assert.match(
    f,
    /^set local lock_timeout = '5s';\n/,
    "starts with the lock timeout",
  );
  passed += 4;
}
eq(
  [...FILE.matchAll(/create or replace function ([a-z_.]+)/g)].map((m) => m[1]),
  [
    "private.match_kind_ok",
    "private.match_kind_of",
    "private.player_stats_kind",
  ],
  "the functions it makes; none from before",
);

const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
await db.exec(`
create role anon; create role authenticated;
create schema private;
create table public.live_matches (code text primary key, match jsonb);
create table private.tournaments (code text primary key, settings jsonb not null, status text not null default 'on', created_at timestamptz default now());
create table private.tournament_fixtures (id text primary key, code text, live_code text);
create table private.player_stats (code text, match_id text, user_id uuid, n jsonb not null, primary key (code, match_id, user_id));
`);
await assert.rejects(
  db.exec(`begin; ${SERIES}; commit;`),
  /apply 20270119_match_kind.sql first/,
  "the series file needs the first",
);
await db.exec("rollback");
passed++;
await db.exec(`begin; ${FILE}; commit;`);
await db.exec(`begin; ${FILE}; commit;`);
passed++;

const U = "00000000-0000-0000-0000-000000000001";
const SERIES_CODE = "6zu4w3m1eouc";
await q(
  `insert into public.live_matches values ('liveown00001', '{"setup":{"kind":"open-tennis"}}'), ('livetour0001', '{"setup":{}}'), ('livebad00001', '{"setup":{"kind":"moon-ball"}}'), ('livenone0001', '{"setup":{}}'), ('liveser00001', '{"setup":{}}'), ('liveser00002', '{"setup":{}}')`,
);
await q(
  `insert into private.tournaments (code, settings) values ('tourn0000001', '{"kind":"gully-underarm"}'), ($1, '{"format":"tri"}')`,
  [SERIES_CODE],
);
await q(
  `insert into private.tournament_fixtures values ('f1', 'tourn0000001', 'livetour0001'), ('f2', $1, 'liveser00001'), ('f3', $1, 'liveser00002')`,
  [SERIES_CODE],
);
const put = (code) =>
  q(
    `insert into private.player_stats values ($1, 'm1', $2, '{"r": 10}') on conflict (code, match_id, user_id) do update set n = excluded.n`,
    [code, U],
  );
const k = async (code) =>
  (
    await q(`select n ->> 'k' as k from private.player_stats where code = $1`, [
      code,
    ])
  )[0]?.k ?? null;
for (const c of [
  "liveown00001",
  "livetour0001",
  "livebad00001",
  "livenone0001",
  "liveser00001",
  "liveser00002",
  "livemissing1",
])
  await put(c);
eq(await k("liveown00001"), "open-tennis", "the match's own kind");
eq(await k("livetour0001"), "gully-underarm", "a tournament's kind wins over the scorer's own choice");
eq(await k("livebad00001"), null, "a value not on the list is no kind");
eq(await k("livenone0001"), null, "neither: no kind");
eq(
  await k("livemissing1"),
  null,
  "no live row at all: the line is kept, no kind",
);
eq(
  (
    await q(
      `select n ->> 'r' as r from private.player_stats where code = 'liveown00001'`,
    )
  )[0].r,
  "10",
  "the numbers are untouched",
);
await put("liveown00001");
eq(
  await k("liveown00001"),
  "open-tennis",
  "a rewrite (the put sends n without k) is stamped again",
);
await q(
  `update public.live_matches set match = '{"setup":{"kind":"box-proper"}}' where code = 'livenone0001'`,
);
await put("livenone0001");
eq(
  await k("livenone0001"),
  "box-proper",
  "a kind said later is picked up on the next write",
);

// The series.
eq(await k("liveser00001"), null, "before the series file: no kind");
await db.exec(`begin; ${SERIES}; commit;`);
await db.exec(`begin; ${SERIES}; commit;`);
eq(
  (
    await q(
      `select settings ->> 'kind' as k from private.tournaments where code = $1`,
      [SERIES_CODE],
    )
  )[0].k,
  "box-overarm",
  "the series is box cricket, overarm",
);
eq(
  [await k("liveser00001"), await k("liveser00002")],
  ["box-overarm", "box-overarm"],
  "its lines are stamped",
);
eq(
  (
    await q(
      `select settings ->> 'kind' as k from private.tournaments where code = 'tourn0000001'`,
    )
  )[0].k,
  "gully-underarm",
  "no other tournament is touched",
);
eq(await k("liveown00001"), "open-tennis", "no other line is touched");

console.log(`match_kind: ${passed} checks passed`);
