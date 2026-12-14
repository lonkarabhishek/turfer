import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { readdirSync, statSync } from "node:fs";
import { AUCTION_CLIPS_DIR, AUCTION_DESCRIPTION, AUCTION_FAQ, AUCTION_LEAGUE, AUCTION_NAME, AUCTION_NIGHT, AUCTION_TITLE, AUCTION_URL, auctionJsonLd, clipFiles, clipLength } from "./home";
import { REGISTRATION_SHARE_WARNING } from "./share";
import { MAX_PLAYERS, MAX_SQUAD, MAX_TEAMS } from "./types";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

test("the auction page's head: a title and a description that fit, and say what it is", () => {
  assert.equal(AUCTION_TITLE, "Cricket Player Auction App: Free Online Live Auction");
  assert.ok(`${AUCTION_TITLE} | TapTurf`.length <= 62, "the title with the site's name fits a search result");
  assert.ok(AUCTION_DESCRIPTION.length >= 120 && AUCTION_DESCRIPTION.length <= 160, `the description fits (${AUCTION_DESCRIPTION.length})`);
  for (const word of ["cricket", "player auction", "free"]) assert.ok(`${AUCTION_TITLE} ${AUCTION_DESCRIPTION}`.toLowerCase().includes(word), word);
  assert.equal(AUCTION_URL, "https://www.tapturf.in/auction");
});

test("the words keep the house's rules: nothing paid, no hurry, no invented numbers", () => {
  const all = [AUCTION_NIGHT.eyebrow, AUCTION_NIGHT.title, AUCTION_NIGHT.line, ...AUCTION_NIGHT.clips.map((c) => c.caption), AUCTION_TITLE, AUCTION_DESCRIPTION, AUCTION_NAME, AUCTION_LEAGUE.eyebrow, AUCTION_LEAGUE.title, ...AUCTION_LEAGUE.paras, AUCTION_LEAGUE.after, ...AUCTION_FAQ.flatMap((f) => [f.q, f.a])];
  for (const s of all) {
    assert.doesNotMatch(s, /book/i, `never "book": ${s}`);
    assert.doesNotMatch(s, /!/, `no exclamation mark: ${s}`);
    assert.doesNotMatch(s, /[—–]/, `no long dash: ${s}`);
    assert.doesNotMatch(s, /\b(best|no\.? ?1|number one|hurry|limited time|thousands|lakhs)\b/i, `no ranking, hurry or made-up scale: ${s}`);
  }
  // The only numbers are the auction's own limits.
  const limits = AUCTION_FAQ.find((f) => f.q.startsWith("How many teams"));
  assert.equal(limits?.a, `Up to ${MAX_TEAMS} teams and ${MAX_PLAYERS} players, with squads of up to ${MAX_SQUAD}.`);
  assert.ok(AUCTION_FAQ.some((f) => /Nothing is paid on TapTurf/.test(f.a)), "it says nothing is paid");
  assert.equal(new Set(AUCTION_FAQ.map((f) => f.q)).size, AUCTION_FAQ.length, "no question twice");
  // "Free" is said with what every account has a month and that more may cost, so the answer is the whole truth; no amount here (the terms give the example).
  const free = AUCTION_FAQ.find((f) => f.q === "Is it free?");
  assert.equal(free?.a, "Yes. Setting up an auction, running it and sharing the results are all free. Every account can start 2 auctions a month; if you need more, email us and we may ask a reasonable amount.");
  for (const f of AUCTION_FAQ) assert.doesNotMatch(f.a, /₹|rupee/i, f.q);
});

test("the structured data says what the page says: a breadcrumb, a free web application, and the page's own questions", () => {
  const ld = auctionJsonLd() as Record<string, unknown>[];
  assert.deepEqual(ld.map((x) => x["@type"]), ["BreadcrumbList", "WebApplication", "FAQPage"]);
  for (const x of ld) assert.equal(x["@context"], "https://schema.org");
  const app = ld[1] as { url: string; isAccessibleForFree: boolean; offers: { price: string; priceCurrency: string }; description: string };
  assert.deepEqual([app.url, app.isAccessibleForFree, app.offers.price, app.offers.priceCurrency, app.description], [AUCTION_URL, true, "0", "INR", AUCTION_DESCRIPTION]);
  const faq = ld[2] as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
  assert.deepEqual(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), AUCTION_FAQ.map((f) => [f.q, f.a]), "every question and answer is the visible one, in order");
  assert.equal(JSON.stringify(ld).includes("aggregateRating"), false, "no rating it does not have");
});

