import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { AD_COPY, ADS_ATTR, ADS_CONSENT, ADS_TXT_LINE, ADSENSE_CLIENT, ADSENSE_META_NAME, ADSENSE_SRC, AUCTION_AD_SLOT, TOSS_AD_PATH, TOSS_AD_SIZES, TOSS_AD_SLOT, adOn, adPlaceOf, adPlaces, adsAllowedOn, adsMode, adsPrepaintJs } from "./ads";
import { CONSENT_COOKIE, CONSENT_VERSION } from "./consent";

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

test("ads: whose account, which unit, and the two things that load nothing", () => {
  assert.equal(ADSENSE_CLIENT, "ca-pub-4556049898419830");
  assert.equal(TOSS_AD_SLOT, "5699668678", "the unit the owner made: Tapturf - Cricket Toss");
  assert.equal(ADSENSE_SRC, "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4556049898419830");
  assert.equal(read("public/ads.txt"), `${ADS_TXT_LINE}\n`, "ads.txt is that one line");
  assert.equal(ADS_TXT_LINE, "google.com, pub-4556049898419830, DIRECT, f08c47fec0942fa0");
  assert.match(read("app/layout.tsx"), new RegExp(`<meta name="${ADSENSE_META_NAME}" content="${ADSENSE_CLIENT}" />`));
});

test("ads: the committed production settings hold the switch and nothing secret", () => {
  // .env.production is in the repository on purpose, so it may only ever hold public build settings.
  const lines = read(".env.production").split("\n").filter((l) => l.trim() !== "" && !l.startsWith("#"));
  assert.ok(lines.every((l) => /^NEXT_PUBLIC_[A-Z0-9_]+=[a-z0-9,-]*$/.test(l)), "public settings only, plain words only");
  assert.deepEqual(lines.map((l) => l.split("=")[0]), ["NEXT_PUBLIC_ADS"], "one setting: the ad switch");
  const value = lines[0].split("=")[1];
  assert.ok(value === "off" || adPlaces(value).length > 0, "the switch says off, or names places an ad can be on, and nothing else");
  // The auction page's ad is off (the site owner, 8 Dec 2026: "Remove ad from auction page too"). The privacy page's Ads
  // paragraph says an ad shows only where the switch has one, so the two change together.
  assert.equal(adOn("auction", value), false, "no ad on an auction's page");
  assert.equal(/auction/.test(read("app/privacy/page.tsx").split('id="ads"')[1].split("</p>")[0]), adOn("auction", value), "the privacy page's Ads paragraph names the auction page exactly when its ad is on");
  assert.doesNotMatch(lines.join("\n"), /key|secret|token|password/i);
});

test("ads: the switch is exact words, a comma between them", () => {
  assert.equal(adsMode("toss"), "toss");
  for (const v of [undefined, "", "off", "on", "1", "true", "TOSS", " toss", "toss ", "all"]) assert.equal(adsMode(v), "off", JSON.stringify(v));
  assert.deepEqual(adPlaces("toss"), ["toss"]);
  assert.deepEqual(adPlaces("auction"), ["auction"]);
  assert.deepEqual(adPlaces("toss,auction"), ["toss", "auction"]);
  assert.deepEqual(adPlaces("auction,toss"), ["toss", "auction"], "in either order");
  for (const v of [undefined, "", "off", "all", "toss, auction", "toss,", ",toss", "toss,toss", "toss,auctions", "Toss,auction", "toss;auction", "toss auction"]) {
    assert.deepEqual(adPlaces(v), [], `${JSON.stringify(v)}: a value that is not exactly right turns everything off`);
  }
  assert.equal(adsMode("toss,auction"), "toss", "the toss unit stays on beside the auction's");
  assert.equal(adsMode("auction"), "off");
  assert.equal(adOn("auction", "toss"), false, "the toss word alone never turns the auction's on");
  assert.equal(adOn("auction", "toss,auction"), true);
});

