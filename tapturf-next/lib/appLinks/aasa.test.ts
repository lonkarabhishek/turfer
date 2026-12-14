import { test } from "node:test";
import assert from "node:assert/strict";
import { APP_ID, appSiteAssociation } from "./aasa";

test("the app links file: the app, the six kinds of page, the exclusions first", () => {
  const f = appSiteAssociation();
  const d = f.applinks.details[0];
  assert.deepEqual(d.appIDs, [APP_ID]);
  assert.equal(APP_ID, "2RJ5NHFKPZ.in.tapturf.app");
  const paths = d.components.map((c) => c["/"]);
  for (const p of ["/turf/*", "/game/*", "/u/*", "/live/*", "/tournament/*", "/auction/*"]) assert.ok(paths.includes(p), p);
  const firstInclude = d.components.findIndex((c) => !c.exclude);
  assert.ok(d.components.slice(0, firstInclude).every((c) => c.exclude), "exclusions come before the includes they narrow");
  assert.deepEqual(d.components.filter((c) => c.exclude).map((c) => c["/"]), ["/game/create", "/auction/*/screen", "/auction/*/bid"]);
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(f)));
});
