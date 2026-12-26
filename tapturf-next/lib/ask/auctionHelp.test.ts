import { test } from "node:test";
import assert from "node:assert/strict";
import { AUCTION_CARD, AUCTION_EMAIL, AUCTION_HOW, AUCTION_JOIN, AUCTION_LEAD, AUCTION_PATH, AUCTION_PROMPT_LINE, auctionAnswer, auctionAsk, auctionsNamed, liveAuctionsAnswer, namedAuctionAnswer, namesAnAuction, type AuctionKind, type NamedAuction } from "./auctionHelp";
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
  ["how to do an auction", "how"],
  ["how do I start an auction?", "how"],
  ["I want to run an auction for my tournament", "how"],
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
  ["auction on a projector", "screen"],
  ["do I need to install an app for the auction", "app"],
  ["do owners need an account for the auction", "account"],
  ["what happens after the auction", "after"],
  ["auction results", "end"],
  ["how do I join an auction", "join"],
  ["watch auction", "watch"],
  // Typed on 23 Dec 2026 and answered "Open it below to set one up" (the site owner, 26 Dec: "Yes, fix both").
  ["How we see live auction", "watch"],
  ["I want to see the auction", "watch"],
  ["where can I watch the auction", "watch"],
  ["how to follow an auction", "watch"],
  ["is any auction live now", "watch"],
  ["auction kaise dekhe", "watch"],
  ["find my auction", "join"],
  // Asked in the week to 23 Dec 2026, each answered with the one-line pitch (the site owner: "Train our ai to answer about auctions as well").
  ["is the auction possible from remotly by owne?", "remote"],
  ["How to host auction", "how"],
  ["How to do auction procedures", "how"],
  ["I need to organise an auction", "how"],
  ["Hariyadhana premier league auction live", "start"],
  ["how many auction is it free?", "cost"],
  ["Does this app charges for auction", "cost"],
  // What an organiser asks on the night.
  ["can owners bid from their own phones in the auction", "remote"],
  ["online auction from home", "remote"],
  ["how to set up an auction", "how"],
  ["steps to run an auction", "how"],
  ["what is max bid in auction", "maxbid"],
  ["auction maximum bid for a team", "maxbid"],
  ["how much can a team bid in the auction", "maxbid"],
  ["what is base price in auction", "base"],
  ["auction starting price of a player", "base"],
  ["can I change the base price mid auction", "edit"],
  ["change purse after the auction started", "edit"],
  ["auction categories like icon players", "sets"],
  ["icon players first in auction", "sets"],
  ["auction sets A B C", "sets"],
  ["auction big screen on tv", "screen"],
  ["show the auction on a projector", "screen"],
  ["auction timer seconds", "timer"],
  ["auction auto sell when the clock ends", "timer"],
  ["undo a wrong bid in the auction", "undo"],
  ["sold to the wrong team by mistake in auction", "undo"],
  ["unsold players in auction", "unsold"],
  ["can unsold players come back in the auction", "unsold"],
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
  assert.equal(auctionAsk("can owners bid remotely?", true), "remote");
  assert.equal(auctionAsk("what is max bid", true), "maxbid");
  assert.equal(auctionAsk("can I change the base price later", true), "edit");
  assert.equal(auctionAsk("icon players first?", true), "sets");
  assert.equal(auctionAsk("box cricket in Kothrud", true), null);
  assert.equal(auctionAsk("football games this weekend", true), null);
  assert.equal(auctionAsk("thanks", true), null);
  // Watching: with the word it is the auctions live now; without it, how to watch, as before, and "see" is a fresh ask.
  assert.equal(auctionAsk("how do we watch it", true), "join");
  assert.equal(auctionAsk("see turfs in Pune", true), null);
});

test("an owner's question stays an owner's question, and an auction's is not one", () => {
  assert.equal(auctionAsk("claim my turf page"), null);
  assert.equal(auctionAsk("how do I list my venue"), null);
  for (const [q] of ASKS) assert.equal(ownerAsk(q, false), null, q);
});

// ── What is said ────────────────────────────────────────────────────────

const KINDS: AuctionKind[] = ["start", "how", "cost", "more", "money", "join", "register", "size", "hall", "remote", "screen", "base", "maxbid", "sets", "edit", "timer", "undo", "unsold", "app", "account", "keep", "end", "after"];

