// Run with: npm run test:live
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ARCHIVE_AFTER_MS,
  EMPTY_BROWSE,
  LIVE_BROWSE_FRESH_S,
  LIVE_BROWSE_LINES,
  LIVE_BROWSE_MAX_MATCHES,
  LIVE_BROWSE_MAX_TOURNAMENTS,
  LIVE_BROWSE_POLL_MS,
  LIVE_BROWSE_STALE_S,
  LIVE_BROWSE_URL,
  LIVE_PAGE,
  TOURNAMENT_SORTS,
  TOURNAMENT_TIMES_MAX,
  browseEmpty,
  canSortTournaments,
  readBrowse,
  sortTournaments,
  toBrowse,
  toTimes,
  tournamentArchived,
  tournamentCard,
  withTimes,
} from "./browse";
import { GO_LIVE_PUBLIC_NOTE, LISTED_BY_DEFAULT, VISIBILITY_COPY, readListed, visibilityLine } from "./visibility";
import { linkLine, linkTitle, linkWhen, sportWord } from "../matches/links";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const NOW = Date.UTC(2026, 10, 30, 12, 0, 0);
const iso = (minsAgo: number) => new Date(NOW - minsAgo * 60_000).toISOString();
const L = (n: number) => `l${String(n).padStart(11, "0")}`;
const C = (n: number) => `t${String(n).padStart(11, "0")}`;

const row = (n: number, o: Record<string, unknown> = {}) => ({ code: L(n), tool: "cricket", status: "live", updated_at: iso(2), sport: null, team_a: "Titans", team_b: "Royals", title: "", tournament: null, tournament_name: null, ...o });
const tour = (n: number, o: Record<string, unknown> = {}) => ({
  code: C(n),
  name: "Sunday Box League",
  format: "league",
  legs: 1,
  matches: 0,
  playoffs: "final",
  started: "2026-11-16",
  starts: null,
  venue: { name: "Kings Turf Arena", area: "Baner, Pune" },
  played: 4,
  total: 7,
  live: [{ code: L(9), home: "Titans", away: "Kings" }],
  next: { stage: "league", slot: null, n: 5, home: "Strikers", away: "Kings", day: "2026-12-05", time: "19:30" },
  ...o,
});

test("the database's answer is read back row by row, and nothing but an answer is one", () => {
  for (const bad of [null, undefined, "", [], { r: "unavailable" }, { live: [] }, { r: "bad" }]) assert.equal(toBrowse(bad), null);
  assert.deepEqual(toBrowse({ r: "ok" }), EMPTY_BROWSE, "an answer with nothing in it is three empty lists");
  const b = toBrowse({
    r: "ok",
    live: [row(1), row(2, { tool: "board", sport: "football", team_a: "Red FC", team_b: "Blue FC", tournament: C(1), tournament_name: "Winter Cup" }), { code: "NOPE" }, row(3, { status: "done" }), "junk"],
    results: [row(4, { status: "done", updated_at: iso(600) }), row(5), row(6, { status: "stopped" })],
    tournaments: [tour(1), tour(1), { code: C(2) }, tour(3, { venue: null, live: [] }), tour(4, { venue: { name: "  " } })],
  })!;
  assert.deepEqual(b.live.map((m) => m.code), [L(1), L(2)], "a row that is no scorecard is left out, and a finished one is never under live");
  assert.deepEqual(b.results.map((m) => m.code), [L(4)], "nor a live one under results");
  assert.deepEqual([b.live[1].tool, b.live[1].sport, b.live[1].tournament], ["board", "football", { code: C(1), name: "Winter Cup" }]);
  assert.equal(b.live[0].line, null, "no score line yet: the server works that out");
  assert.deepEqual(b.tournaments.map((t) => t.code), [C(1), C(3), C(4)], "each tournament once, and one that is not a tournament left out");
  assert.deepEqual(b.tournaments.map((t) => t.venue), [{ name: "Kings Turf Arena", area: "Baner, Pune" }, null, null], "a venue is its name and area, or nothing");
  // Nothing of an account can come through: only these keys exist on a row.
  assert.deepEqual(Object.keys(b.live[0]).sort(), ["code", "line", "sport", "startedAt", "status", "teamA", "teamB", "title", "tool", "tournament", "updatedAt"]);
  // The caps are the migration's.
  const many = toBrowse({ r: "ok", live: Array.from({ length: 40 }, (_, i) => row(100 + i)), results: [], tournaments: Array.from({ length: 40 }, (_, i) => tour(100 + i)) })!;
  assert.deepEqual([many.live.length, many.tournaments.length], [LIVE_BROWSE_MAX_MATCHES, LIVE_BROWSE_MAX_TOURNAMENTS]);
  assert.deepEqual([LIVE_BROWSE_MAX_MATCHES, LIVE_BROWSE_MAX_TOURNAMENTS], [24, 30]);
  const sql = read("supabase/migrations/20261203_live_page.sql");
  assert.equal(sql.split("limit 24) x), '[]'::jsonb)").length - 1, 2, "24 scorecards of each kind in the migration");
  assert.match(sql, /order by \(jsonb_array_length\(h\.live\) > 0\) desc, h\.updated_at desc, h\.code\n\s+limit 30\n/, "and 30 tournaments");
});

