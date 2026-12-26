import { test } from "node:test";
import assert from "node:assert/strict";
import { CREDIT_HREF, CREDIT_LABEL, CREDIT_LEAD, CREDIT_SHOWN, creditHome, creditOnPage } from "./credit";

test("the credit names the studio's address and no person", () => {
  assert.equal(CREDIT_LEAD, "This site was developed by");
  assert.equal(CREDIT_LABEL, "studio.workwithabhi.online");
  assert.equal(CREDIT_HREF, `https://${CREDIT_LABEL}`);
});

test("the home page is where the credit goes, under the address the browser has and the one the server renders", () => {
  for (const p of ["/", "/c/nashik", "/c/pick/pune", "/c/pick/none"]) assert.equal(creditHome(p), true, p);
  for (const p of ["/turfs", "/games", "/dashboard", "/turf/kings-turf-arena", "/tools", "/tools/cricket-toss", "/auction", "/auction/abcdefghijkl", "/live", "/nashik", "/privacy", "/map", "/admin", "/my", "/login", "/c", "/c/", "/cricket", null, undefined, ""]) {
    assert.equal(creditHome(p), false, String(p));
  }
});

test("off for now (20 Dec 2026): no page shows the credit, the home page included", () => {
  assert.equal(CREDIT_SHOWN, false);
  for (const p of ["/", "/c/nashik", "/c/pick/pune", "/turfs", "/games"]) assert.equal(creditOnPage(p), false, p);
});