test("ads: an auction's public page only, never the pages under it", () => {
  const A = "/auction/69y2htg85dj8";
  for (const p of [A, `${A}/`, `${A}?rev=12`, `${A}#teams`]) assert.equal(adPlaceOf(p), "auction", p);
  for (const p of ["/auction", "/auction/", "/auction/new", `${A}/owner`, `${A}/screen`, `${A}/manage`, `${A}/register`, "/auction/69y2htg85dj", "/auction/69y2htg85dj8x", "/auction/69y2htg85dj_", "/tournament/69y2htg85dj8", "/live/69y2htg85dj8"]) {
    assert.equal(adPlaceOf(p), null, p);
    assert.equal(adsAllowedOn(p, "toss,auction"), false, p);
  }
  assert.equal(adsAllowedOn(A, "toss,auction"), true);
  assert.equal(adsAllowedOn(A, "auction"), true);
  assert.equal(adsAllowedOn(A, "toss"), false, "not while the switch names only the toss");
  assert.equal(adsAllowedOn(A, "off"), false);
  assert.equal(adsAllowedOn("/tools/cricket-toss", "auction"), false, "and the auction's word never turns the toss unit on");
  assert.equal(AUCTION_AD_SLOT, TOSS_AD_SLOT, "the toss unit until the owner makes one for auctions");

  const slot = read("components/ads/AuctionAd.tsx");
  assert.match(slot, /if \(!adOn\("auction"\)\) return null;/, "off: the page is exactly as it was");
  assert.match(slot, /aria-label=\{AD_COPY\.label\}/);
  assert.match(slot, /data-nosnippet/);
  assert.equal((slot.match(/\.push\(/g) ?? []).length, 1, "one push");
  assert.match(slot, /\|\| asked\.current\) return;\s*asked\.current = true;/, "guarded, so it is asked once a page load whatever the live updates re-render");
  assert.match(slot, /new IntersectionObserver\(/, "nothing of Google loads until the foot of the page is near the screen");
  assert.doesNotMatch(slot, /data-ad-format|data-full-width-responsive/, "its size is fixed in CSS");
  const users: string[] = [];
  const find = (dir: string) => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) find(rel);
      else if (/\.tsx$/.test(e.name) && /<AuctionAd\b/.test(read(rel))) users.push(rel);
    }
  };
  for (const dir of ["app", "components"]) find(dir);
  assert.deepEqual(users, ["components/auction/Watch.tsx"], "not the bidding page, the desk, the big screen or the registration form");
  const watch = read("components/auction/Watch.tsx");
  assert.match(watch, /<AuctionAd \/>\s*<\/div>\s*<\/Arena>/, "the last thing on the page");
  assert.equal((watch.match(/<AuctionAd\b/g) ?? []).length, 1);

  const css = read("app/globals.css");
  const rules = css.slice(css.indexOf(".auction-ad {"));
  assert.match(rules, /^\.auction-ad \{ display: none;/, "hidden unless Accept is on");
  assert.match(rules, /html\[data-tt-ads="1"\] \.auction-ad \{ display: block; \}/);
  assert.doesNotMatch(rules, /position:\s*(fixed|sticky)/, "never sticky, never over the page");
  assert.match(rules, /^\.auction-ad \{[^}]*margin-top: 6rem; margin-bottom: 2\.5rem;/, "well clear of everything above it, and of the phone's bottom bar under it");
  const [small, wide] = TOSS_AD_SIZES;
  assert.match(rules, new RegExp(`\\.auction-ad-unit \\{ flex: none; width: ${small.width}px; height: ${small.height}px; \\}`));
  assert.match(rules, new RegExp(`@media \\(min-width: ${wide.from}px\\) \\{[^}]*\\}\\s*\\.auction-ad-unit \\{ width: ${wide.width}px; height: ${wide.height}px; \\}`));
  assert.match(rules, /@media print \{\s*\.auction-ad \{ display: none !important; \}/, "never on a printed results page");
});

test("ads: only the Cricket Toss page, only with the switch on", () => {
  assert.equal(TOSS_AD_PATH, "/tools/cricket-toss");
  for (const p of ["/tools/cricket-toss", "/tools/cricket-toss/", "/tools/cricket-toss?utm_source=shortcut", "/tools/cricket-toss#history", "/Tools/Cricket-Toss"]) assert.equal(adsAllowedOn(p, "toss"), true, p);
  for (const p of ["/", "/tools", "/tools/cricket-toss/extra", "/tools/cricket-tossed", "/tools/cricket-live-scorer", "/tools/live-scoreboard", "/live/abc", "/turfs", "/games", "/dashboard", "/admin", "", null, undefined]) {
    assert.equal(adsAllowedOn(p, "toss"), false, String(p));
  }
  assert.equal(adsAllowedOn("/tools/cricket-toss", "off"), false, "off is off everywhere");
});

test("ads: ad code lives in five files, and the toss unit is on one page", () => {
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(rel);
      else if (/\.(tsx?|css)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && /adsbygoogle|googlesyndication|doubleclick/.test(read(rel))) hits.push(rel);
    }
  };
  for (const dir of ["app", "components", "lib"]) walk(dir);
  assert.deepEqual(hits.sort(), ["components/ads/AuctionAd.tsx", "components/ads/TossAdUnit.tsx", "lib/ads.ts", "lib/analytics/ads.ts", "lib/consent.ts"], "the two units, the loader's address, the loader, and the Reject that pauses it: nothing else in the app names Google's ad code");
  const users: string[] = [];
  const find = (dir: string) => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) find(rel);
      else if (/\.tsx$/.test(e.name) && /<TossAd\b/.test(read(rel))) users.push(rel);
    }
  };
  for (const dir of ["app", "components"]) find(dir);
  assert.deepEqual(users, ["app/tools/cricket-toss/page.tsx"], "the slot is placed on the Cricket Toss page and nowhere else");
  assert.doesNotMatch(read("app/layout.tsx"), /<script[^>]*googlesyndication|startAds|TossAd|AuctionAd/, "nothing of it in the root layout: no site-wide loader");
  const unit = read("components/ads/TossAdUnit.tsx");
  assert.equal((unit.match(/\.push\(/g) ?? []).length, 1, "one push for the toss unit");
  assert.match(unit, /asked\.current\) return;\s*asked\.current = true;/, "guarded, so it is asked once a page load whatever re-renders");
  assert.doesNotMatch(unit, /data-ad-format|data-full-width-responsive/, "its size is fixed in CSS, so its place can be kept");
  const loader = read("lib/analytics/ads.ts");
  assert.doesNotMatch(loader.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ""), /\.push\(/, "the loader itself never pushes");
});

