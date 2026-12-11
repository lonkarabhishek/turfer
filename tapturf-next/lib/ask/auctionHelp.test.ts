import { test } from "node:test";
import assert from "node:assert/strict";
import { AUCTION_CARD, AUCTION_EMAIL, AUCTION_JOIN, AUCTION_LEAD, AUCTION_PATH, AUCTION_PROMPT_LINE, auctionAnswer, auctionAsk, type AuctionKind } from "./auctionHelp";
import { AUCTION_FAQ } from "../auction/home";
import { QUOTA_COPY } from "../auction/quota";
import { MAX_PLAYERS, MAX_TEAMS } from "../auction/types";
import { ownerAsk } from "./ownerHelp";
import { systemPrompt } from "../ai/ask";
import { BANNED_COPY } from "../seo/defaults";

// ── Which questions are about an auction ────────────────────────────────

const ASKS: [string, AuctionKind][] = [
  // The two typed on 9 Dec 2026, which the model answered "Auctions aren't something TapTurf runs".
  ["Auction", "start"],
  ["Do auction", "start"],
  ["auction", "start"],
  ["auctions", "start"],
  ["player auction", "start"],
  ["cricket player auction", "start"],
  ["IPL style auction for our league", "start"],
  ["how to do an auction", "start"],
  ["how do I start an auction?", "start"],
  ["I want to run an auction for my tournament", "start"],
  ["does tapturf have auction", "start"],
  ["auction app", "start"],
  ["auction karna hai", "start"],
  ["nilami karni hai", "start"],
  ["players ki neelami", "start"],
  ["नीलामी", "start"],
  ["लिलाव कसा करायचा", "start"],
  ["player bidding for our league", "join"],
  ["bid for players in our tournament", "join"],
  // The auction page's own questions.
  ["is the auction free", "cost"],
  ["Is the auction free?", "cost"],
  ["auction ka kitna paisa lagta hai", "cost"],
  ["how much does an auction cost", "cost"],
  ["is real money involved in the auction", "money"],
  ["auction with real cash?", "money"],
  ["can I do more than 2 auctions", "more"],
  ["how many auctions can I start", "more"],
  ["auction limit", "more"],
  ["how many teams in an auction", "size"],
  ["maximum players in auction", "size"],
  ["can players register for the auction themselves", "register"],
  ["auction registration link", "register"],
  ["add players to auction from a sheet", "register"],
  ["can a team retain players before the auction", "keep"],
  ["auction in a hall with paddles", "hall"],
  ["auction on a projector", "hall"],
  ["do I need to install an app for the auction", "app"],
  ["do owners need an account for the auction", "account"],
  ["what happens after the auction", "after"],
  ["auction results", "end"],
  ["how do I join an auction", "join"],
  ["watch auction", "join"],
  ["find my auction", "join"],
];

test("an auction question is read as one, and as the right one", () => {
  for (const [q, kind] of ASKS) assert.equal(auctionAsk(q), kind, q);
});

const NOT: string[] = [
  "",
  "box cricket in Kothrud",
  "football games this weekend",
  "is it free",
  "how many teams",
  "how many players can play at Kings Turf",
  "cheap turf near me",
  "bid",
  "what is the bidding",
  "team banao",
  "points table",
  "claim my turf",
  "Auction ".repeat(40),
];

test("everything else is left to the usual reading", () => {
  for (const q of NOT) assert.equal(auctionAsk(q), null, q);
});

test("after an auction answer a follow-up need not say the word, and anything else is a fresh ask", () => {
  assert.equal(auctionAsk("is it free", true), "cost");
  assert.equal(auctionAsk("is it free?", true), "cost");
  assert.equal(auctionAsk("how many teams", true), "size");
  assert.equal(auctionAsk("do we need an account", true), "account");
  assert.equal(auctionAsk("real money?", true), "money");
  assert.equal(auctionAsk("can we do it in a hall", true), "hall");
  assert.equal(auctionAsk("box cricket in Kothrud", true), null);
  assert.equal(auctionAsk("football games this weekend", true), null);
  assert.equal(auctionAsk("thanks", true), null);
});

test("an owner's question stays an owner's question, and an auction's is not one", () => {
  assert.equal(auctionAsk("claim my turf page"), null);
  assert.equal(auctionAsk("how do I list my venue"), null);
  for (const [q] of ASKS) assert.equal(ownerAsk(q, false), null, q);
});

// ── What is said ────────────────────────────────────────────────────────

const KINDS: AuctionKind[] = ["start", "cost", "more", "money", "join", "register", "size", "hall", "app", "account", "keep", "end", "after"];

