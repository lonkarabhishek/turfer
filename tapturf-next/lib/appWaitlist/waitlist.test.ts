import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { bottomBarOf } from "../nav/bottomBar";
import { bannedCopy } from "../seo/defaults";
import type { LiveWho } from "../live/gate";
import {
  ANNOUNCE_COPY, ANNOUNCE_IOS_COPY, APP_COPY, APP_PREPAINT_JS, IOS_ATTR, appleVisitor, CHAPTERS, CLOSED_FOR_MS, DEVICE_KEY, FOUNDING_MEANING, NO_DEVICE, NO_STATE, OFF_FOR_MS, QUIET_ATTR, STAT_FLOORS, appHref, barHidden, codeOf, countWords, deviceQuiet, emailOk, labelOf, mergeArrival, nameOk,
  COUNT_MS, COUNT_STAGGER_MS, IOS_STORE_URL, STATS_AGAIN_MS, countAt, iosLink, joinPlatform, parseJoin, placeOf, readArrival, referralUrl, referredWords, shareText, stateFromJson, stateOn, statsShown, stepOf, toArrival, toDevice, toMine, toState, whatsappUrl, type AppState,
} from "./waitlist";
import { APP_SHOTS, SHOTS_DIR, SIDE_ART, hasShots, shotOf, type ShotKey } from "./shots";
import { APP_FAQ, CLAIM_APP_LINE } from "../appFaq";
import { claimCopyProblem } from "../turfPage/claimPrompts";
import { CSV_HEADER, conversion, csvCell, csvOf, errorWords, foldLine, parseSendBody, parseSetBody, toRows, toTotals, whenWords } from "./admin";
import { launchMail, offUrlOf, resendBody, storeUrlOk } from "./mail";
import { getMine, getOff, offPage, postEvent, postJoin, postOff } from "./route";

// ── Words ──

const strings = (x: unknown, out: string[] = []): string[] => {
  if (typeof x === "string") out.push(x);
  else if (typeof x === "function") out.push(String((x as (n: string) => string)("Asha")));
  else if (x && typeof x === "object") for (const v of Object.values(x)) strings(v, out);
  return out;
};
const ALL = [...strings(APP_COPY), ...strings(CHAPTERS), ...strings(ANNOUNCE_COPY), ...strings(ANNOUNCE_IOS_COPY), FOUNDING_MEANING];

