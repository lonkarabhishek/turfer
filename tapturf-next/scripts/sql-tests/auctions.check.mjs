// Applies 20261216_auctions.sql (twice) to an in-memory Postgres (PGlite) with
// stand-ins for what it reads (Supabase's roles, the key table and its check),
// and checks live player auctions: every function needs the server's key; a
// create is all or nothing, within its limits; the organiser's secret runs the
// desk and nothing else does; a team owner's token bids for that one team; the
// bid rules (lib/auction/rules.cases.json, the same cases the TypeScript
// rules are run against); a bid can't land on a closed lot, a paused auction or
// another player's lot; a player is sold once; the clock closes a lot and opens
// the next when the auction runs itself; undo walks back bid by bid and sale by
// sale and takes nothing away; registrations wait unseen for the organiser;
// what followers read has no secret, token, hash or account; nobody reads the
// tables directly. Then what an independent review found (4 Dec 2026): a refused
// desk change still raises the rev when the clock moved on the way in; a leading
// bid counts as money spent and a place taken; a step back names its event; a
// picture taken off is served to nobody and its bytes are gone; the network
// hashes are cleared by the hour. Never touches a real database.
// Run: PGLITE=<pglite dist/index.js> node scripts/sql-tests/auctions.check.mjs supabase/migrations
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const [M] = process.argv.slice(2);
const FILE = `${M}/20261216_auctions.sql`;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CASES = JSON.parse(fs.readFileSync(path.join(HERE, "../../lib/auction/rules.cases.json"), "utf8"));
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); passed++; };

await db.exec(`
create role anon; create role authenticated;
create schema private;
create table private.app_secrets (name text primary key, value text not null);
insert into private.app_secrets values ('live_write', 'live-key');
create function private.live_key_ok(p_key text) returns boolean language sql stable security definer set search_path = '' as
  $$ select p_key is not null and p_key = (select s.value from private.app_secrets s where s.name = 'live_write') $$;
-- pg_cron as it is shaped. Harsher than pg_cron in one thing: scheduling a name that is there turns it back on,
-- so the check proves the file never schedules a job it finds.
create schema cron;
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text not null, command text not null, active boolean not null default true);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as
  $$ insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
     on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command, active = true returning jobid $$;
insert into cron.job (jobname, schedule, command) values ('someone-elses-job', '* * * * *', 'select 1');
`);

