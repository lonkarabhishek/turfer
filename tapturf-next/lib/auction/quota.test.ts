import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BANNED_COPY } from "../seo/defaults";
import { AUCTIONS_A_MONTH, MORE_EXAMPLE, QUOTA_COPY, moreExample, monthText, moreMailto, nextMonthDay, quotaLeft, quotaLine, readQuota } from "./quota";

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

test("what more may cost is said as the site owner's own example and nowhere else, with why there is a limit", () => {
  // His words, 11 Dec 2026: "we might ask for a reasonable amount ... like 1000 rupees for 5 auctions ... All to prevent misuse and spams".
  assert.deepEqual(MORE_EXAMPLE, { rupees: 1000, auctions: 5 });
  assert.equal(moreExample(), "₹1,000 for 5 auctions");
  assert.equal(QUOTA_COPY.more, "Need more? Email us. We may ask a reasonable amount for them, for example ₹1,000 for 5 auctions.");
  assert.equal(QUOTA_COPY.why, "The limit is there to prevent misuse and spam.");
  // An example, never a promise of a price: "may", "for example".
  assert.match(QUOTA_COPY.more, /We may ask/);
  assert.match(QUOTA_COPY.more, /for example/);
  const said = [...Object.values(QUOTA_COPY).filter((s) => s !== QUOTA_COPY.more), quotaLine({ used: 1, limit: 2, next: JAN_1 }), quotaLine({ used: 2, limit: 2, next: JAN_1 }), quotaLine({ used: 0, limit: 0, next: JAN_1 }), monthText(JAN_1, 2), monthText()];
  for (const s of said) {
    for (const re of BANNED_COPY) assert.doesNotMatch(s, re, s);
    assert.doesNotMatch(s, /!|₹|\d+\s*(?:rs|rupees)/i, s);
  }
  for (const re of BANNED_COPY) assert.doesNotMatch(QUOTA_COPY.more, re);
  assert.doesNotMatch(QUOTA_COPY.more, /!/);
});

test("the terms and the privacy page say the limit, the example and the reason from this file", () => {
  const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8").replace(/\s+/g, " ");
  const terms = read("app/terms/page.tsx");
  const at = terms.indexOf('id: "auctions"');
  assert.ok(at >= 0, "the terms have a Player auctions section");
  const section = terms.slice(at, terms.indexOf('id: "content"', at));
  for (const w of [/\{AUCTIONS_A_MONTH\} auctions in a calendar month \(India time\), free/, /prevent misuse and spam/, /We may ask a reasonable amount for extra auctions, for example \{moreExample\(\)\}/, /agreed with you by email first/, /no payment is taken on the TapTurf site/]) assert.match(section, w);
  // The amount is never typed into a page: it comes from MORE_EXAMPLE.
  assert.doesNotMatch(section, /₹|1,?000|rupee/i);
  const privacy = read("app/privacy/page.tsx");
  for (const w of [/One account can start 2 auctions in a calendar month/, /The limit is there to prevent misuse and spam/, /we may ask a reasonable amount for the extra auctions/, /href="\/terms#auctions"/, /No payment is taken on the TapTurf site for it/]) assert.match(privacy, w);
});