test("every word a visitor reads keeps the house rules", () => {
  assert.ok(ALL.length > 80);
  for (const s of ALL) {
    assert.equal(bannedCopy(s), null, `banned phrase in: ${s}`);
    assert.doesNotMatch(s, /book/i, `"book" in: ${s}`);
    assert.doesNotMatch(s, /!/, `an exclamation mark in: ${s}`);
    assert.doesNotMatch(s, /[—–]/, `a dash in: ${s}`);
    // No date, no "available now", no hurry, no scarcity.
    assert.doesNotMatch(s, /\b(20\d\d|january|february|march|april|june|july|august|september|october|november|december|next (week|month)|download now|available now|out now|spots? left|last chance|don'?t miss|only \d+)\b/i, `a date, availability or hurry in: ${s}`);
  }
});

test("the hero keeps the brief's headline, and says the iPhone app is out", () => {
  // The site owner's brief of 11 Dec 2026 for the headline and the confirmation; his words of 19 Dec 2026 for the rest.
  assert.deepEqual([...APP_COPY.headline], ["Your game.", "Your turf.", "Your app."]);
  assert.equal(APP_COPY.sub, "Everything you love about TapTurf, right in your pocket. A whole new way to play, compete and connect.");
  assert.equal(APP_COPY.eyebrow, "NOW ON IPHONE");
  assert.equal(APP_COPY.iosGet, "Get it on the App Store");
  assert.equal(APP_COPY.primary, "On Android? Join the waitlist");
  assert.equal(APP_COPY.submit, "Join the Android waitlist");
  assert.equal(APP_COPY.doneTitle, "You're on the team.");
  assert.equal(APP_COPY.doneLine, "You're officially on the TapTurf app waitlist. We'll let you know when it's time to play.");
  // The bar's words for everyone but an iPhone or Safari: the brief's until 19 Dec 2026, then his "Yes to both" (no page says the iPhone app is still to come).
  assert.equal(`${ANNOUNCE_COPY.line} ${ANNOUNCE_COPY.link}`, "The TapTurf app is on iPhone. Android is next. Join the Android waitlist");
  const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8");
  const page = read("app/app/page.tsx");
  assert.match(page, /const TITLE = "The TapTurf App: Now on iPhone, Coming Soon to Android";/);
  assert.doesNotMatch(`${page.replace(/^\/\/.*$/gm, "")}${read("app/api/og/app/route.tsx").replace(/^\/\/.*$/gm, "")}`, /Coming Soon to iPhone|coming to iPhone|Coming soon to iPhone|THE NEXT INNINGS/);
  assert.match(read("app/api/og/app/route.tsx"), /const EYEBROW = APP_COPY\.eyebrow;/);
  assert.match(read("components/layout/Header.tsx"), />New<\/span>/);
  assert.doesNotMatch(`${read("components/layout/Header.tsx")}${read("components/layout/HeaderMenu.tsx")}${read("components/layout/Footer.tsx")}`.replace(/\/\/.*$|\{\/\*.*\*\/\}/gm, ""), /coming soon\)|>Soon</);
});

test("the story is what the app's build does, and nothing for turf owners", () => {
  assert.deepEqual(CHAPTERS.map((c) => c.id), ["turfs", "games", "players", "live", "tournament", "auction", "tools"]);
  for (const c of CHAPTERS) assert.doesNotMatch(`${c.title} ${c.line} ${c.points.join(" ")}`, /owner tools|manage your turf|myTapturf|slots editor/i);
  assert.match(APP_COPY.owners, /myTapturf stays on tapturf\.in/);
  assert.match(APP_COPY.storyNote, /still being built/);
});

test("an iPhone is given the App Store's link, and the waitlist is Android's alone", () => {
  // The site owner, 19 Dec 2026: "take waitlist for only android not apple / For apple just give them the link".
  assert.equal(IOS_STORE_URL, "https://apps.apple.com/us/app/tapturf/id6846764214");
  assert.equal(toState({ r: "ok", ios_url: IOS_STORE_URL })?.ios, IOS_STORE_URL, "the link is one the page's own rule takes");
  assert.equal(iosLink(NO_STATE), IOS_STORE_URL, "with nothing saved in the admin, and when the database was not read");
  assert.equal(iosLink(null), IOS_STORE_URL);
  assert.equal(iosLink({ ios: "https://apps.apple.com/in/app/tapturf/id1" }), "https://apps.apple.com/in/app/tapturf/id1", "a link saved in the admin wins");
  // A join from the page is for Android; an account that joined for iPhone and adds Android keeps both.
  assert.equal(joinPlatform(NO_DEVICE), "android");
  assert.equal(joinPlatform({ joined: false, platform: "ios" }), "android");
  assert.equal(joinPlatform({ joined: true, platform: "ios" }), "both");
  assert.equal(joinPlatform({ joined: true, platform: "both" }), "both");
  assert.equal(joinPlatform({ joined: true, platform: "android" }), "android");
  // Nothing a visitor reads says the iPhone app is still to come, and nothing asks which phone.
  for (const s of ALL) assert.doesNotMatch(s, /coming to iPhone|iPhone and Android|^your phone$/i, s);
  assert.equal("platformLabel" in APP_COPY, false);
  const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8");
  const form = read("components/app/WaitlistForm.tsx");
  assert.doesNotMatch(form, /role="radio"|PLATFORMS|guessPlatform|userAgent/, "no phone is asked or guessed");
  assert.match(form, /const platform = joinPlatform\(device\);/);
  assert.match(form, /href=\{ios\}/);
  assert.match(form, /data-app-ios/);
  assert.match(form, /data-app-done-ios/);
  const view = read("components/app/AppPageView.tsx");
  assert.match(view, /const ios = iosLink\(state\);/);
  assert.match(view, /<HeroCtas ios=\{ios\} android=\{state\.android\} \/>/);
  assert.match(view, /<WaitlistForm foundingOpen=\{state\.foundingOpen\} ios=\{ios\} \/>/);
  assert.doesNotMatch(view, /data-app-platform="ios"/, "no Coming soon for iPhone");
  const hero = read("components/app/HeroCtas.tsx");
  assert.match(hero, /<a href=\{ios\} rel="noopener"/);
  assert.match(hero, /href="#join"/);
  // The route is as it was: a join an older open page sends for iPhone still stands, and gets the launch email with the link.
  assert.deepEqual(parseJoin({ platform: "ios", name: "Dev Patel", email: "dev@example.test" }, false) && "ok", "ok");
});

test("claiming a turf says it then shows in the app, and the turf FAQs say there is an app", () => {
  // The site owner, 19 Dec 2026: "for claiming turfs in the web, add that Claim turfs now, so that it will be available on the app / Also everywhere in faqs mention that".
  assert.equal(CLAIM_APP_LINE, "Claim your turf now so it shows in the TapTurf app. The app lists only claimed turfs.");
  for (const s of [CLAIM_APP_LINE, APP_FAQ.q, APP_FAQ.a]) {
    assert.equal(claimCopyProblem(s), null, s);
    assert.equal(bannedCopy(s), null, s);
    assert.doesNotMatch(s, /!|[—–]/, s);
  }
  assert.match(APP_FAQ.a, /on the App Store for iPhone/);
  assert.match(APP_FAQ.a, /Android is on the way/);
  assert.match(APP_FAQ.a, /claim its page now on myTapturf \(tapturf\.in\/my\)/);
  const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8");
  // Where a turf is claimed: its page's invite, the question from a claim link, myTapturf signed out and its search, the contact page, and Ask's steps for owners.
  assert.match(read("components/turf/ClaimInvite.tsx"), /data-claim-app="">\{CLAIM_APP_LINE\}/);
  const my = read("components/my/MyHome.tsx");
  assert.equal((my.match(/CLAIM_APP_LINE/g) ?? []).length, 4, "imported, and said in three places");
  assert.match(read("app/contact/page.tsx"), /\{CLAIM_APP_LINE\}/);
  assert.equal((read("lib/ask/ownerHelp.ts").match(/CLAIM_APP_LINE/g) ?? []).length, 6, "imported, and in the notes of the four answers about claiming (one of them has two forms)");
  // The FAQs about finding a turf: the near-me page, every sport-in-a-city page, every court-near-me page.
  assert.match(read("app/turf-near-me/page.tsx"), /\n    APP_FAQ,\n  \];/);
  assert.match(read("lib/sportCity.ts"), /faq\.push\(APP_FAQ\);/);
  assert.match(read("lib/near/courtNearMe.ts"), /\n    APP_FAQ,\n  \];/);
  // And, on his "Yes to both" the same day, the other FAQs: every tool's page, the auction page, a tournament's page.
  assert.match(read("components/tools/ToolPage.tsx"), /const faq = ownFaq\.length \? \[\.\.\.ownFaq, APP_FAQ\] : ownFaq;/);
  assert.match(read("lib/auction/home.ts"), /\n  APP_FAQ,\n\];/);
  assert.match(read("lib/tournament/faq.ts"), /out\.push\(\{ id: "app", q: APP_FAQ\.q, a: APP_FAQ\.a, link: \{ href: "\/app", label: "The TapTurf app" \} \}\);\n  return out;/);
});

// ── A join ──

test("a name and an email, as the database takes them", () => {
  for (const n of ["Dev Patel", "Aa", "आशा राव", "O'Neil-Smith Jr."]) assert.ok(nameOk(n), n);
  for (const n of ["D", "x".repeat(61), "Dev 9820000001", "dev@x", "http://x", "<b>", "a;b", "Dev\nPatel"]) assert.ok(!nameOk(n), n);
  for (const e of ["dev@example.test", "a.b+c@d.co"]) assert.ok(emailOk(e), e);
  for (const e of ["dev", "dev@", "dev@example", "d v@example.test", "a@b.c", "dev@example.test,x@y.z", "<dev@example.test>", `${"x".repeat(250)}@e.test`]) assert.ok(!emailOk(e), e);
});

test("parseJoin: a guest's fields, an account's none, the trap, the labels", () => {
  assert.equal(parseJoin(null, false), null);
  assert.equal(parseJoin([], false), null);
  assert.equal(parseJoin({ website: "x", platform: "ios" }, false), "trap");
  assert.deepEqual(parseJoin({ platform: "windows", name: "", email: "" }, false), { errors: ["platform", "name", "email"] });
  assert.deepEqual(parseJoin({ platform: "ios", name: "Dev", email: "nope" }, false), { errors: ["email"] });
  assert.deepEqual(parseJoin({ platform: "both", name: "  Dev   Patel ", email: " Dev@Example.TEST ", ref: "a1b2c3d4e5", via: "Toss", source: "whatsapp", utm: { source: "IG", medium: "story", campaign: "bad value", x: "y" } }, false), {
    join: { name: "Dev Patel", email: "dev@example.test", platform: "both", ref: "a1b2c3d4e5", via: "toss", source: "whatsapp", utm: { source: "ig", medium: "story" } },
  });
  // Signed in: whatever the body says of a name is never read; an address is, when one was typed (a phone sign-in types one).
  assert.deepEqual(parseJoin({ platform: "android", name: "Someone Else", email: " Else@Example.TEST ", ref: "nope" }, true), { join: { name: null, email: "else@example.test", platform: "android", ref: null, via: null, source: null, utm: null } });
  assert.deepEqual(parseJoin({ platform: "android", name: "Someone Else" }, true), { join: { name: null, email: null, platform: "android", ref: null, via: null, source: null, utm: null } });
  assert.deepEqual(parseJoin({ platform: "android", email: "   " }, true), { join: { name: null, email: null, platform: "android", ref: null, via: null, source: null, utm: null } });
  assert.deepEqual(parseJoin({ platform: "android", name: "D", email: "nope" }, true), { errors: ["email"] });
  assert.equal(codeOf("A1B2C3D4E5"), null);
  assert.equal(labelOf("a b", 24), null);
  assert.equal(labelOf("x".repeat(25), 24), null);
});

