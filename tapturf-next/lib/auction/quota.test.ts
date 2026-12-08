import { test } from "node:test";
import assert from "node:assert/strict";
import { BANNED_COPY } from "../seo/defaults";
import { AUCTIONS_A_MONTH, QUOTA_COPY, monthText, moreMailto, nextMonthDay, quotaLeft, quotaLine, readQuota } from "./quota";

/** 1 Jan 2027, 00:00 in India (the start of the month after December 2026). */
const JAN_1 = Date.UTC(2026, 11, 31, 18, 30);

test("every account has 2 auctions a month", () => {
  assert.equal(AUCTIONS_A_MONTH, 2);
  assert.equal(QUOTA_COPY.rule, "Every account can start 2 auctions a month, free.");
});

test("readQuota takes the database's answer and nothing else", () => {
  assert.deepEqual(readQuota({ r: "ok", used: 1, limit: 2, next: JAN_1 }), { used: 1, limit: 2, next: JAN_1 });
  assert.deepEqual(readQuota({ r: "ok", own: true }), { own: true });
  for (const bad of [null, undefined, "ok", [], {}, { used: 1, limit: 2 }, { used: -1, limit: 2, next: JAN_1 }, { used: 1.5, limit: 2, next: JAN_1 }, { used: "1", limit: 2, next: JAN_1 }]) assert.equal(readQuota(bad), null);
  assert.deepEqual(readQuota({ used: 0, limit: 9999, next: JAN_1 }), { used: 0, limit: 500, next: JAN_1 });
});

test("quotaLeft never goes under zero, and an account that is not counted has plenty", () => {
  assert.equal(quotaLeft({ used: 0, limit: 2, next: JAN_1 }), 2);
  assert.equal(quotaLeft({ used: 2, limit: 2, next: JAN_1 }), 0);
  assert.equal(quotaLeft({ used: 5, limit: 2, next: JAN_1 }), 0);
  assert.equal(quotaLeft({ own: true }), Infinity);
});

test("the next month's first day is said in India's calendar", () => {
  assert.equal(nextMonthDay(JAN_1), "1 January");
  // One minute earlier is still December in India.
  assert.equal(nextMonthDay(JAN_1 - 60_000), "31 December");
});

test("the line on the create page says what is left, and what to do with none", () => {
  assert.equal(quotaLine({ used: 0, limit: 2, next: JAN_1 }), "You have 2 of 2 left this month.");
  assert.equal(quotaLine({ used: 1, limit: 2, next: JAN_1 }), "You have 1 of 2 left this month.");
  assert.equal(quotaLine({ used: 2, limit: 2, next: JAN_1 }), "You've started your 2 auctions for this month. You can start the next from 1 January.");
  assert.equal(quotaLine({ used: 6, limit: 6, next: JAN_1 }), "You've started your 6 auctions for this month. You can start the next from 1 January.");
  assert.equal(quotaLine({ used: 1, limit: 1, next: JAN_1 }), "You've started your 1 auction for this month. You can start the next from 1 January.");
  assert.equal(quotaLine({ used: 0, limit: 0, next: JAN_1 }), "This account can't start auctions right now. Email us and we'll look into it.");
  assert.equal(quotaLine({ own: true }), "");
});

test("a refused create says the same, from what the answer carries", () => {
  assert.equal(monthText(JAN_1, 2), "You've started your 2 auctions for this month. You can start the next from 1 January.");
  assert.equal(monthText(), "You've started your 2 auctions for this month. You can start the next one next month.");
  assert.equal(monthText(JAN_1, 0), "This account can't start auctions right now. Email us and we'll look into it.");
});

test("the email for more goes to the address given, names the username and no amount of money", () => {
  const href = moreMailto("info@tapturf.in", "asha_rao");
  assert.ok(href.startsWith("mailto:info@tapturf.in?subject=More%20auctions%20on%20TapTurf&body="));
  const body = decodeURIComponent(href.split("&body=")[1]);
  assert.match(body, /I'd like to run more than 2 auctions a month\./);
  assert.match(body, /My TapTurf username: @asha_rao\n/);
  assert.doesNotMatch(body, /₹|\brs\b|rupee|price/i);
  // No username, or one that is not a username: nothing of it in the email.
  for (const u of [undefined, null, "", "Asha Rao", "a", "x\nBcc: someone"]) assert.doesNotMatch(decodeURIComponent(moreMailto("info@tapturf.in", u)), /username/);
});

test("that more is paid is said, an amount never is, and no word is one TapTurf does not use", () => {
  assert.match(QUOTA_COPY.more, /paid/);
  const said = [...Object.values(QUOTA_COPY), quotaLine({ used: 1, limit: 2, next: JAN_1 }), quotaLine({ used: 2, limit: 2, next: JAN_1 }), quotaLine({ used: 0, limit: 0, next: JAN_1 }), monthText(JAN_1, 2), monthText()];
  for (const s of said) {
    for (const re of BANNED_COPY) assert.doesNotMatch(s, re, s);
    assert.doesNotMatch(s, /!|₹|\d+\s*(?:rs|rupees)/i, s);
  }
});