const sql = fs.readFileSync(FILE, "utf8");
assert.doesNotMatch(sql, /drop|delete|truncate/i, "none of the destructive words, not even inside another word");
assert.doesNotMatch(sql, /\\/, "no backslash anywhere (the apply tool mangles them)");
assert.doesNotMatch(sql, /[—–]/, "no em or en dashes");
assert.doesNotMatch(sql, /create or replace function (public|private)\.(?!auction_)/i, "only auction functions are made");
assert.deepEqual([...sql.matchAll(/cron\.schedule\('([a-z-]+)'/g)].map((m) => m[1]), ["auction-hashes-clear"], "one job is made, and no other is named");
assert.doesNotMatch(sql, /cron\.(alter_job|unschedule)\(|update cron|insert into cron/i, "no job from before is touched");
passed += 6;
const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname !~ '^auction_' order by 1`);
const before = await fns();
await db.exec(sql);
await db.exec(sql); // safe to run again
eq(await fns(), before, "every function from before is as it was");
eq((await q(`select count(*)::int as n from pg_proc where proname = 'auction_act'`))[0].n, 1, "no overload after running it twice");
eq(await q(`select jobname, schedule, command, active from cron.job order by jobid`), [{ jobname: "someone-elses-job", schedule: "* * * * *", command: "select 1", active: true }, { jobname: "auction-hashes-clear", schedule: "17 * * * *", command: "select private.auction_hashes_clear()", active: true }], "one hourly job, made once, and the job from before as it was");
await db.exec(`update cron.job set active = false where jobname = 'auction-hashes-clear'`);
await db.exec(sql);
eq((await q(`select active from cron.job where jobname = 'auction-hashes-clear'`))[0].active, false, "a job stopped by hand stays stopped when the file runs again");

// ── Helpers ──
const S1 = "ab".repeat(32);
const S2 = "cd".repeat(32);
const NET = (n = 0) => String(n).padStart(32, "0");
const ASHA = "11111111-1111-4111-8111-111111111111";
const RAVI = "22222222-2222-4222-8222-222222222222";
const settings = (over = {}) => ({ ...CASES.settings, ...over });
const team = (name, over = {}) => ({ name, short: null, color: "#e11d48", owner: null, purse: null, ...over });
const data = (over = {}) => ({ name: "Sunday Premier League", settings: settings(), teams: [team("Titans"), team("Strikers", { color: "#0ea5e9", owner: "Ravi" }), team("Royals")], ...over });
const create = async (code, d = data(), { key = "live-key", secret = S1, user = ASHA, net = NET() } = {}) =>
  (await q(`select public.auction_create($1, $2, $3, $4, $5::jsonb, $6) as r`, [key, code, secret, user, JSON.stringify(d), net]))[0].r;
const act = async (code, op, d = {}, { key = "live-key", secret = S1 } = {}) =>
  (await q(`select public.auction_act($1, $2, $3, $4, $5::jsonb) as r`, [key, code, secret, op, JSON.stringify(d)]))[0].r;
const r = async (code, op, d = {}, o = {}) => (await act(code, op, d, o)).r;
const get = async (code, key = "live-key") => (await q(`select public.auction_get($1, $2) as r`, [key, code]))[0].r;
const manage = async (code, secret = S1) => (await q(`select public.auction_manage_get('live-key', $1, $2) as r`, [code, secret]))[0].r;
const bid = async (code, token, player, amount, key = "live-key") => (await q(`select public.auction_bid($1, $2, $3, $4, $5) as r`, [key, code, token, player, amount]))[0].r;
const settle = async (code) => (await q(`select public.auction_settle('live-key', $1) as r`, [code]))[0].r;
const count = async (table, where = "true") => (await q(`select count(*)::int as n from private.${table} where ${where}`))[0].n;
const player = (name, over = {}) => ({ name, role: null, set: null, base: null, stats: {}, username: null, ...over });
const throws = async (fn, what) => { let threw = false; try { await fn(); } catch { threw = true; } ok(threw, what); };

// ── Create ──
eq(await create("a00000000001", data(), { key: "wrong" }), { r: "unavailable" }, "a wrong key makes nothing");
eq(await create("a00000000001", data(), { key: null }), { r: "unavailable" }, "no key makes nothing");
eq(await create("BAD", data()), { r: "bad" }, "a code that isn't one");
eq(await create("a00000000001", data(), { secret: "short" }), { r: "bad" }, "a secret that isn't one");
eq(await create("a00000000001", data(), { user: null }), { r: "bad" }, "no account, no auction");
eq(await create("a00000000001", data(), { net: "x" }), { r: "bad" }, "no network hash");
eq(await create("a00000000001", data({ teams: [team("A")] })), { r: "bad" }, "one team");
eq(await create("a00000000001", data({ teams: Array.from({ length: 17 }, (_, i) => team(`T${i}`)) })), { r: "bad" }, "seventeen teams");
eq(await create("a00000000001", data({ name: "" })), { r: "bad" }, "no name");
eq(await create("a00000000001", data({ teams: [team("Same"), team("same")] })), { r: "bad" }, "two teams with one name");
eq(await count("auctions"), 0, "a bad create leaves nothing");
eq(await count("auction_teams"), 0, "nor any team of it");
for (const [what, over] of [
  ["a purse of nothing", { purse: 0 }], ["a base price over the purse", { basePrice: 20000 }], ["a minimum over the maximum", { minSquad: 5, maxSquad: 4 }],
  ["a squad of 41", { maxSquad: 41 }], ["a 2 second clock", { timer: 2 }], ["no steps", { steps: [] }], ["a last step with a ceiling", { steps: [{ upTo: 5000, by: 500 }] }],
  ["steps out of order", { steps: [{ upTo: 5000, by: 500 }, { upTo: 4000, by: 500 }, { upTo: null, by: 1 }] }], ["a step of nothing", { steps: [{ upTo: null, by: 0 }] }],
  ["a mode it doesn't know", { mode: "silent" }], ["text for a number", { purse: "10000" }], ["a tournament that isn't a code", { tournament: "x" }], ["seven steps", { steps: [1, 2, 3, 4, 5, 6].map((n) => ({ upTo: n * 1000, by: 100 })).concat([{ upTo: null, by: 100 }]) }],
]) eq(await create("a00000000001", data({ settings: settings(over) })), { r: "bad" }, what);
eq(await create("a00000000001"), { r: "ok", rev: 1 }, "a good one is made");
eq(await create("a00000000001"), { r: "taken" }, "its code is then taken");
eq((await q(`select status, user_id::text as u, cardinality(secret_hashes) as n, ip_hash from private.auctions where code = 'a00000000001'`))[0], { status: "setup", u: ASHA, n: 1, ip_hash: NET() }, "kept with the account, in setup");
eq(await count("auction_teams", "code = 'a00000000001' and purse = 10000 and token ~ '^[0-9a-f]{32}$'"), 3, "three teams, each with the purse and a link of its own");
eq((await q(`select count(distinct token)::int as n from private.auction_teams`))[0].n, 3, "no two links the same");
ok(!(await q(`select encode(secret_hashes[1], 'hex') as h from private.auctions`))[0].h.includes(S1.slice(0, 16)), "the secret is kept only as a hash");

// Limits per network: 5 an hour.
for (let i = 2; i <= 5; i++) eq((await create(`a0000000000${i}`)).r, "ok", `auction ${i} this hour`);
eq(await create("a00000000006"), { r: "limit" }, "the sixth from one network in an hour is refused");
eq((await create("a00000000006", data(), { net: NET(1) })).r, "ok", "another network is not");
await db.exec(`update private.auctions set created_at = now() - interval '48 hours' where code = 'a00000000002'`);
eq((await create("a00000000007", data(), { net: NET(2) })).r, "ok", "a create clears old network hashes");
eq(await count("auctions", "code = 'a00000000002' and ip_hash is null"), 1, "the 48 hour old hash is gone");

// ── The organiser's secret ──
const A = "a00000000001";
eq(await r(A, "start", {}, { key: "wrong" }), "unavailable", "the desk needs the key");
eq(await r(A, "start", {}, { secret: S2 }), "forbidden", "and the organiser's secret");
eq(await r("a0000000zzzz", "start"), "gone", "no such auction");
eq(await r(A, "nonsense"), "bad", "an op it doesn't know");
eq(await r(A, "start"), "none", "no start without a player");

// ── Players ──
eq(await r(A, "player_add", player("Rohan Patil", { role: "bat", base: 1500, set: "Marquee", stats: { matches: 12, runs: 340 } })), "ok", "a player by hand");
eq(await r(A, "player_add", player("")), "bad", "no name");
eq(await r(A, "player_add", player("X", { role: "umpire" })), "bad", "a role it doesn't know");
eq(await r(A, "player_add", player("X", { stats: { runs: -1 } })), "bad", "runs under zero");
eq(await r(A, "player_add", player("X", { stats: { note: "n".repeat(81) } })), "bad", "a note too long");
eq(await r(A, "players_add", { players: ["Imran", "Sachin", "Kedar", "Ajay", "Vivek", "Nikhil", "Omkar", "Pratik", "Sagar"].map((n) => player(n)) }), "ok", "nine from a sheet");
eq(await r(A, "players_add", { players: [player("Good"), player("")] }), "bad", "a sheet with a bad row adds none of it");
eq(await count("auction_players", `code = '${A}'`), 10, "ten players");
eq(await count("auction_players", `code = '${A}' and base = 1000 and source = 'import'`), 9, "the sheet's players at the base price");
eq(await r(A, "players_add", { players: Array.from({ length: 401 }, (_, i) => player(`P${i}`)) }), "bad", "401 in one go");
eq(await r(A, "player_edit", { id: 2, ...player("Imran Shaikh", { role: "all", base: 2500 }) }), "ok", "a player changed");
eq((await q(`select name, role, base from private.auction_players where code = $1 and id = 2`, [A]))[0], { name: "Imran Shaikh", role: "all", base: 2500 }, "as typed");
eq(await r(A, "player_remove", { id: 10 }), "ok", "a player taken out");
eq(await count("auction_players", `code = '${A}' and id = 10 and status = 'removed'`), 1, "marked, not taken away");
eq(await r(A, "player_remove", { id: 10 }), "bad", "not twice");

// ── Teams ──
eq(await r(A, "team_add", team("Kings", { purse: 12000 })), "ok", "a fourth team with its own purse");
eq(await r(A, "team_add", team("kings")), "taken", "a name in use, in any case");
eq(await r(A, "team_edit", { id: 4, ...team("Kings XI", { purse: 9000, short: "KXI" }) }), "ok", "a team changed");
eq(await r(A, "team_edit", { id: 4, ...team("Titans", { purse: 9000 }) }), "taken", "not to another's name");
eq(await r(A, "team_remove", { id: 4 }), "ok", "a team with nobody is taken out");
eq(await count("auction_teams", `code = '${A}' and id = 4 and removed`), 1, "marked, not taken away");
const tok4 = (await q(`select token from private.auction_teams where code = $1 and id = 4`, [A]))[0].token;
eq(await r(A, "team_add", team("Warriors")), "ok", "a new team takes the empty place");
eq((await q(`select id, name, removed, token <> $2 as fresh from private.auction_teams where code = $1 and name = 'Warriors'`, [A, tok4]))[0], { id: 4, name: "Warriors", removed: false, fresh: true }, "place 4, with a new link");
const tokens = (await manage(A)).tokens;
eq(Object.keys(tokens).sort(), ["1", "2", "3", "4"], "the organiser reads every team's link");
eq((await manage(A, S2)).r, "forbidden", "nobody else does");
eq(await r(A, "team_token", { id: 2 }), "ok", "a link made again");
const tokens2 = (await manage(A)).tokens;
ok(tokens2["2"] !== tokens["2"] && tokens2["1"] === tokens["1"], "only that team's link changed");

// ── Kept players ──
eq(await r(A, "retain", { id: 9, team: 3, price: 2000 }), "ok", "a player kept by a team");
eq((await q(`select status, team, price, retained from private.auction_players where code = $1 and id = 9`, [A]))[0], { status: "sold", team: 3, price: 2000, retained: true }, "off its purse");
eq(await r(A, "retain", { id: 8, team: 3, price: 9000 }), "purse", "not for more than it has left");
eq(await r(A, "team_remove", { id: 3 }), "busy", "a team holding a player stays");
eq(await r(A, "team_edit", { id: 3, ...team("Royals", { purse: 1500 }) }), "purse", "its purse can't go under what it spent");
eq(await r(A, "release", { id: 9 }), "ok", "released");
eq((await q(`select status, team, price, retained from private.auction_players where code = $1 and id = 9`, [A]))[0], { status: "upcoming", team: null, price: null, retained: false }, "back on the list, the money back");

// ── What followers read ──
const v0 = await get(A);
eq([v0.code, v0.name, v0.status, v0.paused, v0.lot, v0.last], [A, "Sunday Premier League", "setup", false, null, null], "the view");
eq(v0.teams.map((t) => t.name), ["Titans", "Strikers", "Royals", "Warriors"], "its teams");
eq(v0.players.length, 9, "its players, without the one taken out");
const flat = JSON.stringify(v0);
ok(!/secret|token|ip_hash|user_id/.test(flat) && !flat.includes(ASHA) && !Object.values(tokens2).some((t) => flat.includes(t)), "no secret, link, network hash or account in it");
await throws(() => get(A, "wrong"), "a read without the key is refused");
eq(await get("a0000000zzzz"), null, "no such auction reads as none");

// ── Start, and the lot ──
eq(await r(A, "open", { player: 1 }), "closed", "no lot before the start");
eq(await bid(A, tokens2["1"], 1, 1500), { r: "closed", rev: (await get(A)).rev }, "no bid before the start");
eq(await r(A, "start"), "ok", "started");
eq(await r(A, "start"), "bad", "not twice");
eq(await r(A, "sold", { player: 1 }), "closed", "no hammer with nobody on the block");
eq(await r(A, "open", { player: 10 }), "bad", "a player taken out can't come up");
eq(await r(A, "open", { player: 1 }), "ok", "a player on the block");
eq(await r(A, "open", { player: 2 }), "busy", "one at a time");
let v = await get(A);
eq([v.lot.no, v.lot.player, v.lot.bid, v.lot.team, v.lot.bids], [1, 1, null, null, 0], "the lot");
ok(v.lot.endsAt > v.now && v.lot.endsAt - v.now <= 30_000, "its clock is the timer");
eq(await r(A, "player_remove", { id: 1 }), "busy", "the player on the block can't be taken out");

// ── Bids from phones ──
eq((await bid(A, "0".repeat(32), 1, 1500)).r, "forbidden", "a link that is no team's");
eq((await bid(A, tok4, 1, 1500)).r, "forbidden", "a removed team's old link");
eq((await bid(A, tokens["2"], 1, 1500)).r, "forbidden", "a link that was made again");
eq((await bid(A, tokens2["1"], 1, 1500, "wrong")).r, "unavailable", "the key");
eq((await bid(A, tokens2["1"], 2, 1500)).r, "closed", "a bid for a player who is not on the block");
eq((await bid(A, tokens2["1"], 1, 1400)).r, "low", "under the base price");
const rev0 = (await get(A)).rev;
eq(await bid(A, tokens2["1"], 1, 1500), { r: "ok", rev: rev0 + 1 }, "the opening bid stands, and the rev moves");
eq((await bid(A, tokens2["1"], 1, 2000)).r, "leader", "the leader can't bid against themselves");
// Two phones tap the same amount: the first stands, the second is told it is too low.
eq((await bid(A, tokens2["2"], 1, 2000)).r, "ok", "Strikers raise");
eq((await bid(A, tokens2["3"], 1, 2000)).r, "low", "the same amount a moment later is too low");
v = await get(A);
eq([v.lot.bid, v.lot.team, v.lot.bids], [2000, 2, 2], "one highest bid, one leader");
ok(v.lot.endsAt - v.now <= 15_000 && v.lot.endsAt - v.now > 10_000, "a bid sets the clock to the bid timer");
eq(v.feed.slice(0, 2).map((f) => [f.k, f.team, f.amount, f.who]), [["bid", 2, 2000, "owner"], ["bid", 1, 1500, "owner"]], "the feed, newest first");

// The desk records a bid called in the room.
eq(await r(A, "bid", { player: 1, team: 1, amount: 2500 }), "ok", "the desk's bid");
eq(await r(A, "bid", { player: 2, team: 3, amount: 3000 }), "closed", "not for another player");
eq(await r(A, "bid", { player: 1, team: 9, amount: 3000 }), "forbidden", "not for a team that isn't there");
eq(await r(A, "unsold", { player: 1 }), "leader", "a player with a bid is not unsold");

// Pause.
eq(await r(A, "pause"), "ok", "paused");
v = await get(A);
ok(v.paused && v.lot.endsAt === null && v.lot.leftMs > 10_000 && v.lot.leftMs <= 15_000, "the clock stops with what it had left");
eq((await bid(A, tokens2["2"], 1, 3000)).r, "paused", "no bid while paused");
eq(await r(A, "bid", { player: 1, team: 2, amount: 3000 }), "paused", "not from the desk either");
eq(await r(A, "extend", { seconds: 30 }), "ok", "the clock extended while paused");
ok((await get(A)).lot.leftMs > 40_000, "by 30 seconds");
eq(await r(A, "resume"), "ok", "resumed");
v = await get(A);
ok(!v.paused && v.lot.endsAt - v.now > 40_000, "the clock runs again from where it stopped");
eq(await r(A, "extend", { seconds: 500 }), "bad", "500 seconds is too many");

// The hammer.
eq(await r(A, "sold", { player: 2 }), "closed", "the hammer names the player on the block");
eq(await r(A, "sold", { player: 1 }), "ok", "sold");
eq(await r(A, "sold", { player: 1 }), "closed", "a second hammer finds no lot");
eq((await q(`select status, team, price, retained from private.auction_players where code = $1 and id = 1`, [A]))[0], { status: "sold", team: 1, price: 2500, retained: false }, "to the leader at their bid");
eq(await count("auction_players", `code = '${A}' and status = 'sold'`), 1, "sold once");
eq((await bid(A, tokens2["2"], 1, 3000)).r, "closed", "no bid after the hammer");
v = await get(A);
eq([v.lot, v.last.k, v.last.player, v.last.team, v.last.amount], [null, "sold", 1, 1, 2500], "the last result, for the big SOLD");
eq(await r(A, "open", { player: 1 }), "bad", "a sold player can't come up again");

// Unsold, and brought back.
eq(await r(A, "open", { player: 3 }), "ok", "the next player");
eq(await r(A, "sold", { player: 3 }), "none", "no sale without a bid");
eq(await r(A, "unsold", { player: 3 }), "ok", "unsold");
eq((await get(A)).players.find((p) => p.id === 3).status, "unsold", "marked unsold");
eq(await r(A, "open", { player: 3 }), "ok", "an unsold player can come up again");
eq(await r(A, "unsold", { player: 3 }), "ok", "and go unsold again");
eq(await r(A, "back"), "ok", "every unsold player back on the list");
eq((await get(A)).players.find((p) => p.id === 3).status, "upcoming", "upcoming again");
eq(await r(A, "back"), "none", "nothing more to bring back");

// A draw.
eq(await r(A, "draw", { set: "No such set" }), "none", "a draw from an empty set");
eq(await r(A, "draw", { set: "Marquee" }), "none", "the only Marquee player is sold");
eq(await r(A, "draw"), "ok", "a draw from everyone left");
v = await get(A);
ok(v.players.find((p) => p.id === v.lot.player).status === "upcoming", "it drew an upcoming player");
const drawn = v.lot.player;
// The draw is random, and the players left have different base prices: the bids start from the drawn one's own.
const bid1 = v.players.find((p) => p.id === drawn).base;
const bid2 = bid1 + 500;

// ── Undo ──
eq(await r(A, "bid", { player: drawn, team: 2, amount: bid1 }), "ok", "bid 1");
eq(await r(A, "bid", { player: drawn, team: 3, amount: bid2 }), "ok", "bid 2");
eq(await r(A, "undo"), "ok", "undo takes the last bid back");
v = await get(A);
eq([v.lot.bid, v.lot.team, v.lot.bids], [bid1, 2, 1], "the bid before it leads again");
eq(await r(A, "bid", { player: drawn, team: 3, amount: bid2 }), "ok", "bid again");
eq(await r(A, "sold", { player: drawn }), "ok", "sold to Royals");
const before3 = (await q(`select private.auction_left($1, 3::smallint) as l`, [A]))[0].l;
eq(before3, 10000 - bid2, "Royals' purse is down");
eq(await r(A, "undo"), "ok", "undo reverses the sale");
v = await get(A);
eq([v.lot.player, v.lot.bid, v.lot.team, v.paused], [drawn, bid2, 3, true], "the lot is back on the block as it stood, paused");
eq((await q(`select private.auction_left($1, 3::smallint) as l`, [A]))[0].l, 10000, "and the money is back");
eq(v.players.find((p) => p.id === drawn).status, "upcoming", "the player is not sold");
eq(v.last.player, 1, "the last result is the one before");
eq(await r(A, "undo"), "ok", "undo: the bid");
eq(await r(A, "undo"), "ok", "undo: the first bid");
eq((await get(A)).lot.bid, null, "no bid left");
eq(await r(A, "undo"), "ok", "undo: the lot itself");
eq((await get(A)).lot, null, "nobody on the block");
eq(await r(A, "resume"), "ok", "resumed");
// The trail keeps everything.
eq(await count("auction_events", `code = '${A}' and k = 'undo'`), 5, "five undo lines in the trail");
ok((await count("auction_events", `code = '${A}' and undone`)) >= 5, "what they reversed is marked, not gone");
const hist = (await q(`select public.auction_history('live-key', $1) as r`, [A]))[0].r;
ok(hist.length === (await count("auction_events", `code = '${A}'`)) && hist.every((e, i) => i === 0 || e.id > hist[i - 1].id), "the history is every event, oldest first");
ok(hist.some((e) => e.k === "sold" && e.undone) && hist.some((e) => e.k === "undo" && e.what === "sold"), "the reversed sale and its undo are both there");
// A release takes its sale out of the undo chain: the next undo reaches the result before it.
eq(await r(A, "release", { id: 1 }), "ok", "player 1 released by hand");
eq(await r(A, "undo"), "none", "nothing left to undo: the released sale is passed over");

// ── The clock closes lots when the auction runs itself ──
eq(await r(A, "settings", { name: "Sunday Premier League", settings: settings({ autoSell: true, autoNext: "order" }) }), "ok", "the auction set to run itself");
eq(await r(A, "open", { player: 1 }), "ok", "player 1 on the block");
eq((await settle(A)).r, "none", "nothing is due yet");
eq((await bid(A, tokens2["1"], 1, 1500)).r, "ok", "a bid");
await db.exec(`update private.auctions set lot_ends_at = now() - interval '1 second' where code = '${A}'`);
eq((await bid(A, tokens2["2"], 1, 2000)).r, "closed", "a bid after the clock ran out is refused");
v = await get(A);
eq([v.lot, v.last.k, v.last.player, v.last.team, v.last.amount], [null, "sold", 1, 1, 1500], "and that late bid closed the lot: sold to the bid that stood");
eq(v.feed[0].who, "timer", "by the clock");
ok(v.nextAt > v.now && v.nextAt - v.now <= 8_000, "the next player is 8 seconds away");
eq((await settle(A)).r, "none", "not before then");
await db.exec(`update private.auctions set next_at = now() - interval '1 second' where code = '${A}'`);
eq((await settle(A)).r, "ok", "then the next player comes up by itself");
v = await get(A);
eq(v.lot.player, 2, "in list order");
await db.exec(`update private.auctions set lot_ends_at = now() - interval '1 second' where code = '${A}'`);
const two = await Promise.all([settle(A), settle(A), settle(A)]);
eq(two.filter((x) => x.r === "ok").length, 1, "three pages calling time at once close the lot once");
eq((await get(A)).players.find((p) => p.id === 2).status, "unsold", "no bid: unsold");
eq(await count("auction_events", `code = '${A}' and k = 'unsold' and player = 2 and not undone`), 1, "one unsold line");
eq(await r(A, "pause"), "ok", "paused");
eq((await get(A)).nextAt, null, "a pause stops the next player coming up");
await db.exec(`update private.auctions set next_at = now() - interval '1 second' where code = '${A}'`);
eq((await settle(A)).r, "none", "nothing happens while paused");
eq(await r(A, "settings", { name: "Sunday Premier League", settings: settings() }), "ok", "back to the desk running it");
eq(await r(A, "resume"), "ok", "resumed");

// ── The rules, case by case (lib/auction/rules.cases.json) ──
let n = 0;
for (const c of CASES.cases) {
  const code = `c${String(++n).padStart(11, "0")}`;
  await db.exec(`update private.auctions set created_at = now() - interval '3 hours'`);
  eq((await create(code, data({ teams: [team("One"), team("Two")] }), { net: NET(100 + n) })).r, "ok", `${c.name}: made`);
  const held = Object.entries(c.held).flatMap(([t, prices]) => prices.map((price) => ({ t: Number(t), price })));
  await act(code, "players_add", { players: [...held.map((_, i) => player(`Held ${i}`)), player("On the block", { base: c.base })] });
  for (let i = 0; i < held.length; i++) eq(await r(code, "retain", { id: i + 1, team: held[i].t, price: held[i].price }), "ok", `${c.name}: kept ${i + 1}`);
  const lot = held.length + 1;
  await act(code, "start");
  await act(code, "open", { player: lot });
  for (const [t, amount] of c.bids) eq(await r(code, "bid", { player: lot, team: t, amount }), "ok", `${c.name}: the bid before`);
  eq((await q(`select private.auction_bid_check($1, $2::smallint, $3::bigint) as w`, [code, c.team, c.amount]))[0].w, c.want, c.name);
  eq(await r(code, "bid", { player: lot, team: c.team, amount: c.amount }), c.want, `${c.name}: and the desk's bid answers the same`);
}

// A squad can't pass the maximum by the hammer either: the bid was refused, so no sale can follow.
// ── Finish ──
eq(await r(A, "open", { player: 4 }), "ok", "one more on the block");
eq(await r(A, "finish"), "busy", "no finish with a player on the block");
eq(await r(A, "unsold", { player: 4 }), "ok", "unsold");
eq(await r(A, "finish"), "ok", "finished");
eq((await get(A)).status, "done", "done");
eq(await r(A, "open", { player: 5 }), "closed", "no lot after the finish");
eq(await r(A, "player_add", player("Late")), "closed", "no new player");
eq((await bid(A, tokens2["1"], 5, 1000)).r, "closed", "no bid");
eq(await r(A, "again"), "ok", "opened again");
eq((await get(A)).status, "live", "live");

// ── Registration ──
const reg = async (code, d, net = NET(7), key = "live-key") => (await q(`select public.auction_register($1, $2, $3::jsonb, $4) as r`, [key, code, JSON.stringify(d), net]))[0].r;
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 7)]).toString("base64");
eq(await reg(A, { name: "Walk In" }, NET(7), "wrong"), { r: "unavailable" }, "registration needs the key");
const revR = (await get(A)).rev;
eq(await reg(A, { name: "Walk In", role: "bowl", stats: { wickets: 14, note: "Left arm" }, photo: { mime: "image/png", data: PNG } }), { r: "ok" }, "a player puts their name in");
eq((await get(A)).rev, revR, "followers see nothing new");
ok(!(await get(A)).players.some((p) => p.name === "Walk In"), "and the player is not on the public list");
const m1 = await manage(A);
eq(m1.pending.map((p) => [p.name, p.role, p.status, p.photo]), [["Walk In", "bowl", "pending", 1]], "the organiser sees them waiting");
const wid = m1.pending[0].id;
const img = async (kind, id, secret = null) => (await q(`select public.auction_image('live-key', $1, $2, $3, $4) as r`, [A, kind, id, secret]))[0].r;
eq(await img("p", wid), null, "their picture is served to nobody yet");
eq((await img("p", wid, S1)).mime, "image/png", "but the organiser");
eq(await reg(A, { name: "" }), { r: "bad" }, "no name");
eq(await reg(A, { name: "Bad Photo", photo: { mime: "image/gif", data: PNG } }), { r: "bad" }, "a picture type it doesn't take");
eq(await count("auction_players", `code = '${A}' and name = 'Bad Photo'`), 0, "and that player is not half made");
// A whole club signs up on one ground's Wi-Fi: 40 a network a day.
for (let i = 0; i < 39; i++) eq((await reg(A, { name: `Walk ${i}` })).r, "ok", `registration ${i + 2} from one network`);
eq(await reg(A, { name: "One too many" }), { r: "limit" }, "the forty-first from one network in a day");
eq((await reg(A, { name: "Other Network" }, NET(8))).r, "ok", "another network is fine");
eq(await r(A, "approve", { ids: [wid] }), "ok", "approved");
const pub = (await get(A)).players.find((p) => p.id === wid);
eq([pub.name, pub.status, pub.base, pub.photo], ["Walk In", "upcoming", 1000, 1], "now on the list at the base price");
eq((await img("p", wid)).mime, "image/png", "and their picture is public");
const others = (await manage(A)).pending.filter((p) => p.status === "pending").map((p) => p.id);
eq(await r(A, "reject", { ids: others }), "ok", "the rest turned away");
eq((await manage(A)).pending.filter((p) => p.status === "pending").length, 0, "nobody waiting");
eq(await count("auction_players", `code = '${A}' and ip_hash is not null`), 0, "a decision clears the network hash");
eq(await r(A, "settings", { name: "Sunday Premier League", settings: settings({ registration: false }) }), "ok", "registration turned off");
eq(await reg(A, { name: "Too Late" }, NET(9)), { r: "closed" }, "then nobody can register");