test("where a visitor came from", () => {
  assert.deepEqual(readArrival("?ref=a1b2c3d4e5&from=toss&utm_source=whatsapp&utm_medium=Share&utm_campaign=launch_1", "https://example.org/x", "www.tapturf.in"), { ref: "a1b2c3d4e5", via: "toss", source: "whatsapp", utm: { source: "whatsapp", medium: "share", campaign: "launch_1" } });
  assert.deepEqual(readArrival("", null, "www.tapturf.in"), { ref: null, via: null, source: "direct", utm: null });
  assert.equal(readArrival("", "https://www.google.com/", "www.tapturf.in").source, "google");
  // From another TapTurf page: how they first arrived isn't known here.
  assert.equal(readArrival("?from=nav", "https://www.tapturf.in/games", "www.tapturf.in").source, null);
  assert.equal(readArrival("?ref=nope&from=Bad Place", null, "www.tapturf.in").ref, null);
  const first = { ref: "a1b2c3d4e5", via: null, source: "instagram", utm: null };
  assert.deepEqual(mergeArrival(first, { ref: "ffffffffff", via: "nav", source: null, utm: { source: "x" } }), { ref: "a1b2c3d4e5", via: "nav", source: "instagram", utm: { source: "x" } });
  assert.deepEqual(toArrival(JSON.stringify({ ref: "<script>", via: "nav", source: "google", utm: { source: "A B" } })), { ref: null, via: "nav", source: "google", utm: null });
  assert.equal(toArrival("not json"), null);
});

test("sharing", () => {
  const url = referralUrl("https://www.tapturf.in", "a1b2c3d4e5");
  assert.equal(url, "https://www.tapturf.in/app?ref=a1b2c3d4e5");
  assert.ok(shareText(url).endsWith(url));
  assert.equal(bannedCopy(shareText(url)), null);
  assert.ok(whatsappUrl(shareText(url)).startsWith("https://wa.me/?text="));
  assert.deepEqual([referredWords(0), referredWords(1), referredWords(12), referredWords(NaN)], [null, "1 teammate joined with your link.", "12 teammates joined with your link.", null]);
});

// ── State and numbers ──

const STATE: AppState = { announce: true, count: null, foundingOpen: true, ios: null, android: null, stats: { players: 1287, turfs: 4316, cities: 232, games: 97, auctions: 26 } };

test("the state is read without trusting it, and a store link is only a store's", () => {
  assert.equal(toState(null), null);
  assert.equal(toState({ r: "unavailable" }), null);
  const s = toState({ r: "ok", announce: true, count: 250, founding_open: false, ios_url: "https://apps.apple.com/in/app/tapturf/id1", android_url: "https://evil.example/play.google.com", players: 1287.9, games: -3, auctions: "26" }, 4316, 232);
  assert.deepEqual(s, { announce: true, count: 250, foundingOpen: false, ios: "https://apps.apple.com/in/app/tapturf/id1", android: null, stats: { players: 1287, turfs: 4316, cities: 232, games: null, auctions: null } });
  assert.deepEqual(stateFromJson(JSON.parse(JSON.stringify(s))), s);
  assert.throws(() => stateFromJson(null));
  assert.equal(stateFromJson({ ios: "javascript:alert(1)", android: "http://play.google.com/x" }).ios, null);
});

test("a number shows only from its floor, and the waitlist's only when the database sent it", () => {
  assert.deepEqual(statsShown(STATE).map((s) => `${countWords(s.n)} ${s.label}`), ["1,287 players on TapTurf", "4,316 turfs listed", "232 cities", "97 games hosted", "26 player auctions run"]);
  const low: AppState = { ...STATE, stats: { players: STAT_FLOORS.players - 1, turfs: null, cities: 19, games: 49, auctions: 19 } };
  assert.deepEqual(statsShown(low), []);
  assert.deepEqual(statsShown({ ...low, count: 640 }).map((s) => s.label), ["on the app waitlist"]);
  assert.deepEqual(statsShown(NO_STATE), []);
  assert.equal(countWords(123456), "1,23,456");
});

// ── This device, and the announcement ──

test("the device's note is read back without trusting it", () => {
  assert.deepEqual(toDevice(null), NO_DEVICE);
  assert.deepEqual(toDevice("{"), NO_DEVICE);
  assert.deepEqual(toDevice(JSON.stringify({ joined: true, code: "a1b2c3d4e5", platform: "ios", account: 1, founding: true, closedAt: "x", askedAt: 5, askedFor: "22222222-2222-4222-8222-000000000001" })), { joined: true, code: "a1b2c3d4e5", platform: "ios", account: false, founding: true, closedAt: null, iosClosedAt: null, offAt: null, askedAt: 5, askedFor: "22222222-2222-4222-8222-000000000001" });
  assert.equal(toDevice(JSON.stringify({ code: "<b>", platform: "windows" })).code, null);
});

test("the bar is on every page but the app's own, the admin, myTapturf, sign-in and the auction board", () => {
  for (const p of ["/", "/games", "/turfs", "/turf/kings-turf", "/tools/cricket-toss", "/live/abc123def456", "/tournament/abc123def456", "/auction/abc123def456", "/auction/abc123def456/bid", "/u/asha_rao", "/dashboard", "/privacy", "/blog/x"]) assert.equal(barHidden(p), false, p);
  for (const p of ["/app", "/app/", "/app/off", "/admin", "/admin/x", "/my", "/my/turf/1", "/login", "/auction/abc123def456/screen"]) assert.equal(barHidden(p), true, p);
  assert.equal(barHidden("/apple"), false);
  const places: Record<string, string> = { "/": "home", "/auctions": "auction", "/auction": "auction", "/auction/abc123def456": "auction", "/tools/cricket-toss": "toss", "/live": "scorecard", "/live/abc123def456/": "scorecard", "/tools/cricket-scorecard-maker": "scorecard", "/tournament/abc123def456": "tournament", "/u/asha_rao": "profile", "/dashboard": "profile", "/games": "top", "/turfs": "top", "/blog/x": "top" };
  for (const [p, place] of Object.entries(places)) assert.equal(placeOf(p), place, p);
  assert.equal(appHref("top"), "/app?from=top");
  assert.deepEqual([stepOf("view"), stepOf("announce_close"), stepOf("joined"), stepOf(null)], ["view", "announce_close", null, null]);
});

