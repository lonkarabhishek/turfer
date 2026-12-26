import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { APP_ID, WEB_ONLY_PREFIX, aasaMatches, appSiteAssociation, opensApp } from "./aasa";

test("the app links file: the app, the five kinds of page, the exclusions first", () => {
  const f = appSiteAssociation();
  const d = f.applinks.details[0];
  assert.deepEqual(d.appIDs, [APP_ID]);
  assert.equal(APP_ID, "2RJ5NHFKPZ.in.tapturf.app");
  const paths = d.components.map((c) => c["/"]);
  for (const p of ["/game/*", "/u/*", "/live/*", "/tournament/*", "/auction/*"]) assert.ok(paths.includes(p), p);
  // Turf pages stay in the browser: no rule covers them.
  assert.ok(!paths.some((p) => p.startsWith("/turf")));
  const firstInclude = d.components.findIndex((c) => !c.exclude);
  assert.ok(d.components.slice(0, firstInclude).every((c) => c.exclude), "exclusions come before the includes they narrow");
  assert.deepEqual(d.components.filter((c) => c.exclude).map((c) => c["/"]), ["/game/create", "/auction/*/screen", "/auction/*/bid"]);
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(f)));
});

test("the highlights links stay in the browser: no rule covers /video/, and the pages are where the app sends them", () => {
  // The pattern rule itself.
  assert.ok(aasaMatches("/auction/*", "/auction/1nc0bq1l6kpr"));
  assert.ok(aasaMatches("/auction/*/screen", "/auction/1nc0bq1l6kpr/screen"));
  assert.ok(!aasaMatches("/auction/*", "/auctions"));
  // What opens the app and what does not.
  assert.ok(opensApp("/auction/1nc0bq1l6kpr"));
  assert.ok(opensApp("/tournament/wt0bp02qv46r"));
  assert.ok(!opensApp("/turf/kings-turf-arena"), "a turf link stays in the browser");
  assert.ok(!opensApp("/auction/1nc0bq1l6kpr/screen"));
  for (const path of ["/video/auction/1nc0bq1l6kpr", "/video/tournament/wt0bp02qv46r", "/video/match/lv0bp02qv46r"]) {
    assert.ok(path.startsWith(WEB_ONLY_PREFIX));
    assert.ok(!opensApp(path), path);
    // No rule matches at all, include or exclude: so no copy of this file from before had one either.
    assert.ok(!appSiteAssociation().applinks.details[0].components.some((c) => aasaMatches(c["/"], path)), path);
  }
  // The six kinds the app's Android intent filters claim are path prefixes; /video/ starts with none of them.
  for (const prefix of ["/game/", "/u/", "/live/", "/tournament/", "/auction/"]) assert.ok(!WEB_ONLY_PREFIX.startsWith(prefix), prefix);
  // The two pages exist, open their sheet, and never redirect to a page the app claims.
  const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  const a = read("app/video/auction/[code]/page.tsx");
  assert.match(a, /<Watch\b[^\n]*\bopenVideo \/>/);
  const t = read("app/video/tournament/[code]/page.tsx");
  assert.match(t, /<TournamentFollow\b[^\n]*\bopenReel \/>/);
  // A finished scorecard's Make a Mini (the site owner, 26 Dec 2026: "AND ADD THE BUTTONS LINK IN THE APP TOO").
  const m = read("app/video/match/[code]/page.tsx");
  assert.match(m, /<LiveFollow\b[^\n]*\bopenMini \/>/);
  for (const page of [a, t, m]) assert.doesNotMatch(page, /\bredirect\(|permanentRedirect\(/);
  assert.match(read("components/auction/Watch.tsx"), /<HighlightsVideoButton auction=\{auction\} startOpen=\{openVideo\} \/>/);
  assert.match(read("components/tournament/TournamentFollow.tsx"), /<TournamentReelButton\b[^\n]*startOpen=\{openReel\} \/>/);
  assert.match(read("components/live/LiveFollow.tsx"), /<MiniButton match=\{match\} startOpen=\{openMini\}/);
});