// ── Pictures from the desk ──
eq(await r(A, "photo", { kind: "t", id: 1, mime: "image/png", data: PNG }), "ok", "a team's logo");
eq((await get(A)).teams[0].logo, 1, "its version moves");
eq((await img("t", 1)).data, PNG, "served as stored");
eq(await r(A, "photo", { kind: "t", id: 1, mime: "image/png", data: PNG }), "ok", "replaced");
eq(await count("auction_images", `code = '${A}' and kind = 't' and id = 1`), 1, "one row, not two");
eq(await r(A, "photo", { kind: "p", id: 999, mime: "image/png", data: PNG }), "bad", "no picture for nobody");
eq(await r(A, "photo", { kind: "t", id: 1, mime: "image/png", data: "!!!" }), "bad", "not base64");
eq(await r(A, "photo_clear", { kind: "t", id: 1 }), "ok", "cleared");
eq((await get(A)).teams[0].logo, 0, "no logo");
eq(await img("t", 1), null, "and the picture itself is served to nobody, whatever address is asked");
eq((await q(`select encode(data, 'hex') as h from private.auction_images where code = $1 and kind = 't' and id = 1`, [A]))[0].h, "00".repeat(16), "its bytes are written over");
eq(await r(A, "photo", { kind: "t", id: 1, mime: "image/png", data: PNG }), "ok", "a new logo");
eq([(await get(A)).teams[0].logo, (await img("t", 1)).v], [3, 3], "gets a version no earlier picture had, so no old address serves it");
eq(await r(A, "photo", { kind: "p", id: wid, mime: "image/png", data: PNG }), "ok", "the walk-in's photo replaced");
eq(await r(A, "photo_clear", { kind: "p", id: wid }), "ok", "and taken off");
eq([(await get(A)).players.find((p) => p.id === wid).photo, await img("p", wid), await img("p", wid, S1)], [0, null, null], "a player's photo taken off is served to nobody, the organiser included");
// A registration turned away, and a player taken out: their photos are not kept.
await db.exec(`update private.auctions set settings = jsonb_set(settings, '{registration}', 'true') where code = '${A}'`);
eq(await reg(A, { name: "Turned Away", photo: { mime: "image/png", data: PNG } }, NET(11)), { r: "ok" }, "one more registration with a photo");
const away = (await manage(A)).pending.find((p) => p.name === "Turned Away").id;
eq(await r(A, "reject", { ids: [away] }), "ok", "turned away");
eq((await q(`select encode(data, 'hex') as h from private.auction_images where code = $1 and kind = 'p' and id = $2`, [A, away]))[0].h, "00".repeat(16), "the photo that came with it is written over");
eq(await reg(A, { name: "Taken Out", photo: { mime: "image/png", data: PNG } }, NET(12)), { r: "ok" }, "and another");
const out = (await manage(A)).pending.find((p) => p.name === "Taken Out").id;
eq(await r(A, "approve", { ids: [out] }), "ok", "approved");
eq(await r(A, "player_remove", { id: out }), "ok", "then taken out");
eq([await img("p", out), (await q(`select encode(data, 'hex') as h from private.auction_images where code = $1 and kind = 'p' and id = $2`, [A, out]))[0].h], [null, "00".repeat(16)], "their photo is served to nobody and written over");
await db.exec(`update private.auctions set settings = jsonb_set(settings, '{registration}', 'false') where code = '${A}'`);