test("the route's answer is checked again in the browser, with the server's clock", () => {
  const server = toBrowse({ r: "ok", live: [row(1)], results: [row(4, { status: "done" })], tournaments: [tour(1)] })!;
  const sent = { ...server, live: server.live.map((m) => ({ ...m, line: "Titans 45/2 (4.3 ov)" })), at: NOW };
  const back = readBrowse(JSON.parse(JSON.stringify(sent)))!;
  assert.deepEqual(back, sent, "what the server sends is what the page reads");
  for (const bad of [null, {}, { ...sent, at: "now" }, { ...sent, live: null }, { ...sent, tournaments: "x" }]) assert.equal(readBrowse(bad), null);
  assert.equal(browseEmpty(back), false);
  assert.equal(browseEmpty({ live: [], results: [], tournaments: [] }), true);
});

test("a card says what the scorecard's own page and the Me tab say", () => {
  const b = toBrowse({ r: "ok", live: [row(1)], results: [row(2, { status: "done", updated_at: iso(60 * 26), tool: "board", sport: "football", team_a: "Red FC", team_b: "Blue FC" })], tournaments: [tour(1)] })!;
  const m = { ...b.live[0], line: "Titans 45/2 (4.3 ov)" };
  assert.deepEqual([sportWord(m), linkTitle(m), linkLine(m, NOW), linkWhen(m, NOW)], ["Cricket", "Titans vs Royals", "Titans 45/2 (4.3 ov)", "Updated 2 min ago"]);
  const r = { ...b.results[0], line: "Red FC 2-1 Blue FC, full time" };
  assert.deepEqual([sportWord(r), linkTitle(r), linkLine(r, NOW)], ["Football", "Red FC vs Blue FC", "Red FC 2-1 Blue FC, full time"]);
  assert.match(linkWhen(r, NOW), /^(Sun 29 Nov|Yesterday)/, "a result says the India day it ended");
  const c = tournamentCard(b.tournaments[0], NOW);
  assert.deepEqual(
    { name: c.name, venue: c.venue, live: c.live.map((l) => [l.href, l.sides]), facts: c.facts, next: c.next, href: c.href, link: c.link },
    { name: "Sunday Box League", venue: "Kings Turf Arena, Baner, Pune", live: [[`/live/${L(9)}`, "Titans v Kings"]], facts: ["League + final", "Started 16 Nov", "4 of 7 matches played"], next: null, href: `/tournament/${C(1)}`, link: "Points table and fixtures" },
    "a tournament's card is its turf page's card, with where it is played",
  );
  assert.equal(tournamentCard({ ...b.tournaments[0], venue: { name: "Kings Turf Arena", area: null } }, NOW).venue, "Kings Turf Arena");
  assert.equal(tournamentCard({ ...b.tournaments[0], venue: null, live: [] }, NOW).next, "Next: Match 5 · Strikers v Kings · Sat 5 Dec, 7:30 pm");
});

