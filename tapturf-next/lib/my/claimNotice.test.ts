import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SLOT_PUSH, AUCTION_ALERTS, AUCTION_NOW_LISTED, BOOKING_TO_OWNER, BOOKING_TO_PLAYER, CLAIM_APPROVED, CLAIM_REJECTED, CORPORATE_REQUEST_NEW, KIND_LINE_MAX, LISTING_REQUEST_NEW, LIVE_NOW_PUBLIC, STATS_ADDED, TAG_PLAYED_ASK, TOURNAMENT_HELPER_ADDED, TOURNAMENT_HOST_SHOWN, TOURNAMENT_NOTE, TOURNAMENT_ON_TURF_PAGE, USERNAME_ASSIGNED, USERNAME_PUBLIC, claimDecisionNotice, kindLine, notificationLink } from "./claimNotice";
import { BOOKINGS_LINE, claimCopyProblem } from "../turfPage/claimPrompts";

test("approved: their turf is on myTapturf now", () => {
  const n = claimDecisionNotice("active", "Green Box Arena");
  assert.ok(n);
  assert.equal(n.type, CLAIM_APPROVED);
  assert.equal(n.title, "Your turf is on myTapturf now");
  assert.match(n.message, /TapTurf confirmed that you run Green Box Arena\./);
  assert.equal(claimCopyProblem(`${n.title} ${n.message}`), null);
});

test("rejected: could not confirm, the site owner's line for players, and the admin's kind line", () => {
  const n = claimDecisionNotice("rejected", "Green Box Arena");
  assert.ok(n);
  assert.equal(n.type, CLAIM_REJECTED);
  assert.equal(n.message, `TapTurf could not confirm that you run Green Box Arena. Want to play there? ${BOOKINGS_LINE}`);
  const k = claimDecisionNotice("rejected", "Green Box Arena", "  If you run it,\n send us the turf's number.  ");
  assert.ok(k);
  assert.equal(k.message, `TapTurf could not confirm that you run Green Box Arena. If you run it, send us the turf's number. Want to play there? ${BOOKINGS_LINE}`);
  for (const x of [n, k]) assert.equal(claimCopyProblem(`${x.title} ${x.message}`), null);
});

test("rejected on a turf with no number, or a members' club: no booking line (its page shows none)", () => {
  const none = claimDecisionNotice("rejected", "Green Box Arena", null, { hasNumber: false, membersOnly: false });
  assert.ok(none);
  assert.equal(none.message, "TapTurf could not confirm that you run Green Box Arena.");
  assert.doesNotMatch(`${none.title} ${none.message}`, /\b(call|book|booking|bookings|reserve)\b/i);
  const club = claimDecisionNotice("rejected", "Green Box Arena", null, { hasNumber: true, membersOnly: true });
  assert.equal(club?.message, "TapTurf could not confirm that you run Green Box Arena.");
  const listed = claimDecisionNotice("rejected", "Green Box Arena", null, { hasNumber: true, membersOnly: false });
  assert.equal(listed?.message, `TapTurf could not confirm that you run Green Box Arena. Want to play there? ${BOOKINGS_LINE}`);
  assert.equal(claimDecisionNotice("active", "Green Box Arena", null, { hasNumber: false, membersOnly: false })?.message, claimDecisionNotice("active", "Green Box Arena")?.message, "approval reads the same");
});

test("no message for a revoke or a restore; and nothing but plain words fits", () => {
  assert.equal(claimDecisionNotice("revoked", "X"), null);
  assert.equal(claimDecisionNotice("pending", "X"), null);
  const long = claimDecisionNotice("rejected", "N".repeat(300), "k".repeat(500));
  assert.ok(long);
  assert.ok(long.title.length <= 120 && long.message.length <= 400, "fits the database's limits");
  assert.ok(long.message.endsWith(BOOKINGS_LINE), "the site owner's line is never cut off");
  assert.equal(claimDecisionNotice("active", "  ")?.message.includes("this turf"), true, "a turf with no name");
});

test("kindLine: one line, trimmed, cut to the limit; empty is none", () => {
  assert.equal(kindLine(" a \n b "), "a b");
  assert.equal(kindLine("   "), null);
  assert.equal(kindLine(5), null);
  assert.equal(kindLine("x".repeat(KIND_LINE_MAX))?.length, KIND_LINE_MAX);
  assert.equal(kindLine("x".repeat(KIND_LINE_MAX + 50))!.length, KIND_LINE_MAX);
});