// ── The account ──
const claim = async (code, user, secret, key = "live-key") => (await q(`select public.auction_claim($1, $2, $3, $4) as r`, [key, code, user, secret]))[0].r;
eq(await claim(A, RAVI, S2), { r: "other" }, "another account can't take the desk");
eq(await r(A, "pause", {}, { secret: S2 }), "forbidden", "so its secret still does nothing");
eq(await claim(A, ASHA, S2), { r: "ok" }, "the organiser's own account adds a device");
eq(await r(A, "pause", {}, { secret: S2 }), "ok", "that device runs the desk");
eq(await r(A, "resume"), "ok", "and the first still does");
eq(await claim(A, ASHA, S2), { r: "ok" }, "adding it again changes nothing");
eq((await q(`select cardinality(secret_hashes) as n from private.auctions where code = $1`, [A]))[0].n, 2, "two devices");
const mine = (await q(`select public.auction_mine('live-key', $1) as r`, [ASHA]))[0].r;
ok(mine.length >= 7 && mine.some((x) => x.code === A && x.status === "live" && x.teams === 4), "the account's own auctions");
eq((await q(`select public.auction_mine('live-key', $1) as r`, [RAVI]))[0].r, [], "nobody else's");
await throws(() => q(`select public.auction_mine('wrong', $1)`, [ASHA]), "not without the key");

