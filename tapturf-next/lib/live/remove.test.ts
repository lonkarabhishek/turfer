// Run with: npm run test:live
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { REMOVE_LIVE_COPY as W, liveMineUrl, readMine, readRemoved, removeLiveLines, toMine, toStopped } from "./remove";
import { BANNED_COPY } from "../seo/defaults";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

// The site owner, 10 Dec 2026: "Give an option to delete live scoring cards for the organiser easily in the scorecard itself".

test("the database's answers are read back without trusting them", () => {
  for (const bad of [null, undefined, "", [], "ok", { r: "unavailable" }, { r: "bad" }, { mine: true }, { r: "ok" }, { r: "ok", mine: "yes" }]) {
    assert.equal(toMine(bad), null);
    assert.equal(toStopped(bad), null);
  }
  assert.deepEqual(toMine({ r: "ok", mine: false }), { mine: false, can: false });
  assert.deepEqual(toMine({ r: "ok", mine: false, can: true }), { mine: false, can: false }, "someone else's is never deletable, whatever the answer says");
  assert.deepEqual(toMine({ r: "ok", mine: true, can: true }), { mine: true, can: true });
  assert.deepEqual(toMine({ r: "ok", mine: true, can: false }), { mine: true, can: false });
  assert.deepEqual(toMine({ r: "ok", mine: true }), { mine: true, can: false }, "no word that there is a score: nothing to take away");
  assert.equal(toStopped({ r: "ok", mine: false }), "forbidden");
  assert.equal(toStopped({ r: "ok", mine: false, stopped: true }), "forbidden");
  assert.equal(toStopped({ r: "ok", mine: true, stopped: true }), "ok");
  assert.equal(toStopped({ r: "ok", mine: true, stopped: false }), "gone");
  assert.equal(toStopped({ r: "ok", mine: true }), "gone");
});

test("the routes' answers, as the page reads them", () => {
  assert.equal(liveMineUrl("l00000000001"), "/api/live/l00000000001/mine");
  for (const bad of [null, "x", [], {}, { mine: "true", can: true }, { error: "login" }]) assert.deepEqual(readMine(bad), { mine: false, can: false }, "anything else is not theirs");
  assert.deepEqual(readMine({ mine: true, can: true }), { mine: true, can: true });
  assert.deepEqual(readMine({ mine: false, can: true }), { mine: false, can: false });
  assert.deepEqual(readMine({ mine: false, can: false, off: true }), { mine: false, can: false, off: true }, "before the migration the page is told, so it asks again later");
  assert.equal(readRemoved(200, { ok: true }), "ok");
  assert.equal(readRemoved(200, {}), "unavailable", "a 200 that does not say ok is not a delete");
  assert.equal(readRemoved(401, { error: "login" }), "login");
  assert.equal(readRemoved(401, null), "login");
  assert.equal(readRemoved(403, { error: "forbidden" }), "forbidden");
  assert.equal(readRemoved(410, { error: "gone" }), "gone");
  assert.equal(readRemoved(429, { error: "slow" }), "slow");
  assert.equal(readRemoved(429, { error: "limit" }), "slow");
  assert.equal(readRemoved(503, { error: "remove_off" }), "remove_off");
  assert.equal(readRemoved(503, { error: "unavailable" }), "unavailable");
  assert.equal(readRemoved(400, { error: "bad" }), "unavailable");
  assert.equal(readRemoved(500, "<html>"), "unavailable");
  for (const k of ["login", "forbidden", "gone", "slow", "remove_off", "unavailable", "network"] as const) assert.ok(W.errors[k].length > 10, `a sentence for ${k}`);
});

test("the confirm step says what deleting this scorecard does, and no more", () => {
  const live = removeLiveLines({ status: "live", cricket: true, tournament: null });
  assert.deepEqual(live, [
    "The live score stops at once and the scorecard comes off TapTurf.",
    "It leaves the Live page and your Me tab, and this link will say it was turned off.",
    "The match stays in the scoring tool on the phone that scored it.",
    "It can't be undone.",
  ]);
  const done = removeLiveLines({ status: "done", cricket: true, tournament: null });
  assert.deepEqual(done, [
    "The scorecard comes off TapTurf at once.",
    "It leaves the Live page and your Me tab, and this link will say it was turned off.",
    "Runs and wickets it already added to tagged players' stats stay.",
    "The match stays in the scoring tool on the phone that scored it.",
    "It can't be undone.",
  ]);
  assert.ok(!removeLiveLines({ status: "done", cricket: false, tournament: null }).some((l) => /stats/.test(l)), "a scoreboard gives nobody stats, so none are spoken of");
  assert.ok(!live.some((l) => /stats/.test(l)), "nor a match that never finished");
  const t = { name: "TapTurf Tri-Series", match: "Match 3" };
  assert.equal(
    removeLiveLines({ status: "done", cricket: true, tournament: { ...t, hasResult: true } })[2],
    "Match 3 of TapTurf Tri-Series keeps its result. Its scorecard, and what the tournament's leaderboard and Ask TapTurf read from it, go.",
  );
  assert.equal(removeLiveLines({ status: "live", cricket: true, tournament: { ...t, match: "Final", hasResult: false } })[2], "Final of TapTurf Tri-Series is left without a scorecard. You can score it again from the tournament.");
  // Every word a player reads keeps the house rules.
  const said = [
    ...live,
    ...done,
    ...removeLiveLines({ status: "done", cricket: true, tournament: { ...t, hasResult: true } }),
    ...removeLiveLines({ status: "live", cricket: false, tournament: { ...t, hasResult: false } }),
    W.yours, W.open, W.openSays, W.title, W.confirm, W.deleting, W.keep, W.close, W.doneTitle, W.doneBody, W.toMatches.label, W.toTournament,
    ...Object.values(W.errors),
  ];
  for (const s of said) {
    for (const re of BANNED_COPY) assert.ok(!re.test(s), `${re}: ${s}`);
    assert.ok(!/[–—]/.test(s), `no long dash: ${s}`);
  }
  assert.equal(W.toMatches.href, "/dashboard?tab=matches");
});