test("every answer says TapTurf's own words, with one card to the auction's page", () => {
  for (const kind of KINDS) {
    const a = auctionAnswer(kind);
    assert.equal(a.kind, kind);
    // How it goes is six steps; every other answer a few sentences.
    assert.ok(a.reply.length > 20 && a.reply.length <= (kind === "how" ? 700 : 400), `${kind}: ${a.reply.length} characters`);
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

test("the new answers say the auction's own rules and limits", () => {
  const r = (k: AuctionKind) => auctionAnswer(k).reply;
  assert.equal(r("how"), AUCTION_HOW);
  assert.ok(AUCTION_HOW.includes(`up to ${MAX_TEAMS}`) && AUCTION_HOW.includes(`up to ${MAX_PLAYERS}`), AUCTION_HOW);
  assert.match(AUCTION_HOW, /Start an auction/);
  // The settings' own label for owners bidding from anywhere, and that they need no app or account.
  assert.match(r("remote"), /"Owners bid from their phones"/);
  assert.match(r("remote"), /no app and no account/);
  // Max Bid: the rule rules.ts and the database use (base price for each place still to fill after this one), and "Squad full".
  assert.match(r("maxbid"), /minus the base price for every place it still has to fill after this player/);
  assert.match(r("maxbid"), /"Squad full"/);
  // Changing it part of the way: only the limits the database checks, and to do it between players.
  assert.match(r("edit"), /until the auction finishes/);
  assert.match(r("edit"), /between players/);
  assert.match(r("base"), /players already listed keep their base/);
  assert.match(r("timer"), /"The clock closes each player by itself"/);
  assert.match(r("sets"), /Icon/);
});

// ── An auction named in the question ────────────────────────────────────

const LIST: NamedAuction[] = [
  { code: "aaaaaaaaaaaa", name: "HARIYADHANA PREMIER LEAGUE", status: "live", paused: false, players: 140, sold: 40, updated: 5 },
  { code: "bbbbbbbbbbbb", name: "YUVA BOX CRICKET LEAGUE - Season 17", status: "setup", paused: false, players: 0, sold: 0, updated: 9 },
  { code: "cccccccccccc", name: "Nashik Premier League", status: "done", paused: false, players: 90, sold: 88, updated: 3 },
  { code: "dddddddddddd", name: "Saraf Cup 2026", status: "live", paused: true, players: 60, sold: 12, updated: 7 },
];

test("an auction named in the question is found, and words every league has find none", () => {
  const codes = (q: string) => auctionsNamed(q, LIST).map((a) => a.code);
  assert.deepEqual(codes("Hariyadhana premier league auction live"), ["aaaaaaaaaaaa"]);
  assert.deepEqual(codes("hariyadhana auction"), ["aaaaaaaaaaaa"]);
  assert.deepEqual(codes("yuva auction link"), ["bbbbbbbbbbbb"]);
  assert.deepEqual(codes("Yuva box cricket league season 17 auction"), ["bbbbbbbbbbbb"]);
  assert.deepEqual(codes("nashik premier league auction result"), ["cccccccccccc"]);
  assert.deepEqual(codes("saraf auction"), ["dddddddddddd"]);
  // Nothing that names one league.
  for (const q of ["auction", "auction live", "premier league auction", "cricket league auction 2026", "how to host auction", "is the auction possible from remotly by owne?", "auction season 17", "box cricket auction"])
    assert.deepEqual(codes(q), [], q);
  // A word that is in no name, with the rest generic, finds nothing.
  assert.deepEqual(codes("Kolhapur premier league auction"), []);
  // Two that match as well: the name with no words the question lacks comes first.
  const two: NamedAuction[] = [{ ...LIST[0], code: "eeeeeeeeeeee", name: "HARIYADHANA PREMIER LEAGUE 2", updated: 99 }, LIST[0]];
  assert.deepEqual(auctionsNamed("Hariyadhana premier league auction live", two).map((a) => a.code), ["aaaaaaaaaaaa", "eeeeeeeeeeee"]);
});

test("the list is read only for a question that could name one auction", () => {
  for (const q of ["Hariyadhana premier league auction live", "yuva auction link", "saraf auction"]) assert.ok(namesAnAuction(q), q);
  for (const q of ["auction", "Do auction", "auction live", "premier league auction", "cricket auction 2026", "watch auction"]) assert.ok(!namesAnAuction(q), q);
});

test("a found auction is answered with its own page and how it stands", () => {
  const a = namedAuctionAnswer(auctionsNamed("Hariyadhana premier league auction live", LIST));
  assert.equal(a.card.href, "/auction/aaaaaaaaaaaa");
  assert.equal(a.card.name, "HARIYADHANA PREMIER LEAGUE");
  assert.equal(a.reply, "Here it is: HARIYADHANA PREMIER LEAGUE, live now · 40 of 140 players sold. Open it below to follow it live.");
  assert.equal(a.card.tagline, "Live now · 40 of 140 players sold");
  assert.equal(namedAuctionAnswer([LIST[1]]).reply, "Here it is: YUVA BOX CRICKET LEAGUE - Season 17, not started yet. Open it below to follow it live.");
  assert.match(namedAuctionAnswer([LIST[3]]).reply, /paused · 12 of 60 players sold/);
  assert.match(namedAuctionAnswer([LIST[0], LIST[2]]).reply, /Also: Nashik Premier League \(finished\), on TapTurf's Auctions page\./);
  for (const f of a.followups) assert.ok(auctionAsk(f, true), f);
  for (const s of [a.reply, a.card.tagline, a.card.note]) {
    assert.ok(!/book/i.test(s) && !s.includes("!") && !/[\u2013\u2014]/.test(s), s);
    for (const re of BANNED_COPY) assert.ok(!re.test(s), `${re}: ${s}`);
  }
});

test("watching: the public auctions live right now, each said as it stands, or that none is", () => {
  const a = liveAuctionsAnswer(LIST);
  // Running before paused; one that is set up or finished is not live.
  assert.deepEqual(a.found, ["aaaaaaaaaaaa", "dddddddddddd"]);
  assert.equal(a.kind, "watch");
  assert.equal(a.card.href, "/auction/aaaaaaaaaaaa");
  assert.equal(a.card.name, "HARIYADHANA PREMIER LEAGUE");
  assert.equal(a.card.tagline, "Live now · 40 of 140 players sold");
  assert.equal(a.reply, "HARIYADHANA PREMIER LEAGUE is live now · 40 of 140 players sold. Open it below to watch. Also: Saraf Cup 2026 (paused), on TapTurf's Auctions page (tapturf.in/auctions).");
  assert.equal(liveAuctionsAnswer([LIST[3]]).reply, "Saraf Cup 2026 is paused · 12 of 60 players sold. Open it below to watch.");
  // The newest of two that are running comes first, and at most three are named.
  const many = [1, 2, 3, 4].map((n): NamedAuction => ({ ...LIST[0], code: `live${n}`, name: `League ${n}`, updated: n }));
  assert.deepEqual(liveAuctionsAnswer(many).found, ["live4", "live3", "live2"]);
  // None live (the list holds public auctions only, so a private one is never here): said plainly, with the Auctions page.
  for (const list of [[], [LIST[1], LIST[2]]]) {
    const none = liveAuctionsAnswer(list);
    assert.deepEqual(none.found, []);
    assert.equal(none.reply, "No public auction is live on TapTurf right now. Upcoming and finished ones are on TapTurf's Auctions page (tapturf.in/auctions). To watch a private one, open the link its organiser sent you.");
    assert.equal(none.card.href, "/auctions");
  }
  // The list could not be read: how to watch, with the Auctions page.
  const usual = auctionAnswer("watch");
  assert.match(usual.reply, /TapTurf's Auctions page \(tapturf\.in\/auctions\)/);
  assert.equal(usual.card.href, "/auctions");
  for (const x of [a, liveAuctionsAnswer([]), usual]) {
    for (const f of x.followups) assert.ok(auctionAsk(f, true), f);
    for (const t of [x.reply, x.card.name, x.card.tagline, x.card.note]) {
      assert.ok(!/book/i.test(t) && !t.includes("!") && !/[\u2013\u2014]/.test(t), t);
      for (const re of BANNED_COPY) assert.ok(!re.test(t), `${re}: ${t}`);
    }
  }
});

// ── The model, for what the words miss ──────────────────────────────────

test("the model is told TapTurf runs auctions and where", () => {
  for (const v of [9, 10] as const) assert.ok(systemPrompt({ pune: ["Baner"] }, v).includes(AUCTION_PROMPT_LINE), `router ${v}`);
  assert.ok(AUCTION_PROMPT_LINE.includes("tapturf.in/auction"));
  assert.ok(/Never say TapTurf has no auctions/.test(AUCTION_PROMPT_LINE));
  assert.ok(!/book/i.test(AUCTION_PROMPT_LINE));
});