test("notificationLink: a claim decision goes to myTapturf or the turf's page; games as before", () => {
  const turfId = "aaaaaaaa-0000-4000-8000-000000000001";
  assert.deepEqual(notificationLink(CLAIM_APPROVED, { turfId, slug: "green-box" }), { href: `/my/turf/${turfId}`, label: "Open myTapturf" });
  assert.deepEqual(notificationLink(CLAIM_REJECTED, { turfId, slug: "green-box" }), { href: "/turf/green-box", label: "Open the turf's page" });
  assert.deepEqual(notificationLink(CLAIM_REJECTED, { turfId, slug: null }), { href: `/turf/${turfId}`, label: "Open the turf's page" });
  assert.equal(notificationLink(CLAIM_REJECTED, { slug: "../admin" }), null, "only a slug or an id");
  assert.equal(notificationLink(CLAIM_APPROVED, { slug: "green-box" }), null);
  assert.deepEqual(notificationLink("game_request", { gameId: "g1" }), { href: "/game/g1", label: null });
  assert.deepEqual(notificationLink("game_request_accepted", { game_id: "g2" }), { href: "/game/g2", label: null });
  // 20261110_email.sql's three new types open their game too.
  for (const type of ["game_time_changed", "game_reminder", "game_request_waiting"]) {
    assert.deepEqual(notificationLink(type, { gameId: "g3", when: "tomorrow", requestId: "r1" }), { href: "/game/g3", label: null }, type);
  }
  assert.equal(notificationLink("game_request", null), null);
  assert.equal(notificationLink("other", []), null);
});

test("notificationLink: booking requests go to the owner's list on myTapturf, or the player's requests", () => {
  const turfId = "AAAAAAAA-0000-4000-8000-000000000001";
  const requestId = "bbbbbbbb-0000-4000-8000-000000000002";
  for (const type of BOOKING_TO_OWNER) {
    assert.deepEqual(notificationLink(type, { turfId, requestId }), { href: `/my/turf/${turfId.toLowerCase()}#requests`, label: "Open myTapturf" }, type);
    assert.equal(notificationLink(type, { requestId }), null, `${type}: no turf, nowhere`);
    assert.equal(notificationLink(type, { turfId: "../admin", requestId }), null, `${type}: only an id`);
  }
  for (const type of BOOKING_TO_PLAYER) {
    assert.deepEqual(notificationLink(type, { turfId, slug: "one-arena", requestId, by: "owner" }), { href: "/dashboard?tab=requests", label: "Your requests" }, type);
    assert.deepEqual(notificationLink(type, null), { href: "/dashboard?tab=requests", label: "Your requests" }, `${type}: the list, whatever the metadata`);
  }
  assert.deepEqual([...BOOKING_TO_OWNER, ...BOOKING_TO_PLAYER].sort(), ["booking_cancelled", "booking_cancelled_by_player", "booking_confirmed", "booking_declined", "booking_request"]);
});

test("notificationLink: did you play? opens the Passport; an update from a host opens its game", () => {
  assert.equal(TAG_PLAYED_ASK, "game_tag_played_ask");
  assert.deepEqual(notificationLink(TAG_PLAYED_ASK, { tab: "passport" }), { href: "/dashboard?tab=passport", label: "Open your Passport" });
  assert.deepEqual(notificationLink(TAG_PLAYED_ASK, null), { href: "/dashboard?tab=passport", label: "Open your Passport" });
  const gameId = "dddddddd-dddd-4ddd-8ddd-000000000001";
  assert.deepEqual(notificationLink("game_update_posted", { gameId, updateId: "x" }), { href: `/game/${gameId}`, label: null });
  assert.deepEqual(notificationLink("game_tagged", { gameId, tagId: "x", shown: true }), { href: `/game/${gameId}`, label: null });
});

test("notificationLink: an organiser told their name now shows goes to the switch that hides it", () => {
  assert.equal(TOURNAMENT_HOST_SHOWN, "tournament_host_shown");
  assert.deepEqual(notificationLink(TOURNAMENT_HOST_SHOWN, { code: "abcdefghijkl" }), { href: "/dashboard?tab=profile#find-and-tag", label: "Open that switch" });
  assert.deepEqual(notificationLink(TOURNAMENT_HOST_SHOWN, null), { href: "/dashboard?tab=profile#find-and-tag", label: "Open that switch" });
});

test("notificationLink: an organiser told their tournament shows on a turf's page goes to that tournament, where Manage has the venue", () => {
  assert.equal(TOURNAMENT_ON_TURF_PAGE, "tournament_on_turf_page");
  assert.deepEqual(notificationLink(TOURNAMENT_ON_TURF_PAGE, { code: "abcdefghijkl" }), { href: "/tournament/abcdefghijkl", label: "Open the tournament" });
  // A code that is not one goes nowhere (the notification just marks read): never a made-up path.
  for (const bad of [null, {}, { code: "ABCDEFGHIJKL" }, { code: "abc" }, { code: "abcdefghijkl/../admin" }, { code: 12 }]) assert.equal(notificationLink(TOURNAMENT_ON_TURF_PAGE, bad), null);
  // The type and the words are the migration's own.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261128_turf_events_notice.sql"), "utf8");
  assert.ok(sql.includes("       'tournament_on_turf_page',\n       'Your tournament now shows on the turf''s page',\n       x.name || ' now shows on ' || x.turf_name || '''s page on TapTurf, because you picked that turf as its venue. To take it off, change the venue under Manage.',\n       jsonb_build_object('code', x.code),"));
});