// ── A tournament's auction ──
await db.exec(`create table private.tournaments (code text primary key, status text not null default 'on', user_id uuid);
insert into private.tournaments values ('t00000000001', 'on', '${ASHA}'), ('t00000000002', 'on', '${RAVI}'), ('t00000000003', 'removed', '${ASHA}'), ('t00000000004', 'on', null);`);
const forT = async (t, key = "live-key") => (await q(`select public.auction_of_tournament($1, $2) as r`, [key, t]))[0].r;
const link = (t) => r(A, "settings", { name: "Sunday Premier League", settings: settings({ registration: false, tournament: t }) });
eq(await forT("t00000000001"), null, "a tournament with no auction");
eq(await link("t00000000001"), "ok", "the auction says which tournament it is for");
eq(await forT("t00000000001"), { code: A }, "and that tournament's page finds it");
eq(await forT("t00000000002"), null, "not another tournament's");
eq(await link("t00000000002"), "ok", "an auction pointed at someone else's tournament");
eq(await forT("t00000000002"), null, "is not found from it: the accounts differ");
eq(await link("t00000000003"), "ok", "one pointed at a tournament taken down");
eq(await forT("t00000000003"), null, "is not found either");
eq(await link("t00000000004"), "ok", "nor at one kept with no account");
eq(await forT("t00000000004"), null, "no account, no match");
eq(await forT("nope"), null, "a code that isn't one");
await throws(() => forT("t00000000001", "wrong"), "not without the key");
eq(await link("t00000000001"), "ok", "pointed back at its own");
eq(await r(A, "finish"), "ok", "the auction finished");
eq(await link("t00000000002"), "bad", "a finished auction's settings can't be changed");
eq(await r(A, "link", { tournament: "t00000000004" }), "ok", "but which tournament it is for can");
eq((await get(A)).settings.tournament, "t00000000004", "as said");
eq(await r(A, "link", { tournament: "nope" }), "bad", "not to something that is no code");
eq(await r(A, "link", { tournament: null }), "ok", "or to none");
eq((await get(A)).settings.tournament, null, "none");
eq(await r(A, "link", { tournament: "t00000000001" }), "ok", "back to its own");
eq(await forT("t00000000001"), { code: A }, "found from the tournament again");
eq(await r(A, "again"), "ok", "opened again for the checks below");