test("a device keeps the bar away once it joined, closed it, or was told it is off", () => {
  const now = 1_800_000_000_000;
  assert.equal(deviceQuiet(NO_DEVICE, now), false);
  assert.equal(deviceQuiet({ ...NO_DEVICE, joined: true }, now), true, "they joined: never again");
  assert.equal(deviceQuiet({ ...NO_DEVICE, closedAt: now - CLOSED_FOR_MS + 1 }, now), true, "closed lately");
  assert.equal(deviceQuiet({ ...NO_DEVICE, closedAt: now - CLOSED_FOR_MS }, now), false, "sixty days on");
  assert.equal(deviceQuiet({ ...NO_DEVICE, offAt: now - OFF_FOR_MS + 1 }, now), true, "the admin had it off when this device last looked");
  assert.equal(deviceQuiet({ ...NO_DEVICE, offAt: now - OFF_FOR_MS }, now), false, "a day on, it looks again");
  assert.equal(stateOn(null), null, "nothing read yet: the bar stays as the page drew it");
  assert.equal(stateOn(STATE), true);
  assert.equal(stateOn({ ...STATE, announce: false }), false, "the admin turned it off");
  assert.equal(stateOn({ ...STATE, ios: "https://apps.apple.com/x", android: "https://play.google.com/store/apps/details?id=x" }), false, "the app is out on both");
  assert.equal(stateOn({ ...STATE, ios: "https://apps.apple.com/x" }), true, "still coming on one");
});

const UA = {
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1",
  ipad: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
  macChrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  android: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  windowsEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  firefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
};