test("notificationLink: a host told their match or tournament now shows on the Live page goes to where Private is picked", () => {
  assert.equal(LIVE_NOW_PUBLIC, "live_now_public");
  assert.deepEqual(notificationLink(LIVE_NOW_PUBLIC, { kind: "tournament", code: "abcdefghijkl" }), { href: "/tournament/abcdefghijkl", label: "Open the tournament" });
  assert.deepEqual(notificationLink(LIVE_NOW_PUBLIC, { kind: "match", code: "abcdefghijkl", tool: "cricket" }), { href: "/tools/cricket-live-scorer", label: "Open the scorer" });
  assert.deepEqual(notificationLink(LIVE_NOW_PUBLIC, { kind: "match", code: "abcdefghijkl", tool: "board" }), { href: "/tools/live-scoreboard", label: "Open the scorer" });
  // A code or a kind that is not one goes nowhere (the notification just marks read): never a made-up path.
  for (const bad of [null, {}, { kind: "tournament", code: "ABCDEFGHIJKL" }, { kind: "tournament", code: "abcdefghijkl/../admin" }, { kind: "game", code: "abcdefghijkl" }, { code: "abcdefghijkl" }]) assert.equal(notificationLink(LIVE_NOW_PUBLIC, bad), null);
  // Both scorers are real pages, and the type and the words are the migration's own.
  for (const page of ["app/tools/cricket-live-scorer", "app/tools/live-scoreboard"]) assert.ok(fs.existsSync(path.join(process.cwd(), page)), page);
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261207_live_public_notice.sql"), "utf8");
  assert.ok(sql.includes("       'live_now_public',\n       case when x.kind = 'tournament' then 'Your tournament now shows on TapTurf''s Live page' else 'Your match now shows on TapTurf''s Live page' end,"));
  assert.ok(sql.includes("jsonb_build_object('kind', x.kind, 'code', x.code, 'tool', x.tool)"));
  assert.ok(sql.includes("pick Private under Manage, Settings on its page.") && sql.includes("tap Share and pick Private."));
});

test("notificationLink: a turf sent in from Ask TapTurf opens the admin's list, and the type is the migration's own", () => {
  assert.equal(LISTING_REQUEST_NEW, "listing_request_new");
  assert.deepEqual(notificationLink(LISTING_REQUEST_NEW, { kind: "listing_request" }), { href: "/admin#turfs-sent-in", label: "Open Turfs sent in" });
  assert.deepEqual(notificationLink(LISTING_REQUEST_NEW, null), { href: "/admin#turfs-sent-in", label: "Open Turfs sent in" });
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261208_listing_requests.sql"), "utf8");
  assert.ok(sql.includes("             'listing_request_new',\n             'A turf was sent in on Ask TapTurf',\n             p_name || ', ' || p_city || '. See it in Admin, under Turfs sent in.',"));
  // Only the site owner's own accounts are told, and the fold it opens is the admin page's.
  assert.ok(sql.includes("private.email_site_owner(u.id)"));
  assert.match(fs.readFileSync(path.join(process.cwd(), "lib/admin/listingRequests.ts"), "utf8"), /LISTING_FOLD_ID = "turfs-sent-in"/);
});

test("notificationLink: a username TapTurf gave goes to the Profile section's card, whatever its metadata", () => {
  assert.equal(USERNAME_ASSIGNED, "username_assigned");
  for (const meta of [{ username: "asha_rao" }, {}, null, { gameId: "11111111-2222-3333-4444-555555555555" }]) {
    assert.deepEqual(notificationLink(USERNAME_ASSIGNED, meta), { href: "/dashboard?tab=profile#username", label: "Open Profile" });
  }
});

test("notificationLink: a given username that became public goes to the switch that hides it", () => {
  assert.equal(USERNAME_PUBLIC, "username_public");
  for (const meta of [{ username: "asha_rao" }, {}, null]) {
    assert.deepEqual(notificationLink(USERNAME_PUBLIC, meta), { href: "/dashboard?tab=profile#find-and-tag", label: "Open Profile" });
  }
});

test("notificationLink: a match added to their cricket stats opens the stats on the Matches tab", () => {
  assert.equal(STATS_ADDED, "stats_added");
  for (const meta of [{ about: "stats" }, {}, null]) {
    assert.deepEqual(notificationLink(STATS_ADDED, meta), { href: "/dashboard?tab=matches#stats", label: "See your stats" });
  }
});

