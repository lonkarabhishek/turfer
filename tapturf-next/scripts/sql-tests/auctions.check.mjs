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
// tables directly. Never touches a real database.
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
`);

const sql = fs.readFileSync(FILE, "utf8");
assert.doesNotMatch(sql, /drop|delete|truncate/i, "none of the destructive words, not even inside another word");
assert.doesNotMatch(sql, /\\/, "no backslash anywhere (the apply tool mangles them)");
assert.doesNotMatch(sql, /[—–]/, "no em or en dashes");
assert.doesNotMatch(sql, /create or replace function (public|private)\.(?!auction_)/i, "only auction functions are made");
assert.doesNotMatch(sql, /cron\./i, "no job is added or touched");
passed += 5;
const fns = async () => q(`select p.oid::regprocedure::text as f, md5(p.prosrc) as h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname !~ '^auction_' order by 1`);
const before = await fns();
await db.exec(sql);
await db.exec(sql); // safe to run again
eq(await fns(), before, "every function from before is as it was");
eq((await q(`select count(*)::int as n from pg_proc where proname = 'auction_act'`))[0].n, 1, "no overload after running it twice");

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

// ── Undo ──
eq(await r(A, "bid", { player: drawn, team: 2, amount: 1000 }), "ok", "bid 1");
eq(await r(A, "bid", { player: drawn, team: 3, amount: 1500 }), "ok", "bid 2");
eq(await r(A, "undo"), "ok", "undo takes the last bid back");
v = await get(A);
eq([v.lot.bid, v.lot.team, v.lot.bids], [1000, 2, 1], "the bid before it leads again");
eq(await r(A, "bid", { player: drawn, team: 3, amount: 1500 }), "ok", "bid again");
eq(await r(A, "sold", { player: drawn }), "ok", "sold to Royals");
const before3 = (await q(`select private.auction_left($1, 3::smallint) as l`, [A]))[0].l;
eq(before3, 8500, "Royals' purse is down");
eq(await r(A, "undo"), "ok", "undo reverses the sale");
v = await get(A);
eq([v.lot.player, v.lot.bid, v.lot.team, v.paused], [drawn, 1500, 3, true], "the lot is back on the block as it stood, paused");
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
for (let i = 0; i < 4; i++) eq((await reg(A, { name: `Walk ${i}` })).r, "ok", `registration ${i + 2} from one network`);
eq(await reg(A, { name: "One too many" }), { r: "limit" }, "the sixth from one network in a day");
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
  for (const f of ["auction_view(text)", "auction_bid_put(text, smallint, bigint, text)", "auction_undo(text)", "auction_close(text, text)", "auction_open(text, integer, text)"]) {
    const [{ can }] = await q(`select has_function_privilege($1, $2, 'execute') as can`, [role, `private.${f}`]);
    ok(!can, `${role} can't call private.${f}`);
  }
  const [{ can }] = await q(`select has_function_privilege($1, 'public.auction_get(text, text)', 'execute') as can`, [role]);
  ok(can, `${role} can call the keyed read`);
}
eq((await q(`select count(*)::int as n from pg_tables where schemaname = 'private' and tablename like 'auction%' and not rowsecurity`))[0].n, 0, "row level security is on for every auction table");

console.log(`auctions.check: ${passed} checks passed`);