test("on an iPhone, an iPad or Safari the bar is the App Store's, with a close of its own", () => {
  // The site owner, 19 Dec 2026: "if someone is opening from safari or iphone, show the app store link at the top".
  assert.deepEqual(Object.entries(UA).map(([k, ua]) => `${k}:${appleVisitor(ua)}`), ["iphone:true", "iphoneChrome:true", "ipad:true", "macChrome:false", "android:false", "windowsEdge:false", "firefox:false"]);
  assert.equal(appleVisitor(null), false);
  assert.equal(`${ANNOUNCE_IOS_COPY.line} ${ANNOUNCE_IOS_COPY.link}`, "The TapTurf app is on the App Store. Get it for iPhone");
  const now = 1_800_000_000_000;
  assert.equal(deviceQuiet(NO_DEVICE, now, true), false);
  assert.equal(deviceQuiet({ ...NO_DEVICE, joined: true }, now, true), false, "joined the waitlist before the app was out: still told it is out");
  assert.equal(deviceQuiet({ ...NO_DEVICE, closedAt: now - 1000 }, now, true), false, "closing the waitlist's bar did not close this one");
  assert.equal(deviceQuiet({ ...NO_DEVICE, iosClosedAt: now - CLOSED_FOR_MS + 1 }, now, true), true, "closed lately");
  assert.equal(deviceQuiet({ ...NO_DEVICE, iosClosedAt: now - CLOSED_FOR_MS }, now, true), false, "sixty days on");
  assert.equal(deviceQuiet({ ...NO_DEVICE, iosClosedAt: now - 1000 }, now), false, "and closing this one does not close the waitlist's");
  assert.equal(deviceQuiet({ ...NO_DEVICE, offAt: now - 1000 }, now, true), true, "the admin's switch hides both");
  assert.equal(toDevice(JSON.stringify({ iosClosedAt: 7 })).iosClosedAt, 7);
  const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8");
  const bar = read("components/app/AppAnnounce.tsx");
  assert.match(bar, /data-app-bar="waitlist"/);
  assert.match(bar, /<a href=\{iosLink\(state\)\} rel="noopener" data-app-bar="ios"/);
  assert.match(bar, /saveDevice\(\{ iosClosedAt: Date\.now\(\) \}\)/);
  assert.match(read("app/globals.css"), /html\[data-app-ios\] \[data-app-bar="waitlist"\],\s+html:not\(\[data-app-ios\]\) \[data-app-bar="ios"\] \{\s+display: none;/);
});

test("the lines that run before the first paint mark <html> by the same rule", () => {
  assert.doesNotMatch(APP_PREPAINT_JS, /=>|\blet\b|\bconst\b|`/, "ES5, so every browser runs it");
  const marks = (stored: unknown, now: number, ua?: string): string[] => {
    const out: string[] = [];
    const sandbox = {
      window: { ...(ua === undefined ? {} : { navigator: { userAgent: ua } }), localStorage: { getItem: (k: string) => (k === DEVICE_KEY && stored !== undefined ? (typeof stored === "string" ? stored : JSON.stringify(stored)) : null) } },
      document: { documentElement: { setAttribute: (k: string, v: string) => { out.push(`${k}=${v}`); } } },
      Date: { now: () => now },
      JSON,
    };
    vm.runInNewContext(APP_PREPAINT_JS, sandbox);
    return out;
  };
  const run = (stored: unknown, now: number): string | null => marks(stored, now).at(-1) ?? null;
  const now = 1_800_000_000_000;
  const cases: [unknown, boolean][] = [
    [undefined, false], [{}, false], ["not json", false], [null, false],
    [{ joined: true }, true], [{ joined: "yes" }, false],
    [{ closedAt: now - 1000 }, true], [{ closedAt: now - CLOSED_FOR_MS }, false], [{ closedAt: "x" }, false],
    [{ offAt: now - 1000 }, true], [{ offAt: now - OFF_FOR_MS }, false],
  ];
  for (const [stored, quiet] of cases) {
    assert.equal(run(stored, now), quiet ? `${QUIET_ATTR}=1` : null, JSON.stringify(stored));
    if (stored && typeof stored === "object") assert.equal(deviceQuiet(toDevice(JSON.stringify(stored)), now), quiet, `the same answer as the page's own rule: ${JSON.stringify(stored)}`);
  }
  // The browser's own name: an iPhone, an iPad or Safari is marked, whatever the device remembers; and its quiet rule is the App Store bar's.
  for (const [k, ua] of Object.entries(UA)) assert.equal(marks(undefined, now, ua).includes(`${IOS_ATTR}=1`), appleVisitor(ua), k);
  const iosCases: [unknown, boolean][] = [[{ joined: true }, false], [{ closedAt: now - 1000 }, false], [{ iosClosedAt: now - 1000 }, true], [{ iosClosedAt: now - CLOSED_FOR_MS }, false], [{ offAt: now - 1000 }, true], [null, false]];
  for (const [stored, quiet] of iosCases) {
    assert.deepEqual(marks(stored, now, UA.iphone), quiet ? [`${IOS_ATTR}=1`, `${QUIET_ATTR}=1`] : [`${IOS_ATTR}=1`], JSON.stringify(stored));
    if (stored) assert.equal(deviceQuiet(toDevice(JSON.stringify(stored)), now, true), quiet, `the same answer as the page's own rule: ${JSON.stringify(stored)}`);
  }
  assert.deepEqual(marks({ iosClosedAt: now - 1000 }, now, UA.android), [], "another phone is not hidden by the App Store bar's close");
  // A storage that throws leaves the bar as it is.
  assert.doesNotThrow(() => vm.runInNewContext(APP_PREPAINT_JS, { window: { get localStorage(): never { throw new Error("blocked"); } }, document: {}, Date, JSON }));
  const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8");
  assert.match(read("app/layout.tsx"), /__html: APP_PREPAINT_JS/);
  assert.match(read("app/globals.css"), /html\[data-app-quiet\] \[data-app-topbar\] \{\s+display: none;/);
  assert.match(read("components/app/AppAnnounce.tsx"), /data-app-topbar=""/);
});

test("the phone's bottom bar: none on the app's page, dark on the auction's dark pages", () => {
  assert.equal(bottomBarOf("/app"), "none");
  assert.equal(bottomBarOf("/app/"), "none");
  for (const p of ["/auction", "/auction/abc123def456", "/auction/abc123def456/bid"]) assert.equal(bottomBarOf(p), "dark", p);
  for (const p of ["/", "/games", "/auctions", "/auction/new", "/auction/abc123def456/manage", "/auction/abc123def456/register", "/apple", "/tournament/abc123def456", "/live/abc123def456"]) assert.equal(bottomBarOf(p), "light", p);
});

test("mine", () => {
  assert.equal(toMine(null), null);
  assert.deepEqual(toMine({ r: "ok", joined: false }), { joined: false });
  assert.deepEqual(toMine({ r: "ok", joined: true, code: "a1b2c3d4e5", platform: "both", founding: true, account: true, referred: 3 }), { joined: true, code: "a1b2c3d4e5", platform: "both", founding: true, account: true, referred: 3 });
  assert.equal(toMine({ r: "ok", joined: true, code: "nope", platform: "both" }), null);
  // Whether the account's row has an address to send to: only when the database says, and only a yes or a no.
  assert.equal(toMine({ r: "ok", joined: true, code: "a1b2c3d4e5", platform: "ios", account: true, email: false })?.email, false);
  assert.equal(toMine({ r: "ok", joined: true, code: "a1b2c3d4e5", platform: "ios", account: true, email: true })?.email, true);
  assert.equal("email" in (toMine({ r: "ok", joined: true, code: "a1b2c3d4e5", platform: "ios", account: true, email: "no" }) ?? {}), false);
});

test("a counting figure: whole numbers, never past its number, ending exactly on it", () => {
  assert.equal(countAt(0, 1301, 0), 0);
  assert.equal(countAt(0, 1301, -1), 0);
  assert.equal(countAt(0, 1301, Number.NaN), 0);
  assert.equal(countAt(0, 1301, 1), 1301);
  assert.equal(countAt(0, 1301, 7), 1301);
  assert.equal(countAt(1298, 1301, 1), 1301);
  let last = 0;
  for (let i = 0; i <= 100; i++) {
    const n = countAt(0, 4316, i / 100);
    assert.ok(Number.isInteger(n) && n >= last && n <= 4316, `${i}: ${n}`);
    last = n;
  }
  assert.equal(last, 4316);
  // Quick first, settling at the end: past half of the way in the first quarter of the time.
  assert.ok(countAt(0, 1000, 0.25) > 500 && countAt(0, 1000, 0.9) < 1000);
  // A figure that went down (an account closed) counts down to it.
  assert.ok(countAt(1301, 1298, 0.5) <= 1301 && countAt(1301, 1298, 0.5) >= 1298);
  assert.ok(COUNT_MS >= 1000 && COUNT_MS <= 2500 && COUNT_STAGGER_MS * 6 < COUNT_MS && STATS_AGAIN_MS >= 30_000);
});

// ── The routes ──

const page = (body: unknown, headers: Record<string, string> = {}, url = "https://www.tapturf.in/api/app-waitlist") =>
  new Request(url, { method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", "user-agent": "Mozilla/5.0 (iPhone)", ...headers }, body: JSON.stringify(body) });
const calls: [string, Record<string, unknown>][] = [];
const rpc = (answer: Record<string, unknown>) => async (fn: string, args: Record<string, unknown>) => {
  calls.push([fn, args]);
  return { data: answer };
};
const OK = { r: "ok", code: "a1b2c3d4e5", founding: true, account: false };
const who = (w: LiveWho) => async () => w;
const SIGNER: LiveWho = { ok: { userId: "22222222-2222-4222-8222-000000000001", method: "google" } };

test("a join: only a person on this site's page, the trap, a guest, an account, a bad sign-in", async () => {
  const deps = { key: "k", limit: () => true };
  assert.equal((await postJoin(page({}), { ...deps, key: null })).status, 503);
  calls.length = 0;
  const NOT_A_PERSON: Record<string, string>[] = [{ "user-agent": "Googlebot/2.1" }, { "sec-fetch-site": "cross-site" }, { purpose: "prefetch" }];
  for (const h of NOT_A_PERSON) assert.equal((await postJoin(page({ platform: "ios", name: "Dev", email: "dev@example.test" }, h), { ...deps, rpc: rpc(OK) })).status, 204);
  assert.equal(calls.length, 0, "nothing stored for a bot, another site or a prefetch");
  const trap = await postJoin(page({ platform: "ios", website: "http://spam.example" }), { ...deps, rpc: rpc(OK) });
  assert.deepEqual([trap.status, (await trap.json()).ok, calls.length], [200, true, 0], "the trap is told all is well and nothing is kept");
  const bad = await postJoin(page({ platform: "ios", name: "D", email: "x" }), { ...deps, rpc: rpc(OK) });
  assert.deepEqual([bad.status, await bad.json()], [400, { ok: false, error: "bad", fields: ["name", "email"] }]);
  const guest = await postJoin(page({ platform: "ios", name: "Dev Patel", email: "Dev@Example.test", via: "toss" }), { ...deps, rpc: rpc(OK) });
  assert.deepEqual([guest.status, await guest.json()], [200, { ok: true, code: "a1b2c3d4e5", founding: true, account: false, platform: "ios" }]);
  assert.deepEqual(calls.pop(), ["app_waitlist_join", { p_user_id: null, p_name: "Dev Patel", p_email: "dev@example.test", p_platform: "ios", p_ref: null, p_via: "toss", p_source: null, p_utm: null }]);
  assert.equal(guest.headers.get("cache-control"), "private, no-store");
  // Signed in: the account from the sign-in; the name typed is never sent on, the address only when one was typed.
  const acct = await postJoin(page({ platform: "android", name: "Else" }, { authorization: "Bearer t" }), { ...deps, who: who(SIGNER), rpc: rpc({ ...OK, account: true }) });
  assert.equal((await acct.json()).account, true);
  assert.deepEqual(calls.pop()?.[1], { p_user_id: "22222222-2222-4222-8222-000000000001", p_name: null, p_email: null, p_platform: "android", p_ref: null, p_via: null, p_source: null, p_utm: null });
  const typed = await postJoin(page({ platform: "android", name: "Else", email: " Else@Example.test " }, { authorization: "Bearer t" }), { ...deps, who: who(SIGNER), rpc: rpc({ ...OK, account: true }) });
  assert.equal(typed.status, 200);
  assert.deepEqual(calls.pop()?.[1], { p_user_id: "22222222-2222-4222-8222-000000000001", p_name: null, p_email: "else@example.test", p_platform: "android", p_ref: null, p_via: null, p_source: null, p_utm: null });
  // An account with no confirmed address that typed none: the database asks for one, and the page is told which field.
  const need = await postJoin(page({ platform: "android" }, { authorization: "Bearer t" }), { ...deps, who: who(SIGNER), rpc: rpc({ r: "email" }) });
  assert.deepEqual([need.status, await need.json()], [400, { ok: false, error: "bad", fields: ["email"] }]);
  calls.pop();
  // Something typed that is no address never reaches the database.
  const notOne = await postJoin(page({ platform: "android", email: "nope" }, { authorization: "Bearer t" }), { ...deps, who: who(SIGNER), rpc: rpc({ ...OK, account: true }) });
  assert.deepEqual([notOne.status, await notOne.json(), calls.length], [400, { ok: false, error: "bad", fields: ["email"] }, 0]);
  // A sign-in that was sent and is no good is never quietly a guest's join.
  const login = await postJoin(page({ platform: "ios", name: "Dev Patel", email: "dev@example.test" }, { authorization: "Bearer bad" }), { ...deps, who: who({ invalid: true }), rpc: rpc(OK) });
  assert.deepEqual([login.status, (await login.json()).error, calls.length], [401, "login", 0]);
  assert.equal((await postJoin(page({ platform: "ios" }, { authorization: "Bearer t" }), { ...deps, who: who({ unavailable: true }), rpc: rpc(OK) })).status, 503);
  assert.equal((await postJoin(page({ platform: "ios", name: "Dev Patel", email: "dev@example.test" }), { ...deps, limit: () => false, rpc: rpc(OK) })).status, 429);
  assert.equal((await postJoin(page({ platform: "ios", name: "Dev Patel", email: "dev@example.test" }), { ...deps, rpc: rpc({ r: "capped" }) })).status, 429);
  assert.equal((await postJoin(page({ platform: "ios", name: "Dev Patel", email: "dev@example.test" }), { ...deps, rpc: async () => ({ missing: true as const }) })).status, 503, "before the migration");
});

test("mine, a step's count, and the stop link", async () => {
  const deps = { key: "k", limit: () => true };
  const get = (url: string, headers: Record<string, string> = {}) => new Request(url, { headers });
  assert.deepEqual(await (await getMine(get("https://www.tapturf.in/api/app-waitlist/me"), deps)).json(), { joined: false });
  calls.length = 0;
  const mine = await getMine(get("https://www.tapturf.in/api/app-waitlist/me?code=a1b2c3d4e5"), { ...deps, rpc: rpc({ r: "ok", joined: true, code: "a1b2c3d4e5", platform: "ios", founding: true, account: false, referred: 2 }) });
  assert.equal((await mine.json()).referred, 2);
  assert.deepEqual(calls.pop(), ["app_waitlist_mine", { p_user_id: null, p_code: "a1b2c3d4e5" }]);
  await getMine(get("https://www.tapturf.in/api/app-waitlist/me?code=ffffffffff", { authorization: "Bearer t" }), { ...deps, who: who(SIGNER), rpc: rpc({ r: "ok", joined: false }) });
  assert.deepEqual(calls.pop()?.[1], { p_user_id: "22222222-2222-4222-8222-000000000001", p_code: null }, "signed in: the account, never a code from the address");
  assert.equal((await getMine(get("https://www.tapturf.in/api/app-waitlist/me", { authorization: "Bearer x" }), { ...deps, who: who({ invalid: true }) })).status, 401);

  const ev = (step: unknown, h: Record<string, string> = {}) => page({ step }, h, "https://www.tapturf.in/api/app-waitlist/event");
  assert.equal((await postEvent(ev("view"), { ...deps, rpc: rpc({ r: "ok" }) })).status, 204);
  assert.deepEqual(calls.pop(), ["app_waitlist_count", { p_step: "view" }]);
  assert.equal((await postEvent(ev("joined"), { ...deps, rpc: rpc({ r: "ok" }) })).status, 400);
  calls.length = 0;
  await postEvent(ev("view", { "user-agent": "bingbot" }), { ...deps, rpc: rpc({ r: "ok" }) });
  await postEvent(ev("view"), { ...deps, limit: () => false, rpc: rpc({ r: "ok" }) });
  assert.equal(calls.length, 0, "a bot is not counted, and past the limit the count is not taken");

  const T = "ab".repeat(32);
  const ask = offPage({ state: "ask", token: T });
  assert.equal(ask.status, 200);
  assert.match(ask.html, new RegExp(`action="/app/off\\?t=${T}"`));
  assert.doesNotMatch(ask.html, /<script|<img|http:/i, "no script, no image");
  assert.equal(offPage({ state: "gone" }).status, 404);
  assert.equal((await getOff(get("https://www.tapturf.in/app/off?t=nope"), deps)).status, 404);
  const look = await getOff(get(`https://www.tapturf.in/app/off?t=${T}`), { ...deps, rpc: rpc({ r: "ok", off: false }) });
  assert.match(await look.text(), /Stop these emails/);
  assert.deepEqual(calls.pop(), ["app_waitlist_off", { p_token: T, p_apply: false }], "looking changes nothing");
  assert.match(look.headers.get("x-robots-tag") ?? "", /noindex/);
  const one = await postOff(new Request(`https://www.tapturf.in/app/off?t=${T}`, { method: "POST", body: "List-Unsubscribe=One-Click", headers: { "content-type": "application/x-www-form-urlencoded" } }), { ...deps, rpc: rpc({ r: "ok", off: true }) });
  assert.deepEqual([one.status, await one.text()], [200, "Unsubscribed."]);
  assert.deepEqual(calls.pop(), ["app_waitlist_off", { p_token: T, p_apply: true }]);
  const button = await postOff(new Request("https://www.tapturf.in/app/off", { method: "POST", body: `t=${T}`, headers: { "content-type": "application/x-www-form-urlencoded" } }), { ...deps, rpc: rpc({ r: "ok", off: true }) });
  assert.match(await button.text(), /Done/);
  assert.equal((await postOff(new Request("https://www.tapturf.in/app/off?t=zz", { method: "POST" }), deps)).status, 404);
});

// ── The launch email ──

test("the launch email: only the store's link and the stop link, a typed name escaped", () => {
  assert.ok(storeUrlOk("ios", "https://apps.apple.com/in/app/tapturf/id1"));
  assert.ok(storeUrlOk("android", "https://play.google.com/store/apps/details?id=in.tapturf.app"));
  for (const u of ["http://apps.apple.com/x", "https://apps.apple.com.evil.test/x", "https://play.google.com/x y", "javascript:alert(1)"]) assert.ok(!storeUrlOk("ios", u) || u.startsWith("https://apps.apple.com/"), u);
  assert.ok(!storeUrlOk("ios", "https://play.google.com/store/apps/details?id=x"));
  const T = "cd".repeat(32);
  const m = launchMail({ platform: "ios", to: "dev@example.test", name: '<img src=x onerror="1"> Patel', storeUrl: "https://apps.apple.com/in/app/tapturf/id1", site: "https://www.tapturf.in", token: T });
  assert.equal(m.subject, "The TapTurf app is here for iPhone");
  assert.equal(m.offUrl, offUrlOf("https://www.tapturf.in", T));
  assert.doesNotMatch(m.html, /<img|<script|onerror="1"/, "no image, no pixel, no script, and a typed name is never markup");
  assert.match(m.text, /^Hi there,/, "a name that is no name is not used");
  const links = [...m.html.matchAll(/href="([^"]+)"/g)].map((x) => x[1].replace(/&#(\d+);/g, (_, c) => String.fromCharCode(Number(c))));
  assert.deepEqual([...new Set(links)].sort(), ["https://apps.apple.com/in/app/tapturf/id1", m.offUrl].sort(), "two links, no tracked one");
  assert.equal(bannedCopy(m.text), null);
  assert.match(launchMail({ platform: "android", to: "a@b.test", name: "Asha Rao", storeUrl: "https://play.google.com/store/apps/details?id=in.tapturf.app", site: "https://www.tapturf.in", token: T }).text, /^Hi Asha,[\s\S]*Google Play/);
  const body = resendBody({ apiKey: "k", base: "b", from: "TapTurf <hello@tapturf.in>", replyTo: "info@tapturf.in" }, m, "ios");
  assert.deepEqual(body.headers, { "List-Unsubscribe": `<${m.offUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
  assert.deepEqual(body.to, ["dev@example.test"]);
});

// ── The admin ──

test("the admin's totals, rows, CSV and what it may send", () => {
  assert.equal(toTotals(null), null);
  const t = toTotals({ total: 7, today: 1, d7: 5, d30: 7, accounts: 3, guests: 4, stopped: 1, founding: 3, referred: 1, platforms: { ios: 5, android: 1, both: 1 }, days: [{ day: "2026-12-11", n: 1, accounts: 0 }, { day: "bad", n: 9 }], sources: [{ k: "whatsapp", n: 1 }], placements: [], utm: [{ source: "ig", medium: null, campaign: "c", n: 1 }], referrers: [{ code: "a1b2c3d4e5", name: "Dev", n: 1 }], funnel: { d7: { view: 40, cta: 9, "<x>": 1 }, d30: {}, all: {} }, sends: { ios: { wants: 6, waiting: 5, sent: 0, last: null } }, sent_today: 0, settings: { announce: true, counter_min: 100, founding_until: null, send_daily_max: 0, ios_url: null, android_url: null } });
  assert.ok(t);
  assert.deepEqual([t.days.length, t.funnel.d7, t.sends.android.wants, t.settings.sendDailyMax, t.settings.counterMin], [1, { view: 40, cta: 9 }, 0, 0, 100]);
  assert.equal(foldLine(t), "7 on the list · 1 today");
  assert.deepEqual([conversion(5, 40), conversion(1, 400), conversion(5, 19)], ["13%", "0.3%", null]);
  const rows = toRows({ total: 1, rows: [{ id: "x1", at: "2026-12-11T10:35:00Z", name: '=HYPERLINK("http://x")', email: "dev@example.test", username: null, account: false, platform: "ios", code: "a1b2c3d4e5", via: "toss", source: "whatsapp", referred: 2, founding: false, stopped: true }, { id: "", at: "" }] });
  assert.equal(rows?.rows.length, 1);
  assert.equal(rows?.rows[0].typed, false);
  const typedRow = toRows({ total: 1, rows: [{ id: "x2", at: "2026-12-11T10:35:00Z", name: "Rohan", email: "rohan@example.test", typed: true, account: true, platform: "android", code: "b1b2c3d4e5" }] });
  assert.equal(typedRow?.rows[0].typed, true);
  assert.match(csvOf(typedRow?.rows ?? []).split("\r\n")[1], /,yes$/, "the CSV's last column says the address was typed by the account");
  const csv = csvOf(rows?.rows ?? []);
  assert.equal(csv.split("\r\n")[0], CSV_HEADER.join(","));
  assert.match(csv.split("\r\n")[1], /^"11 Dec, 4:05 pm","'=HYPERLINK\(""http:\/\/x""\)",dev@example\.test,,no,ios,no,a1b2c3d4e5,,2,toss,whatsapp,,,,yes,,,no$/);
  assert.deepEqual([csvCell("+1"), csvCell("a,b"), csvCell(null), csvCell("@x")], ["'+1", '"a,b"', "", "'@x"]);
  assert.equal(whenWords("2026-12-11T18:30:00Z"), "12 Dec, 12:00 am");
  assert.deepEqual(parseSetBody({ name: "announce", value: false }), { name: "announce", value: false });
  assert.deepEqual(parseSetBody({ name: "ios_url", value: "https://apps.apple.com/in/app/tapturf/id1" }), { name: "ios_url", value: "https://apps.apple.com/in/app/tapturf/id1" });
  for (const b of [{ name: "announce", value: "yes" }, { name: "counter_min", value: 0 }, { name: "send_daily_max", value: 91 }, { name: "ios_url", value: "https://example.com" }, { name: "android_url", value: "https://play.google.com/store/apps/details?id=x&y=<s>" }, { name: "founding_until", value: "soon" }, { name: "other", value: 1 }, null]) assert.equal(parseSetBody(b), null, JSON.stringify(b));
  assert.deepEqual(parseSendBody({ platform: "ios", confirm: "SEND" }), { platform: "ios", retry: false });
  for (const b of [{ platform: "ios" }, { platform: "ios", confirm: "send" }, { platform: "both", confirm: "SEND" }]) assert.equal(parseSendBody(b), null);
  assert.match(errorWords("no_url"), /store link/);
});

// ── The policy, and the rule about pictures ──

test("the privacy page says what the waitlist keeps, and the form links to it", () => {
  const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf8");
  const page = read("app/privacy/page.tsx");
  const at = page.indexOf('<p id="app-waitlist"');
  assert.ok(at >= 0, "the policy has #app-waitlist");
  const para = page.slice(at, page.indexOf("</p>", at)).replace(/\s+/g, " ");
  for (const w of [/name and email address you type/, /no confirmed email \(you signed in with your phone number\)/, /keep the one you type with your place on the list/, /do not check that address with a code or a link/, /no account is made/, /a referral code of your own/, /never who/, /no IP address and no device identifier/, /to tell you when the app is out on your platform/, /a link that stops them/, /Founding Player badge shows on your public profile/, /email info@tapturf\.in/]) assert.match(para, w);
  assert.match(read("components/app/WaitlistForm.tsx"), /href="\/privacy#app-waitlist"/);
  // The table keeps what the policy says and no more.
  const sql = read("supabase/migrations/20270108_app_waitlist.sql");
  const table = sql.slice(sql.indexOf("create table if not exists private.app_waitlist ("), sql.indexOf("create unique index if not exists app_waitlist_user_idx"));
  assert.doesNotMatch(table, /ip_|network|device|agent|phone/i);
  // The one column added since is the typed address the policy names; the form says under the field that it is not checked.
  const added = read("supabase/migrations/20270110_app_waitlist_contact.sql").replace(/^\s*--.*$/gm, "");
  assert.deepEqual([...added.matchAll(/add column if not exists (\w+)/g)].map((m) => m[1]), ["contact_email"]);
  assert.match(APP_COPY.emailHint, /We don't check this address/);
  assert.match(read("components/app/WaitlistForm.tsx"), /APP_COPY\.emailHint/);
});

test("a screen of the app is on the page only through the list of supplied pictures", () => {
  // The site owner, 11 Dec 2026: no screenshot at all. 12 Dec 2026: real ones from the iPhone build may be shown.
  // So: every picture is named in lib/appWaitlist/shots.ts, has its file and its words, and nothing else is in the folder.
  const dir = path.join(process.cwd(), "public", "app");
  const shotsDir = path.join(dir, "shots");
  const files = fs.existsSync(shotsDir) ? fs.readdirSync(shotsDir).sort() : [];
  const listed = Object.entries(APP_SHOTS);
  const places = new Set<string>(["hero", "hero-left", "hero-right", ...CHAPTERS.map((c) => c.art)]);
  for (const [k, s] of listed) {
    assert.ok(places.has(k), `${k} is a place on the page`);
    assert.match(s.src, new RegExp(`^${SHOTS_DIR}/[a-z0-9-]+\\.(webp|png|jpg)$`), s.src);
    assert.ok(fs.existsSync(path.join(process.cwd(), "public", s.src)), `${s.src} is in public`);
    assert.ok(s.alt.length >= 12 && s.alt.length <= 140 && !s.alt.includes("!"), `${k}: words for the picture`);
    assert.equal(bannedCopy(s.alt), null, s.alt);
  }
  // One file may stand in more than one place (a hero side and its chapter), so the folder is compared with the names once each.
  assert.deepEqual(files, [...new Set(listed.map(([, s]) => path.basename(s.src)))].sort(), "every file in public/app/shots is one the list names");
  // A picture is the owner's screenshot made smaller and nothing heavier: webp, 780 px wide, a phone's shape, under 200 KB.
  for (const f of files) {
    assert.match(f, /^[a-z0-9-]+\.webp$/, f);
    const b = fs.readFileSync(path.join(shotsDir, f));
    assert.ok(b.length < 200 * 1024, `${f} is ${b.length} bytes`);
    assert.equal(b.toString("latin1", 0, 4) + b.toString("latin1", 8, 12), "RIFFWEBP", f);
    assert.equal(b.includes(Buffer.from("EXIF")) || b.includes(Buffer.from("XMP ")), false, `${f} carries no metadata`);
  }
  // The hero's sides fall back to the drawings they always had.
  assert.deepEqual(SIDE_ART, { "hero-left": "auction", "hero-right": "live" });
  if (fs.existsSync(dir)) assert.deepEqual(fs.readdirSync(dir), ["shots"], "public/app holds the supplied screens and nothing else");
  assert.equal(hasShots(), listed.length > 0);
  for (const k of places) assert.equal(shotOf(k as ShotKey), APP_SHOTS[k as ShotKey] ?? null);
  // No component names a picture file itself: the one <img> is Screen's, fed by the list.
  for (const f of ["components/app/AppPageView.tsx", "components/app/FoundingBadge.tsx", "components/app/LiveStats.tsx", "components/app/WaitlistForm.tsx"]) {
    const code = fs.readFileSync(path.join(process.cwd(), f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.doesNotMatch(code, /<img|next\/image|\.(png|jpe?g|webp|avif)\b/i, `${f} shows no picture file of its own`);
  }
  const art = fs.readFileSync(path.join(process.cwd(), "components/app/AppArt.tsx"), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  assert.equal((art.match(/<img\b/g) ?? []).length, 1, "one <img>, in Screen");
  assert.match(art, /<img src=\{shot\.src\}/);
  assert.doesNotMatch(art, /next\/image|\.(png|jpe?g|webp|avif)\b/i);
  // The small print says which it is: under wraps with no picture, from the iPhone app with one.
  assert.match(APP_COPY.storyNote, /under wraps/);
  assert.match(APP_COPY.storyNoteShots, /from the iPhone app/);
  assert.match(fs.readFileSync(path.join(process.cwd(), "components/app/AppPageView.tsx"), "utf8"), /hasShots\(\) \? APP_COPY\.storyNoteShots : APP_COPY\.storyNote/);
});