test("the page uses these words, is indexable, and the site links to it", () => {
  const page = read("app/auction/page.tsx");
  assert.ok(page.includes("title: AUCTION_TITLE") && page.includes("description: AUCTION_DESCRIPTION") && page.includes('alternates: { canonical: "/auction" }') && page.includes("robots: ROBOTS_INDEX"));
  assert.ok(page.includes("jsonLdHtml(auctionJsonLd())"), "the structured data is written through the escaping helper");
  const home = read("components/auction/AuctionHome.tsx");
  assert.ok(home.includes("const FAQ = AUCTION_FAQ;") && home.includes("{AUCTION_LEAGUE.title}"), "the visible FAQ and the league section are this module's");
  assert.match(home, /Run your cricket tournament&apos;s player auction/, "the headline names the sport");
  assert.ok(read("app/sitemap.ts").includes("url: `${BASE}/auction`"), "in the sitemap");
  for (const f of ["components/layout/Footer.tsx", "app/tools/page.tsx", "app/tools/cricket-tournament-scorer/page.tsx"]) assert.ok(read(f).includes('href="/auction"'), `${f} links to it`);
  // An auction's own pages stay out of search.
  assert.match(read("lib/auction/page.tsx"), /index: false/);
});

test("the clips from a real auction night: each has its file and its still, small and with no phone tags, and the words quote nobody", () => {
  const dir = join(process.cwd(), "public", AUCTION_CLIPS_DIR);
  const want: string[] = [];
  for (const c of AUCTION_NIGHT.clips) {
    const f = clipFiles(c);
    assert.equal(f.video, `/auction/clips/${c.key}.mp4`);
    assert.equal(f.still, `/auction/clips/${c.key}.webp`);
    want.push(`${c.key}.mp4`, `${c.key}.webp`);
    const video = readFileSync(join(process.cwd(), "public", f.video));
    assert.ok(video.length < 3_000_000, `${f.video} is under 3 MB (${video.length})`);
    assert.equal(video.subarray(4, 8).toString("latin1"), "ftyp", `${f.video} is an mp4`);
    // Ready to play from its first bytes: the index comes before the pictures.
    assert.ok(video.indexOf("moov") > 0 && video.indexOf("moov") < video.indexOf("mdat"), `${f.video} starts with its index`);
    // Nothing the phone wrote: where it was filmed, when, on what.
    for (const tag of ["com.apple.quicktime", "\u00a9xyz", "location", "Apple", "iPhone"]) assert.equal(video.indexOf(tag), -1, `${f.video} carries no "${tag}"`);
    const still = readFileSync(join(process.cwd(), "public", f.still));
    assert.ok(still.length < 200_000, `${f.still} is under 200 KB`);
    assert.equal(still.subarray(8, 12).toString("latin1"), "WEBP");
    for (const tag of ["EXIF", "XMP "]) assert.equal(still.indexOf(tag), -1, `${f.still} carries no ${tag}`);
    assert.ok(c.seconds > 0 && c.seconds < 60 && c.caption.length <= 60, c.key);
    assert.ok(statSync(join(dir, `${c.key}.mp4`)).isFile());
  }
  assert.deepEqual(readdirSync(dir).sort(), want.sort(), "the folder holds the listed clips and nothing else");
  assert.equal(new Set(AUCTION_NIGHT.clips.map((c) => c.key)).size, AUCTION_NIGHT.clips.length);
  assert.equal(clipLength(19), "0:19");
  assert.equal(clipLength(9), "0:09");
  assert.equal(clipLength(75), "1:15");
  // Nobody in the clips says anything about TapTurf, so nothing here is put in anyone's mouth.
  for (const s of [AUCTION_NIGHT.eyebrow, AUCTION_NIGHT.title, AUCTION_NIGHT.line, ...AUCTION_NIGHT.clips.map((c) => c.caption)]) {
    assert.doesNotMatch(s, /["\u201c\u201d]|\b(said|says|loved|testimonial|review)\b/i, s);
  }
  assert.match(AUCTION_NIGHT.line, /Two short clips/, "two, as counted");
  assert.equal(AUCTION_NIGHT.clips.length, 2);
  // Body only: the page's head and structured data do not name the league or the clips.
  assert.doesNotMatch(JSON.stringify(auctionJsonLd()) + AUCTION_TITLE + AUCTION_DESCRIPTION, /Yuva|clip|video/i);
  const page = read("components/auction/AuctionNight.tsx");
  assert.match(page, /preload="none"/, "a clip is fetched only when someone plays it");
  assert.doesNotMatch(page, /autoPlay|autoplay/, "and never starts by itself");
});

test("the Share tab warns the organiser before the registration link goes out, in the app's exact words", () => {
  assert.equal(REGISTRATION_SHARE_WARNING, "Share it responsibly: anyone who has the link can apply.");
  assert.doesNotMatch(REGISTRATION_SHARE_WARNING, /book|!|[—–]/i);
  const tab = read("components/auction/desk/ShareTab.tsx");
  assert.match(tab, /import \{ REGISTRATION_SHARE_WARNING \} from "@\/lib\/auction\/share"/);
  // On the player registration card, once, and never typed out a second time.
  const card = tab.slice(tab.indexOf('title="Player registration"'), tab.indexOf("Team owners"));
  assert.equal(card.split("{REGISTRATION_SHARE_WARNING}").length - 1, 1, "on the registration card");
  assert.equal(tab.split("REGISTRATION_SHARE_WARNING").length - 1, 2, "the import and the one use");
  assert.doesNotMatch(tab, /Share it responsibly/, "the words live in lib/auction/share.ts only");
});
