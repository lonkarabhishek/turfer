import { test } from "node:test";
import assert from "node:assert/strict";
import { WHATS_NEW, WHATS_NEW_KEY, WHATS_NEW_PAGES, readSeen, whatsNewPage, whatsNewTurn } from "./whatsNew";

// "What's new on TapTurf" (lib/whatsNew.ts): the one rule for showing it, and its words.

test("shown once, to someone who has been here before, on a browsing page", () => {
  const id = WHATS_NEW.id;
  assert.equal(whatsNewTurn({ seen: null, returning: true, path: "/" }), "show");
  assert.equal(whatsNewTurn({ seen: "2026-11-a", returning: true, path: "/dashboard" }), "show", "an older note's mark does not hide this one");
  assert.equal(whatsNewTurn({ seen: id, returning: true, path: "/" }), "no", "seen: never again");
  assert.equal(whatsNewTurn({ seen: null, returning: false, path: "/" }), "mark", "new here: nothing is new to them, so the device is marked and nothing shows");
  assert.equal(whatsNewTurn({ seen: null, returning: false, path: "/turf/abc" }), "mark", "on any page");
  assert.equal(whatsNewTurn({ seen: id, returning: false, path: "/" }), "no");
  for (const path of ["/turf/abc", "/tools/cricket-toss", "/live/abcdefghijkl", "/auction/abcdefghijkl/manage", "/login", "/admin", "/my", "/game/create", "/tournament/new"]) {
    assert.equal(whatsNewTurn({ seen: null, returning: true, path }), "wait", `${path}: not a page for it`);
    assert.equal(whatsNewPage(path), false);
  }
  for (const path of WHATS_NEW_PAGES) assert.equal(whatsNewTurn({ seen: null, returning: true, path }), "show");
  assert.equal(whatsNewTurn({ seen: "x", returning: true, path: "/" }, "x"), "no");
});

test("the mark is the note's id and nothing else", () => {
  assert.equal(WHATS_NEW_KEY, "tapturf_whats_new_v1");
  assert.equal(readSeen(WHATS_NEW.id), WHATS_NEW.id);
  for (const bad of [null, "", "1", "A B", "{\"id\":1}", "x".repeat(30)]) assert.equal(readSeen(bad as string | null), bad === "1" ? "1" : null);
  assert.match(WHATS_NEW.id, /^[a-z0-9-]{1,24}$/);
});

test("the note: a few plain lines, each with somewhere to go, never the word book", () => {
  assert.ok(WHATS_NEW.items.length >= 2 && WHATS_NEW.items.length <= 5);
  assert.equal(new Set(WHATS_NEW.items.map((i) => i.key)).size, WHATS_NEW.items.length);
  for (const i of WHATS_NEW.items) {
    assert.match(i.href, /^\/[a-z/]*$/);
    assert.ok(i.title.length <= 40 && i.line.length <= 140, i.title);
  }
  for (const s of [WHATS_NEW.title, WHATS_NEW.lead, WHATS_NEW.done, ...WHATS_NEW.items.flatMap((i) => [i.title, i.line])]) {
    assert.doesNotMatch(s, /book/i, s);
    assert.doesNotMatch(s, /hurry|limited|only \d|—|–|!/i, s);
  }
});