test("only its starter is ever offered Delete, and the server decides again", () => {
  const ui = read("components/live/OwnerDelete.tsx");
  assert.match(ui, /if \(!held && !byAccount\) return null;/, "nothing is drawn for anyone else");
  assert.match(ui, /const byAccount = !!who && asked\?\.for === who && asked\.mine;/, "an answer for another account or scorecard counts for nothing");
  assert.match(ui, /if \(held \|\| !who\) return;/, "a phone that holds the key, and anyone not signed in, asks the server nothing");
  assert.match(ui, /useSyncExternalStore\(never, \(\) => heldKey\(code\), \(\) => ""\)/, "the server's HTML and the first render know no key");
  assert.match(ui, /if \(!m\.off\) keep\(who, m\.mine && m\.can\);/, "the answer is kept for the tab, except before the migration");
  assert.match(ui, /method: "DELETE", cache: "no-store", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ secret \}\)/, "with the key: the tools' own turn-off");
  assert.match(ui, /fetch\(liveMineUrl\(code\), \{ method: "DELETE", cache: "no-store", headers: \{ Authorization: `Bearer \$\{t\.token\}` \} \}\)/, "without it: as the account");
  assert.match(ui, /<Sheet labelledBy="delete-live-h" onClose=\{\(\) => setOpen\(false\)\} locked=\{busy\}>/, "one confirm step, in the house sheet");
  assert.match(ui, /min-h-\[44px\]/);
  const route = read("app/api/live/[code]/mine/route.ts");
  assert.match(route, /if \(!verifyLiveCode\(code, key\)\) return \{ fail: NextResponse\.json\(\{ error: "not_found" \}, \{ status: 404/);
  assert.match(route, /const who = await liveSigner\(req\);\n  if \("unavailable" in who\) return \{ fail: fail\("unavailable"\) \};\n  if \(!\("ok" in who\)\) return \{ fail: fail\("login"\) \};\n  return \{ userId: who\.ok\.userId \};/, "the account is the verified caller's, never one the browser names");
  assert.match(route, /const r = await stopLiveMine\(code, who\.userId\);\n  if \(r !== "ok"\) return fail\(r\);\n[^\n]*\n  purgeLive\(code\);/, "followers and lists are told only once it is really off");
  assert.ok(!/req\.json|searchParams/.test(route), "it reads no body and no query: nothing but the code and the sign-in");
  const server = read("lib/live/remove.server.ts");
  assert.match(server, /accountRpcIfThere\("live_match_stop_mine", \{ p_code: code, p_user_id: userId, p_apply: apply \}\)/);
  assert.match(server, /if \(data === "off"\) return "remove_off";/, "before the migration it says so plainly");
  const page = read("components/live/LiveFollow.tsx");
  assert.match(page, /\{deleted \? <DeletedCard signedIn=\{!!user\} tournament=\{tournament\} \/> : <StateCard state=\{state\} \/>\}/, "the person who deleted it is told so, not that 'the scorer' turned it off");
  assert.match(page, /hasResult: status === "done" && !boardView/);
});

test("the privacy page says a scorecard can be deleted, by whom, and what goes", () => {
  const page = read("app/privacy/page.tsx").replace(/\s+/g, " ");
  // 16 Dec 2026 ("Delete stats too"): deleting now takes the players' stats with it (lib/live/deleteItems.ts).
  assert.match(page, /You can delete a live scorecard you scored: on the phone that scored it, or from any phone signed in to the account you started it with, after typing Delete to confirm\. It is deleted at once, with no waiting period and no way to undo it: the scorecard is cleared from our server, every player&rsquo;s stats from that match are deleted too/);
});