// ── What the review found (4 Dec 2026) ──
// Each of these was reproduced against the file as first written, then fixed.
const fresh = async (code, over = {}, teams = [team("One"), team("Two"), team("Three")], n = 6) => {
  await db.exec(`update private.auctions set created_at = now() - interval '3 hours' where created_at > now() - interval '2 hours'`);
  eq((await create(code, data({ settings: settings(over), teams }), { net: NET(500) })).r, "ok", `${code}: made`);
  await act(code, "players_add", { players: Array.from({ length: n }, (_, i) => player(`P${i + 1}`)) });
  eq(await r(code, "start"), "ok", `${code}: started`);
};
const left = async (code, t) => Number((await q(`select private.auction_left($1, $2::smallint) as l`, [code, t]))[0].l);
const squad = async (code, t) => (await q(`select private.auction_squad($1, $2::smallint) as n`, [code, t]))[0].n;

// 1. The clock closes a lot inside a refused desk change: the rev must move, or every screen stays on a lot that is sold.
const R1 = "r00000000001";
await fresh(R1, { autoSell: true, autoNext: "order", minSquad: 1 });
eq(await r(R1, "open", { player: 1 }), "ok", "a lot in an auction that runs itself");
eq(await r(R1, "bid", { player: 1, team: 1, amount: 1000 }), "ok", "a bid");
await db.exec(`update private.auctions set lot_ends_at = now() - interval '1 second' where code = '${R1}'`);
let rev1 = (await get(R1)).rev;
eq(await act(R1, "sold", { player: 1 }), { r: "closed", rev: rev1 + 1 }, "the desk's Sold lands after the clock: refused, and the rev has moved");
v = await get(R1);
eq([v.rev, v.lot, v.last.k, v.last.player, v.last.team], [rev1 + 1, null, "sold", 1, 1], "because the clock sold the player on the way in");
await db.exec(`update private.auctions set next_at = now() - interval '1 second' where code = '${R1}'`);
rev1 = v.rev;
eq(await act(R1, "nonsense"), { r: "bad", rev: rev1 + 1 }, "an op it doesn't know still tells of the next player coming up");
eq((await get(R1)).lot.player, 2, "who is on the block now");
await db.exec(`update private.auctions set lot_ends_at = now() - interval '1 second' where code = '${R1}'`);
rev1 = (await get(R1)).rev;
eq(await act(R1, "team_edit", { id: "x" }), { r: "bad", rev: rev1 + 1 }, "a change that fails outright does too");
eq((await get(R1)).players.find((p) => p.id === 2).status, "unsold", "the clock's unsold call was kept, though the change after it was not");
eq((await act(R1, "pause")).rev, rev1 + 2, "and a change that goes through moves it once, as ever");
rev1 = (await get(R1)).rev;
eq(await act(R1, "open", { player: 2 }), { r: "ok", rev: rev1 + 1 }, "nothing owed by the clock: one step");
eq(await act(R1, "open", { player: 3 }), { r: "busy", rev: rev1 + 1 }, "and a plain refusal leaves the rev where it was");