test("every answer says TapTurf's own words, with one card to the auction's page", () => {
  for (const kind of KINDS) {
    const a = auctionAnswer(kind);
    assert.equal(a.kind, kind);
    assert.ok(a.reply.length > 20 && a.reply.length <= 400, `${kind}: ${a.reply.length} characters`);
    assert.deepEqual(a.card, AUCTION_CARD);
    assert.equal(a.card.href, AUCTION_PATH);
    assert.equal(a.card.href, "/auction");
    assert.ok(a.followups.length >= 2 && a.followups.length <= 3, kind);
    // A chip is a question this file answers once the conversation is about an auction, and never the one just answered.
    for (const f of a.followups) {
      const next = auctionAsk(f, true);
      assert.ok(next, `${kind}: "${f}" is no auction question`);
      assert.notEqual(next, kind, `${kind}: "${f}" asks the same again`);
      assert.ok(f.length <= 40, f);
    }
  }
});

test("the answers are the auction page's own answers", () => {
  const faq = (q: string) => AUCTION_FAQ.find((f) => f.q === q)!.a;
  assert.equal(auctionAnswer("start").reply, AUCTION_LEAD);
  assert.equal(auctionAnswer("join").reply, AUCTION_JOIN);
  // A public auction is on the Auctions page; Ask says where, and never that none are listed.
  assert.match(AUCTION_JOIN, /TapTurf's Auctions page \(tapturf\.in\/auctions\) if its organiser keeps it public/);
  assert.doesNotMatch(AUCTION_JOIN, /listed nowhere/);
  assert.equal(auctionAnswer("money").reply, faq("Is real money involved?"));
  assert.equal(auctionAnswer("register").reply, faq("Can players register themselves?"));
  assert.equal(auctionAnswer("hall").reply, faq("Can we run it in a hall with paddles?"));
  assert.equal(auctionAnswer("app").reply, faq("Is there an app to install?"));
  assert.equal(auctionAnswer("account").reply, faq("Do owners need an account?"));
  assert.equal(auctionAnswer("keep").reply, faq("Can a team keep players before the auction?"));
  assert.equal(auctionAnswer("end").reply, faq("What do we get at the end?"));
  assert.equal(auctionAnswer("after").reply, faq("What happens after the auction?"));
  // The numbers are the auction's own limits, never typed here.
  const size = auctionAnswer("size").reply;
  assert.ok(size.includes(String(MAX_TEAMS)) && size.includes(String(MAX_PLAYERS)), size);
  // What an account has a month, and where to write for more.
  for (const kind of ["cost", "more"] as const) {
    const r = auctionAnswer(kind).reply;
    assert.ok(r.includes("2 auctions a month"), r);
    assert.ok(r.includes(AUCTION_EMAIL), r);
    // What more may cost: the site owner's own example, and always as one.
    assert.ok(r.includes("₹1,000 for 5 auctions") && /we may ask a reasonable amount/i.test(r), r);
  }
  // Is it free: the page's own answer, which says the limit, then the example.
  assert.equal(auctionAnswer("cost").reply, `${faq("Is it free?")} For example, ₹1,000 for 5 auctions. The address is ${AUCTION_EMAIL}.`);
  assert.ok(auctionAnswer("more").reply.includes(QUOTA_COPY.rule));
  assert.ok(auctionAnswer("more").reply.includes(QUOTA_COPY.why));
  assert.ok(auctionAnswer("more").reply.includes(QUOTA_COPY.more));
});

test("nothing said denies auctions, says book, shouts or hurries", () => {
  const said = [...KINDS.flatMap((k) => [auctionAnswer(k).reply, auctionAnswer(k).summary, ...auctionAnswer(k).followups]), AUCTION_CARD.name, AUCTION_CARD.tagline, AUCTION_CARD.note];
  for (const s of said) {
    assert.ok(!/book/i.test(s), s);
    assert.ok(!s.includes("!"), s);
    assert.ok(!/[\u2013\u2014]/.test(s), s);
    assert.ok(!/(?:doesn't|does not|don't|aren't|isn't something) (?:run|have|do|tapturf)/i.test(s), s);
    for (const re of BANNED_COPY) assert.ok(!re.test(s), `${re}: ${s}`);
  }
  assert.ok(AUCTION_LEAD.startsWith("Yes, TapTurf runs player auctions."));
});

// ── The model, for what the words miss ──────────────────────────────────

test("the model is told TapTurf runs auctions and where", () => {
  for (const v of [9, 10] as const) assert.ok(systemPrompt({ pune: ["Baner"] }, v).includes(AUCTION_PROMPT_LINE), `router ${v}`);
  assert.ok(AUCTION_PROMPT_LINE.includes("tapturf.in/auction"));
  assert.ok(/Never say TapTurf has no auctions/.test(AUCTION_PROMPT_LINE));
  assert.ok(!/book/i.test(AUCTION_PROMPT_LINE));
});
