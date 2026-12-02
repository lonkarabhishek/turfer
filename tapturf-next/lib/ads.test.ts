import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { AD_COPY, ADS_ATTR, ADS_CONSENT, ADS_TXT_LINE, ADSENSE_CLIENT, ADSENSE_META_NAME, ADSENSE_SRC, TOSS_AD_PATH, TOSS_AD_SIZES, TOSS_AD_SLOT, adsAllowedOn, adsMode, adsPrepaintJs } from "./ads";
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
  assert.ok(lines.every((l) => /^NEXT_PUBLIC_[A-Z0-9_]+=[a-z0-9-]*$/.test(l)), "public settings only, plain words only");
  assert.deepEqual(lines.map((l) => l.split("=")[0]), ["NEXT_PUBLIC_ADS"], "one setting: the ad switch");
  const value = lines[0].split("=")[1];
  assert.ok(value === "toss" || value === "off", "the switch says toss or off, nothing else");
  assert.doesNotMatch(lines.join("\n"), /key|secret|token|password/i);
});

test("ads: the switch is one exact word", () => {
  assert.equal(adsMode("toss"), "toss");
  for (const v of [undefined, "", "off", "on", "1", "true", "TOSS", " toss", "toss ", "all"]) assert.equal(adsMode(v), "off", JSON.stringify(v));
});

test("ads: only the Cricket Toss page, only with the switch on", () => {
  assert.equal(TOSS_AD_PATH, "/tools/cricket-toss");
  for (const p of ["/tools/cricket-toss", "/tools/cricket-toss/", "/tools/cricket-toss?utm_source=shortcut", "/tools/cricket-toss#history", "/Tools/Cricket-Toss"]) assert.equal(adsAllowedOn(p, "toss"), true, p);
  for (const p of ["/", "/tools", "/tools/cricket-toss/extra", "/tools/cricket-tossed", "/tools/cricket-live-scorer", "/tools/live-scoreboard", "/live/abc", "/turfs", "/games", "/dashboard", "/admin", "", null, undefined]) {
    assert.equal(adsAllowedOn(p, "toss"), false, String(p));
  }
  assert.equal(adsAllowedOn("/tools/cricket-toss", "off"), false, "off is off everywhere");
});

test("ads: ad code lives in four files, and the unit is on one page", () => {
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(rel);
      else if (/\.(tsx?|css)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && /adsbygoogle|googlesyndication|doubleclick/.test(read(rel))) hits.push(rel);
    }
  };
  for (const dir of ["app", "components", "lib"]) walk(dir);
  assert.deepEqual(hits.sort(), ["components/ads/TossAdUnit.tsx", "lib/ads.ts", "lib/analytics/ads.ts", "lib/consent.ts"], "the one unit, the loader's address, the loader, and the Reject that pauses it: nothing else in the app names Google's ad code");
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
  assert.doesNotMatch(read("app/layout.tsx"), /<script[^>]*googlesyndication|startAds|TossAd/, "nothing of it in the root layout: no site-wide loader");
  const unit = read("components/ads/TossAdUnit.tsx");
  assert.equal((unit.match(/\.push\(/g) ?? []).length, 1, "one push in the whole app");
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