test("a note to an organiser about their tournament opens that tournament", () => {
  // The site owner, 4 Dec 2026: "send a notification on tapturf to intellinum for this".
  assert.equal(TOURNAMENT_NOTE, "tournament_note");
  assert.deepEqual(notificationLink(TOURNAMENT_NOTE, { code: "x1m3t4krhy27" }), { href: "/tournament/x1m3t4krhy27", label: "Open the tournament" });
  assert.equal(notificationLink(TOURNAMENT_NOTE, { code: "../admin" }), null);
  assert.equal(notificationLink(TOURNAMENT_NOTE, {}), null);
});

test("notificationLink: someone added as a manager or a scorer goes to that tournament, asked for this phone's access", () => {
  assert.equal(TOURNAMENT_HELPER_ADDED, "tournament_helper_added");
  assert.deepEqual(notificationLink(TOURNAMENT_HELPER_ADDED, { code: "abcdefghijkl", role: "scorer" }), { href: "/tournament/abcdefghijkl?manage=1", label: "Open the tournament" });
  for (const bad of [null, {}, { code: "ABCDEFGHIJKL" }, { code: "abc" }, { code: "abcdefghijkl/../admin" }, { code: 12 }]) assert.equal(notificationLink(TOURNAMENT_HELPER_ADDED, bad), null);
  // The type is the migration's own.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261225_tournament_helpers.sql"), "utf8");
  assert.ok(sql.includes("              'tournament_helper_added',\n"));
  assert.ok(sql.includes("jsonb_build_object('code', p_code, 'role', p_role),"));
});

test("a corporate turf request's notice opens the admin's list, and its words are the database file's", () => {
  assert.equal(CORPORATE_REQUEST_NEW, "corporate_request_new");
  assert.deepEqual(notificationLink(CORPORATE_REQUEST_NEW, { kind: "corporate_request" }), { href: "/admin#corporate-requests", label: "Open Corporate requests" });
  assert.deepEqual(notificationLink(CORPORATE_REQUEST_NEW, null), { href: "/admin#corporate-requests", label: "Open Corporate requests" });
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20270101_corporate_requests.sql"), "utf8");
  assert.ok(sql.includes("             'corporate_request_new',\n             'A corporate turf request came in',\n             v_company || ', ' || v_city || '. See it in Admin, under Corporate requests.',"));
});

test("notificationLink: an organiser told their auction now shows on the Auctions page goes to its desk, where Share has Public or Private", () => {
  assert.equal(AUCTION_NOW_LISTED, "auction_now_listed");
  assert.deepEqual(notificationLink(AUCTION_NOW_LISTED, { code: "abcdefghijkl" }), { href: "/auction/abcdefghijkl/manage", label: "Open the auction's desk" });
  for (const bad of [null, {}, { code: "ABCDEFGHIJKL" }, { code: "abc" }, { code: "abcdefghijkl/../admin" }, { code: 12 }]) assert.equal(notificationLink(AUCTION_NOW_LISTED, bad), null);
  // The type and the words are the migration's own, and they say how to make it private.
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20270104_auctions_all_notice.sql"), "utf8");
  assert.ok(sql.includes(`'${AUCTION_NOW_LISTED}',`));
  assert.match(sql, /To keep an auction to people with its link, open its desk, tap Share and pick Private\./);
  assert.match(sql, /where q\.user_id = x\.user_id and q\.type = 'auction_now_listed'/);
});

test("an auction's alerts open the auction, and each type is one the database writes", () => {
  for (const t of AUCTION_ALERTS) {
    assert.deepEqual(notificationLink(t, { auction: "abcdef123456" }), { href: "/auction/abcdef123456", label: "Open the auction" });
    assert.equal(notificationLink(t, { auction: "../evil" }), null);
    assert.equal(notificationLink(t, {}), null);
  }
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20270106_auction_alerts.sql"), "utf8");
  const written = [...new Set([...sql.matchAll(/'(auction_(?:outbid|won|sale|paused|resumed|finished))'/g)].map((m) => m[1]))].sort();
  assert.deepEqual(written, [...AUCTION_ALERTS].sort());
});

test("notificationLink: the morning slot reminder opens its turf's Slots tab; the test sample, myTapturf", () => {
  const turf = "bbbbbbbb-bbbb-4bbb-8bbb-000000000001";
  assert.deepEqual(notificationLink(SLOT_PUSH, { turf_id: turf, turf_ids: [turf], day: "2026-12-29", n: 1 }), { href: `/my/turf/${turf}`, label: "Mark free hours" });
  assert.deepEqual(notificationLink(SLOT_PUSH, { sample: true }), { href: "/my", label: "Open myTapturf" });
});