test("a tournament's card says when it was set up and last changed, once the list says so", () => {
  // The site owner, 10 Dec 2026: "Can we add datetime to tournaments as well please?", and, asked which: "Created and updated times".
  const b = toBrowse({ r: "ok", tournaments: [tour(1), tour(2, { live: [] }), tour(3, { live: [], starts: "2026-12-12", played: 0 })] })!;
  assert.deepEqual(b.tournaments.map((t) => [t.created, t.updated]), [[null, null], [null, null], [null, null]], "public.live_browse says no times of its own");
  assert.equal(tournamentCard(b.tournaments[0], NOW).dates, null, "so before the times read there is no line");
  assert.deepEqual(tournamentCard(b.tournaments[0], NOW).facts, ["League + final", "Started 16 Nov", "4 of 7 matches played"], "and the card is as it was");

  // public.tournament_times' answer, read back without trusting it.
  for (const bad of [null, undefined, "", [], { r: "unavailable" }, { r: "ok" }, { r: "ok", times: [] }, { times: {} }]) assert.equal(toTimes(bad), null);
  const created = Date.UTC(2026, 10, 16, 8, 0);
  const updated = NOW - 3 * 3_600_000 - 1_000;
  const times = toTimes({ r: "ok", times: { [C(1)]: { created, updated }, [C(2)]: { created: "x", updated: -1 }, [C(3)]: { created: Date.UTC(2025, 11, 1, 6, 0), updated: Date.UTC(2026, 10, 29, 15, 40) }, [C(9)]: "junk" } })!;
  assert.deepEqual(times, { [C(1)]: { created, updated }, [C(3)]: { created: Date.UTC(2025, 11, 1, 6, 0), updated: Date.UTC(2026, 10, 29, 15, 40) } }, "a row that is not two times is left out");
  assert.deepEqual(toTimes({ r: "ok", times: {} }), {});
  const list = withTimes(b.tournaments, times);
  assert.deepEqual(list.map((t) => [t.created, t.updated]), [[created, updated], [null, null], [Date.UTC(2025, 11, 1, 6, 0), Date.UTC(2026, 10, 29, 15, 40)]], "each tournament gets its own, and one the answer does not name gets none");
  assert.deepEqual(b.tournaments.map((t) => t.created), [null, null, null], "the list it was given is not changed");
  assert.deepEqual(withTimes(b.tournaments, null).map((t) => t.created), [null, null, null], "a read that failed: the list as it came");
  assert.equal(withTimes(b.tournaments, { ["__proto__"]: { created: 1, updated: 1 } } as never)[0].created, null);

  // The words are the Auctions page's own, in India's day and clock.
  const c = tournamentCard(list[0], NOW);
  assert.equal(c.dates, "Created Mon 16 Nov · Updated today, 2:29 pm");
  assert.deepEqual(c.facts, ["League + final", "4 of 7 matches played"], "the card no longer says the same day twice");
  assert.equal(tournamentCard(list[1], NOW).dates, null);
  const soon = tournamentCard(list[2], NOW);
  assert.equal(soon.dates, "Created Mon 1 Dec 2025 · Updated yesterday, 9:10 pm", "another year is said");
  assert.deepEqual(soon.facts, ["League + final", "Starts Sat 12 Dec", "7 matches"], "one still to start keeps its start day: it is another day");
  assert.equal(tournamentCard({ ...list[0], updated: null }, NOW).dates, "Created Mon 16 Nov", "what is known of it");

  // The route sends them and the page reads them back.
  const sent = { live: [], results: [], tournaments: list, at: NOW };
  assert.deepEqual(readBrowse(JSON.parse(JSON.stringify(sent)))!.tournaments, list);
  assert.deepEqual(readBrowse({ ...sent, tournaments: [{ ...list[0], created: "soon", updated: 1.5 }] })!.tournaments.map((t) => [t.created, t.updated]), [[null, null]], "anything but a whole number of milliseconds is no time");

  // The server asks once per shared copy, for the listed codes only, and never fails the list over it.
  const server = read("lib/live/browse.server.ts");
  assert.match(server, /rpc\("tournament_times", \{ p_key: key, p_codes: list\.slice\(0, TOURNAMENT_TIMES_MAX\)\.map\(\(t\) => t\.code\) \}\)/);
  assert.match(server, /if \(missingFn\(error\.code\)\) timesOffUntil = Date\.now\(\) \+ 60_000;\n      return list;/, "before the migration: asked again only after a minute, and the list stands");
  assert.match(server, /return \{ \.\.\.list, tournaments: await timed\(key, list\.tournaments\), at: Date\.now\(\) \};/, "inside the half-minute copy, so no page view costs a read");
  assert.equal(TOURNAMENT_TIMES_MAX, 40);
  const sql = read("supabase/migrations/20270105_tournament_times.sql");
  assert.match(sql, /where t\.code = any \(coalesce\(p_codes\[1:40\], '\{\}'::text\[\]\)\)/, "the migration's own cap");
  assert.ok(LIVE_BROWSE_MAX_TOURNAMENTS <= TOURNAMENT_TIMES_MAX, "every listed tournament fits in one call");
});

