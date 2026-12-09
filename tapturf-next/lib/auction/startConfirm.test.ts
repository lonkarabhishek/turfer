import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { START_COPY, startQuotaLine, startReady } from "./startConfirm";
import { IDLE_PAUSED_LINE } from "./quiet";
import { BANNED_COPY } from "../seo/defaults";

const JAN_1 = Date.UTC(2026, 11, 31, 18, 30); // 1 Jan 2027, midnight in India

test("the sheet asks, and only its own button says yes", () => {
  assert.equal(START_COPY.title, "Start the auction now?");
  assert.equal(START_COPY.confirm, "Yes, start the auction");
  assert.equal(START_COPY.cancel, "Not yet");
  assert.equal(START_COPY.points.length, 3);
});

test("it says not to leave it alone, with the hour the database keeps", () => {
  const stay = START_COPY.points[1];
  assert.match(stay, /^Stay with it once it is live\./);
  assert.match(stay, /no activity for an hour pauses by itself, and you can resume it/);
  // The same hour the job counts, and the same words the desk says when it has happened.
  const sql = readFileSync(join(process.cwd(), "supabase/migrations/20270102_auction_idle.sql"), "utf8");
  assert.match(sql, /create or replace function private\.auction_idle_minutes\(\)[\s\S]*?select 60;/);
  assert.match(IDLE_PAUSED_LINE, /an hour with no activity/);
  // And how to take a break or end it, by the desk's own button names.
  assert.match(START_COPY.points[2], /Pause/);
  assert.match(START_COPY.points[2], /Finish/);
});

test("what is on the list", () => {
  assert.equal(startReady(6, 42), "6 teams and 42 players are on the list.");
  assert.equal(startReady(2, 1), "2 teams and 1 player are on the list.");
  assert.equal(startReady(1, 0), "1 team and 0 players are on the list.");
});

test("what the account has left this month: this auction is already one of them", () => {
  assert.equal(startQuotaLine({ used: 1, limit: 2, next: JAN_1 }), "This is one of your 2 auctions this month. You can set up 1 more.");
  assert.equal(startQuotaLine({ used: 2, limit: 2, next: JAN_1 }), "This is the last of your 2 auctions this month. You can set up the next from 1 January.");
  // An account given its own number.
  assert.equal(startQuotaLine({ used: 3, limit: 10, next: JAN_1 }), "This is one of your 10 auctions this month. You can set up 7 more.");
  assert.equal(startQuotaLine({ used: 1, limit: 1, next: JAN_1 }), "This is the last of your 1 auction this month. You can set up the next from 1 January.");
  // Over its number (the number was lowered since): still the last, never a negative count.
  assert.match(startQuotaLine({ used: 5, limit: 2, next: JAN_1 })!, /^This is the last of your 2 auctions this month\./);
});

test("nothing is said when there is nothing to say", () => {
  assert.equal(startQuotaLine(null), null);
  assert.equal(startQuotaLine({ own: true }), null);
  assert.equal(startQuotaLine({ used: 1, limit: 0, next: JAN_1 }), null);
});

test("the words keep the house rules", () => {
  const said = [START_COPY.title, START_COPY.lead, ...START_COPY.points, START_COPY.confirm, START_COPY.starting, START_COPY.cancel, startReady(6, 42), startQuotaLine({ used: 1, limit: 2, next: JAN_1 })!, startQuotaLine({ used: 2, limit: 2, next: JAN_1 })!];
  for (const s of said) {
    assert.ok(!/book/i.test(s), s);
    assert.ok(!s.includes("!"), s);
    assert.ok(!/₹|rupee|paid|pay\b/i.test(s), s);
    for (const re of BANNED_COPY) assert.ok(!re.test(s), `${re}: ${s}`);
  }
});