// 2. A leading bid is money as good as spent and a place taken: no purse goes negative, no squad over its maximum.
const R2 = "r00000000002";
await fresh(R2, { minSquad: 1, maxSquad: 2 });
eq(await r(R2, "open", { player: 1 }), "ok", "a lot");
eq(await r(R2, "bid", { player: 1, team: 1, amount: 6000 }), "ok", "One leads at 6000 of 10000");
eq(await r(R2, "team_edit", { id: 1, ...team("One", { purse: 5000 }) }), "purse", "its purse can't be set under its leading bid");
eq(await r(R2, "team_edit", { id: 1, ...team("One", { purse: 6000 }) }), "ok", "but down to it");
eq(await r(R2, "team_edit", { id: 1, ...team("One", { purse: 10000 }) }), "ok", "and back");
eq(await r(R2, "settings", { name: "X", settings: settings({ minSquad: 1, maxSquad: 2, purse: 5000 }), purseAll: true }), "purse", "nor every purse at once");
eq((await get(R2)).settings.purse, 10000, "a refused settings change changes nothing");
eq(await r(R2, "retain", { id: 2, team: 1, price: 4500 }), "purse", "a kept player can't cost more than what is left after the bid");
eq(await r(R2, "retain", { id: 2, team: 1, price: 4000 }), "ok", "exactly what is left is fine");
eq(await r(R2, "retain", { id: 3, team: 1, price: 0 }), "squad", "and the lead is a place: one held and one led is a full squad of two");
eq(await r(R2, "settings", { name: "X", settings: settings({ minSquad: 1, maxSquad: 1 }) }), "squad", "the maximum can't go under a squad already held");
eq(await r(R2, "sold", { player: 1 }), "ok", "sold");
eq([await left(R2, 1), await squad(R2, 1)], [0, 2], "the purse is at nothing and the squad at its maximum, neither past it");
// As a bid, a kept player leaves enough to fill the minimum squad.
const R3 = "r00000000003";
await fresh(R3, { minSquad: 3, maxSquad: 4 });
eq(await r(R3, "retain", { id: 1, team: 1, price: 9000 }), "purse", "a kept player can't take what the squad still needs (2 more at 1000)");
eq(await r(R3, "retain", { id: 1, team: 1, price: 8000 }), "ok", "8000 leaves that");
// A lot that sat past its time is not sold the moment the clock is switched on.
eq(await r(R3, "open", { player: 2 }), "ok", "a room lot");
eq(await r(R3, "bid", { player: 2, team: 2, amount: 1000 }), "ok", "with a bid");
await db.exec(`update private.auctions set lot_ends_at = now() - interval '5 minutes' where code = '${R3}'`);
eq(await r(R3, "settings", { name: "X", settings: settings({ minSquad: 3, maxSquad: 4, autoSell: true }) }), "ok", "the clock set to close lots");
eq((await settle(R3)).r, "none", "the lot that sat past its time is not sold at once");
v = await get(R3);
ok(v.lot && v.lot.endsAt - v.now > 10_000 && v.lot.endsAt - v.now <= 15_000, "it gets a full count first");
eq(await r(R3, "settings", { name: "X", settings: settings({ minSquad: 3, maxSquad: 4 }) }), "ok", "back to the desk's hammer");

// 3. A team with a bid standing on the open lot stays; a step back passes over a bid its team can no longer make.
eq(await r(R3, "bid", { player: 2, team: 3, amount: 1500 }), "ok", "Three outbids Two");
eq(await r(R3, "team_remove", { id: 2 }), "busy", "Two can't be taken out: its bid would lead again after a step back");
eq(await r(R3, "team_edit", { id: 2, ...team("Two", { purse: 500 }) }), "ok", "Two's purse cut under its earlier bid (it does not lead)");
eq(await r(R3, "undo"), "ok", "a step back");
v = await get(R3);
eq([v.lot.bid, v.lot.team, v.lot.bids], [null, null, 0], "Two's 1000 could not stand on a purse of 500, so no bid leads");
eq(await count("auction_events", `code = '${R3}' and k = 'undo' and (data ->> 'passed')::boolean`), 1, "the trail says the earlier bid was passed over");
eq(await r(R3, "unsold", { player: 2 }), "ok", "unsold");
// A place the trail names is never used again: an old bid stays the bid of the team that made it.
eq(await r(R3, "team_remove", { id: 2 }), "ok", "Two, holding nobody and with no bid standing, is taken out");
eq(await r(R3, "team_add", team("Brand New")), "ok", "a new team");
eq((await q(`select id from private.auction_teams where code = $1 and name = 'Brand New'`, [R3]))[0].id, 4, "takes place 4, not Two's place 2");
eq(await count("auction_events", `code = '${R3}' and team = 2 and k = 'bid'`), 1, "so Two's bid in the history is still Two's");