test("the tournaments can be put newest first or last updated first", () => {
  const t = (n: number, created: number | null, updated: number | null, live = false) => ({ ...toBrowse({ r: "ok", tournaments: [tour(n, live ? {} : { live: [] })] })!.tournaments[0], created, updated });
  const list = [t(1, 300, 900, true), t(2, 500, 800), t(3, 100, 700), t(4, 400, 700)];
  assert.deepEqual([...TOURNAMENT_SORTS], ["updated", "new"], "it opens in the list's own order");
  assert.deepEqual([LIVE_PAGE.sortLabel, LIVE_PAGE.sorts.updated, LIVE_PAGE.sorts.new], ["Sort", "Last updated", "Newest"], "the Auctions page's words");
  assert.equal(canSortTournaments(list), true);
  assert.deepEqual(sortTournaments(list, "updated").map((x) => x.code), [C(1), C(2), C(3), C(4)], "one with a match on now first, then the one changed last, then by code");
  assert.deepEqual(sortTournaments([list[3], list[2], list[1], list[0]], "updated").map((x) => x.code), [C(1), C(2), C(3), C(4)], "whatever order it came in");
  assert.deepEqual(sortTournaments(list, "new").map((x) => x.code), [C(2), C(4), C(1), C(3)], "the one set up last first, a match on now or not");
  assert.deepEqual(list.map((x) => x.code), [C(1), C(2), C(3), C(4)], "the list it was given is not changed");
  // Without times there is nothing to sort by: no buttons, and the list stays as it came.
  const bare = [t(3, null, null), t(1, null, null), t(2, 5, 5)];
  assert.equal(canSortTournaments(bare), false);
  assert.deepEqual(sortTournaments(bare, "new").map((x) => x.code), [C(3), C(1), C(2)]);
  assert.equal(canSortTournaments([list[0]]), false, "nor with one tournament");
  assert.equal(canSortTournaments([]), false);
  // The page: the buttons only when there is something to sort, each a real button a thumb can hit, and the line on the card.
  const page = read("components/live/LiveBrowse.tsx");
  // The sort buttons go with the list above the fold (Archived has its own order, the same one).
  assert.match(page, /\{canSortTournaments\(shown\) && \(/);
  assert.match(page, /aria-pressed=\{sort === k\}[\s\S]{0,200}min-h-\[44px\]/);
  assert.match(page, /useState<TournamentSort>\("updated"\)/);
  assert.match(page, /\{c\.dates && \(\s*<p data-live-dates=""/);
});

test("one shared copy: the timers keep the page from costing a read per view", () => {
  assert.equal(LIVE_BROWSE_URL, "/api/live/browse");
  assert.deepEqual([LIVE_BROWSE_FRESH_S, LIVE_BROWSE_STALE_S, LIVE_BROWSE_POLL_MS, LIVE_BROWSE_LINES], [30, 60, 60_000, 12]);
  assert.ok(LIVE_BROWSE_POLL_MS >= LIVE_BROWSE_FRESH_S * 1000, "a page never asks faster than the copy is kept");
  const route = read("app/api/live/browse/route.ts");
  assert.match(route, /"Cache-Control": `public, max-age=0, s-maxage=\$\{LIVE_BROWSE_FRESH_S\}, stale-while-revalidate=\$\{LIVE_BROWSE_STALE_S\}`/);
  assert.match(route, /"X-Robots-Tag": "noindex"/);
  assert.match(route, /status: 503, headers: \{ "Cache-Control": "no-store"/, "a failed read is never kept as nothing on");
  const server = read("lib/live/browse.server.ts");
  assert.match(server, /\["live-browse-v1"\],\n\s+\{ revalidate: LIVE_BROWSE_FRESH_S \}/);
  assert.match(server, /rpc\("live_browse", \{ p_key: key \}\)/);
  assert.match(server, /list\.slice\(0, LIVE_BROWSE_LINES\)\.map\(\(l\) => lineAt\(l\.code, l\.updatedAt\)\.catch\(\(\) => null\)\)/, "score lines for the first few, from the read followers share");
  assert.match(server, /if \(missingFn\(error\.code\)\) \{\n\s+offUntil = Date\.now\(\) \+ 60_000;/, "a database from before the file is asked again only after a minute");
  // The page: read in the browser, once on open and then each minute while on screen; never on the server.
  const ui = read("components/live/LiveBrowse.tsx");
  assert.match(ui, /if \(document\.visibilityState === "hidden"\) return;/);
  assert.match(ui, /setInterval\(\(\) => void load\(\), LIVE_BROWSE_POLL_MS\)/);
  assert.equal(ui.split("fetch(").length - 1, 1, "one read");
  assert.doesNotMatch(ui, /prefetch=\{true\}|prefetch\b(?!=\{false\})/, "no card is fetched ahead");
  const page = read("app/live/page.tsx");
  assert.doesNotMatch(page, /liveBrowse\(|browse\.server|createReadOnlyClient|revalidate/, "the page itself reads nothing: no database read at build or per view");
});

test("the page is in search, as the site owner said, and says nothing it should not", () => {
  const page = read("app/live/page.tsx");
  assert.match(page, /robots: ROBOTS_INDEX,/);
  assert.doesNotMatch(page, /index: false/);
  assert.match(page, /alternates: \{ canonical: W\.path \}/);
  assert.match(page, /url: `\$\{SITE_URL\}\$\{W\.path\}`,/, "its share card names the page");
  assert.match(read("app/sitemap.ts"), /url: `\$\{BASE\}\/live`,\n\s+changeFrequency: "hourly",/, "in the sitemap");
  // A score's own page and a tournament's stay out of search.
  assert.match(read("app/live/[code]/page.tsx"), /index: false/);
  // A tournament's page takes its head from lib/tournament/page.ts since 24 Dec 2026 (shared with /video/tournament/<code>).
  assert.match(read("app/tournament/[code]/page.tsx"), /tournamentPageMetadata\(/);
  assert.match(read("lib/tournament/page.ts"), /const ROBOTS = \{ index: false, follow: true \};/);
  assert.equal(LIVE_PAGE.path, "/live");
  // Any sport, not only cricket: the page says so, and a scoreboard's match is listed as a cricket match is.
  assert.match(LIVE_PAGE.intro, /^Cricket, football, badminton, pickleball, any sport: /);
  assert.equal(LIVE_PAGE.startBoard.href, "/tools/live-scoreboard");
  assert.doesNotMatch(read("supabase/migrations/20261203_live_page.sql").slice(read("supabase/migrations/20261203_live_page.sql").indexOf("create or replace function public.live_browse")), /tool = 'cricket'|kind' (<>|!=) 'board'/, "the list leaves no sport out");
  const words = JSON.stringify({ ...LIVE_PAGE, at: null, partOf: null }) + LIVE_PAGE.partOf("Winter Cup") + JSON.stringify(VISIBILITY_COPY);
  assert.doesNotMatch(words, /\bbook|hurry|only \d|[—–]/i, "never book, no hurry, no dashes");
  // Where people find it.
  assert.match(read("components/layout/HeaderMenu.tsx"), /\{ href: "\/live", label: "Live scores", icon: Radio \}/);
  assert.match(read("components/layout/Footer.tsx"), /<Link href="\/live" className="hover:text-white transition-colors">\s+Live Scores\s+<\/Link>/);
  assert.match(read("app/tools/page.tsx"), /show on TapTurf&rsquo;s Live page unless you make them private\./);
});

test("public unless the host says private, and the words say what each means", () => {
  assert.equal(LISTED_BY_DEFAULT, true);
  assert.deepEqual([readListed(true), readListed(false), readListed(undefined), readListed("true"), readListed(1), readListed(null)], [true, false, undefined, undefined, undefined, undefined]);
  for (const kind of ["match", "tournament", "session"] as const) {
    assert.match(visibilityLine(kind, true), /Anyone can find this .* on TapTurf's Live page/);
    assert.match(visibilityLine(kind, false), /Only people you send the link to can see this/);
    assert.equal(visibilityLine(kind, undefined), visibilityLine(kind, true), "started before the Live page and never chosen: public, as the site owner decided");
  }
  assert.match(visibilityLine("tournament", false), /not on its turf's page/, "a private tournament is off its turf's page too");
  assert.match(visibilityLine("tournament", true), /shows on that turf's page too/);
});

test("every place that starts something offers the choice, public first", () => {
  // A tournament: the create form and Manage, Settings.
  const create = read("components/tournament/TournamentCreate.tsx");
  assert.match(create, /const \[listed, setListed\] = useState<boolean>\(LISTED_BY_DEFAULT\);/);
  assert.match(create, /<VisibilityChoice kind="tournament" value=\{listed\} onChange=\{setListed\} disabled=\{busy\} \/>/);
  // Sent with the settings on create: the form's settings are worked out in one place, which carries the choice.
  assert.match(create, /\(\) => draftSettings\(\{ name: "", kind, legs, .*, listed, awards(, cricket)? \}\),/);
  assert.match(read("lib/tournament/draft.ts"), /\.\.\.\(typeof d\.listed === "boolean" \? \{ listed: d\.listed \} : \{\}\),/, "sent with the settings on create");
  const sheets = read("components/tournament/OrganiserSheets.tsx");
  assert.match(sheets, /const \[listed, setListed\] = useState<boolean \| undefined>\(t\.settings\.listed\);/);
  assert.match(sheets, /\.\.\.\(listed === undefined \? \{\} : \{ listed \}\) \};/, "a tournament that never chose is left as it is by a save that does not choose");
  // A live scorecard: before the link is on, and after.
  const share = read("components/tools/scorer/ShareSheet.tsx");
  assert.match(share, /const \[pick, setPick\] = useState<boolean>\(info\.link\?\.listed \?\? LISTED_BY_DEFAULT\);/);
  assert.equal(share.split("live.onStart(pick)").length - 1, 2, "both ways to turn a link on carry the pick");
  assert.match(share, /<VisibilityChoice kind="match" value=\{info\.link\?\.listed\} onChange=\{\(v\) => void changeListed\(v\)\}/);
  for (const tool of ["components/tools/LiveScorer.tsx", "components/tools/LiveScoreboard.tsx"]) {
    const src = read(tool);
    assert.match(src, /if \(listed !== undefined\) keepPick\(id, listed\);\n\s+loginForLink\(id\);/, `${tool}: the pick waits across the sign-in`);
    assert.match(src, /const fault = await live\.start\(id, listed \?\? takePick\(id\)\);/, `${tool}: and is used on the way back`);
    assert.match(src, /onListed: async \(listed\) => \{\n\s+const r = await live\.setListed\(id, listed\);/);
  }
  // The Tournament Manager's Go live: public, and its card says so and where to change it.
  const go = read("components/tournament/GoLive.tsx");
  assert.match(go, /createTournament\(\{ secret, \.\.\.body\.ok, settings: \{ \.\.\.body\.ok\.settings, listed: LISTED_BY_DEFAULT \} \}\);/);
  assert.match(go, /\{GO_LIVE_PUBLIC_NOTE\}/);
  assert.match(GO_LIVE_PUBLIC_NOTE, /public on TapTurf's Live page\. To keep it to people with the link, pick Private under Manage, Settings/);
  // A turf session.
  const hub = read("components/tools/session/SessionHub.tsx");
  assert.match(hub, /<VisibilityChoice kind="session" value=\{session\.live\.listed \?\? LISTED_BY_DEFAULT\} onChange=\{live\.onListed\}/);
  assert.match(hub, /<VisibilityChoice kind="session" value=\{session\.live\.listed\} onChange=\{live\.onListed\}/);
  assert.match(read("lib/turfSession/sync.ts"), /starts: s\.day, ends: s\.day, listed: s\.live\.listed !== false \}/);
});

test("the server records a scorecard's choice for its secret holder, and the route says it back only once recorded", () => {
  const route = read("app/api/live/[code]/route.ts");
  assert.match(route, /if \(body\.listed !== undefined && \(await setLiveListed\(code, body\.secret, body\.listed\)\) === "ok"\) return reply\("ok", \{ rev: rev \?\? body\.rev, listed: body\.listed \}\);/);
  const patch = route.slice(route.indexOf("export async function PATCH"));
  const order = ["if (!verifyLiveCode(code, key)) return reply(\"gone\");", "if (!limits.stop(liveIpHash(req, key))) return reply(\"slow\");", "readLiveBody(req, STOP_MAX_BYTES)", "parseListedBody(read.body)", "setLiveListed(code, body.secret, body.listed)"].map((x) => patch.indexOf(x));
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), "a made-up code, a flood and a bad body are turned away before the database is asked");
  assert.doesNotMatch(patch, /liveSigner|gateLiveWrite/, "the secret alone, as a stop: a link whose login lapsed can still be made private");
  const server = read("lib/live/server.ts");
  assert.match(server, /rpc\("live_match_listed_set", \{ p_key: key, p_code: code, p_secret: secret, p_listed: listed \}\)/);
  assert.match(server, /return typeof listed === "boolean" \? \{ secret, match, rev, listed \} : \{ secret, match, rev \};/, "a write without a real choice carries none");
});

test("the privacy page says what is listed, the default, and how to make it private", () => {
  const page = read("app/privacy/page.tsx").replace(/\s+/g, " ");
  assert.match(page, /From 1 December 2026 a live link is public unless you choose Private: it is listed on TapTurf&rsquo;s Live page \(tapturf\.in\/live\) for anyone to find, with the two sides, the sport, the score and the tournament it is part of, never with your name\./);
  // Started before the Live page: listed too (the site owner's yes), said with the notice each host was sent, and TapTurf's take-off.
  assert.match(page, /This also applies to a link turned on before then, when this page said links were listed nowhere on TapTurf: if yours is one that is listed, we sent you a notice in the app\./);
  assert.match(page, /TapTurf may take a match off the Live page; it still opens by its link\./);
  assert.match(page, /TapTurf may take a tournament off the Live page and its turf&rsquo;s page; it still opens by its link\./);
  assert.doesNotMatch(page, /is not listed unless you choose Public|is not on the Live page unless you choose Public/);
  assert.match(read("supabase/migrations/20261207_live_public_notice.sql"), /insert into public\.notifications/, "the notice the page speaks of is a file in the repo");
  assert.match(page, /From 1 December 2026 a tournament you start is public unless you choose Private: it is also listed on TapTurf&rsquo;s Live page/);
  assert.match(page, /with its name, venue, format, progress, when it was set up and last changed, and its matches being scored live, never who organises it\./);
  assert.match(page, /it is on neither that page nor its turf&rsquo;s page: only people you send the link to can open it\. This also applies to a tournament started before then: if yours is one that is listed, we sent you a notice in the app\./);
  assert.match(page, /whether you picked Public or Private for a live link, when turning it on sends you to sign in first\./);
  assert.match(read("lib/policy.ts"), /export const PRIVACY_UPDATED = "2026-12-22";/);
});

test("a tournament with no match on and no change for 3 days goes to Archived at the bottom (22 Dec 2026)", () => {
  const now = Date.parse("2026-12-22T12:00:00+05:30");
  const day = 24 * 60 * 60 * 1000;
  const t = (o: { live?: number; created?: number | null; updated?: number | null }) => ({ live: Array.from({ length: o.live ?? 0 }, (_, i) => ({ code: `l${String(i).padStart(11, "0")}`, home: null, away: null })), created: o.created ?? null, updated: o.updated ?? null });
  assert.equal(ARCHIVE_AFTER_MS, 3 * day);
  assert.equal(tournamentArchived(t({ updated: now - 3 * day - 1 }), now), true);
  assert.equal(tournamentArchived(t({ updated: now - 3 * day }), now), false, "exactly 3 days is not yet");
  assert.equal(tournamentArchived(t({ updated: now - day, created: now - 30 * day }), now), false, "the last change counts, not the start");
  assert.equal(tournamentArchived(t({ created: now - 4 * day }), now), true, "never changed: its start counts");
  assert.equal(tournamentArchived(t({ live: 1, updated: now - 10 * day }), now), false, "a match on now is never archived");
  assert.equal(tournamentArchived(t({}), now), false, "no times: never archived");
  assert.equal(tournamentArchived(t({ updated: now - 10 * day }), 0), false);
  assert.equal(LIVE_PAGE.archived, "Archived");
  assert.equal(LIVE_PAGE.archivedSub, "Tournaments with no update in the last 3 days");
  const page = read("components/live/LiveBrowse.tsx");
  assert.match(page, /tournaments\.filter\(\(t\) => !tournamentArchived\(t, now\)\)/);
  assert.match(page, /<details data-live-archived=""/, "a fold, closed until opened");
});