test("ads: the slot renders nothing with the switch off, and keeps its place with it on", () => {
  const slot = read("components/ads/TossAd.tsx");
  assert.match(slot, /if \(adsMode\(\) !== "toss"\) return null;/, "off: the page is exactly as it was");
  assert.match(slot, /aria-label=\{AD_COPY\.label\}/);
  assert.match(slot, /data-nosnippet/);
  assert.equal(AD_COPY.label, "Advertisement");
  const page = read("app/tools/cricket-toss/page.tsx");
  assert.match(page, /afterTool=\{<TossAd \/>\}/, "under the tool, outside the toss itself: a flip never touches it");
  assert.doesNotMatch(read("components/tools/CricketToss.tsx"), /TossAd|adsbygoogle/, "the toss knows nothing of the ad");

  const css = read("app/globals.css");
  const rules = css.slice(css.indexOf(".toss-ad {"));
  assert.match(rules, /^\.toss-ad \{ display: none;/, "hidden unless Accept is on");
  assert.match(rules, /html\[data-tt-ads="1"\] \.toss-ad \{ display: block; \}/);
  assert.doesNotMatch(rules, /position:\s*(fixed|sticky)/, "never sticky, never over the page");
  assert.match(rules, /margin-top: 4rem/, "well clear of the tool's buttons");
  const [small, wide] = TOSS_AD_SIZES;
  assert.deepEqual([small, wide], [{ from: 0, width: 320, height: 100 }, { from: 800, width: 728, height: 90 }]);
  assert.match(rules, new RegExp(`\\.toss-ad-unit \\{ flex: none; width: ${small.width}px; height: ${small.height}px; \\}`), "the place kept on a phone is the unit's own size, and never squeezed");
  assert.match(rules, new RegExp(`@media \\(min-width: ${wide.from}px\\) \\{[^}]*\\}\\s*\\.toss-ad-unit \\{ width: ${wide.width}px; height: ${wide.height}px; \\}`), "and on a wide screen");
  assert.match(rules, new RegExp(`\\.toss-ad-frame \\{[^}]*min-height: ${small.height}px`));
});

test("ads: before the first paint the slot's place is kept only for a browser that tapped Accept", () => {
  assert.deepEqual(ADS_CONSENT, { cookie: CONSENT_COOKIE, version: CONSENT_VERSION }, "the slot reads the cookie banner's own cookie, at the version that covers ads");
  const js = adsPrepaintJs();
  const run = (cookie: string, gpc = false) => {
    const document = { cookie, documentElement: { dataset: {} as Record<string, string> } };
    new Function("document", "navigator", js)(document, { globalPrivacyControl: gpc });
    return document.documentElement.dataset[ADS_ATTR] ?? null;
  };
  assert.equal(ADS_ATTR, "ttAds", 'html[data-tt-ads="1"] in the stylesheet');
  assert.equal(run(`tt_city=pune; ${CONSENT_COOKIE}=accepted.v${CONSENT_VERSION}`), "1", "Accept at this version");
  assert.equal(run(`${CONSENT_COOKIE}=accepted.v${CONSENT_VERSION}`, true), null, "Global Privacy Control: no");
  for (const c of ["", `${CONSENT_COOKIE}=rejected.v${CONSENT_VERSION}`, `${CONSENT_COOKIE}=accepted.v${CONSENT_VERSION - 1}`, `x${CONSENT_COOKIE}=accepted.v${CONSENT_VERSION}`, `${CONSENT_COOKIE}=accepted.v${CONSENT_VERSION}0`]) {
    assert.equal(run(c), null, JSON.stringify(c));
  }
  assert.doesNotMatch(js, /fetch|XMLHttpRequest|localStorage|sessionStorage|src=/, "it reads one cookie and sets one attribute: no request, nothing stored");
  // A document that throws on its cookie (blocked) must not break the page.
  assert.doesNotThrow(() => new Function("document", "navigator", js)({ get cookie(): string { throw new Error("blocked"); } }, {}));
});

test("ads: the cookie banner says what Accept now covers", () => {
  const banner = read("components/consent/CookieBanner.tsx").replace(/\s+/g, " ");
  assert.match(banner, /to show ads from Google AdSense on some pages, which uses cookies to show and measure ads and may personalise them\. They load only if you accept\./);
  assert.match(banner, /Now: accepted\. Google Analytics, Google maps and, on some pages, ads from Google are on\./);
  assert.equal(CONSENT_VERSION, 2, "an Accept from before ads covered less, so the banner asks again");
});