// 4. A step back names its event: when something else is last by then, nothing is reversed.
const R4 = "r00000000004";
await fresh(R4, { minSquad: 1 });
eq(await r(R4, "open", { player: 1 }), "ok", "a lot");
eq(await r(R4, "bid", { player: 1, team: 1, amount: 1000 }), "ok", "the bid the desk saw");
const seen = (await get(R4)).feed[0].id;
eq(await r(R4, "bid", { player: 1, team: 2, amount: 1500 }), "ok", "a phone's bid lands before the desk taps Undo");
rev1 = (await get(R4)).rev;
eq(await act(R4, "undo", { expect: seen }), { r: "moved", rev: rev1 + 1 }, "the undo named the older bid: nothing is taken back, and the desk is told");
eq([(await get(R4)).lot.bid, (await get(R4)).lot.team], [1500, 2], "the phone's bid stands");
eq(await r(R4, "undo", { expect: (await get(R4)).feed[0].id }), "ok", "naming the bid that is last takes it back");
eq((await get(R4)).lot.bid, 1000, "one step");
eq(await r(R4, "sold", { player: 1 }), "ok", "player 1 sold");
eq(await r(R4, "open", { player: 2 }), "ok", "player 2 up");
eq(await r(R4, "unsold", { player: 2 }), "ok", "and unsold");
const unsoldId = (await get(R4)).last.id;
eq(await r(R4, "player_remove", { id: 2 }), "ok", "then taken off the list");
eq(await r(R4, "undo", { expect: unsoldId }), "moved", "the desk's Undo names that unsold call, which no longer stands");
v = await get(R4);
eq([v.lot, v.last.k, v.last.player, v.players.find((p) => p.id === 1).status], [null, "sold", 1, "sold"], "player 1's sale is NOT reversed in its place");
eq(await r(R4, "undo", { expect: v.last.id }), "ok", "the desk, shown the sale, can still reverse it by name");
eq((await get(R4)).lot.player, 1, "player 1 is back on the block");
eq(await r(R4, "undo", { expect: 999999 }), "moved", "a name that is nothing's reverses nothing");
eq(await r(R4, "resume"), "ok", "resumed");
eq(await r(R4, "sold", { player: 1 }), "ok", "sold again");

// 5. Keeping and releasing are for an auction that is running, and the cap still lets one be brought to its end.
eq(await r(R4, "finish"), "ok", "finished");
eq(await r(R4, "retain", { id: 3, team: 1, price: 0 }), "closed", "no player kept after the finish");
eq(await r(R4, "release", { id: 1 }), "closed", "and none released");
eq(await r(R4, "again"), "ok", "opened again");
await db.exec(`update private.auctions set writes = 40000 where code = '${R4}'`);
eq(await r(R4, "player_add", player("Late")), "limit", "at the cap nothing new is added");
eq(await r(R4, "open", { player: 3 }), "limit", "and no new lot");
eq(await r(R4, "finish"), "ok", "but the auction can be finished");

// 6. The TapTurf username linked to a player is the organiser's alone.
const R5 = "r00000000005";
await fresh(R5, { minSquad: 1 });
eq(await r(R5, "player_add", player("Linked", { username: "asha_rao" })), "ok", "a player linked to a profile");
ok(!JSON.stringify(await get(R5)).includes("asha_rao"), "what followers read does not carry the username");
eq((await manage(R5)).usernames, { 7: "asha_rao" }, "the organiser's read does");

// 7. The network hashes go by the hour, whoever comes or doesn't.
eq(await r(R5, "settings", { name: "X", settings: settings({ minSquad: 1, registration: true }) }), "ok", "registration open");
eq((await reg(R5, { name: "Hash One" }, NET(21))).r, "ok", "a registration");
await db.exec(`update private.auction_players set created_at = now() - interval '48 hours' where code = '${R5}' and ip_hash is not null`);
await db.exec(`update private.auctions set created_at = now() - interval '48 hours' where code = '${R5}'`);
await db.exec(`select private.auction_hashes_clear()`);
eq([await count("auction_players", `code = '${R5}' and ip_hash is not null`), await count("auctions", `code = '${R5}' and ip_hash is not null`)], [0, 0], "the job clears every hash that is 47 hours old, with nobody creating or registering");
eq((await reg(R5, { name: "Hash Two" }, NET(22))).r, "ok", "a fresh one");
await db.exec(`select private.auction_hashes_clear()`);
eq(await count("auction_players", `code = '${R5}' and ip_hash is not null`), 1, "is kept while it is fresh");

// 8. An auction taken down keeps no pictures.
eq(await r(R5, "photo", { kind: "p", id: 1, mime: "image/png", data: PNG }), "ok", "a photo");
eq(await r(R5, "remove"), "ok", "the auction taken down");
eq(await count("auction_images", `code = '${R5}' and encode(data, 'hex') <> '${"00".repeat(16)}'`), 0, "every picture of it is written over");

// ── Taken down ──
eq(await r("a00000000003", "remove"), "ok", "an auction taken down");
eq(await get("a00000000003"), { code: "a00000000003", name: "Sunday Premier League", status: "removed", rev: 2 }, "reads as taken down and nothing else");
eq(await r("a00000000003", "start"), "gone", "and takes no change");
eq(await r(A, "pause"), "ok", "paused for a moment");
eq(await r(A, "remove"), "ok", "the tournament's auction taken down");
eq(await forT("t00000000001"), null, "an auction taken down is no tournament's");
eq(await count("auctions", `code = '${A}' and status = 'removed' and lot_player is null`), 1, "still a row, with nobody on the block");
eq(await count("auctions", "code = 'a00000000003'"), 1, "its row is still there");

// ── Nobody reads the tables ──
for (const role of ["anon", "authenticated"]) {
  for (const t of ["auctions", "auction_teams", "auction_players", "auction_events", "auction_images"]) {
    const [{ can }] = await q(`select has_table_privilege($1, $2, 'select') or has_table_privilege($1, $2, 'insert') or has_table_privilege($1, $2, 'update') as can`, [role, `private.${t}`]);
    ok(!can, `${role} has nothing on private.${t}`);
  }
  for (const f of ["auction_view(text)", "auction_bid_put(text, smallint, bigint, text)", "auction_undo_at(text, bigint)", "auction_close(text, text)", "auction_open(text, integer, text)", "auction_hashes_clear()", "auction_image_blank(text, text, integer)", "auction_held(text, smallint)"]) {
    const [{ can }] = await q(`select has_function_privilege($1, $2, 'execute') as can`, [role, `private.${f}`]);
    ok(!can, `${role} can't call private.${f}`);
  }
  const [{ can }] = await q(`select has_function_privilege($1, 'public.auction_get(text, text)', 'execute') as can`, [role]);
  ok(can, `${role} can call the keyed read`);
}
eq((await q(`select count(*)::int as n from pg_tables where schemaname = 'private' and tablename like 'auction%' and not rowsecurity`))[0].n, 0, "row level security is on for every auction table");

console.log(`auctions.check: ${passed} checks passed`);
